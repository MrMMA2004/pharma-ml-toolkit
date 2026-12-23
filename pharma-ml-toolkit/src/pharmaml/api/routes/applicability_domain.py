"""``/api/v1/applicability-domain`` — the AD analysis surface over the
REAL backend (part10's row four).

* ``GET /api/v1/applicability-domain/catalog`` — the four entry
  points + their defaults (one source: the backend signatures).
* ``POST /api/v1/applicability-domain/knn`` —
  :func:`pharmaml.ml.applicability.knn_applicability_domain` (the
  distance-only half: StandardScaler + kNN, self-match excluded).
* ``POST /api/v1/applicability-domain/analyze`` —
  :func:`pharmaml.ml.applicability.applicability_domain` over a
  session-trained model (``/api/v1/ml/train``) with the REAL
  bootstrap-uncertainty half: the backend's own
  ``progress(done, total)`` callback (one call per fitted ensemble
  member) drives ``training.progress`` events and the job record;
  ``uncertainty=False`` skips the bootstrap half honestly.
  ``figure=true`` renders
  :func:`pharmaml.viz.ml_plots.plot_applicability_domain` and
  registers it as a downloadable artifact.
* ``POST /api/v1/applicability-domain/leverage-williams`` —
  :func:`pharmaml.ml.applicability.leverage_williams` (B-4, part12
  Phase 2: the hat-matrix leverage + standardized-residual band —
  the regression companion to the kNN-distance half).  Regression
  models only (the route 422s a classification dataset up front —
  a classifier's labels have no residual scale); ``figure=true``
  renders :func:`pharmaml.viz.ml_plots.plot_williams` and registers
  it as a downloadable artifact.
* ``POST /api/v1/applicability-domain/domain-box`` —
  :func:`pharmaml.ml.applicability.check_domain_box` (the persisted
  feature-range box checked against new rows).
"""

from __future__ import annotations

import hashlib
import tempfile
from pathlib import Path
from typing import Any, Literal

import numpy as np
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, model_validator

from pharmaml.api.routes._helpers import _matrix, _matrix_wide
from pharmaml.exceptions import DataValidationError, DependencyError, ModelError

# part29 Phase H — the heavy-engine imports are DEFERRED to first call
# (the measured 672 ms sklearn/applicability chain rode EVERY sidecar
# startup through this module's eager import; the catalog lane and the
# health handshake never need it). The first /knn, /analyze,
# /leverage-williams or /domain-box request pays the one-time import
# (cached in sys.modules from then on) — handlers keep their exact
# names via the local imports below.
from ..events import EventType
from ..jobs import CancelledJob
from ..stores import json_safe

router = APIRouter(prefix="/applicability-domain", tags=["applicability-domain"])

_MAX_TRAIN_ROWS = 2000
_MAX_TEST_ROWS = 1000
_MAX_FEATURES = 50
#: Server-side dataset-backed x_test assembly bounds (rows/cells), so a
#: registered frame cannot exhaust memory before the matrix is allocated.
_MAX_ASSEMBLY_ROWS = 50_000
_MAX_ASSEMBLY_CELLS = 25_000_000


class KnnRequest(BaseModel):
    x_train: list[list[float]] = Field(
        min_length=10, max_length=_MAX_TRAIN_ROWS
    )
    x_test: list[list[float]] = Field(min_length=1, max_length=_MAX_TEST_ROWS)
    k: int = Field(default=5, ge=1, le=50)
    percentile: float = Field(default=95.0, ge=50.0, lt=100.0)
    metric: Literal["euclidean", "manhattan", "cosine"] = "euclidean"


class AdSpaceSpecModel(BaseModel):
    """part30 Phase 4 — the requested AD representation.

    ``auto`` (the default) resolves at fit time: the full space within
    the method cap, else a PCA projection fitted on training rows
    only. ``full``/``subset``/``pca`` name the representation
    explicitly; the subset lane's 50-feature selection bound is an
    explicit METHOD-level constraint (the raw-matrix paste lane keeps
    its own request guard — a model's own width is never blocked).
    """

    kind: Literal["auto", "full", "subset", "pca"] = "auto"
    features: list[str] | None = None
    n_components: int | None = Field(default=None, ge=1, le=50)


def _ad_space_spec(model: AdSpaceSpecModel | None):
    """The engine's AdSpaceSpec (None = auto) — the fit-time resolver."""
    if model is None or model.kind == "auto":
        return None
    from pharmaml.ml.ad_space import AdSpaceSpec  # deferred (Phase H)

    return AdSpaceSpec(
        kind=model.kind, features=model.features,
        n_components=model.n_components,
    )


class AssembleXTestRequest(BaseModel):
    """Server-side x_test assembly over a registered dataset + trained model."""

    model_id: str
    dataset_id: str | None = None
    features: list[str] | None = Field(
        default=None, min_length=1, max_length=5000
    )
    preview_rows: int = Field(default=5, ge=0, le=50)


class ADAnalyzeRequest(BaseModel):
    # renamed for a unique OpenAPI component name: a same-named
    # request model lives in routes/md.py, and FastAPI's collision
    # fallback picks the plain-name winner nondeterministically
    # (hash-seed-dependent set iteration) — unique class names make
    # the exported contract byte-stable across processes
    model_id: str
    dataset_id: str | None = None
    x_test: list[list[float]] | None = Field(
        default=None, min_length=1, max_length=_MAX_TEST_ROWS
    )
    #: True assembles the FULL registered dataset's feature matrix
    #: server-side (no 500-row cap, no browser fan-out, no giant JSON).
    use_dataset_x_test: bool = False
    k: int = Field(default=5, ge=1, le=50)
    percentile: float = Field(default=95.0, ge=50.0, lt=100.0)
    n_models: int = Field(default=30, ge=1, le=200)
    uncertainty: bool = True
    random_state: int = Field(default=0, ge=0, le=2**31 - 1)
    figure: bool = False
    ad_space: AdSpaceSpecModel | None = None
    mode: Literal["job", "sync"] = "job"

    @model_validator(mode="after")
    def _x_test_source(self) -> "ADAnalyzeRequest":
        if self.use_dataset_x_test and self.x_test is not None:
            raise ValueError(
                "give exactly one x_test source: inline x_test or "
                "use_dataset_x_test=true, not both"
            )
        if not self.use_dataset_x_test and self.x_test is None:
            raise ValueError(
                "x_test is required unless use_dataset_x_test=true "
                "assembles it from the registered dataset"
            )
        return self


class DomainBoxRequest(BaseModel):
    metadata: dict[str, Any]
    rows: list[dict[str, Any]] = Field(min_length=1, max_length=2000)


class WilliamsRequest(BaseModel):
    # unique OpenAPI component name (the KnnRequest/ADAnalyzeRequest/
    # DomainBoxRequest neighbours follow the same anti-collision rule)
    model_id: str
    dataset_id: str | None = None
    x_test: list[list[float]] | None = Field(
        default=None, min_length=1, max_length=_MAX_TEST_ROWS
    )
    #: True assembles the FULL registered dataset's feature matrix
    #: server-side; x_test must then be omitted.
    use_dataset_x_test: bool = False
    residual_limit: float = Field(default=3.0, gt=0.0, le=10.0)
    figure: bool = False
    ad_space: AdSpaceSpecModel | None = None
    mode: Literal["job", "sync"] = "job"

    @model_validator(mode="after")
    def _x_test_source(self) -> "WilliamsRequest":
        if self.use_dataset_x_test and self.x_test is not None:
            raise ValueError(
                "give exactly one x_test source: inline x_test or "
                "use_dataset_x_test=true, not both"
            )
        return self


def _assemble_x_test(
    model_record,
    dataset,
    dataset_id: str,
    features: list[str] | None = None,
) -> tuple[np.ndarray, dict]:
    """Assemble the model-ordered x_test matrix from a registered dataset.

    Exact feature order, original row order/identity, target exclusion and
    a typed missing-value policy: rows with any non-numeric/non-finite
    feature are skipped and named, never silently zero-filled or reordered.
    """
    import pandas as pd

    model_features = [str(f) for f in model_record.features]
    requested = (
        [str(f) for f in features] if features is not None else model_features
    )
    target = getattr(model_record, "target", None)
    if target is not None and str(target) in requested:
        raise HTTPException(
            status_code=422,
            detail=(
                f"the target column {target!r} is not an x_test feature "
                "-- the model's feature list must exclude the target"
            ),
        )
    if requested != model_features:
        if len(requested) != len(model_features):
            raise HTTPException(
                status_code=422,
                detail=(
                    f"the model was trained on {len(model_features)} features; "
                    f"the requested feature list has {len(requested)} "
                    "-- pass the model's exact feature list"
                ),
            )
        for position, (want, got) in enumerate(
            zip(model_features, requested)
        ):
            if want != got:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        "feature list does not match the model's training "
                        f"schema at position {position}: model expects "
                        f"{want!r}, got {got!r} -- exact feature order is "
                        "required, never reordered or substituted"
                    ),
                )
        raise HTTPException(
            status_code=422,
            detail=(
                "the requested feature list does not match the model's "
                "training feature schema"
            ),
        )
    frame = dataset.frame
    frame_columns = [str(c) for c in frame.columns]
    missing_cols = [f for f in model_features if f not in frame_columns]
    if missing_cols:
        raise HTTPException(
            status_code=422,
            detail=(
                "the registered dataset is missing model feature "
                "column(s): "
                + ", ".join(repr(c) for c in missing_cols)
                + f" -- dataset_id={dataset_id!r} has "
                + ", ".join(frame_columns)
            ),
        )
    n_rows = len(frame)
    if n_rows == 0:
        raise HTTPException(
            status_code=422,
            detail="the registered dataset has no rows for x_test assembly",
        )
    if n_rows > _MAX_ASSEMBLY_ROWS:
        raise HTTPException(
            status_code=422,
            detail=(
                f"the registered dataset has {n_rows} rows; the x_test "
                f"assembly caps at {_MAX_ASSEMBLY_ROWS}"
            ),
        )
    cells = n_rows * len(model_features)
    if cells > _MAX_ASSEMBLY_CELLS:
        raise HTTPException(
            status_code=422,
            detail=(
                f"assembling {n_rows} rows x {len(model_features)} "
                f"features = {cells} cells exceeds the "
                f"{_MAX_ASSEMBLY_CELLS}-cell assembly bound"
            ),
        )
    # Coerce only non-numeric columns so a 1,433 x 1,000 numeric frame
    # does not pay the per-column apply() cost (ML-01). Numeric columns
    # pass through unchanged; object/string columns are coerced with the
    # same NaN-on-failure policy as before.
    sub = frame[model_features]
    if not all(pd.api.types.is_numeric_dtype(sub[c]) for c in model_features):
        sub = sub.copy()
        for c in model_features:
            if not pd.api.types.is_numeric_dtype(sub[c]):
                sub[c] = pd.to_numeric(sub[c], errors="coerce")
    matrix_all = sub.to_numpy(dtype=float, na_value=np.nan)
    keep = np.isfinite(matrix_all).all(axis=1)
    kept_index = [str(idx) for idx, flag in zip(frame.index, keep) if flag]
    skipped_index = [
        str(idx) for idx, flag in zip(frame.index, keep) if not flag
    ]
    matrix = matrix_all[keep]
    if matrix.shape[0] == 0:
        raise HTTPException(
            status_code=422,
            detail=(
                "no fully-numeric rows could be assembled from the "
                f"{len(model_features)} model feature columns"
            ),
        )
    meta = {
        "model_id": model_record.model_id,
        "dataset_id": dataset_id,
        "feature_names": model_features,
        "n_features": len(model_features),
        "dataset_rows": n_rows,
        "assembled_rows": int(matrix.shape[0]),
        "skipped_rows": len(skipped_index),
        "skipped_row_index": skipped_index[:100],
        "skipped_row_index_truncated": len(skipped_index) > 100,
        "row_index": kept_index,
        "dtype": "float64",
        "target": target,
        "target_excluded": target is None or str(target) not in model_features,
        "missing_policy": (
            "rows with any non-numeric or non-finite feature value are "
            "excluded and named in skipped_row_index"
        ),
        "row_order": "original registered dataset order",
        "sampling_method": "none",
        "total_rows": n_rows,
        "rendered_rows": int(matrix.shape[0]),
        "truncated": False,
    }
    return matrix, meta


@router.post("/x-test")
def assemble_x_test(req: AssembleXTestRequest, request: Request) -> dict:
    """Assemble the model-ordered x_test metadata + preview server-side.

    The full matrix never crosses the JSON boundary here: the preview
    is bounded (``preview_rows``) and the digest/row-count/order
    provenance identifies the assembled frame; the analyze/Williams
    routes consume the same assembly via ``use_dataset_x_test=true``.
    """
    model_store = request.app.state.model_store
    model_record = model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    dataset_store = request.app.state.dataset_store
    dataset_id = req.dataset_id or model_record.dataset_id
    dataset = dataset_store.get(dataset_id) if dataset_id else None
    if dataset is None:
        raise HTTPException(
            status_code=404,
            detail=(
                "the model's training dataset is not registered in this "
                "session; re-upload it (POST /api/v1/datasets) and pass "
                "dataset_id"
            ),
        )
    matrix, meta = _assemble_x_test(
        model_record, dataset, dataset_id, req.features
    )
    meta["preview"] = (
        matrix[: req.preview_rows].tolist() if req.preview_rows else []
    )
    meta["matrix_sha256"] = hashlib.sha256(
        np.ascontiguousarray(matrix, dtype=np.float64).tobytes()
    ).hexdigest()
    return meta


@router.get("/catalog")
def applicability_domain_catalog(request: Request) -> dict:
    return {
        "entry_points": [
            {
                "route": "/knn",
                "backend": "knn_applicability_domain",
                "defaults": {"k": 5, "percentile": 95.0, "metric": "euclidean"},
            },
            {
                "route": "/analyze",
                "backend": "applicability_domain",
                "defaults": {
                    "k": 5, "percentile": 95.0, "n_models": 30,
                    "uncertainty": True, "random_state": 0,
                },
            },
            {
                "route": "/leverage-williams",
                "backend": "leverage_williams (regression models only)",
                "defaults": {"residual_limit": 3.0, "figure": False},
            },
            {
                "route": "/domain-box",
                "backend": "check_domain_box (persisted feature_ranges)",
            },
        ],
        "result_columns": [
            "name", "predicted", "prediction_sd", "knn_distance",
            "inside_ad", "low_uncertainty", "reliable",
        ],
        "williams_columns": ["name", "leverage", "std_residual", "inside"],
        "ad_space": {
            "default": "auto",
            "kinds": ["auto", "full", "subset", "pca"],
            "method_cap": 50,
            "paste_lane_cap": 50,
            "subset_selection_cap": 50,
            "request_keys": ["kind", "features", "n_components"],
            "response_keys": [
                "kind", "n_source_features", "ad_dimension",
                "feature_names", "selected_features", "n_components",
                "explained_variance", "dataset_id", "training_digest",
                "fitted_on", "method_cap", "projection", "limitations",
            ],
            "note": (
                "the model keeps its full original ordered feature matrix; "
                "the distance/leverage geometry runs in the fitted AD space "
                "(full within the cap, an ordered subset, or a PCA "
                "projection fitted on training rows only)"
            ),
        },
    }



@router.post("/knn")
def knn(req: KnnRequest, request: Request) -> dict:
    # part29 Phase H — the deferred engine import (first call pays the
    # one-time sklearn/applicability import; the use-site name is
    # knn_applicability_domain, the /analyze body's deferred set is
    # applicability_domain — each route body carries exactly the engine
    # names it uses)
    from pharmaml.ml.applicability import knn_applicability_domain

    train = _matrix(req.x_train, "x_train")
    test = _matrix(req.x_test, "x_test")
    if train.shape[1] != test.shape[1]:
        raise HTTPException(
            status_code=422,
            detail=(
                f"x_train has {train.shape[1]} features; x_test has "
                f"{test.shape[1]} (they must match)"
            ),
        )
    try:
        result = knn_applicability_domain(
            train, test, k=req.k, percentile=req.percentile, metric=req.metric
        )
    except (DataValidationError, ModelError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    frame = result.to_frame()
    return {
        "k": int(result.k),
        "percentile": float(result.percentile),
        "distance_threshold": float(result.distance_threshold),
        "train_knn_mean": float(np.mean(result.train_knn_mean)),
        "n_train": len(result.train_knn_mean),
        "n_test": len(result.test_knn_mean),
        "n_inside": int(np.count_nonzero(result.inside_ad)),
        "frame": json_safe(frame.to_dict(orient="records")),
    }


def _analyze_body(
    model_record,
    X_train,
    y_train,
    x_test: np.ndarray,
    k: int,
    percentile: float,
    n_models: int,
    uncertainty: bool,
    random_state: int,
    figure: bool,
    artifact_store=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
    ad_space=None,
    dataset_id: str | None = None,
    x_test_meta: dict | None = None,
) -> dict:
    """Job/sync body: the REAL applicability_domain analysis."""
    # part29 Phase H — the deferred engine imports (first call pays the
    # one-time sklearn/applicability import; the local names keep every
    # use-site below byte-identical)
    from pharmaml.ml.applicability import applicability_domain
    from pharmaml.viz._compat import close_figure
    from pharmaml.viz.export import export_figure
    from pharmaml.viz.ml_plots import plot_applicability_domain

    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the bootstrap stage.")

    def progress_adapter(done: int, total: int) -> None:
        # the backend fires report(done, total) once per fitted
        # ensemble member -- REAL bootstrap telemetry
        if manager is not None and job_id is not None:
            pct = min(99, int(100.0 * done / max(1, total)))
            manager.report_progress(
                job_id, pct, f"bootstrap member {done}/{total}",
                event=EventType.TRAINING_PROGRESS,
            )

    try:
        result = applicability_domain(
            model_record.model,
            X_train,
            y_train,
            x_test,
            k=k,
            percentile=percentile,
            n_models=n_models,
            random_state=random_state,
            uncertainty=uncertainty,
            progress=progress_adapter,
            ad_space=ad_space,
            dataset_id=dataset_id,
        )
    except (DataValidationError, ModelError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    payload = result.as_dict()
    frame = result.to_frame()
    artifact: dict | None = None
    if figure:
        try:
            fig = plot_applicability_domain(result)
        except (DataValidationError, DependencyError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        if artifact_store is not None:
            with tempfile.TemporaryDirectory(prefix="pharmaml-ad-") as tmp:
                target = Path(tmp) / "applicability-domain.png"
                export_figure(fig, target)
                data = target.read_bytes()
            record = artifact_store.register(
                kind="figure",
                filename="applicability-domain.png",
                content_type="image/png",
                data=data,
                meta={"model_id": model_record.model_id, "k": k},
                provenance={
                    "workflow": "ml",
                    "model_id": model_record.model_id,
                    # part27 Phase 15 (r686) — the lane rides as its own
                    # key (the approved shape, never the hand-rolled
                    # double nesting) + the run context at hand
                    "lane": "applicability-domain",
                    **({"job_id": job_id} if job_id else {}),
                },
            )
            artifact = record.view()
        close_figure(fig)
    body = {
        "analysis": {
            **json_safe(payload),
            "frame": json_safe(frame.to_dict(orient="records")),
        },
        "artifact": artifact,
    }
    if x_test_meta is not None:
        body["x_test_assembly"] = json_safe(x_test_meta)
    return body


@router.post("/analyze")
def applicability_domain_analyze(req: ADAnalyzeRequest, request: Request) -> dict:
    model_store = request.app.state.model_store
    model_record = model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    dataset_store = request.app.state.dataset_store
    dataset_id = req.dataset_id or model_record.dataset_id
    dataset = dataset_store.get(dataset_id) if dataset_id else None
    if dataset is None:
        raise HTTPException(
            status_code=404,
            detail=(
                "the model's training dataset is not registered in this "
                "session; re-upload it (POST /api/v1/datasets) and pass "
                "dataset_id"
            ),
        )
    X_train = dataset.X
    y_train = dataset.y
    # part30 Phase 4 — the model-backed parse: the width contract is
    # the MODEL's own (checked right below), not the paste lane's 50
    x_test = None
    x_test_meta: dict | None = None
    if req.use_dataset_x_test:
        x_test, x_test_meta = _assemble_x_test(
            model_record, dataset, dataset_id
        )
        if [str(c) for c in X_train.columns] != x_test_meta["feature_names"]:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the registered dataset's feature columns do not match "
                    "the model's training feature schema/order -- re-upload "
                    "the training dataset or pass the matching dataset_id"
                ),
            )
    elif req.x_test is not None:
        x_test = _matrix_wide(req.x_test, "x_test")
    if x_test is None:
        raise HTTPException(
            status_code=422,
            detail="x_test is required unless use_dataset_x_test=true",
        )
    if X_train.shape[1] != x_test.shape[1]:
        raise HTTPException(
            status_code=422,
            detail=(
                f"the model was trained on {X_train.shape[1]} features "
                f"({list(dataset.X.columns)}); x_test has "
                f"{x_test.shape[1]}"
            ),
        )
    ad_space_spec = _ad_space_spec(req.ad_space)
    # bind nothing else: the body imports CancelledJob at module level
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_analyze_body(
                model_record, X_train, y_train, x_test, req.k,
                req.percentile, req.n_models, req.uncertainty,
                req.random_state, req.figure,
                artifact_store=request.app.state.artifact_store,
                ad_space=ad_space_spec,
                dataset_id=dataset_id,
                x_test_meta=x_test_meta,
            ),
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "ad.analyze",
        "machine-learning",
        _analyze_body,
        configuration={
            "model_id": req.model_id,
            "dataset_id": dataset_id,
            "n_test": int(x_test.shape[0]),
            "use_dataset_x_test": req.use_dataset_x_test,
            "k": req.k,
            "percentile": req.percentile,
            "n_models": req.n_models,
            "uncertainty": req.uncertainty,
            "figure": req.figure,
            "ad_space": (
                req.ad_space.model_dump() if req.ad_space is not None else None
            ),
        },
        model_record=model_record,
        X_train=X_train,
        y_train=y_train,
        x_test=x_test,
        k=req.k,
        percentile=req.percentile,
        n_models=req.n_models,
        uncertainty=req.uncertainty,
        random_state=req.random_state,
        figure=req.figure,
        artifact_store=request.app.state.artifact_store,
        manager=manager,
        ad_space=ad_space_spec,
        dataset_id=dataset_id,
        x_test_meta=x_test_meta,
    )
    return {"mode": "job", "job": record.public()}


def _williams_body(
    model_record,
    X_train,
    y_train,
    x_test: np.ndarray | None,
    residual_limit: float,
    figure: bool,
    artifact_store=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
    ad_space=None,
    dataset_id: str | None = None,
    x_test_meta: dict | None = None,
) -> dict:
    """Job/sync body: the REAL leverage_williams analysis (B-4)."""
    # part29 Phase H — the deferred engine imports (first call pays the
    # one-time import; the use-sites stay byte-identical)
    from pharmaml.ml.applicability import leverage_williams
    from pharmaml.viz._compat import close_figure
    from pharmaml.viz.export import export_figure
    from pharmaml.viz.ml_plots import plot_williams

    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the leverage stage.")
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 20, "building the hat matrix",
            event=EventType.TRAINING_PROGRESS,
        )
    try:
        result = leverage_williams(
            model_record.model,
            X_train,
            y_train,
            x_test,
            residual_limit=residual_limit,
            ad_space=ad_space,
            dataset_id=dataset_id,
        )
    except (DataValidationError, ModelError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 70, "standardizing the residuals",
            event=EventType.TRAINING_PROGRESS,
        )
    payload = result.as_dict()
    frame = result.to_frame()
    test_frame = [
        {
            "leverage": float(h),
            "inside": bool(inside),
            "predicted": float(pred),
        }
        for h, inside, pred in zip(
            [] if result.test_leverage is None else result.test_leverage,
            [] if result.test_inside is None else result.test_inside,
            [] if result.test_predicted is None else result.test_predicted,
        )
    ]
    artifact: dict | None = None
    if figure:
        try:
            fig = plot_williams(result)
        except (DataValidationError, DependencyError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        if artifact_store is not None:
            with tempfile.TemporaryDirectory(prefix="pharmaml-williams-") as tmp:
                target = Path(tmp) / "williams-plot.png"
                export_figure(fig, target)
                data = target.read_bytes()
            record = artifact_store.register(
                kind="figure",
                filename="williams-plot.png",
                content_type="image/png",
                data=data,
                meta={"model_id": model_record.model_id, "residual_limit": residual_limit},
                provenance={
                    "workflow": "ml",
                    "model_id": model_record.model_id,
                    "lane": "williams-plot",
                    **({"job_id": job_id} if job_id else {}),
                },
            )
            artifact = record.view()
        close_figure(fig)
    body = {
        "analysis": {
            **json_safe(payload),
            "frame": json_safe(frame.to_dict(orient="records")),
            "test_frame": test_frame,
            "feature_names": [str(n) for n in result.feature_names],
        },
        "artifact": artifact,
    }
    if x_test_meta is not None:
        body["x_test_assembly"] = json_safe(x_test_meta)
    return body


@router.post("/leverage-williams")
def leverage_williams_route(req: WilliamsRequest, request: Request) -> dict:
    model_store = request.app.state.model_store
    model_record = model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    dataset_store = request.app.state.dataset_store
    dataset_id = req.dataset_id or model_record.dataset_id
    dataset = dataset_store.get(dataset_id) if dataset_id else None
    if dataset is None:
        raise HTTPException(
            status_code=404,
            detail=(
                "the model's training dataset is not registered in this "
                "session; re-upload it (POST /api/v1/datasets) and pass "
                "dataset_id"
            ),
        )
    if getattr(dataset, "task", "regression") != "regression":
        # the honest lane note, stated up front (the backend's own 422):
        # a classifier's labels have no residual scale to standardize
        raise HTTPException(
            status_code=422,
            detail=(
                "leverage/Williams is a regression companion — this model "
                f"was trained on a {dataset.task} target; run the kNN / "
                "bootstrap analyze lane instead"
            ),
        )
    X_train = dataset.X
    y_train = dataset.y
    # part30 Phase 4 — the model-backed parse (the width contract is
    # the MODEL's own, checked below, not the paste lane's 50)
    x_test = None
    x_test_meta: dict | None = None
    if req.use_dataset_x_test:
        x_test, x_test_meta = _assemble_x_test(
            model_record, dataset, dataset_id
        )
        if [str(c) for c in X_train.columns] != x_test_meta["feature_names"]:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the registered dataset's feature columns do not match "
                    "the model's training feature schema/order -- re-upload "
                    "the training dataset or pass the matching dataset_id"
                ),
            )
    elif req.x_test is not None:
        x_test = _matrix_wide(req.x_test, "x_test")
    if x_test is not None and X_train.shape[1] != x_test.shape[1]:
        raise HTTPException(
            status_code=422,
            detail=(
                f"the model was trained on {X_train.shape[1]} features "
                f"({list(dataset.X.columns)}); x_test has "
                f"{x_test.shape[1]}"
            ),
        )
    ad_space_spec = _ad_space_spec(req.ad_space)
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_williams_body(
                model_record, X_train, y_train, x_test, req.residual_limit,
                req.figure,
                artifact_store=request.app.state.artifact_store,
                ad_space=ad_space_spec,
                dataset_id=dataset_id,
                x_test_meta=x_test_meta,
            ),
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "ad.williams",
        "machine-learning",
        _williams_body,
        configuration={
            "model_id": req.model_id,
            "dataset_id": dataset_id,
            "n_test": int(x_test.shape[0]) if x_test is not None else 0,
            "use_dataset_x_test": req.use_dataset_x_test,
            "residual_limit": req.residual_limit,
            "figure": req.figure,
            "ad_space": (
                req.ad_space.model_dump() if req.ad_space is not None else None
            ),
        },
        model_record=model_record,
        X_train=X_train,
        y_train=y_train,
        x_test=x_test,
        residual_limit=req.residual_limit,
        figure=req.figure,
        artifact_store=request.app.state.artifact_store,
        manager=manager,
        ad_space=ad_space_spec,
        dataset_id=dataset_id,
        x_test_meta=x_test_meta,
    )
    return {"mode": "job", "job": record.public()}


@router.post("/domain-box")
def domain_box(req: DomainBoxRequest, request: Request) -> dict:
    import pandas as pd

    # part29 Phase H — the deferred engine import (first call pays it)
    from pharmaml.ml.applicability import check_domain_box

    frame = pd.DataFrame(req.rows)
    report = check_domain_box(req.metadata, frame)
    if report is None:
        return {
            "checked": False,
            "reason": "the metadata carries no feature_ranges box",
            "n_rows": len(frame),
        }
    return {
        "checked": True,
        "n_rows": int(report.n_rows),
        "n_out": int(report.n_out),
        "fraction_out": float(report.fraction_out),
        "below": {k: int(v) for k, v in report.below.items()},
        "above": {k: int(v) for k, v in report.above.items()},
        "out": [bool(v) for v in report.out_mask.tolist()],
    }

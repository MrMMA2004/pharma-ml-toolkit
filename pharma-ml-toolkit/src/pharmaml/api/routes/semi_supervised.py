"""``/api/v1/semi-supervised`` — the semi-supervised workspace's API
surface over the REAL backend (part10's queued row).

* ``POST /api/v1/semi-supervised/train`` —
  :func:`pharmaml.ml.semi_supervised.train_semi_supervised` on a
  registered dataset.  Unlabeled rows arrive the way the backend
  understands them: the target column already carries the marker
  (``-1`` by default), or the request carves a seeded fraction of
  labels out (``mask_fraction``) to simulate the unlabeled pool —
  the same data prep the Studio's workflow performs.  The fitted
  model registers in the session model store (task:
  classification) so predictions run through the single
  ``/api/v1/ml/predict`` path.
* ``POST /api/v1/semi-supervised/evaluate`` —
  :func:`pharmaml.ml.semi_supervised.evaluate_semi_supervised`: the
  held-out comparison of the semi-supervised method against its
  fully-labeled baseline, n repeats, honest metrics.
* ``POST /api/v1/semi-supervised/regression/train`` — part26 R21:
  :func:`pharmaml.ml.semi_supervised_regression.
  train_semi_supervised_regression` — the SEPARATE lane for continuous
  targets (the classification surface above refuses regression
  datasets by design).  Iterative ensemble-agreement self-training
  with per-iteration pseudo-label audit, plus the mandated
  fully-supervised baseline comparison on the same held-out split
  (MAE/RMSE/R2 for both).

Methods: ``self_training`` / ``label_propagation`` /
``label_spreading`` — the backend's own Literal, never a re-declared
enum.
"""

from __future__ import annotations

import uuid
from typing import Any, Literal

import numpy as np
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.ml.models import build_model, resolve_model_name
from pharmaml.ml.semi_supervised import (
    SemiSupervisedResult,
    _equals_marker,
    evaluate_semi_supervised,
    train_semi_supervised,
    validate_unlabeled,
)
from pharmaml.ml.semi_supervised_regression import (
    SemiSupervisedRegressionResult,
    train_semi_supervised_regression,
)

from ..jobs import CancelledJob
from ..stores import TrainedModelRecord, json_safe

router = APIRouter(
    prefix="/semi-supervised", tags=["semi-supervised"]
)

_Method = Literal["self_training", "label_propagation", "label_spreading"]


class SemiSupervisedTrainRequest(BaseModel):
    dataset_id: str
    method: _Method = "self_training"
    unlabeled_marker: Any = -1
    mask_fraction: float | None = Field(
        default=None, ge=0.05, le=0.9,
        description=(
            "carve this fraction of labels out as unlabeled (seeded); "
            "omit when the target column already carries the marker"
        ),
    )
    random_state: int = 42
    base_estimator: str | None = Field(
        default=None,
        description=(
            "registry classification model backing self-training "
            "(must expose predict_proba; default LogisticRegression)"
        ),
    )
    threshold: float = Field(default=0.75, gt=0.0, lt=1.0)
    k_best: int = Field(default=10, ge=1, le=100)
    max_iter: int = Field(default=10, ge=1, le=100)
    kernel: Literal["knn", "rbf"] = "knn"
    n_neighbors: int = Field(default=7, ge=1, le=50)
    gamma: float = Field(default=20.0, gt=0.0)
    mode: Literal["job", "sync"] = "job"


class SemiSupervisedEvaluateRequest(BaseModel):
    dataset_id: str
    method: _Method = "self_training"
    test_size: float = Field(default=0.25, gt=0.0, lt=0.9)
    n_repeats: int = Field(default=3, ge=1, le=10)
    random_state: int = 42
    mode: Literal["job", "sync"] = "sync"


def _masked_labels(y, mask_fraction: float | None, marker: Any,
                   random_state: int) -> tuple[Any, dict]:
    """Marker-native labels, or a seeded synthetic unlabeled carve-out."""
    if mask_fraction is None:
        return y, {}
    y_arr = np.asarray(y)
    rng = np.random.default_rng(random_state)
    n = round(len(y_arr) * float(mask_fraction))
    n = min(n, len(y_arr) - 2)  # keep at least two labeled rows
    if n < 1:
        raise HTTPException(
            status_code=422,
            detail="dataset too small for the requested mask_fraction",
        )
    indices = rng.choice(len(y_arr), size=n, replace=False)
    masked = y_arr.copy()
    masked[indices] = marker
    return masked, {"masked_indices": [int(i) for i in sorted(indices)]}


def _semi_view(result: SemiSupervisedResult, dataset_id: str,
               target: str, model_id: str | None) -> dict:
    """The JSON-safe result view (labels preview, honest counts)."""
    labels = np.asarray(result.labels_)
    confidence = (
        np.asarray(result.confidence)
        if result.confidence is not None else None
    )
    payload = {
        "method": result.method,
        "params": json_safe(result.params),
        "dataset_id": dataset_id,
        "target": target,
        "n_labeled": int(result.n_labeled),
        "n_unlabeled": int(result.n_unlabeled),
        "n_pseudo_labeled": int(
            np.count_nonzero(np.asarray(result.pseudo_label_mask))
        ),
        "classes": json_safe(list(result.classes_)),
        "fit_seconds": float(result.fit_seconds),
        "labels_preview": json_safe(labels[:10].tolist()),
        "n_labels": int(labels.shape[0]),
    }
    if confidence is not None:
        payload["confidence_summary"] = {
            "min": json_safe(float(confidence.min())),
            "mean": json_safe(float(confidence.mean())),
            "max": json_safe(float(confidence.max())),
        }
    if model_id is not None:
        payload["model_id"] = model_id
        payload["predict_url"] = "/api/v1/ml/predict"
    return payload


def _semi_supervised_train_body(
    dataset_id: str,
    dataset_X,
    dataset_y,
    dataset_target: str,
    method: _Method,
    masked_y,
    train_kwargs: dict,
    base_estimator,
    model_store,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL semi-supervised fit + registration."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the semi-supervised fit.")
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 10, "validating unlabeled pool")
    result = train_semi_supervised(
        dataset_X, masked_y, method, base_estimator=base_estimator,
        **train_kwargs,
    )
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 80, "registering the model")
    model_id = None
    if hasattr(result.model, "predict"):
        record = TrainedModelRecord(
            model_id=f"mdl-{uuid.uuid4().hex[:12]}",
            model=result.model,
            name=f"semi:{method}",
            task="classification",
            dataset_id=dataset_id,
            target=dataset_target,
            features=[str(c) for c in dataset_X.columns],
            n_train_rows=len(dataset_X),
            best_params={"method": method, **json_safe(result.params)},
            cv_scores=None,
            cv_mean=None,
            cv_std=None,
            fit_seconds=float(result.fit_seconds),
        )
        model_store.register(record)
        model_id = record.model_id
    return {"semi_supervised": _semi_view(
        result, dataset_id, dataset_target, model_id
    )}


@router.post("/train")
def semi_supervised_train(req: SemiSupervisedTrainRequest, request: Request) -> dict:
    store = request.app.state.dataset_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if dataset.task != "classification":
        raise HTTPException(
            status_code=422,
            detail=(
                "semi-supervised training is a classification surface; "
                f"dataset {req.dataset_id!r} is a {dataset.task} dataset"
            ),
        )
    base_estimator = None
    if req.base_estimator is not None:
        # a registry name is resolved through the REAL factory; the
        # backend itself then demands predict_proba (honest 422 if not)
        name = resolve_model_name(req.base_estimator)
        base_estimator = build_model(name, "classification")
    masked_y, mask_info = _masked_labels(
        dataset.y, req.mask_fraction, req.unlabeled_marker,
        req.random_state,
    )
    if req.mask_fraction is None:
        _, validation = validate_unlabeled(masked_y, req.unlabeled_marker)
        if validation.get("n_unlabeled", 0) == 0:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the target column carries no unlabeled marker rows; "
                    "either upload marker-encoded labels or set "
                    "mask_fraction to carve out a labeled pool"
                ),
            )
    train_kwargs = {
        "threshold": req.threshold,
        "k_best": req.k_best,
        "max_iter": req.max_iter,
        "kernel": req.kernel,
        "n_neighbors": req.n_neighbors,
        "gamma": req.gamma,
        "random_state": req.random_state,
    }
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_semi_supervised_train_body(
                req.dataset_id, dataset.X, dataset.y, dataset.target,
                req.method, masked_y, train_kwargs, base_estimator,
                request.app.state.model_store,
            ),
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "semi_supervised.train",
        "machine-learning",
        _semi_supervised_train_body,
        configuration={
            "dataset_id": req.dataset_id,
            "method": req.method,
            "mask_fraction": req.mask_fraction,
            "base_estimator": req.base_estimator,
            **mask_info,
        },
        dataset_id=req.dataset_id,
        dataset_X=dataset.X,
        dataset_y=dataset.y,
        dataset_target=dataset.target,
        method=req.method,
        masked_y=masked_y,
        train_kwargs=train_kwargs,
        base_estimator=base_estimator,
        model_store=request.app.state.model_store,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


def _evaluate_body(
    dataset_id: str,
    dataset_X,
    dataset_y,
    method: _Method,
    eval_kwargs: dict,
    n_repeats_requested: int,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL held-out evaluation."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the evaluation stage.")
    evaluation = evaluate_semi_supervised(
        dataset_X, dataset_y, method, **eval_kwargs
    )
    payload = {
        k: json_safe(getattr(evaluation, k))
        for k in (
            "heldout_accuracy", "heldout_f1_macro", "baseline_accuracy",
            "baseline_f1_macro", "train_accuracy_on_labeled", "method",
        )
    }
    payload["dataset_id"] = dataset_id
    payload["n_repeats"] = n_repeats_requested
    if payload.get("heldout_accuracy") is not None:
        payload["delta_vs_baseline"] = json_safe(
            (evaluation.heldout_accuracy or 0.0)
            - (evaluation.baseline_accuracy or 0.0)
        )
    return {"evaluation": payload}


@router.post("/evaluate")
def semi_supervised_evaluate(req: SemiSupervisedEvaluateRequest, request: Request) -> dict:
    store = request.app.state.dataset_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if dataset.task != "classification":
        raise HTTPException(
            status_code=422,
            detail=(
                "semi-supervised evaluation is a classification surface; "
                f"dataset {req.dataset_id!r} is a {dataset.task} dataset"
            ),
        )
    eval_kwargs = {
        "test_size": req.test_size,
        "n_repeats": req.n_repeats,
        "random_state": req.random_state,
    }
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_evaluate_body(
                req.dataset_id, dataset.X, dataset.y, req.method,
                eval_kwargs, req.n_repeats,
            ),
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "semi_supervised.evaluate",
        "machine-learning",
        _evaluate_body,
        configuration={
            "dataset_id": req.dataset_id,
            "method": req.method,
            **eval_kwargs,
        },
        dataset_id=req.dataset_id,
        dataset_X=dataset.X,
        dataset_y=dataset.y,
        method=req.method,
        eval_kwargs=eval_kwargs,
        n_repeats_requested=req.n_repeats,
    )
    return {"mode": "job", "job": record.public()}


# ---------------------------------------------------------------------------
# part26 R21 — the semi-supervised REGRESSION lane (a separate, explicitly
# named surface; the classification lane above refuses regression datasets)
# ---------------------------------------------------------------------------


class SemiSupervisedRegressionTrainRequest(BaseModel):
    dataset_id: str
    unlabeled_marker: Any = -1
    mask_fraction: float | None = Field(
        default=None, ge=0.05, le=0.9,
        description=(
            "carve this fraction of labels out as the unlabeled pool "
            "(seeded); omit when the target column already carries the "
            "marker"
        ),
    )
    base_estimator: str | None = Field(
        default=None,
        description=(
            "registry regression model backing self-training (must "
            "expose predict; default ridge)"
        ),
    )
    ensemble_size: int = Field(default=5, ge=2, le=11)
    accept_quantile: float = Field(default=0.5, gt=0.0, le=1.0)
    max_iter: int = Field(default=10, ge=1, le=100)
    holdout_fraction: float = Field(
        default=0.25, gt=0.0, lt=0.9,
        description=(
            "the held-out labeled split BOTH models are scored on (the "
            "mandated supervised-baseline comparison; carved BEFORE "
            "any pseudo-labeling)"
        ),
    )
    random_state: int = 42
    mode: Literal["job", "sync"] = "sync"


def _regression_view(
    result: SemiSupervisedRegressionResult,
    dataset_id: str,
    target: str,
    model_id: str | None,
    baseline: dict,
) -> dict:
    """The JSON-safe R21 view (per-iteration pseudo-label audit)."""
    return {
        "method": result.method,
        "params": json_safe(result.params),
        "dataset_id": dataset_id,
        "target": target,
        "n_labeled_start": int(result.n_labeled_start),
        "n_labeled_end": int(result.n_labeled_end),
        "n_pseudo_labeled": int(result.n_labeled_end - result.n_labeled_start),
        "stopping_reason": result.stopping_reason,
        "fit_seconds": float(result.fit_seconds),
        "iterations": [
            {
                "iteration": rec.iteration,
                "n_candidate_unlabeled": rec.n_candidate_unlabeled,
                "n_accepted": rec.n_accepted,
                "n_rejected": rec.n_rejected,
                "mean_uncertainty": json_safe(rec.mean_uncertainty),
                "accept_threshold": json_safe(rec.accept_threshold),
                "pseudo_values": json_safe(list(rec.pseudo_values)),
                "uncertainties": json_safe(list(rec.uncertainties)),
            }
            for rec in result.iterations
        ],
        "baseline_comparison": baseline,
        **({"model_id": model_id, "predict_url": "/api/v1/ml/predict"}
           if model_id is not None else {}),
    }


def _regression_metrics(y_true, y_pred) -> dict:
    from sklearn.metrics import (
        mean_absolute_error,
        mean_squared_error,
        r2_score,
    )

    return {
        "mae": json_safe(float(mean_absolute_error(y_true, y_pred))),
        "rmse": json_safe(float(np.sqrt(mean_squared_error(y_true, y_pred)))),
        "r2": json_safe(float(r2_score(y_true, y_pred))),
    }


@router.post("/regression/train")
def train_regression(req: SemiSupervisedRegressionTrainRequest,
                     request: Request) -> dict:
    """part26 R21 — ensemble-agreement self-training for a continuous
    target, with the mandated supervised-baseline comparison.

    The holdout is carved from the LABELED pool BEFORE any
    pseudo-labeling and is never seen by either training path; both
    models are scored on the same rows (MAE/RMSE/R2).
    """
    from sklearn.base import clone as sk_clone

    store = request.app.state.dataset_store
    model_store = request.app.state.model_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if dataset.task != "regression":
        raise HTTPException(
            status_code=422,
            detail=(
                "semi-supervised REGRESSION needs a regression dataset; "
                f"dataset {req.dataset_id!r} is a {dataset.task} dataset "
                "(the classification lane is /semi-supervised/train)"
            ),
        )
    name = resolve_model_name(req.base_estimator or "ridge")
    base_estimator = build_model(name, "regression")

    masked_y, _ = _masked_labels(
        dataset.y, req.mask_fraction, req.unlabeled_marker, req.random_state,
    )
    y_arr = np.asarray(masked_y, dtype=object)
    marker_mask = np.array([
        _equals_marker(v, req.unlabeled_marker) for v in y_arr
    ])
    labeled_mask = ~marker_mask
    if labeled_mask.sum() < 4:
        raise HTTPException(
            status_code=422,
            detail=(
                "the labeled pool is too small for the held-out "
                "comparison (need >= 4 labeled rows after the marker/"
                "mask split)"
            ),
        )
    if marker_mask.sum() < 1:
        raise HTTPException(
            status_code=422,
            detail=(
                "no unlabeled rows: the target column carries no marker "
                "rows -- upload marker-encoded labels or set mask_fraction"
            ),
        )

    X_all = np.asarray(dataset.X, dtype=float)
    y_numeric = np.asarray(dataset.y, dtype=float)
    X_labeled = X_all[labeled_mask]
    y_labeled = y_numeric[labeled_mask]
    X_unlabeled = X_all[marker_mask]

    # the held-out split, carved from the LABELED pool BEFORE any
    # pseudo-labeling (both models score on the same rows)
    rng = np.random.default_rng(req.random_state)
    order = rng.permutation(X_labeled.shape[0])
    n_holdout = max(2, round(order.shape[0] * req.holdout_fraction))
    holdout_idx, train_idx = order[:n_holdout], order[n_holdout:]
    X_tr, y_tr = X_labeled[train_idx], y_labeled[train_idx]
    X_ho, y_ho = X_labeled[holdout_idx], y_labeled[holdout_idx]

    try:
        result = train_semi_supervised_regression(
            X_tr, y_tr, X_unlabeled, base_estimator,
            ensemble_size=req.ensemble_size,
            accept_quantile=req.accept_quantile,
            max_iter=req.max_iter,
            random_state=req.random_state,
        )
    except Exception as exc:  # the typed DataValidationError lane
        from pharmaml.exceptions import DataValidationError as _DVE

        if isinstance(exc, _DVE):
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        raise

    baseline_model = sk_clone(base_estimator)
    baseline_model.fit(X_tr, y_tr)

    baseline = {
        "holdout_size": int(X_ho.shape[0]),
        "supervised": _regression_metrics(
            y_ho, baseline_model.predict(X_ho)
        ),
        "semi_supervised": _regression_metrics(
            y_ho, result.model.predict(X_ho)
        ),
    }

    model_id = None
    if hasattr(result.model, "predict"):
        record = TrainedModelRecord(
            model_id=f"mdl-{uuid.uuid4().hex[:12]}",
            model=result.model,
            name="semi:ensemble_self_training_regression",
            task="regression",
            dataset_id=req.dataset_id,
            target=dataset.target,
            features=[str(c) for c in dataset.X.columns],
            n_train_rows=int(result.n_labeled_end),
            best_params={
                "method": result.method, **json_safe(result.params)
            },
            cv_scores=None,
            cv_mean=None,
            cv_std=None,
            fit_seconds=float(result.fit_seconds),
        )
        model_store.register(record)
        model_id = record.model_id

    return {
        "mode": "sync",
        "semi_supervised_regression": _regression_view(
            result, req.dataset_id, dataset.target, model_id, baseline
        ),
    }

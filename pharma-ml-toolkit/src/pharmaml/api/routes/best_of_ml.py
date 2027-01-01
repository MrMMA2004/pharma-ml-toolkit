"""Best-of-ML capabilities exposed to the installable local Studio.

These routes deliberately require registered datasets or explicit transaction
baskets. They do not silently substitute synthetic demonstrations for user data.
"""

from __future__ import annotations

import hashlib
import json
import secrets
from dataclasses import asdict
from typing import Any, Literal

import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from pharmaml.exceptions import DataValidationError

from ..stores import json_safe

router = APIRouter(prefix="/ml/best-of-ml", tags=["ml", "best-of-ml"])

MAX_BENCHMARK_ROWS = 5_000
MAX_NUMERIC_FEATURES = 64
MAX_RECOMMENDER_USERS = 200
MAX_RECOMMENDER_ITEMS = 200
MAX_ADVERSARIAL_AUDIT_ROWS = 400
MAX_TRANSACTIONS = 2_000
MAX_TRANSACTION_ITEMS = 50
MAX_UNIQUE_ITEMS = 30
MAX_ANN_VECTORS = 1_500


def _dataset_with_frame(request: Request, dataset_id: str) -> tuple[Any, pd.DataFrame]:
    store = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    frame = record.frame
    if not isinstance(frame, pd.DataFrame) or frame.empty:
        raise HTTPException(status_code=422, detail="The selected dataset is empty.")
    if not frame.columns.is_unique:
        raise HTTPException(status_code=422, detail="The selected dataset has duplicate column names.")
    if len(frame) > MAX_BENCHMARK_ROWS:
        raise HTTPException(
            status_code=422,
            detail=f"Best-of-ML operations are limited to {MAX_BENCHMARK_ROWS:,} rows.",
        )
    return record, frame


def _numeric_matrix(
    frame: pd.DataFrame,
    columns: list[str],
    *,
    min_rows: int = 2,
) -> tuple[np.ndarray, int]:
    if not columns or len(columns) != len(set(columns)):
        raise ValueError("Select one or more distinct numeric feature columns.")
    if len(columns) > MAX_NUMERIC_FEATURES:
        raise ValueError(f"Select no more than {MAX_NUMERIC_FEATURES} numeric features.")
    missing = [column for column in columns if column not in frame.columns]
    if missing:
        raise ValueError(f"Unknown feature columns: {missing}")
    non_numeric = [column for column in columns if not pd.api.types.is_numeric_dtype(frame[column])]
    if non_numeric:
        raise ValueError(f"Feature columns must be numeric: {non_numeric}")
    values = frame[columns].to_numpy(dtype=float, na_value=np.nan)
    finite_rows = np.isfinite(values).all(axis=1)
    dropped = int((~finite_rows).sum())
    matrix = values[finite_rows]
    if matrix.shape[0] < min_rows:
        raise ValueError(
            f"Only {matrix.shape[0]} complete numeric rows remain; at least {min_rows} are required."
        )
    return matrix, dropped


def _as_records(frame: pd.DataFrame, limit: int = 500) -> dict[str, Any]:
    head = frame.head(limit)
    return {
        "columns": [str(column) for column in frame.columns],
        "rows": [
            [json_safe(value) for value in row]
            for row in head.itertuples(index=False, name=None)
        ],
        "n_rows": len(frame),
        "returned": len(head),
        "truncated": len(frame) > len(head),
    }


class DifferentialPrivacyRequest(BaseModel):
    dataset_id: str = Field(min_length=1)
    column: str = Field(min_length=1, max_length=256)
    budget_id: str = Field(min_length=3, max_length=128, pattern=r"^[A-Za-z0-9._:-]+$")
    epsilon_limit: float = Field(gt=0.0, le=100_000.0)
    idempotency_key: str = Field(min_length=8, max_length=128, pattern=r"^[A-Za-z0-9._:-]+$")
    epsilon: float = Field(default=1.0, gt=0.0, le=10.0)
    # Bounds are mandatory and must be public/domain-defined, not
    # calculated from the private column being released.
    lower_bound: float
    upper_bound: float
    histogram_bins: int = Field(default=8, ge=0, le=20)
    # This is an accountant preview only; it is not an executed DP-SGD model.
    accountant_epsilon: float = Field(default=4.0, gt=0.0, le=20.0)
    delta: float = Field(default=1e-5, gt=0.0, lt=1.0)
    steps: int = Field(default=1500, ge=1, le=1_000_000)


class RecommenderRequest(BaseModel):
    dataset_id: str = Field(min_length=1)
    user_column: str = Field(min_length=1, max_length=256)
    item_column: str = Field(min_length=1, max_length=256)
    rating_column: str = Field(min_length=1, max_length=256)
    method: Literal["user", "item"] = "item"
    neighbours: int = Field(default=8, ge=1, le=40)
    top_n: int = Field(default=5, ge=1, le=20)
    user_id: str | None = Field(default=None, max_length=256)


class AnnSearchRequest(BaseModel):
    dataset_id: str = Field(min_length=1)
    features: list[str] = Field(min_length=2, max_length=64)
    probes: Literal[1, 2] = 2
    k: int = Field(default=5, ge=1, le=20)
    n_queries: int = Field(default=30, ge=5, le=100)


class AdversarialAuditRequest(BaseModel):
    dataset_id: str = Field(min_length=1)
    features: list[str] = Field(min_length=1, max_length=64)
    target: str = Field(min_length=1, max_length=256)
    task: Literal["classification", "regression"]
    test_fraction: float = Field(default=0.25, gt=0.1, le=0.4)
    regression_tolerance: float = Field(default=1.0, gt=0.0)
    seed: int = Field(default=42, ge=0, le=2_147_483_647)


class TimeSeriesRequest(BaseModel):
    dataset_id: str = Field(min_length=1)
    column: str = Field(min_length=1, max_length=256)
    order_by: str | None = Field(default=None, max_length=256)
    period: int = Field(default=24, ge=2, le=168)
    max_lag: int = Field(default=30, ge=1, le=100)
    changepoint_alpha: float = Field(default=0.05, gt=0.0, lt=1.0)


class AssociationRulesRequest(BaseModel):
    transactions: list[list[str]] = Field(min_length=2, max_length=MAX_TRANSACTIONS)
    min_support: float = Field(default=0.05, gt=0.0, le=1.0)
    min_confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    max_length: int = Field(default=4, ge=2, le=4)


@router.get("/privacy/budgets/{budget_id}")
def privacy_budget_status(budget_id: str, request: Request) -> dict[str, Any]:
    """Return the persisted privacy-budget ledger without exposing noisy payloads."""
    persistence = request.app.state.persistence
    if persistence is None:
        raise HTTPException(status_code=503, detail="A persistent local database is required for differential-privacy releases.")
    status = persistence.privacy_budget_status(budget_id)
    if status is None:
        raise HTTPException(status_code=404, detail="Unknown privacy budget_id.")
    return json_safe(status)


@router.post("/privacy")
def differential_privacy(req: DifferentialPrivacyRequest, request: Request) -> dict[str, Any]:
    """Release bounded statistics under a durable, idempotent pure-DP budget.

    Budget is reserved transactionally before noise generation. Failed or
    interrupted reservations are not refunded. Identical committed retries
    return the identical stored noisy response and do not spend epsilon twice.
    """
    persistence = request.app.state.persistence
    if persistence is None:
        raise HTTPException(status_code=503, detail="Persistent SQLite storage is required; ephemeral DP releases are disabled.")
    record, frame = _dataset_with_frame(request, req.dataset_id)
    if req.column not in frame.columns:
        raise HTTPException(status_code=422, detail=f"Unknown numeric column {req.column!r}.")
    if not pd.api.types.is_numeric_dtype(frame[req.column]):
        raise HTTPException(status_code=422, detail="The selected privacy column must be numeric.")
    if not np.isfinite([req.lower_bound, req.upper_bound]).all() or req.upper_bound <= req.lower_bound:
        raise HTTPException(status_code=422, detail="Public bounds must be finite with upper > lower.")
    if not record.sha256:
        raise HTTPException(status_code=422, detail="A stable source SHA-256 is required for a privacy release.")
    values = frame[req.column].to_numpy(dtype=float, na_value=np.nan)
    values = values[np.isfinite(values)]
    if values.size < 8:
        raise HTTPException(status_code=422, detail="At least eight finite observations are required.")
    try:
        from pharmaml.ml.privacy import dp_sgd_noise_scale

        # The RDP result is a planning preview only. Compute it before
        # reserving epsilon because no model is trained by this endpoint.
        plan = dp_sgd_noise_scale(
            epsilon=req.accountant_epsilon,
            delta=req.delta,
            steps=req.steps,
        )
    except (DataValidationError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    request_descriptor = {
        "dataset_id": req.dataset_id,
        "dataset_sha256": record.sha256,
        "column": req.column,
        "epsilon": req.epsilon,
        "lower_bound": req.lower_bound,
        "upper_bound": req.upper_bound,
        "histogram_bins": req.histogram_bins,
        "accountant_epsilon_preview": req.accountant_epsilon,
        "accountant_delta_preview": req.delta,
        "accountant_steps_preview": req.steps,
    }
    request_hash = hashlib.sha256(
        json.dumps(request_descriptor, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    try:
        reservation = persistence.reserve_privacy_release(
            budget_id=req.budget_id,
            epsilon_limit=req.epsilon_limit,
            idempotency_key=req.idempotency_key,
            request_hash=request_hash,
            dataset_sha256=record.sha256,
            epsilon_cost=req.epsilon,
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if reservation.get("replayed") is True:
        return reservation["response"]

    release_id = reservation["release_id"]
    try:
        from pharmaml.ml.privacy import dp_statistics

        report = dp_statistics(
            values,
            epsilon=req.epsilon,
            bounds=(req.lower_bound, req.upper_bound),
            n_bins=req.histogram_bins,
            seed=secrets.randbits(32),
        )
        body = json_safe({
            "dataset_id": req.dataset_id,
            "dataset_sha256": record.sha256,
            "column": req.column,
            "epsilon": report.epsilon,
            "bounds": report.bounds,
            # Exact n_values, true_count/sum/mean and error terms are
            # intentionally omitted: even a finite-row count is private.
            "dp_count": report.dp_count,
            "dp_sum": report.dp_sum,
            "dp_mean": report.dp_mean,
            "histogram": [
                {"lower": item.lower, "upper": item.upper, "dp_count": item.dp_count}
                for item in report.histogram
            ],
            "notes": list(report.notes),
            "rdp_plan": {
                "epsilon": plan.epsilon,
                "delta": plan.delta,
                "steps": plan.steps,
                "sigma": plan.sigma,
                "achieved_epsilon": plan.achieved_epsilon,
                "alpha": plan.alpha,
                "executed": False,
            },
            "privacy_ledger": {
                **reservation["budget"],
                "release_id": release_id,
                "release_state": "COMMITTED",
                "composition": "sequential pure-epsilon composition across releases in this budget_id",
            },
            "privacy_notice": (
                "The local SQLite ledger persists epsilon reservations across application restarts. "
                "The budget_id must remain stable for the same protected cohort; changing it creates "
                "a separate budget. Interrupted/failed reservations remain charged. This single-user "
                "local ledger is not tamper-proof, centrally administered, or a certification of subject "
                "identity. The DP-SGD RDP section is a calculation preview only, not a trained model "
                "or an additional release. The released statistics use the bounded Laplace mechanism "
                "with count/sum/histogram composition charged within the requested epsilon."
            ),
        })
        persistence.commit_privacy_release(release_id, body)
        return body
    except (DataValidationError, ValueError, TypeError) as exc:
        persistence.fail_privacy_release(release_id, f"{type(exc).__name__}: {exc}")
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        persistence.fail_privacy_release(release_id, f"{type(exc).__name__}: {exc}")
        raise

@router.post("/recommender")
def recommender(req: RecommenderRequest, request: Request) -> dict[str, Any]:
    """Evaluate collaborative filtering on an explicit user/item/rating table."""
    _record, frame = _dataset_with_frame(request, req.dataset_id)
    columns = [req.user_column, req.item_column, req.rating_column]
    if len(set(columns)) != 3 or any(column not in frame.columns for column in columns):
        raise HTTPException(status_code=422, detail="Choose three distinct existing user/item/rating columns.")
    work = frame[columns].copy()
    work = work.dropna(subset=columns)
    if work.empty:
        raise HTTPException(status_code=422, detail="No complete user/item/rating rows remain.")
    work[req.user_column] = work[req.user_column].astype(str)
    work[req.item_column] = work[req.item_column].astype(str)
    ratings = pd.to_numeric(work[req.rating_column], errors="coerce")
    if not np.isfinite(ratings.to_numpy(dtype=float)).all():
        raise HTTPException(status_code=422, detail="Rating values must be finite numeric values.")
    work[req.rating_column] = ratings.astype(float)
    user_ids = sorted(work[req.user_column].unique().tolist())
    item_ids = sorted(work[req.item_column].unique().tolist())
    if not (5 <= len(user_ids) <= MAX_RECOMMENDER_USERS):
        raise HTTPException(
            status_code=422,
            detail=f"Recommender evaluation needs 5–{MAX_RECOMMENDER_USERS} distinct users.",
        )
    if not (5 <= len(item_ids) <= MAX_RECOMMENDER_ITEMS):
        raise HTTPException(
            status_code=422,
            detail=f"Recommender evaluation needs 5–{MAX_RECOMMENDER_ITEMS} distinct items.",
        )
    duplicate_pairs = int(work.duplicated([req.user_column, req.item_column]).sum())
    matrix_frame = work.pivot_table(
        index=req.user_column,
        columns=req.item_column,
        values=req.rating_column,
        aggfunc="mean",
    ).reindex(index=user_ids, columns=item_ids)
    matrix = matrix_frame.to_numpy(dtype=float)
    selected_user = req.user_id if req.user_id is not None else user_ids[0]
    if selected_user not in user_ids:
        raise HTTPException(status_code=422, detail=f"Unknown user_id {selected_user!r}.")
    user_index = user_ids.index(selected_user)
    if np.isnan(matrix[user_index]).all():
        raise HTTPException(status_code=422, detail="The selected user has no usable ratings.")
    try:
        from pharmaml.ml.recommend import (
            evaluate_recommender,
            recommend_itembased,
            recommend_userbased,
        )

        evaluation = evaluate_recommender(
            matrix,
            kind=req.method,
            k=req.neighbours,
            top_n=req.top_n,
            seed=42,
        )
        recommend = recommend_itembased if req.method == "item" else recommend_userbased
        recs = recommend(matrix, user=user_index, k=req.neighbours, top_n=req.top_n)
        return json_safe({
            "dataset_id": req.dataset_id,
            "source": "registered user/item/rating table",
            "method": req.method,
            "matrix_shape": list(matrix.shape),
            "observed_ratings": int(np.isfinite(matrix).sum()),
            "duplicate_user_item_rows_averaged": duplicate_pairs,
            "evaluation": {
                **asdict(evaluation),
                "lift": evaluation.lift if np.isfinite(evaluation.lift) else None,
                "verdict": (
                    "neighbourhood beat the popularity baseline"
                    if evaluation.lift > 1.0
                    else "popularity matched or beat the neighbourhood"
                ),
            },
            "recommendations": [
                {
                    "item_id": item_ids[item.item],
                    "predicted_rating": item.predicted_rating,
                    "neighbour_weight": item.neighbour_weight,
                }
                for item in recs.recommendations
            ],
        })
    except (DataValidationError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/ann-search")
def ann_search(req: AnnSearchRequest, request: Request) -> dict[str, Any]:
    """Benchmark seeded random-hyperplane LSH against exact neighbours."""
    _record, frame = _dataset_with_frame(request, req.dataset_id)
    try:
        vectors, dropped = _numeric_matrix(frame, req.features, min_rows=req.n_queries + req.k)
        if vectors.shape[0] > MAX_ANN_VECTORS:
            raise ValueError(f"ANN benchmarking is limited to {MAX_ANN_VECTORS:,} complete vectors.")
        if vectors.shape[1] > 64:
            raise ValueError("ANN benchmarking is limited to 64 dimensions.")
        from pharmaml.ml.annsearch import ann_benchmark

        reports = [
            ann_benchmark(
                vectors,
                n_planes=planes,
                probes=req.probes,
                k=req.k,
                n_queries=req.n_queries,
                seed=42,
            )
            for planes in (2, 4, 6, 8, 10)
        ]
        return json_safe({
            "dataset_id": req.dataset_id,
            "features": req.features,
            "source_rows": len(frame),
            "vectors": vectors.shape[0],
            "dimensions": vectors.shape[1],
            "dropped_incomplete_rows": dropped,
            "reports": [asdict(report) for report in reports],
            "method_note": (
                "Approximate recall and candidate ratio are benchmarked against "
                "brute force on the same numeric vectors. This is not a claim that "
                "the selected feature space is scientifically appropriate."
            ),
        })
    except (DataValidationError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/adversarial")
def adversarial_robustness(req: AdversarialAuditRequest, request: Request) -> dict[str, Any]:
    """Train on one partition and audit adversarial robustness on held-out rows."""
    _record, frame = _dataset_with_frame(request, req.dataset_id)
    columns = [*req.features, req.target]
    if not req.features or len(req.features) != len(set(req.features)) or req.target in req.features:
        raise HTTPException(status_code=422, detail="Features must be unique and exclude the target.")
    missing = [column for column in columns if column not in frame.columns]
    if missing:
        raise HTTPException(status_code=422, detail=f"Unknown feature/target columns: {missing}")
    non_numeric = [column for column in req.features if not pd.api.types.is_numeric_dtype(frame[column])]
    if non_numeric:
        raise HTTPException(status_code=422, detail=f"Adversarial features must be numeric: {non_numeric}")
    work = frame[columns].copy()
    work = work.dropna(subset=[req.target])
    x = work[req.features].to_numpy(dtype=float, na_value=np.nan)
    y_raw = work[req.target]
    finite_target = np.isfinite(pd.to_numeric(y_raw, errors="coerce").to_numpy(dtype=float)) if req.task == "regression" else y_raw.astype(str).str.strip().ne("").to_numpy()
    valid_rows = finite_target & np.isfinite(x).all(axis=1)
    x, y_raw = x[valid_rows], y_raw.loc[valid_rows]
    if x.shape[0] < 30:
        raise HTTPException(status_code=422, detail="At least 30 complete rows are required.")
    if x.shape[0] > 10_000 or x.shape[1] > 64:
        raise HTTPException(status_code=422, detail="Adversarial audit is limited to 10,000 rows and 64 features.")

    if req.task == "classification":
        labels, y = np.unique(y_raw.astype(str).to_numpy(), return_inverse=True)
        counts = np.bincount(y)
        if len(labels) < 2 or np.any(counts < 4):
            raise HTTPException(status_code=422, detail="Each of at least two classes needs four or more rows.")
        stratify = y
    else:
        y = pd.to_numeric(y_raw, errors="coerce").to_numpy(dtype=float)
        stratify = None

    try:
        x_train, x_test, y_train, y_test = train_test_split(
            x,
            y,
            test_size=req.test_fraction,
            random_state=req.seed,
            stratify=stratify,
        )
        if x_test.shape[0] > MAX_ADVERSARIAL_AUDIT_ROWS:
            sample = np.random.default_rng(req.seed).choice(
                x_test.shape[0], size=MAX_ADVERSARIAL_AUDIT_ROWS, replace=False
            )
            x_test, y_test = x_test[sample], y_test[sample]
        estimator = (
            LogisticRegression(max_iter=1000, random_state=req.seed)
            if req.task == "classification"
            else Ridge()
        )
        model = Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
            ("estimator", estimator),
        ])
        model.fit(x_train, y_train)
        from pharmaml.ml.adversarial import adversarial_audit

        scales = np.nanstd(x_train, axis=0)
        scales = np.where(scales > 1e-12, scales, 1.0)
        audit = adversarial_audit(
            model.predict,
            x_test,
            y_test,
            radii=(0.05, 0.1, 0.25, 0.5),
            task=req.task,
            tolerance=req.regression_tolerance if req.task == "regression" else 1.0,
            feature_scales=scales,
            seed=req.seed,
        )
        return json_safe({
            "dataset_id": req.dataset_id,
            "features": req.features,
            "target": req.target,
            "task": req.task,
            "train_rows": x_train.shape[0],
            "audited_test_rows": x_test.shape[0],
            "test_fraction": req.test_fraction,
            "class_labels": labels.tolist() if req.task == "classification" else None,
            "audit": {
                "task": audit.task,
                "n_samples": audit.n_samples,
                "n_features": audit.n_features,
                "clean_accuracy": audit.clean_accuracy,
                "tolerance": audit.tolerance,
                "radius_max": audit.radius_max,
                "median_margin": audit.median_margin,
                "radii_results": [asdict(item) for item in audit.radii_results],
            },
            "method_note": (
                "Model fitting uses only the training partition. Robustness is evaluated "
                "only on held-out rows using a zeroth-order sign-pattern family; the "
                "reported margin is not a certified worst-case robustness guarantee."
            ),
        })
    except (DataValidationError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/time-series")
def time_series_analysis(req: TimeSeriesRequest, request: Request) -> dict[str, Any]:
    """Run ACF/PACF, additive decomposition, CUSUM, window features and spectrum."""
    _record, frame = _dataset_with_frame(request, req.dataset_id)
    if req.column not in frame.columns or not pd.api.types.is_numeric_dtype(frame[req.column]):
        raise HTTPException(status_code=422, detail="Select an existing numeric series column.")
    work = frame.copy()
    if req.order_by:
        if req.order_by not in work.columns:
            raise HTTPException(status_code=422, detail=f"Unknown order column {req.order_by!r}.")
        if work[req.order_by].isna().any():
            raise HTTPException(status_code=422, detail="The order column cannot contain missing values.")
        order = work[req.order_by]
        if pd.api.types.is_string_dtype(order) or order.dtype == object:
            parsed = pd.to_datetime(order, errors="coerce", utc=True)
            if parsed.notna().all():
                work = work.assign(_pharmaml_time_order=parsed).sort_values(
                    "_pharmaml_time_order", kind="stable"
                ).drop(columns="_pharmaml_time_order")
            else:
                work = work.sort_values(req.order_by, kind="stable")
        else:
            work = work.sort_values(req.order_by, kind="stable")
    values = work[req.column].to_numpy(dtype=float, na_value=np.nan)
    values = values[np.isfinite(values)]
    if values.size > 5_000:
        raise HTTPException(status_code=422, detail="Time-series analysis is limited to 5,000 finite observations.")
    if values.size < 2 * req.period:
        raise HTTPException(
            status_code=422,
            detail=f"Need at least two full periods ({2 * req.period} observations); got {values.size}.",
        )
    max_lag = min(req.max_lag, values.size - 2)
    try:
        from pharmaml.ml.timeseries import (
            autocorrelation,
            detect_changepoints,
            partial_autocorrelation,
            power_spectrum,
            seasonal_decomposition,
            window_features,
        )

        acf = autocorrelation(values, max_lag=max_lag)
        pacf = partial_autocorrelation(values, max_lag=max_lag)
        decomposition = seasonal_decomposition(values, period=req.period)
        changes = detect_changepoints(values, alpha=req.changepoint_alpha)
        features = window_features(values, window=req.period)
        spectrum = power_spectrum(values)
        return json_safe({
            "dataset_id": req.dataset_id,
            "column": req.column,
            "order_by": req.order_by,
            "n_observations": int(values.size),
            "removed_non_finite": int(work[req.column].notna().sum() - values.size),
            "period": req.period,
            "acf": {"values": acf.values, "confidence_band": acf.band, "peak_lag": acf.peak_lag,
                    "significant_lags": acf.significant_lags},
            "pacf": {"values": pacf.values, "confidence_band": pacf.band},
            "decomposition": {
                "trend": decomposition.trend,
                "seasonal": decomposition.seasonal,
                "remainder": decomposition.remainder,
                "seasonal_strength": decomposition.seasonal_strength,
                "trend_strength": decomposition.trend_strength,
            },
            "changepoints": {
                "alpha": changes.alpha,
                "critical_value": changes.critical_value,
                "sigma": changes.sigma,
                "points": [asdict(point) for point in changes.points],
            },
            "window_features": _as_records(features, limit=500),
            "spectrum": {
                "method": spectrum.method,
                "frequencies": spectrum.frequencies,
                "powers": spectrum.powers,
                "peak_frequency": spectrum.peak_frequency,
                "peak_period": spectrum.peak_period,
            },
            "method_note": (
                "The series is interpreted in the selected order. No sampling frequency "
                "or equal-interval assumption is inferred from arbitrary row IDs."
            ),
        })
    except (DataValidationError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/association-rules")
def association_rules(req: AssociationRulesRequest) -> dict[str, Any]:
    """Mine bounded, user-supplied transaction baskets with Apriori."""
    if len(req.transactions) < 2:
        raise HTTPException(status_code=422, detail="At least two transaction baskets are required.")
    normalized: list[list[str]] = []
    unique: set[str] = set()
    for basket_index, basket in enumerate(req.transactions):
        if len(basket) > MAX_TRANSACTION_ITEMS:
            raise HTTPException(
                status_code=422,
                detail=f"Transaction {basket_index + 1} exceeds {MAX_TRANSACTION_ITEMS} items.",
            )
        items = []
        for raw in basket:
            item = str(raw).strip()
            if not item:
                continue
            if len(item) > 128:
                raise HTTPException(status_code=422, detail="Transaction item labels are limited to 128 characters.")
            items.append(item)
            unique.add(item)
        normalized.append(items)
    if len(unique) < 2:
        raise HTTPException(status_code=422, detail="Transactions must contain at least two distinct items.")
    if len(unique) > MAX_UNIQUE_ITEMS:
        raise HTTPException(
            status_code=422,
            detail=f"Apriori is limited to {MAX_UNIQUE_ITEMS} distinct items per run.",
        )
    try:
        from pharmaml.ml.apriori import apriori_pipeline

        result = apriori_pipeline(
            normalized,
            min_support=req.min_support,
            min_confidence=req.min_confidence,
            max_length=req.max_length,
        )
        frequent_rows = [
            {"itemset": sorted(item for item in row["itemsets"]), "support": float(row["support"])}
            for _, row in result.frequent.head(500).iterrows()
        ]
        rule_rows = [
            {
                "antecedent": sorted(item for item in row["antecedent"]),
                "consequent": sorted(item for item in row["consequent"]),
                "support": float(row["support"]),
                "confidence": float(row["confidence"]),
                "lift": float(row["lift"]),
                "leverage": float(row["leverage"]),
                "conviction": json_safe(row["conviction"]),
            }
            for _, row in result.rules.head(500).iterrows()
        ]
        return json_safe({
            "n_transactions": result.n_transactions,
            "n_items": result.n_items,
            "min_support": result.min_support,
            "min_confidence": result.min_confidence,
            "max_length": req.max_length,
            "n_frequent_itemsets": len(result.frequent),
            "n_rules": len(result.rules),
            "frequent_itemsets": frequent_rows,
            "rules": rule_rows,
            "itemsets_truncated": len(result.frequent) > len(frequent_rows),
            "rules_truncated": len(result.rules) > len(rule_rows),
            "summary": str(result),
        })
    except (DataValidationError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


__all__ = [
    "AdversarialAuditRequest",
    "AnnSearchRequest",
    "AssociationRulesRequest",
    "DifferentialPrivacyRequest",
    "RecommenderRequest",
    "TimeSeriesRequest",
    "router",
]

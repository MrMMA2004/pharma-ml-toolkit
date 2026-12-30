"""Advanced validation, uncertainty and probability recalibration APIs.

All inputs resolve through the session DatasetStore. No local paths, implicit
splits, persisted fitted models, or synthetic fallback datasets are accepted.
"""

from __future__ import annotations

import hashlib
import json
import uuid
from typing import Any, Literal

import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.exceptions import DataValidationError, JobCancelled
from pharmaml.ml.nested_classification import nested_logistic_validation
from pharmaml.ml.probability_calibration import binary_probability_calibration_report
from pharmaml.ml.uncertainty_workbench import (
    classification_uncertainty_report,
    regression_uncertainty_report,
)
from pharmaml.ml.validation_workbench import nested_ridge_validation
from pharmaml.runtime.jobs import CancelledJob

from ..stores import json_safe

router = APIRouter(prefix="/ml/advanced-validation", tags=["ml", "advanced-validation"])

MAX_VALIDATION_ROWS = 5_000
MAX_VALIDATION_FEATURES = 50
MAX_PARTITION_ROWS = 10_000


def _get_frame(request: Request, dataset_id: str, label: str, max_rows: int) -> tuple[Any, pd.DataFrame]:
    record = request.app.state.dataset_store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Unknown {label} dataset_id.")
    frame = record.frame
    if not isinstance(frame, pd.DataFrame) or frame.empty or not frame.columns.is_unique:
        raise HTTPException(status_code=422, detail=f"{label} dataset must be a nonempty table with unique columns.")
    if len(frame) > max_rows:
        raise HTTPException(
            status_code=422,
            detail=f"{label} dataset has {len(frame):,} rows; this workflow is bounded to {max_rows:,}.",
        )
    return record, frame


def _validate_feature_count(features: list[str]) -> None:
    if not features or len(features) > MAX_VALIDATION_FEATURES or len(set(features)) != len(features):
        raise HTTPException(
            status_code=422,
            detail=f"Select 1–{MAX_VALIDATION_FEATURES} distinct feature columns.",
        )


def _result_metadata(records: list[tuple[str, Any, pd.DataFrame]]) -> list[dict[str, Any]]:
    return [
        {
            "partition": label,
            "dataset_id": record.dataset_id,
            "dataset_name": record.name,
            "source_filename": record.source_filename,
            "rows": len(frame),
            "columns": frame.shape[1],
        }
        for label, record, frame in records
    ]


class NestedValidationRequest(BaseModel):
    dataset_id: str = Field(min_length=1)
    features: list[str] = Field(min_length=1, max_length=MAX_VALIDATION_FEATURES)
    target: str = Field(min_length=1, max_length=256)
    task: Literal["classification", "regression"]
    group: str | None = Field(default=None, max_length=256)
    outer_folds: int = Field(default=3, ge=2, le=5)
    inner_folds: int = Field(default=3, ge=2, le=5)
    seed: int = Field(default=42, ge=0, le=4_294_967_295)


class UncertaintyRequest(BaseModel):
    train_dataset_id: str = Field(min_length=1)
    calibration_dataset_id: str = Field(min_length=1)
    test_dataset_id: str = Field(min_length=1)
    features: list[str] = Field(min_length=1, max_length=MAX_VALIDATION_FEATURES)
    target: str = Field(min_length=1, max_length=256)
    key: str = Field(min_length=1, max_length=256)
    group: str | None = Field(default=None, max_length=256)
    task: Literal["classification", "regression"]
    alpha: float = Field(default=0.1, gt=0.0, lt=0.5)
    diagnostics: bool = False


class ProbabilityCalibrationRequest(BaseModel):
    train_dataset_id: str = Field(min_length=1)
    calibration_dataset_id: str = Field(min_length=1)
    test_dataset_id: str = Field(min_length=1)
    features: list[str] = Field(min_length=1, max_length=MAX_VALIDATION_FEATURES)
    target: str = Field(min_length=1, max_length=256)
    key: str = Field(min_length=1, max_length=256)
    positive_label: str = Field(min_length=1, max_length=256)


def _validate_nested_request(req: NestedValidationRequest, request: Request) -> tuple[Any, pd.DataFrame]:
    _validate_feature_count(req.features)
    record, frame = _get_frame(request, req.dataset_id, "nested-validation", MAX_VALIDATION_ROWS)
    if req.target not in frame.columns:
        raise HTTPException(status_code=422, detail=f"Unknown target column {req.target!r}.")
    if req.group is not None and req.group not in frame.columns:
        raise HTTPException(status_code=422, detail=f"Unknown group column {req.group!r}.")
    if req.target in req.features or req.group in req.features:
        raise HTTPException(status_code=422, detail="Features must exclude target and group columns.")
    if not record.sha256:
        raise HTTPException(status_code=422, detail="A stable source SHA-256 is required for resumable nested validation.")
    return record, frame


def _nested_request_payload(req: NestedValidationRequest) -> dict[str, Any]:
    return req.model_dump(mode="json")


def _nested_request_hash(req: NestedValidationRequest, dataset_sha256: str) -> str:
    payload = {
        "contract": "pharmaml-nested-validation/1",
        "dataset_sha256": dataset_sha256,
        "request": _nested_request_payload(req),
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _submit_nested_validation_job(
    request: Request, req: NestedValidationRequest, record: Any, frame: pd.DataFrame,
    *, run_id: str, completed_records: list[dict[str, Any]],
) -> dict[str, Any]:
    persistence = request.app.state.persistence
    if persistence is None:
        raise HTTPException(status_code=503, detail="Persistent SQLite storage is required for resumable nested validation.")
    manager = request.app.state.job_manager
    dataset_metadata = {
        "dataset_id": record.dataset_id,
        "dataset_name": record.name,
        "source_filename": record.source_filename,
        "rows": len(frame),
        "sha256": record.sha256,
    }
    matrix_bytes = int(frame.memory_usage(index=True, deep=True).sum())

    def execute(*, cancel_event, job_id: str) -> dict[str, Any]:
        persistence.attach_nested_validation_job(run_id, job_id)
        persistence.update_nested_validation_state(run_id, "RUNNING", job_id=job_id)
        try:
            def checkpoint_fold(fold_record: dict[str, Any], completed: int, total: int) -> None:
                persistence.save_nested_validation_fold(run_id, fold_record, completed, total)

            def continue_if_not_cancelled(_completed: int, _total: int) -> bool:
                return not cancel_event.is_set()

            engine = nested_ridge_validation if req.task == "regression" else nested_logistic_validation
            report = engine(
                frame,
                features=list(req.features),
                target=req.target,
                group=req.group,
                outer_folds=req.outer_folds,
                inner_folds=req.inner_folds,
                seed=req.seed,
                on_fold=continue_if_not_cancelled,
                completed_records=completed_records,
                on_fold_result=checkpoint_fold,
            )
            result = json_safe({
                **report,
                "dataset": dataset_metadata,
                "execution": {
                    "mode": "managed_job",
                    "job_id": job_id,
                    "run_id": run_id,
                    "cancel_boundary": "outer_fold",
                    "resumable": True,
                    "completed_folds": req.outer_folds,
                    "total_folds": req.outer_folds,
                    "notice": "Completed outer folds are checkpointed in the local SQLite database. A cancelled or interrupted run can resume only while the dataset SHA-256 and complete request contract remain unchanged.",
                },
            })
            persistence.complete_nested_validation_run(run_id, result)
            return result
        except JobCancelled as exc:
            persistence.update_nested_validation_state(run_id, "CANCELLED", job_id=job_id, error=str(exc))
            raise CancelledJob(str(exc)) from exc
        except Exception as exc:
            persistence.update_nested_validation_state(run_id, "FAILED", job_id=job_id, error=f"{type(exc).__name__}: {exc}")
            raise

    try:
        job = manager.submit(
            "ml.cross-validation",
            "ml",
            execute,
            configuration={"run_id": run_id, **_nested_request_payload(req)},
            expensive=True,
            requested_workers=1,
            matrix_bytes=matrix_bytes,
        )
        persistence.attach_nested_validation_job(run_id, job.job_id)
        return {
            "run_id": run_id,
            "job_id": job.job_id,
            "state": job.state.value,
            "completed_folds": len(completed_records),
            "total_folds": req.outer_folds,
            "request_hash": _nested_request_hash(req, record.sha256),
        }
    except Exception as exc:
        persistence.update_nested_validation_state(run_id, "FAILED", error=f"{type(exc).__name__}: {exc}")
        raise HTTPException(status_code=503, detail=f"Could not submit nested-validation job: {exc}") from exc



@router.post("/nested")
def nested_validation(req: NestedValidationRequest, request: Request) -> dict[str, Any]:
    """Estimate the nested model-selection procedure over one registered dataset."""
    record, frame = _validate_nested_request(req, request)
    try:
        if req.task == "regression":
            report = nested_ridge_validation(
                frame,
                features=list(req.features),
                target=req.target,
                group=req.group,
                outer_folds=req.outer_folds,
                inner_folds=req.inner_folds,
                seed=req.seed,
            )
        else:
            report = nested_logistic_validation(
                frame,
                features=list(req.features),
                target=req.target,
                group=req.group,
                outer_folds=req.outer_folds,
                inner_folds=req.inner_folds,
                seed=req.seed,
            )
        return json_safe({
            **report,
            "dataset": {
                "dataset_id": record.dataset_id,
                "dataset_name": record.name,
                "source_filename": record.source_filename,
                "rows": len(frame),
            },
            "execution": {
                "mode": "synchronous",
                "cancel_boundary": None,
                "resumable": False,
                "notice": (
                    "The synchronous endpoint does not expose fold-boundary cancellation or partial results. "
                    "Use bounded row/feature/fold counts; no partial report is persisted."
                ),
            },
        })
    except (DataValidationError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/nested/jobs")
def start_nested_validation(req: NestedValidationRequest, request: Request) -> dict[str, Any]:
    """Start a cancellable nested-validation job with durable fold checkpoints."""
    persistence = request.app.state.persistence
    if persistence is None:
        raise HTTPException(status_code=503, detail="Persistent SQLite storage is required for resumable nested validation.")
    record, frame = _validate_nested_request(req, request)
    run_id = f"ncv-{uuid.uuid4().hex}"
    persistence.create_nested_validation_run(
        run_id=run_id,
        request_hash=_nested_request_hash(req, record.sha256),
        dataset_id=record.dataset_id,
        dataset_sha256=record.sha256,
        request=_nested_request_payload(req),
        total_folds=req.outer_folds,
    )
    return _submit_nested_validation_job(
        request, req, record, frame, run_id=run_id, completed_records=[]
    )


@router.get("/nested/runs")
def list_nested_validation_runs(request: Request) -> dict[str, Any]:
    """List recent persisted nested-CV runs so interrupted work can be resumed after restart."""
    persistence = request.app.state.persistence
    if persistence is None:
        raise HTTPException(status_code=503, detail="Persistent SQLite storage is unavailable.")
    return {"runs": persistence.list_nested_validation_runs(50)}


@router.get("/nested/runs/{run_id}")
def nested_validation_status(run_id: str, request: Request) -> dict[str, Any]:
    """Read durable fold progress, run status and the final result when ready."""
    persistence = request.app.state.persistence
    if persistence is None:
        raise HTTPException(status_code=503, detail="Persistent SQLite storage is unavailable.")
    snapshot = persistence.load_nested_validation_run(run_id)
    if snapshot is None:
        raise HTTPException(status_code=404, detail="Unknown nested-validation run_id.")
    job = request.app.state.job_manager.get(snapshot.get("job_id") or "")
    if job is not None and job.state.value in {"FAILED", "CANCELLED"} and snapshot["state"] in {"QUEUED", "RUNNING", "CANCELLATION_REQUESTED"}:
        state = "CANCELLED" if job.state.value == "CANCELLED" else "FAILED"
        persistence.update_nested_validation_state(run_id, state, job_id=job.job_id, error=job.error)
        snapshot = persistence.load_nested_validation_run(run_id)
    return {
        **snapshot,
        "progress": {
            "completed": snapshot["completed_folds"],
            "total": snapshot["total_folds"],
            "percent": int(100 * snapshot["completed_folds"] / max(1, snapshot["total_folds"])),
        },
        "job": job.public() if job is not None else None,
    }


@router.post("/nested/runs/{run_id}/cancel")
def cancel_nested_validation(run_id: str, request: Request) -> dict[str, Any]:
    """Request cancellation; the worker stops only at a completed outer-fold boundary."""
    persistence = request.app.state.persistence
    if persistence is None:
        raise HTTPException(status_code=503, detail="Persistent SQLite storage is unavailable.")
    snapshot = persistence.load_nested_validation_run(run_id)
    if snapshot is None:
        raise HTTPException(status_code=404, detail="Unknown nested-validation run_id.")
    if snapshot["state"] not in {"QUEUED", "RUNNING", "CANCELLATION_REQUESTED"}:
        raise HTTPException(status_code=409, detail=f"Nested-validation run is {snapshot['state']} and cannot be cancelled.")
    job_id = snapshot.get("job_id")
    job = request.app.state.job_manager.cancel(job_id) if job_id else None
    if job is None:
        raise HTTPException(status_code=409, detail="The managed job is not active in this backend session; wait for restart recovery or inspect its persisted state.")
    state = job.state.value
    if state == "CANCELLED":
        persistence.update_nested_validation_state(run_id, "CANCELLED", job_id=job.job_id, error=job.error)
    elif state == "CANCELLATION_REQUESTED":
        persistence.update_nested_validation_state(run_id, "CANCELLATION_REQUESTED", job_id=job.job_id)
    return nested_validation_status(run_id, request)


@router.post("/nested/runs/{run_id}/resume")
def resume_nested_validation(run_id: str, request: Request) -> dict[str, Any]:
    """Resume after cancellation/failure/restart without repeating saved outer folds."""
    persistence = request.app.state.persistence
    if persistence is None:
        raise HTTPException(status_code=503, detail="Persistent SQLite storage is required for resumable nested validation.")
    snapshot = persistence.load_nested_validation_run(run_id)
    if snapshot is None:
        raise HTTPException(status_code=404, detail="Unknown nested-validation run_id.")
    try:
        req = NestedValidationRequest.model_validate(snapshot["request"])
        record, frame = _validate_nested_request(req, request)
        request_hash = _nested_request_hash(req, record.sha256)
        resumed = persistence.claim_nested_validation_resume(
            run_id, request_hash=request_hash, dataset_sha256=record.sha256
        )
    except HTTPException:
        raise
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return _submit_nested_validation_job(
        request, req, record, frame, run_id=run_id,
        completed_records=list(resumed["folds"]),
    )


def _load_three_partitions(
    request: Request,
    train_id: str,
    calibration_id: str,
    test_id: str,
) -> tuple[list[tuple[str, Any, pd.DataFrame]], list[pd.DataFrame]]:
    ids = [train_id, calibration_id, test_id]
    if len(set(ids)) != 3:
        raise HTTPException(
            status_code=422,
            detail="Train, calibration and test must be three distinct registered dataset IDs.",
        )
    labels = ["train", "calibration", "test"]
    loaded = [
        (label, *_get_frame(request, dataset_id, label, MAX_PARTITION_ROWS))
        for label, dataset_id in zip(labels, ids, strict=True)
    ]
    return loaded, [frame for _, _, frame in loaded]


@router.post("/uncertainty")
def uncertainty_analysis(req: UncertaintyRequest, request: Request) -> dict[str, Any]:
    """Run split-conformal uncertainty on three explicitly registered partitions."""
    _validate_feature_count(req.features)
    loaded, frames = _load_three_partitions(
        request, req.train_dataset_id, req.calibration_dataset_id, req.test_dataset_id
    )
    try:
        if req.task == "regression":
            report = regression_uncertainty_report(
                *frames,
                features=list(req.features),
                target=req.target,
                key=req.key,
                group=req.group,
                alpha=req.alpha,
                diagnostics=req.diagnostics,
            )
        else:
            report = classification_uncertainty_report(
                *frames,
                features=list(req.features),
                target=req.target,
                key=req.key,
                group=req.group,
                alpha=req.alpha,
                diagnostics=req.diagnostics,
            )
        return json_safe({
            **report,
            "partitions": _result_metadata(loaded),
            "execution": {
                "mode": "synchronous",
                "model_persisted": False,
                "limitation": (
                    "Exact key disjointness rejects observed overlap but does not prove independence, "
                    "exchangeability or absence of related-compound leakage."
                ),
            },
        })
    except (DataValidationError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/probability-calibration")
def probability_calibration(req: ProbabilityCalibrationRequest, request: Request) -> dict[str, Any]:
    """Run binary sigmoid probability recalibration on three disjoint partitions."""
    _validate_feature_count(req.features)
    loaded, frames = _load_three_partitions(
        request, req.train_dataset_id, req.calibration_dataset_id, req.test_dataset_id
    )
    try:
        report = binary_probability_calibration_report(
            *frames,
            features=list(req.features),
            target=req.target,
            key=req.key,
            positive_label=req.positive_label,
        )
        return json_safe({
            **report,
            "partitions": _result_metadata(loaded),
            "execution": {
                "mode": "synchronous",
                "model_persisted": False,
                "limitation": (
                    "This is probability recalibration, not conformal calibration. "
                    "A later conformal step needs another independent calibration partition."
                ),
            },
        })
    except (DataValidationError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


__all__ = [
    "NestedValidationRequest",
    "ProbabilityCalibrationRequest",
    "UncertaintyRequest",
    "router",
]

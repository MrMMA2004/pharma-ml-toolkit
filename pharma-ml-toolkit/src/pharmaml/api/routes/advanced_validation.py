"""Advanced validation, uncertainty and probability recalibration APIs.

All inputs resolve through the session DatasetStore. No local paths, implicit
splits, persisted fitted models, or synthetic fallback datasets are accepted.
"""

from __future__ import annotations

from typing import Any, Literal

import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.nested_classification import nested_logistic_validation
from pharmaml.ml.probability_calibration import binary_probability_calibration_report
from pharmaml.ml.uncertainty_workbench import (
    classification_uncertainty_report,
    regression_uncertainty_report,
)
from pharmaml.ml.validation_workbench import nested_ridge_validation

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
            "rows": int(len(frame)),
            "columns": int(frame.shape[1]),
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


@router.post("/nested")
def nested_validation(req: NestedValidationRequest, request: Request) -> dict[str, Any]:
    """Estimate the nested model-selection procedure over one registered dataset."""
    _validate_feature_count(req.features)
    record, frame = _get_frame(
        request, req.dataset_id, "nested-validation", MAX_VALIDATION_ROWS
    )
    if req.target not in frame.columns:
        raise HTTPException(status_code=422, detail=f"Unknown target column {req.target!r}.")
    if req.group is not None and req.group not in frame.columns:
        raise HTTPException(status_code=422, detail=f"Unknown group column {req.group!r}.")
    if req.target in req.features or req.group in req.features:
        raise HTTPException(status_code=422, detail="Features must exclude target and group columns.")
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
                "rows": int(len(frame)),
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
    "router",
    "NestedValidationRequest",
    "UncertaintyRequest",
    "ProbabilityCalibrationRequest",
]

"""``/api/v1/cleaning`` — the auditable cleaning pipeline's API surface
(part25 Phase 14).

* ``GET /api/v1/cleaning`` — the catalog: the nine operation kinds,
  their parameter rules, the learning flags and the fit-frame /
  dry-run / undo contracts.
* ``POST /api/v1/cleaning/preview`` — the dry run: the FULL report
  (changed/dropped rows, per-row reasons, learned parameters) over a
  caller-supplied table, with the derived frame withheld.
* ``POST /api/v1/cleaning/apply`` — the real run: the derived table
  plus the audit.  ``fit_columns`` names the TRAINING-fold table the
  learning operations fit on (the leakage discipline as an API
  parameter); ``register`` + ``name`` file the derived dataset in the
  process registry.
* ``POST /api/v1/cleaning/undo`` — the deterministic replay of the
  chain minus its tail (the raw source is the caller's preserved
  input, so undo is a replay, never a destructive inverse).
* ``GET /api/v1/cleaning/derived`` — the derived-dataset registry
  (what was registered, from which source, through which operations).

All routes are sync-only light compute (bounded inline tables), the
``/distributions`` precedent.  Validation errors map to 422 with the
backend's own message.
"""

from __future__ import annotations

from typing import Any

import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.data_cleaning import (
    DERIVED_REGISTRY,
    apply_cleaning,
    cleaning_op_catalog,
    register_derived_dataset,
    undo_cleaning,
)

from ..stores import json_safe

router = APIRouter(prefix="/cleaning", tags=["cleaning"])

_MAX_ROWS = 200
_MAX_COLUMNS = 50
_MAX_OPS = 12


class CleaningOpPayload(BaseModel):
    """One operation in the chain (the ``op_from_dict`` wire form)."""

    kind: str
    params: dict[str, Any] = Field(default_factory=dict)


class CleaningPreviewRequest(BaseModel):
    # unique OpenAPI component names (the anti-collision rule)
    columns: dict[str, list[str | float | int | None]] = Field(
        min_length=1, max_length=_MAX_COLUMNS,
    )
    ops: list[CleaningOpPayload] = Field(min_length=1, max_length=_MAX_OPS)


class CleaningApplyRequest(CleaningPreviewRequest):
    source_name: str = "source"
    fit_columns: dict[str, list[str | float | int | None]] | None = Field(
        default=None, max_length=_MAX_COLUMNS,
    )
    register_derived: bool = False
    register_name: str | None = None
    register_replace: bool = False


class CleaningUndoRequest(BaseModel):
    columns: dict[str, list[str | float | int | None]] = Field(
        min_length=1, max_length=_MAX_COLUMNS,
    )
    ops: list[CleaningOpPayload] = Field(min_length=1, max_length=_MAX_OPS)
    steps: int = Field(ge=1, le=_MAX_OPS)
    source_name: str = "source"


def _cleaning_frame(columns: dict[str, list[Any]], *, caller: str) -> pd.DataFrame:
    lengths = {len(v) for v in columns.values()}
    if len(lengths) != 1:
        raise DataValidationError(
            f"{caller}: all columns must have equal length, got {sorted(lengths)}"
        )
    n_rows = lengths.pop()
    if n_rows < 1:
        raise DataValidationError(f"{caller}: the table is empty")
    if n_rows > _MAX_ROWS:
        raise DataValidationError(
            f"{caller}: {n_rows} rows exceeds the inline bound "
            f"({_MAX_ROWS} rows for the light-compute lane)"
        )
    return pd.DataFrame(columns)


def _ops(ops: list[CleaningOpPayload]) -> list[dict[str, Any]]:
    return [
        {"kind": op.kind, "params": op.params} for op in ops
    ]


def _cleaning_frame_or_422(
    columns: dict[str, list[Any]], *, caller: str,
) -> pd.DataFrame:
    """Build the inline table; a DataFrame is NOT json_safe (the
    frames stay raw, only the final payload is serialized)."""
    try:
        return _cleaning_frame(columns, caller=caller)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _cleaning_run(fn, *args, **kwargs) -> dict[str, Any]:
    try:
        return json_safe(fn(*args, **kwargs))
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _result_payload(result: Any, *, include_frame: bool) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "dry_run": result.dry_run,
        "source_name": result.source_name,
        "fingerprint": result.fingerprint,
        "fit_scope": result.fit_scope,
        "n_changed": result.n_changed,
        "n_dropped": result.n_dropped,
        "reports": [report.summary() for report in result.reports],
        "provenance": result.provenance(),
    }
    if include_frame and result.frame is not None:
        payload["columns"] = {
            str(col): result.frame[col].tolist()
            for col in result.frame.columns
        }
        payload["n_rows"] = int(result.frame.shape[0])
    return payload


@router.get("")
def cleaning_catalog() -> dict:
    """The nine operation kinds with their rules and contracts."""
    return json_safe(cleaning_op_catalog())


@router.post("/preview")
def preview(req: CleaningPreviewRequest) -> dict:
    """The dry run: the full audit, the derived frame withheld."""
    frame = _cleaning_frame_or_422(req.columns, caller="preview")
    try:
        result = apply_cleaning(
            frame, _ops(req.ops), dry_run=True, source_name="preview",
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _result_payload(result, include_frame=False)


@router.post("/apply")
def apply(req: CleaningApplyRequest) -> dict:
    """The real run: the derived table + the audit + registration."""
    frame = _cleaning_frame_or_422(req.columns, caller="apply")
    fit_frame = (
        _cleaning_frame_or_422(req.fit_columns, caller="apply.fit_columns")
        if req.fit_columns is not None else None
    )
    try:
        result = apply_cleaning(
            frame, _ops(req.ops), dry_run=False, source_name=req.source_name,
            fit_frame=fit_frame,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    payload = _result_payload(result, include_frame=True)
    if req.register_derived:
        if not req.register_name:
            raise HTTPException(
                status_code=422,
                detail="register_derived=True requires register_name",
            )
        try:
            record = register_derived_dataset(
                req.register_name, result, replace=req.register_replace,
            )
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        payload["registration"] = record.summary()
    return payload


@router.post("/undo")
def undo(req: CleaningUndoRequest) -> dict:
    """The deterministic replay of the chain minus its last N ops."""
    frame = _cleaning_frame_or_422(req.columns, caller="undo")
    try:
        result = undo_cleaning(
            frame, _ops(req.ops), steps=req.steps, source_name=req.source_name,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _result_payload(result, include_frame=True)


@router.get("/derived")
def derived() -> dict:
    """The derived-dataset registry (the audit of registered tables)."""
    records = [record.summary() for record in DERIVED_REGISTRY.list()]
    return json_safe({"derived": records, "count": len(records)})

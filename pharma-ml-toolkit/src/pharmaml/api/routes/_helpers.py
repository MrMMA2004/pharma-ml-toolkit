"""Shared route helpers (the r466 duplicate-name fix).

The 24-group duplicate route-helper probe (tools/architecture_metrics.py)
split into two classes: identical bodies (hoisted here — `_matrix`,
`_uuid12`) and family-specific bodies that only shared a name (renamed
per-family at their call sites).  This module owns the hoisted pair."""

from __future__ import annotations

import uuid

import numpy as np
from fastapi import HTTPException

#: Feature-column limit shared by the matrix-validation users (the value
#: both original route modules pinned locally — 50).
_MAX_FEATURES = 50


def _matrix(rows: list[list[float]], what: str) -> np.ndarray:
    try:
        matrix = np.asarray(rows, dtype=float)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=422, detail=f"{what} must be numeric rows: {exc}"
        ) from exc
    if matrix.ndim != 2:
        raise HTTPException(
            status_code=422, detail=f"{what} must be a 2-D rows x features array"
        )
    if matrix.shape[1] > _MAX_FEATURES:
        raise HTTPException(
            status_code=422,
            detail=f"{what} has {matrix.shape[1]} features; the limit is {_MAX_FEATURES}",
        )
    return matrix


def _matrix_wide(rows: list[list[float]], what: str) -> np.ndarray:
    """The model-backed parse (part30 Phase 4): numeric 2-D validation
    with NO feature cap — the width contract is the MODEL's own
    (checked against the trained feature count at the call site), not
    the paste lane's blanket 50. The raw-matrix paste lane keeps
    :func:`_matrix` and its explicit method-level cap."""
    try:
        matrix = np.asarray(rows, dtype=float)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=422, detail=f"{what} must be numeric rows: {exc}"
        ) from exc
    if matrix.ndim != 2:
        raise HTTPException(
            status_code=422, detail=f"{what} must be a 2-D rows x features array"
        )
    return matrix


def _uuid12() -> str:
    return uuid.uuid4().hex[:12]

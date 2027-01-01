"""``/api/v1/sampling`` — the survey designs' API surface (part25
Phase 14).

* ``GET /api/v1/sampling`` — the nine designs (five probability, four
  non-probability) with their parameter rules, the inclusion-probability
  formula per design, the splits-separation note and the honesty rule.
* ``POST /api/v1/sampling/draw`` — one seeded draw over a
  caller-supplied table: the sample rows, the inclusion probabilities,
  the design weights, and the statement (a non-probability draw says
  it is not representative; no probabilities are fabricated).

Sync-only light compute over bounded inline tables, the
``/distributions`` precedent.  Validation errors map to 422 with the
backend's own message.
"""

from __future__ import annotations

from typing import Any

import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.sampling import draw_sample, list_sampling_designs

from ..stores import json_safe

router = APIRouter(prefix="/sampling", tags=["sampling"])

_MAX_ROWS = 500
_MAX_COLUMNS = 50


class SamplingDrawRequest(BaseModel):
    # unique OpenAPI component names (the anti-collision rule)
    design: str
    columns: dict[str, list[str | float | int | None]] = Field(
        min_length=1, max_length=_MAX_COLUMNS,
    )
    n: int | None = Field(default=None, ge=1, le=_MAX_ROWS)
    seed: int | None = Field(default=None, ge=0)
    stratum: str | None = None
    cluster: str | None = None
    n_clusters: int | None = Field(default=None, ge=1)
    per_cluster: int | None = Field(default=None, ge=1)
    quotas: dict[str, int] | None = None
    positions: list[int] | None = Field(default=None, min_length=1)
    seeds: list[int] | None = Field(default=None, min_length=1)
    links: dict[int, list[int]] | None = None
    waves: int = Field(default=1, ge=0, le=10)


def _sampling_frame(columns: dict[str, list[Any]]) -> pd.DataFrame:
    lengths = {len(v) for v in columns.values()}
    if len(lengths) != 1:
        raise DataValidationError(
            f"sampling: all columns must have equal length, got {sorted(lengths)}"
        )
    if lengths.pop() > _MAX_ROWS:
        raise DataValidationError(
            f"sampling: the table exceeds the inline bound ({_MAX_ROWS} rows)"
        )
    return pd.DataFrame(columns)


def _sampling_run(fn, *args, **kwargs) -> Any:
    try:
        return json_safe(fn(*args, **kwargs))
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _sampling_frame_or_422(columns: dict[str, list[Any]]) -> pd.DataFrame:
    """Build the inline table; a DataFrame is NOT json_safe (the
    frame stays raw, only the final payload is serialized)."""
    try:
        return _sampling_frame(columns)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("")
def sampling_catalog() -> dict:
    """The nine designs with their rules (the honesty rule included)."""
    return json_safe(list_sampling_designs())


@router.post("/draw")
def draw(req: SamplingDrawRequest) -> dict:
    """One seeded draw: the sample + probabilities + the statement."""
    frame = _sampling_frame_or_422(req.columns)
    try:
        result = draw_sample(
            frame, req.design,
            n=req.n, seed=req.seed, stratum=req.stratum, cluster=req.cluster,
            n_clusters=req.n_clusters, per_cluster=req.per_cluster,
            quotas=req.quotas, positions=req.positions, seeds=req.seeds,
            links=req.links, waves=req.waves,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    payload = result.summary()
    payload["columns"] = {
        str(col): result.sample[col].tolist()
        for col in result.sample.columns
    }
    return json_safe(payload)

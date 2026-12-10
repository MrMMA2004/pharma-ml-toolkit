"""``/api/v1/distributions`` — the statistical-distributions API surface
over the REAL scipy-backed backend (part25 Phase 13, items 76–79).

* ``GET /api/v1/distributions`` — the catalog: the nine families with
  their parameters' validation rules, their support, and their
  units/scale statements (item 78's clause rides every response).
* ``POST /api/v1/distributions/evaluate`` — the PDF (continuous) or
  PMF (discrete) plus the CDF at caller points: the ``measure`` field
  names which one came back, so a density is never read as a
  probability.
* ``POST /api/v1/distributions/quantiles`` — the PPF (inverse CDF).
* ``POST /api/v1/distributions/sample`` — seeded random variates (the
  ``size``/``seed`` pair reproduces byte-identical draws) with the
  light diagnostics (sample vs population moments) attached.
* ``POST /api/v1/distributions/summary`` — the family's moments with
  honest ``null`` where none exist (a t with ``df <= 1`` has no mean).
* ``POST /api/v1/distributions/diagnostics`` — a drawn sample against
  its population: the moment comparison plus the goodness-of-fit
  verdict (Kolmogorov–Smirnov for continuous families, the pooled
  chi-square for discrete ones — an insufficient sample says so,
  never a fabricated p-value).

All routes are sync-only: one frozen distribution + vector math, the
``/model-evaluation`` precedent for light compute.  Validation errors
map to 422 with the backend's own message (the parameter named); the
size/point bounds keep the payload honest.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.distributions import (
    cdf_values,
    density_or_mass,
    distribution_summary,
    list_distributions,
    quantiles,
    sample_diagnostics,
    sample_values,
)

from ..stores import json_safe

router = APIRouter(prefix="/distributions", tags=["distributions"])

_MAX_POINTS = 5000
_MAX_SAMPLE = 100_000
_MAX_DIAGNOSTIC_VALUES = 100_000


class DistributionEvaluateRequest(BaseModel):
    # unique OpenAPI component names (the anti-collision rule: the
    # exported contract's schema names are global)
    kind: str
    params: dict[str, float] = Field(default_factory=dict)
    points: list[float] = Field(min_length=1, max_length=_MAX_POINTS)


class DistributionQuantilesRequest(BaseModel):
    kind: str
    params: dict[str, float] = Field(default_factory=dict)
    probabilities: list[float] = Field(
        min_length=1, max_length=_MAX_POINTS,
    )


class DistributionSampleRequest(BaseModel):
    kind: str
    params: dict[str, float] = Field(default_factory=dict)
    size: int = Field(ge=1, le=_MAX_SAMPLE)
    seed: int = Field(default=0, ge=0)


class DistributionSummaryRequest(BaseModel):
    kind: str
    params: dict[str, float] = Field(default_factory=dict)


class DistributionDiagnosticsRequest(BaseModel):
    kind: str
    params: dict[str, float] = Field(default_factory=dict)
    values: list[float] = Field(min_length=2, max_length=_MAX_DIAGNOSTIC_VALUES)


def _distributions_run(fn, *args, **kwargs) -> dict[str, Any]:
    """Run a backend call, mapping the typed validation error to 422."""
    try:
        return json_safe(fn(*args, **kwargs))
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("")
def distributions_catalog() -> dict:
    """The nine families with their parameters, support and units."""
    return json_safe(list_distributions())


@router.post("/evaluate")
def distributions_evaluate(req: DistributionEvaluateRequest) -> dict:
    """The density/mass + CDF at caller points (the measure named)."""
    result = _distributions_run(density_or_mass, req.kind, req.points, **req.params)
    cdf = _distributions_run(cdf_values, req.kind, req.points, **req.params)
    result["cdf_values"] = cdf["values"]
    return result


@router.post("/quantiles")
def quantiles_endpoint(req: DistributionQuantilesRequest) -> dict:
    """The PPF (inverse CDF) at caller probabilities."""
    return _distributions_run(quantiles, req.kind, req.probabilities, **req.params)


@router.post("/sample")
def distributions_sample(req: DistributionSampleRequest) -> dict:
    """Seeded random variates + the light moment comparison."""
    draw = _distributions_run(
        sample_values, req.kind, req.size, seed=req.seed, **req.params
    )
    summary = _distributions_run(distribution_summary, req.kind, **req.params)
    draw["population_mean"] = summary["mean"]
    draw["population_std"] = summary["std"]
    return draw


@router.post("/summary")
def summary(req: DistributionSummaryRequest) -> dict:
    """The family's moments (honest null where none exist)."""
    return _distributions_run(distribution_summary, req.kind, **req.params)


@router.post("/diagnostics")
def distributions_diagnostics(req: DistributionDiagnosticsRequest) -> dict:
    """A sample against its population: moments + the GOF verdict."""
    return _distributions_run(sample_diagnostics, req.kind, req.values, **req.params)

"""``/api/v1/mpo`` — molecule-level multi-parameter optimisation.

* ``GET /api/v1/mpo/registry`` — the vocabulary of
  :mod:`pharmaml.ml.mpo`: the four goal families, the physchem
  properties computable from SMILES, the request bounds, the honest
  provenance block, and the score endpoint.
* ``POST /api/v1/mpo/score`` — :func:`pharmaml.ml.mpo.score_mpo` over
  a SMILES batch and the request's property constraints.  Invalid
  rows are counted and listed verbatim, never dropped silently.

Sync-only light compute: the molecule-level MPO ranks compounds
against several property goals at once (and the request's own
``constraints`` decide which properties matter).  Every computed
property is a model estimate, never an experimental fact.
"""

from __future__ import annotations

from typing import Any, Literal

import pandas as pd
from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from pharmaml.ml.mpo import (
    MPO_GOALS,
    MPO_SCHEMA,
    PHYSCHEM_PROPERTIES,
    PropertyConstraint,
    score_mpo,
)

router = APIRouter(prefix="/mpo", tags=["mpo"])

_MAX_SMILES = 200
_MAX_CONSTRAINTS = 32


class MpoConstraintRequest(BaseModel):
    """One property goal in a molecule-level MPO request."""

    property: str = Field(min_length=1, max_length=64)
    goal: Literal["maximize", "minimize", "target", "range"]
    low: float | None = None
    high: float | None = None
    target: float | None = None
    weight: float = Field(default=1.0, gt=0.0, le=10.0)
    exponent: float = Field(default=1.0, ge=0.1, le=10.0)
    required: bool = False


class MpoScoreRequest(BaseModel):
    """One SMILES batch scored against one or more property constraints."""

    smiles: list[str] = Field(min_length=1, max_length=_MAX_SMILES)
    constraints: list[MpoConstraintRequest] = Field(
        min_length=1,
        max_length=_MAX_CONSTRAINTS,
    )


def _mpo_provenance_block() -> dict[str, Any]:
    """The provenance + limitations block (the honest-scope state)."""
    return {
        "backend": "pharmaml.ml.mpo",
        "schema": MPO_SCHEMA,
        "source": (
            "the Derringer-Suich desirability scales and the weighted "
            "geometric mean over the toolkit's own physchem panel"
        ),
        "shipped_models": 0,
        "shipped_models_note": (
            "no learned endpoint model ships with this route — frame "
            "columns are used verbatim when present, otherwise the "
            "property comes from pharmaml.ml.admet.physchem_panel over "
            "RDKit (computed estimates, never experimental facts)"
        ),
        "disclaimer": (
            "MPO scores are model estimates over the supplied properties "
            "or SMILES — never experimental facts and never a clinical "
            "or regulatory decision"
        ),
    }


@router.get("/registry")
def mpo_registry(request: Request) -> dict:
    return {
        "schema": MPO_SCHEMA,
        "goals": list(MPO_GOALS),
        "physchem_properties": list(PHYSCHEM_PROPERTIES),
        "limits": {
            "max_smiles": _MAX_SMILES,
            "max_constraints": _MAX_CONSTRAINTS,
        },
        "provenance": _mpo_provenance_block(),
        "score_url": "/api/v1/mpo/score",
        "notes": [
            (
                "a property present as a frame column is used verbatim; "
                "otherwise it is computed from SMILES through the RDKit "
                "physchem panel"
            ),
            (
                "the combined score is the weighted geometric mean of the "
                "individual Derringer-Suich desirabilities; any zero "
                "desirability yields 0.0"
            ),
            (
                "required constraints are acceptance gates; invalid rows "
                "are counted and listed verbatim, never dropped silently"
            ),
        ],
    }


@router.post("/score")
def mpo_score(req: MpoScoreRequest, request: Request) -> dict:
    frame = pd.DataFrame({"smiles": list(req.smiles)})
    constraints = [
        PropertyConstraint(
            property=item.property,
            goal=item.goal,
            low=item.low,
            high=item.high,
            target=item.target,
            weight=item.weight,
            exponent=item.exponent,
            required=item.required,
        )
        for item in req.constraints
    ]
    result = score_mpo(frame, constraints)
    result["provenance"] = _mpo_provenance_block()
    return result

"""``/api/v1/algorithms`` — the algorithm taxonomy's API surface
(part25 Phase 15).

* ``GET /api/v1/algorithms`` — the nine categories with their member
  counts (``?category=`` filters to one category's cards).
* ``GET /api/v1/algorithms/{name}`` — one algorithm's full model card
  (task, schema, hyperparameters, validation, resources, limitations,
  persistence, engine, status, tags).
* ``GET /api/v1/algorithms/search?q=`` — case-insensitive search over
  name, task, engine and limitations.

Sync-only (a frozen in-process catalog), the ``/distributions``
precedent.  Validation errors map to 422 with the backend's own
message.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.algorithm_catalog import (
    algorithm_categories,
    get_algorithm,
    list_algorithms,
    search_algorithms,
)

from ..stores import json_safe

router = APIRouter(prefix="/algorithms", tags=["algorithms"])


def _algorithms_run(fn, *args, **kwargs) -> Any:
    try:
        return json_safe(fn(*args, **kwargs))
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("")
def algorithms_catalog(category: str | None = Query(default=None)) -> dict:
    """The nine categories with counts (or one category's cards)."""
    if category is not None:
        return {"category": category, "algorithms": _algorithms_run(
            list_algorithms, category
        )}
    return {
        "categories": _algorithms_run(algorithm_categories),
        "n_entries": _algorithms_run(lambda: len(list_algorithms())),
    }


@router.get("/search")
def search(q: str = Query(min_length=1)) -> dict:
    """Search over name, task, engine and limitations."""
    try:
        hits = search_algorithms(q)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "query": q,
        "n_hits": len(hits),
        "algorithms": json_safe([spec.card() for spec in hits]),
    }


@router.get("/{name}")
def card(name: str) -> dict:
    """One algorithm's full model card."""
    return _algorithms_run(lambda: get_algorithm(name).card())

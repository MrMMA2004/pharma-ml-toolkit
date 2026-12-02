"""Experiment-run lineage surface — part16 §15.2 (the Phase-12 lane).

The query projection over the RunStore: the lineage table (summaries,
filterable) and the full §15.2 record per run.  Read-only by design —
runs are recorded at the training points (routes/ml.py), never
hand-POSTed; the record is the system's, not the user's claim.

The part24 Batch-1 additions ride the same store with no second
authority: the G-9 environment card (reproducibility provenance
rebuilt FROM the stored record, never re-sampled) and the G-7
cross-workflow comparison (schema/metric compatibility gated —
heterogeneous runs are refused, never coerced).
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.ml.provenance import card_from_environment

from ..runs import MAX_COMPARE_RUNS, compare_run_records, training_result_config

__all__ = ["router"]

router = APIRouter(prefix="/runs", tags=["runs"])

_STATUSES = ("completed", "failed", "cancelled")


class RunComparisonRequest(BaseModel):
    """The G-7 request: the run ids to compare, order preserved."""

    run_ids: list[str] = Field(min_length=2, max_length=MAX_COMPARE_RUNS)


@router.get("")
def list_runs(
    request: Request,
    family: str | None = None,
    dataset_id: str | None = None,
    model: str | None = None,
    status: str | None = None,
    limit: int = 50,
) -> dict:
    """The lineage table: run summaries, newest first.

    ``status`` is validated (the three honest states) so a typo cannot
    silently filter everything away.
    """
    if status is not None and status not in _STATUSES:
        raise HTTPException(
            status_code=422,
            detail=f"status must be one of {', '.join(_STATUSES)}",
        )
    if limit < 1 or limit > 200:
        raise HTTPException(
            status_code=422, detail="limit must be between 1 and 200"
        )
    store = request.app.state.run_store
    summaries = store.list(
        family=family,
        dataset_id=dataset_id,
        model_name=model,
        status=status,
        limit=limit,
    )
    return {"runs": summaries, "count": len(summaries)}


@router.get("/{run_id}")
def get_run(run_id: str, request: Request) -> dict:
    """The full §15.2 lineage record for one run."""
    store = request.app.state.run_store
    view = store.get(run_id)
    if view is None:
        raise HTTPException(status_code=404, detail="Unknown run_id.")
    return view


@router.get("/{run_id}/environment-card")
def run_environment_card(run_id: str, request: Request) -> dict:
    """The G-9 environment card for one run — provenance, not a live probe.

    Built FROM the stored record (the environment block captured at
    training time, the run's seed, the hashed configuration echo), so
    the card read years later describes the RUN's environment.  Blocks
    the stored snapshot predates stay honestly null and named.
    """
    store = request.app.state.run_store
    view = store.get(run_id)
    if view is None:
        raise HTTPException(status_code=404, detail="Unknown run_id.")
    card = card_from_environment(
        view.get("environment") or {},
        seed=view.get("random_seed"),
        config=training_result_config(view),
        collected_at=view.get("completed_at") or view.get("created_at"),
    )
    return {"run_id": run_id, "card": card}


@router.post("/compare")
def compare_runs(payload: RunComparisonRequest, request: Request) -> dict:
    """The G-7 cross-workflow comparison — compatibility-gated.

    Only completed ``ml.train`` runs over the same dataset, task type
    and metric definition compare; everything else is refused with the
    dimension named (part24: never compare heterogeneous schemas).
    """
    store = request.app.state.run_store
    views: list[dict] = []
    for run_id in payload.run_ids:
        view = store.get(run_id)
        if view is None:
            raise HTTPException(
                status_code=404, detail=f"Unknown run_id: {run_id}."
            )
        views.append(view)
    comparison = compare_run_records(views)
    return comparison

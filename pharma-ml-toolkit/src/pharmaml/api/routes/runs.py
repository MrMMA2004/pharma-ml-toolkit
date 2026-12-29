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
from pydantic import BaseModel, Field, field_validator

from pharmaml.ml.provenance import card_from_environment

from ..audit import AuditStore
from ..runs import MAX_COMPARE_RUNS, compare_run_records, training_result_config

__all__ = ["router"]

router = APIRouter(prefix="/runs", tags=["runs"])

_STATUSES = ("completed", "failed", "cancelled")

#: part25 Phase 9 — the bulk lane's per-request bound (the datasets
#: route's own cap, mirrored).
MAX_BULK_RUN_IDS = 100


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


# ----------------------------------------------------------------------
# part25 Phase 9 — the analysis-result lifecycle (soft delete / trash
# / restore / the two-step purge) + the dependency preview.
# ----------------------------------------------------------------------


class BulkRunDeleteRequest(BaseModel):
    """The analysis-result bulk delete (the datasets' contract,
    mirrored): ``soft`` to trash, ``purge`` (second-confirmed) for
    the permanent removal of TRASHED runs."""

    run_ids: list[str] = Field(min_length=1, max_length=MAX_BULK_RUN_IDS)
    mode: str = "soft"
    confirm_purge: bool = False

    @field_validator("mode")
    @classmethod
    def _mode(cls, v: str) -> str:
        if v not in ("soft", "purge"):
            raise ValueError("mode must be 'soft' or 'purge'")
        return v


class BulkRunRestoreRequest(BaseModel):
    run_ids: list[str] = Field(min_length=1, max_length=MAX_BULK_RUN_IDS)


def _run_dependencies(request: Request, view: dict) -> dict:
    """What one run references and therefore SURVIVES its deletion:
    the model artifact (an independent copy in the artifact
    registry), the job history, the dataset.  Nothing cascades."""
    model_artifact = view.get("model_artifact") or {}
    artifact_id = model_artifact.get("artifact_id")
    artifact = (
        request.app.state.artifact_store.get(artifact_id)
        if artifact_id
        else None
    )
    return {
        "model_artifact": (
            {
                "artifact_id": artifact_id,
                "filename": artifact.filename if artifact else None,
                "still_registered": artifact is not None,
            }
            if artifact_id
            else None
        ),
        "job_id": view.get("job_id"),
        "dataset_id": (view.get("dataset") or {}).get("dataset_id"),
        "cascade_policy": (
            "deleting this run never deletes the model artifact, the "
            "job history or the dataset — the references stay honest"
        ),
    }


@router.get("/trash")
def list_run_trash(request: Request) -> dict:
    """The trashed analysis results (restorable)."""
    store = request.app.state.run_store
    items = store.list_trash()
    return {"runs": items, "count": len(items)}


@router.post("/bulk-delete")
def bulk_delete_runs(req: BulkRunDeleteRequest, request: Request) -> dict:
    """The validated, idempotent, per-ID-outcome analysis-result
    bulk delete (duplicates collapsed + reported; unknown IDs in the
    per-ID outcomes; every action audited; nothing cascades)."""
    if req.mode == "purge" and not req.confirm_purge:
        raise HTTPException(
            status_code=422,
            detail=(
                "the permanent purge requires the explicit second "
                "confirmation (confirm_purge=true)"
            ),
        )
    store = request.app.state.run_store
    audit: AuditStore = request.app.state.audit_store
    seen: dict[str, int] = {}
    for run_id in req.run_ids:
        seen[run_id] = seen.get(run_id, 0) + 1
    duplicates = sorted(k for k, n in seen.items() if n > 1)
    unique_ids = list(seen.keys())
    dependencies = {
        run_id: _run_dependencies(request, view)
        for run_id in unique_ids
        if (view := store.get_any(run_id)) is not None
    }
    action = "soft_delete" if req.mode == "soft" else "purge"
    outcomes = store.bulk_lifecycle(unique_ids, action)
    for row in outcomes:
        audit.record(
            f"run.{req.mode}_delete",
            "run",
            row["run_id"],
            detail={
                "outcome": row["outcome"],
                "mode": req.mode,
                "dependencies": dependencies.get(row["run_id"]),
            },
        )
    counts: dict[str, int] = {}
    for row in outcomes:
        counts[row["outcome"]] = counts.get(row["outcome"], 0) + 1
    return {
        "action": "bulk-delete",
        "mode": req.mode,
        "outcomes": outcomes,
        "duplicates": duplicates,
        "summary": counts,
        "dependencies": dependencies,
    }


@router.post("/bulk-restore")
def bulk_restore_runs(req: BulkRunRestoreRequest, request: Request) -> dict:
    """The undo lane for analysis results (idempotent, per-ID
    outcomes, audited)."""
    store = request.app.state.run_store
    audit: AuditStore = request.app.state.audit_store
    seen: dict[str, int] = {}
    for run_id in req.run_ids:
        seen[run_id] = seen.get(run_id, 0) + 1
    duplicates = sorted(k for k, n in seen.items() if n > 1)
    unique_ids = list(seen.keys())
    outcomes = store.bulk_lifecycle(unique_ids, "restore")
    for row in outcomes:
        audit.record(
            "run.restore",
            "run",
            row["run_id"],
            detail={"outcome": row["outcome"]},
        )
    counts: dict[str, int] = {}
    for row in outcomes:
        counts[row["outcome"]] = counts.get(row["outcome"], 0) + 1
    return {
        "action": "bulk-restore",
        "outcomes": outcomes,
        "duplicates": duplicates,
        "summary": counts,
    }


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

    Completed ``ml.cross_validation`` and ``dl.cross_validation`` runs
    compare only when dataset, target, ordered features, exact fold
    membership and metric implementation match. Completed ``ml.train``
    CV records are also accepted only under the same selection policy.
    Heterogeneous or legacy records are refused, never coerced.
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

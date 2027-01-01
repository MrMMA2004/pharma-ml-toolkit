"""``/api/v1/workflow`` — the lightweight Scientific Workflow Engine
lane (part13 Phase 6, §8 — the round-322 API leg).

The §8 directive's own constraint governs this route family: *do
not introduce a large workflow engine automatically; first assess
whether the existing JobManager and capability registry can support
a lightweight implementation; keep the application fully local and
offline-capable.*  The assessment + the candidate review (Prefect /
Knime / JupyterLab / marimo) live in ``docs/ARCHITECTURE_REVIEW.md``
— the decision: the in-tree engine over the existing JobManager and
the capability vocabulary, zero new dependencies.

* ``GET /api/v1/workflow/steps`` — the step registry's own typed
  vocabulary verbatim: every step's input/output ports with the
  closed kind list, its parameter dials, the REAL backend module it
  delegates to, and its honest notes.
* ``GET /api/v1/workflow/templates`` — the saved workflow templates
  (§8's own example chain, the guided QSAR template, with its honest
  leakage-note: the split runs before feature selection because the
  toolkit's own leakage rule is a contract — plus the minimal
  regression core).
* ``POST /api/v1/workflow/validate`` — dependency validation before
  any execution: unknown steps, dangling wiring, contract mismatches
  (kind equality), duplicate node ids, cycles — every finding at
  once, plus the topological order the executor would walk.
* ``POST /api/v1/workflow/run`` — the real round trip: sync mode
  (bounded small graphs) or job mode over the EXISTING JobManager
  (progress per node through ``report_progress``, cooperative
  cancellation through the ``cancel_event`` injection, the SQLite
  job history the manager already persists).  Partial failures
  carry the backend's own error verbatim with downstream nodes
  SKIPPED and completed artifacts preserved.
* ``GET /api/v1/workflow/runs`` / ``GET /runs/{run_id}`` — the
  execution history (the bounded in-session ledger + each run's
  reproducibility block: versions, seed, spec digest).

Honest scope everywhere: the default dataset is the route's own
seeded SYNTHETIC stand-in (every metric is a statistic over it,
never an experimental fact); the in-session run ledger lives only
as long as the process (job-mode runs persist through the
JobManager's own history); wall-clock durations vary and are
excluded from every digest.
"""

from __future__ import annotations

import hashlib
import logging
import re
import threading
import uuid
from collections import OrderedDict
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, File, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field

from pharmaml.exceptions import DataValidationError
from pharmaml.workflow.assets import (
    MAX_ASSET_BYTES,
    resolve_asset_refs,
    save_workflow_asset,
)
from pharmaml.workflow.contracts import PORT_KINDS, STEP_REGISTRY
from pharmaml.workflow.engine import (
    RunRecord,
    WorkflowComparisonError,
    WorkflowEngine,
    WorkflowSpec,
    WorkflowValidationError,
    compare_runs,
    inspect_run,
)
from pharmaml.workflow.preflight import preflight_workflow
from pharmaml.workflow.run_artifacts import (
    build_run_raw_archive,
    load_run_raw_artifact,
    store_run_raw_artifacts,
)
from pharmaml.workflow.templates import TEMPLATE_REGISTRY, list_templates

router = APIRouter(prefix="/workflow", tags=["workflow"])
_logger = logging.getLogger(__name__)

#: In-memory fallback store for saved workflow specs (used when the app
#: runs without persistence, e.g. the route-only test client).
_SPECS: OrderedDict[str, dict[str, Any]] = OrderedDict()
_SPEC_LIMIT = 64

_MAX_NODES_SYNC = 12
_MAX_NODES_JOB = 24
_MAX_RECORDS_SYNC = 80
_MAX_RECORDS_JOB = 200
_MAX_SEED = 2147483647

#: The session-scoped engine (the bounded run ledger).  Job-mode
#: runs persist through the JobManager's own SQLite history — this
#: instance is the live view, and the note says so.
_ENGINE = WorkflowEngine()


def _synthetic_records(seed: int, n: int) -> list[dict[str, Any]]:
    """The route's own seeded SYNTHETIC dataset stand-in (the honest
    no-real-dataset scope: the seed is the only generative dial).
    The molecule list is 30 DISTINCT structures — duplicate
    descriptor rows would defeat the leverage/Williams backend's
    own full-rank contract, so the stand-in never cycles."""
    import random

    molecules = [
        "CC(=O)Oc1ccccc1C(=O)O", "CC(=O)Nc1ccc(O)cc1",
        "CN1C=NC2=C1C(=O)N(C)C(=O)N2C", "CC(C)NCC(O)COc1ccccc1CC",
        "OC(=O)CC(O)(CC(=O)O)C(O)(CC(=O)O)CC(=O)O",
        "C1=CC=C(C=C1)C(=O)NC2=CC=CC=C2", "CCN(CC)C(=O)C1CN(C)C2=C1C=CC=C2",
        "COc1ccc2nc(S(=O)(=O)N)[nH]c2c1", "CC1(C)SC(C(S1)C(=O)O)N",
        "OC(=O)C1=CC=CC=C1O", "CCO", "CCCCO", "CCCO", "CCCOCCO",
        "c1ccc(O)cc1", "CC(C)(C)O", "COC(C)(C)C", "CC(C)O",
        "CCOCCO", "OC(=O)CCO", "NC(=O)c1ccccc1", "OCCN",
        "CC(N)CO", "COC(=O)c1ccccc1", "CC(C)N", "OCc1ccccc1",
        "CCOC(=O)c1ccccc1", "NCc1ccccc1", "CC(O)CO", "CCOc1ccccc1",
    ]
    rng = random.Random(seed)
    return [
        {
            "smiles": molecules[i],
            "pIC50": round(rng.uniform(3.0, 9.0), 3),
        }
        for i in range(min(n, len(molecules)))
    ]


def _resolve_spec(
    template: str | None, spec: dict[str, Any] | None
) -> WorkflowSpec:
    if spec is not None:
        resolved = WorkflowSpec.from_dict(spec)
    elif template is not None:
        base = TEMPLATE_REGISTRY.get(template)
        if base is None:
            raise DataValidationError(
                f"unknown template {template!r} (have: "
                f"{', '.join(sorted(TEMPLATE_REGISTRY))})"
            )
        resolved = WorkflowSpec.from_dict(base.to_dict())
    else:
        raise DataValidationError(
            "a run needs either a template id or a spec"
        )
    return resolved


def _apply_overrides(
    spec: WorkflowSpec, overrides: dict[str, dict[str, Any]]
) -> WorkflowSpec:
    for node_id, params in (overrides or {}).items():
        node = spec.nodes.get(str(node_id))
        if node is None:
            raise DataValidationError(
                f"param override targets unknown node {node_id!r}"
            )
        node.params.update(dict(params or {}))
    return spec


def _validate_records(records: list[dict[str, Any]]) -> None:
    if not records:
        raise DataValidationError("records must be a non-empty list of rows")
    for i, row in enumerate(records[:5]):
        if not isinstance(row, dict) or "smiles" not in row or "pIC50" not in row:
            raise DataValidationError(
                f"records[{i}] must carry 'smiles' and 'pIC50' keys"
            )
        try:
            float(row["pIC50"])
        except (TypeError, ValueError) as exc:
            raise DataValidationError(
                f"records[{i}]['pIC50'] is not numeric"
            ) from exc


class WorkflowRunRequest(BaseModel):
    """One run: a template (with optional per-node parameter
    overrides) or a caller-built spec; inline records or the route's
    own seeded synthetic stand-in; sync (bounded) or job mode (the
    existing JobManager: progress, cooperative cancellation, the
    SQLite history)."""

    template: str | None = None
    spec: dict[str, Any] | None = None
    param_overrides: dict[str, dict[str, Any]] = Field(default_factory=dict)
    records: list[dict[str, Any]] | None = None
    n_synthetic: int = Field(default=30, ge=12, le=30)
    seed: int = Field(default=42, ge=0, le=_MAX_SEED)
    mode: Literal["sync", "job"] = "sync"
    use_cache: bool = False


class WorkflowBatchItem(BaseModel):
    """One dataset/run variant inside a batch."""

    label: str | None = None
    records: list[dict[str, Any]] | None = None
    n_synthetic: int = Field(default=30, ge=12, le=30)
    seed: int = Field(default=42, ge=0, le=_MAX_SEED)
    param_overrides: dict[str, dict[str, Any]] = Field(default_factory=dict)


class WorkflowBatchRequest(BaseModel):
    """Run one template/spec over several record batches or seeds."""

    template: str | None = None
    spec: dict[str, Any] | None = None
    param_overrides: dict[str, dict[str, Any]] = Field(default_factory=dict)
    batches: list[WorkflowBatchItem] = Field(min_length=1, max_length=20)
    mode: Literal["sync", "job"] = "sync"


class WorkflowCompareRequest(BaseModel):
    """The §5.3 workflow-run comparison request (in-session run ids,
    order preserved; compatibility-gated by workflow + spec digest)."""

    run_ids: list[str] = Field(min_length=2, max_length=5)


class WorkflowReplayRequest(BaseModel):
    """Re-run a previously persisted/in-session workflow run.

    The run's stored spec is reused; optional overrides change the seed,
    the records (or synthetic count) and per-node parameters.  A run
    without a stored spec cannot be replayed and is refused verbatim.
    """

    seed: int | None = Field(default=None, ge=0, le=_MAX_SEED)
    records: list[dict[str, Any]] | None = None
    n_synthetic: int | None = Field(default=None, ge=12, le=30)
    param_overrides: dict[str, dict[str, Any]] = Field(default_factory=dict)
    use_cache: bool = False
    mode: Literal["sync", "job"] = "sync"


class WorkflowPreflightRequest(BaseModel):
    """Preflight: a template or caller-built spec (+ overrides)."""

    template: str | None = None
    spec: dict[str, Any] | None = None
    param_overrides: dict[str, dict[str, Any]] = Field(default_factory=dict)


class WorkflowSpecSaveRequest(BaseModel):
    """Save one custom workflow spec under a caller-visible name."""

    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)
    spec: dict[str, Any]


def _optional_persistence(request: Request) -> Any:
    """The workflow lane's persistence handle -- None-tolerant by design
    (a memory-only app instance simply skips run persistence), unlike
    the database lane's 409-refusing ``_persistence``. The r774 rename
    keeps the route-helper duplicate-name probe strict."""
    return getattr(request.app.state, "persistence", None)


def _persist_run(persistence: Any, record: RunRecord) -> None:
    if persistence is None:
        return
    try:
        store_run_raw_artifacts(persistence, record)
    except Exception:
        _logger.debug("workflow raw output store failed", exc_info=True)
    try:
        persistence.save_workflow_run(record.public())
    except Exception:
        _logger.debug("workflow run persistence failed", exc_info=True)


def _get_run(request: Request, run_id: str) -> RunRecord | None:
    record = _ENGINE.get_run(run_id)
    if record is not None:
        return record
    persistence = _optional_persistence(request)
    if persistence is None:
        return None
    payload = persistence.load_workflow_run(run_id)
    if payload is None:
        return None
    try:
        return RunRecord.from_public(payload)
    except Exception:
        _logger.debug("persisted workflow run parse failed", exc_info=True)
        return None


def _resolved_with_assets(
    spec: WorkflowSpec,
) -> WorkflowSpec:
    try:
        return resolve_asset_refs(spec)
    except ValueError as exc:
        raise DataValidationError(str(exc)) from exc

@router.get("/steps")
def steps() -> dict:
    """The step registry's typed vocabulary, verbatim."""
    return {
        "engine": {
            "layer": "pharmaml.workflow (the lightweight in-tree engine)",
            "decision": (
                "the existing JobManager + capability vocabulary support "
                "the lightweight implementation -- the §8 assessment's "
                "own conclusion (docs/ARCHITECTURE_REVIEW.md); no "
                "external workflow engine adopted"
            ),
            "port_kinds": list(PORT_KINDS),
            "job_integration": (
                "job-mode runs ride the existing JobManager: progress "
                "per node, cooperative cancellation between nodes, the "
                "SQLite job history"
            ),
        },
        "steps": [
            {
                "step_id": step.step_id,
                "title": step.title,
                "description": step.description,
                "backend": step.backend,
                "workspace": step.workspace,
                "inputs": [
                    {
                        "name": p.name,
                        "kind": p.kind,
                        "required": p.required,
                        "description": p.description,
                    }
                    for p in step.inputs
                ],
                "outputs": [
                    {"name": p.name, "kind": p.kind,
                     "description": p.description}
                    for p in step.outputs
                ],
                "parameters": [
                    {"name": p.name, "default": p.default,
                     "description": p.description}
                    for p in step.parameters
                ],
                "notes": step.notes,
            }
            for step in STEP_REGISTRY.values()
        ],
    }


@router.get("/templates")
def templates() -> dict:
    """The saved workflow templates (§8's own example chain among
    them, with its honest leakage-note)."""
    return {"templates": list_templates()}


@router.post("/validate")
def validate(spec: dict[str, Any]) -> dict:
    """Dependency validation before any execution — every finding at
    once plus the topological order the executor would walk."""
    try:
        resolved = _resolved_with_assets(WorkflowSpec.from_dict(spec))
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    errors = resolved.validate()
    order = None if errors else resolved.topological_order()
    return {
        "valid": not errors,
        "errors": errors,
        "topological_order": order,
        "spec_digest": resolved.canonical_digest(),
        "node_count": len(resolved.nodes),
    }


@router.post("/preflight")
def spec_preflight(body: WorkflowPreflightRequest) -> dict:
    """Readiness report for a template/spec: per-node checks for feeds,
    optional dependencies, input files and the Vina executable.  No
    step runs during preflight. (The r774 rename keeps this symbol
    distinct from the system lane's probe ``preflight``.)"""
    try:
        resolved = _resolve_spec(body.template, body.spec)
        resolved = _apply_overrides(resolved, body.param_overrides)
        resolved = _resolved_with_assets(resolved)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return preflight_workflow(resolved)


@router.post("/assets")
async def upload_asset(file: UploadFile = File(...)) -> dict:
    """Store one uploaded receptor/ligand/trajectory file under the
    private asset folder and return its ``asset:<id>`` reference.  The
    suffix, empty-body and 64 MiB size checks are enforced here."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_ASSET_BYTES:
            raise HTTPException(
                status_code=413,
                detail=(
                    f"asset upload exceeds the {MAX_ASSET_BYTES}-byte cap"
                ),
            )
        chunks.append(chunk)
    try:
        meta = save_workflow_asset(file.filename or "", b"".join(chunks))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        await file.close()
    return {
        **meta,
        "note": (
            "pass the ref (asset:<id>) as the step parameter value; the "
            "asset lives in the process temp folder and is not part of "
            "the database backup"
        ),
    }


@router.post("/specs")
def save_spec(request: Request, body: WorkflowSpecSaveRequest) -> dict:
    """Validate and save one custom workflow spec (bounded store)."""
    try:
        resolved = _resolved_with_assets(WorkflowSpec.from_dict(body.spec))
    except (ValueError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    errors = resolved.validate()
    if errors:
        raise HTTPException(
            status_code=422,
            detail={"message": "the workflow failed validation",
                    "errors": errors},
        )
    spec_id = f"wf-spec-{uuid.uuid4().hex[:12]}"
    created_at = (
        datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    )
    payload = resolved.to_dict()
    persistence = _optional_persistence(request)
    if persistence is not None:
        persistence.save_workflow_spec(
            spec_id, body.name, body.description, payload, created_at
        )
    else:
        _SPECS[spec_id] = {
            "spec_id": spec_id,
            "name": body.name,
            "description": body.description,
            "created_at": created_at,
            "spec": payload,
        }
        while len(_SPECS) > _SPEC_LIMIT:
            _SPECS.popitem(last=False)
    return {
        "spec_id": spec_id,
        "name": body.name,
        "description": body.description,
        "created_at": created_at,
        "node_count": len(resolved.nodes),
        "spec_digest": resolved.canonical_digest(),
    }


@router.get("/specs")
def list_specs(request: Request) -> dict:
    """List the saved custom workflow specs (newest first)."""
    persistence = _optional_persistence(request)
    if persistence is not None:
        return {"specs": persistence.list_workflow_specs()}
    specs = [
        {
            "spec_id": item["spec_id"],
            "name": item["name"],
            "description": item["description"],
            "created_at": item["created_at"],
            "node_count": len(item["spec"].get("nodes", []) or []),
        }
        for item in reversed(list(_SPECS.values()))
    ]
    return {"specs": specs}


@router.get("/specs/{spec_id}")
def get_spec(request: Request, spec_id: str) -> dict:
    persistence = _optional_persistence(request)
    item = (
        persistence.load_workflow_spec(spec_id)
        if persistence is not None else _SPECS.get(spec_id)
    )
    if item is None:
        raise HTTPException(
            status_code=404, detail=f"unknown workflow spec {spec_id!r}"
        )
    return item


@router.delete("/specs/{spec_id}")
def delete_spec(request: Request, spec_id: str) -> dict:
    persistence = _optional_persistence(request)
    if persistence is not None:
        deleted = persistence.delete_workflow_spec(spec_id)
    else:
        deleted = _SPECS.pop(spec_id, None) is not None
    if not deleted:
        raise HTTPException(
            status_code=404, detail=f"unknown workflow spec {spec_id!r}"
        )
    return {"deleted": True, "spec_id": spec_id}


@router.post("/run")
def run(request: Request, body: WorkflowRunRequest) -> dict:
    """The real round trip: sync (bounded) or job mode (the existing
    JobManager).  Partial failures carry the backend's own errors
    verbatim; downstream nodes are SKIPPED; completed artifacts
    survive with their lineage + digests."""
    try:
        resolved = _resolve_spec(body.template, body.spec)
        resolved = _apply_overrides(resolved, body.param_overrides)
        resolved = _resolved_with_assets(resolved)
        errors = resolved.validate()
        if errors:
            raise WorkflowValidationError(errors)
    except WorkflowValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail={"message": "the workflow failed validation",
                    "errors": exc.errors},
        ) from exc
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if body.records is not None:
        records = list(body.records)[: (
            _MAX_RECORDS_SYNC if body.mode == "sync" else _MAX_RECORDS_JOB
        )]
        _validate_records(records)
    else:
        # the synthetic stand-in is the DISTINCT 30-molecule list —
        # duplicate descriptor rows would defeat the rank contract
        records = _synthetic_records(body.seed, body.n_synthetic)
    if len(resolved.nodes) > (
        _MAX_NODES_SYNC if body.mode == "sync" else _MAX_NODES_JOB
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                f"a {body.mode}-mode run is bounded to "
                f"{(_MAX_NODES_SYNC if body.mode == 'sync' else _MAX_NODES_JOB)}"
                " nodes"
            ),
        )

    initial_inputs = {"records": records}
    persistence = _optional_persistence(request)
    if body.mode == "sync":
        run_record = _ENGINE.execute(
            resolved,
            initial_inputs=initial_inputs,
            seed=body.seed,
            use_cache=body.use_cache,
            capture_outputs=True,
        )
        _persist_run(persistence, run_record)
        return {"mode": "sync", "run": run_record.public()}

    manager = request.app.state.job_manager

    def _job_body(
        cancel_event: threading.Event | None = None,
        job_id: str | None = None,
    ) -> dict[str, Any]:
        def _progress(done: int, total: int, node_id: str, state: str) -> None:
            if job_id:
                manager.report_progress(
                    job_id,
                    int(100 * done // max(total, 1)),
                    stage=f"node {done}/{total}: {node_id} {state}",
                )

        record = _ENGINE.execute(
            resolved,
            initial_inputs=initial_inputs,
            seed=body.seed,
            cancel_event=cancel_event,
            progress=_progress,
            use_cache=body.use_cache,
            capture_outputs=True,
        )
        _persist_run(persistence, record)
        return record.public()

    job = manager.submit(
        operation="workflow.run",
        workspace="workflow",
        fn=_job_body,
        configuration={
            "workflow": resolved.name,
            "mode": "job",
            "nodes": len(resolved.nodes),
            "seed": body.seed,
            "spec_digest": resolved.canonical_digest(),
        },
        expensive=True,
    )
    return {
        "mode": "job",
        "job_id": job.job_id,
        "job_state": job.state.value,
        "note": (
            "poll /api/v1/jobs/{job_id} for progress and /jobs/"
            "{job_id}/result for the run record; cancellation rides the "
            "job manager's own cooperative flag between nodes"
        ),
    }


@router.post("/run-batch")
def run_batch(request: Request, body: WorkflowBatchRequest) -> dict:
    """Execute one workflow template/spec over several batches.

    Each item is validated before any run starts, so one bad batch
    refuses the whole request with its index and backend message.
    Sync mode returns every run record; job mode submits one job per
    batch and returns the job ids.
    """
    max_nodes = (
        _MAX_NODES_SYNC if body.mode == "sync" else _MAX_NODES_JOB
    )
    max_records = (
        _MAX_RECORDS_SYNC if body.mode == "sync" else _MAX_RECORDS_JOB
    )
    prepared: list[tuple[str, WorkflowSpec, list[dict[str, Any]], int]] = []
    for index, item in enumerate(body.batches):
        label = item.label or f"batch-{index + 1}"
        try:
            resolved = _resolve_spec(body.template, body.spec)
            resolved = _apply_overrides(resolved, body.param_overrides)
            resolved = _apply_overrides(resolved, item.param_overrides)
            resolved = _resolved_with_assets(resolved)
            errors = resolved.validate()
            if errors:
                raise WorkflowValidationError(errors)
        except WorkflowValidationError as exc:
            raise HTTPException(
                status_code=422,
                detail={
                    "message": "the workflow failed validation",
                    "batch": label,
                    "errors": exc.errors,
                },
            ) from exc
        except DataValidationError as exc:
            raise HTTPException(
                status_code=422, detail=f"{label}: {exc}"
            ) from exc
        if len(resolved.nodes) > max_nodes:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"{label}: a {body.mode}-mode run is bounded to "
                    f"{max_nodes} nodes"
                ),
            )
        if item.records is not None:
            records = list(item.records)[:max_records]
            try:
                _validate_records(records)
            except DataValidationError as exc:
                raise HTTPException(
                    status_code=422, detail=f"{label}: {exc}"
                ) from exc
        else:
            records = _synthetic_records(item.seed, item.n_synthetic)
        prepared.append((label, resolved, records, item.seed))

    persistence = _optional_persistence(request)
    if body.mode == "sync":
        batches = []
        for label, resolved, records, seed in prepared:
            record = _ENGINE.execute(
                resolved,
                initial_inputs={"records": records},
                seed=seed,
                capture_outputs=True,
            )
            _persist_run(persistence, record)
            batches.append({"label": label, "seed": seed, "run": record.public()})
        return {"mode": "sync", "count": len(batches), "batches": batches}

    manager = request.app.state.job_manager
    jobs = []
    for label, resolved, records, seed in prepared:

        def _job_body(
            cancel_event: threading.Event | None = None,
            job_id: str | None = None,
            _resolved: WorkflowSpec = resolved,
            _records: list[dict[str, Any]] = records,
            _seed: int = seed,
        ) -> dict[str, Any]:
            def _progress(done: int, total: int, node_id: str, state: str) -> None:
                if job_id:
                    manager.report_progress(
                        job_id,
                        int(100 * done // max(total, 1)),
                        stage=f"node {done}/{total}: {node_id} {state}",
                    )

            record = _ENGINE.execute(
                _resolved,
                initial_inputs={"records": _records},
                seed=_seed,
                cancel_event=cancel_event,
                progress=_progress,
                capture_outputs=True,
            )
            _persist_run(persistence, record)
            return record.public()

        job = manager.submit(
            operation="workflow.run",
            workspace="workflow",
            fn=_job_body,
            configuration={
                "workflow": resolved.name,
                "batch_label": label,
                "mode": "job",
                "nodes": len(resolved.nodes),
                "seed": seed,
                "spec_digest": resolved.canonical_digest(),
            },
            expensive=True,
        )
        jobs.append(
            {
                "label": label,
                "seed": seed,
                "job_id": job.job_id,
                "job_state": job.state.value,
            }
        )
    return {
        "mode": "job",
        "count": len(jobs),
        "jobs": jobs,
        "note": (
            "poll /api/v1/jobs/{job_id} for each batch; cancellation "
            "rides each job's own cooperative flag"
        ),
    }


@router.get("/runs")
def runs(request: Request) -> dict:
    """The execution history: the in-session ledger merged with the
    persisted run records (when persistence is on)."""
    rows = list(_ENGINE.list_runs())
    seen = {row["run_id"] for row in rows}
    persistence = _optional_persistence(request)
    persisted = False
    if persistence is not None:
        for payload in persistence.list_workflow_runs(limit=100):
            run_id = str(payload.get("run_id", ""))
            if not run_id or run_id in seen:
                continue
            persisted = True
            seen.add(run_id)
            rows.append({
                "run_id": run_id,
                "workflow_name": payload.get("workflow_name", ""),
                "state": payload.get("state", ""),
                "seed": payload.get("seed", 0),
                "started_at": payload.get("started_at", ""),
                "completed_at": payload.get("completed_at"),
                "node_counts": payload.get("node_counts", {}),
            })
    rows.sort(key=lambda row: str(row.get("started_at", "")), reverse=True)
    return {
        "runs": rows[:100],
        "persisted": persisted,
        "note": (
            "the in-session ledger lives as long as the process; with "
            "persistence on, finished runs are also stored in SQLite "
            "(bounded ledger) and survive a restart"
        ),
    }


@router.get("/runs/{run_id}")
def run_detail(request: Request, run_id: str) -> dict:
    record = _get_run(request, run_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"unknown run_id {run_id!r} (in-session ledger; "
                "persisted run records when persistence is on)"
            ),
        )
    return record.public()


@router.get("/runs/{run_id}/inspect")
def run_inspect(request: Request, run_id: str) -> dict:
    """The Result Inspector for one workflow run (§5.3): producer,
    bounded input summary, per-node params/states/errors, artifacts
    with lineage + digests + schema version, scalar tables and the
    honest limitations — read from the run's own record."""
    record = _get_run(request, run_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"unknown run_id {run_id!r} (in-session ledger; "
                "persisted run records when persistence is on)"
            ),
        )
    return inspect_run(record)


@router.get("/runs/{run_id}/nodes/{node_id}/artifacts/{port}/download")
def download_run_raw_artifact(
    request: Request, run_id: str, node_id: str, port: str
) -> Response:
    """Download one raw node output (frame CSV or fitted-model joblib).

    Only artifacts stored by a persisted run with raw capture are served;
    every other artifact keeps its summary and answers a typed 404.
    """
    record = _get_run(request, run_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=f"unknown run_id {run_id!r}",
        )
    artifact = None
    for node in record.nodes:
        if node.node_id != node_id:
            continue
        for candidate in node.artifacts:
            if candidate.port == port:
                artifact = candidate
                break
    if artifact is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"run {run_id!r} has no artifact {port!r} on node "
                f"{node_id!r}"
            ),
        )
    if not isinstance(artifact.raw, dict) or not artifact.raw.get(
        "storage_rel"
    ):
        raise HTTPException(
            status_code=404,
            detail=(
                "raw output is not stored for this artifact; raw downloads "
                "exist for dataframe, fitted-model and plain-JSON artifacts "
                "of runs saved with persistence on"
            ),
        )
    persistence = _optional_persistence(request)
    if persistence is None:
        raise HTTPException(
            status_code=404,
            detail="raw output storage requires persistence (data_dir)",
        )
    try:
        data, raw = load_run_raw_artifact(persistence, artifact)
    except (ValueError, OSError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    audit = getattr(request.app.state, "audit_store", None)
    if audit is not None:
        try:
            audit.record(
                "workflow.raw_download",
                "workflow_run",
                run_id,
                detail={
                    "node_id": node_id,
                    "port": port,
                    "filename": raw.get("filename"),
                    "sha256": raw.get("sha256"),
                },
            )
        except Exception:
            _logger.debug("raw download audit failed", exc_info=True)
    headers = {
        "Content-Disposition": (
            f'attachment; filename="{raw.get("filename", "artifact")}"'
        ),
        "ETag": f'"{raw.get("sha256", "")}"',
        "X-Artifact-SHA256": str(raw.get("sha256", "")),
        "X-Artifact-Kind": artifact.kind,
        "X-Raw-Kind": str(raw.get("kind", "")),
    }
    return Response(
        content=data,
        media_type=str(raw.get("content_type") or "application/octet-stream"),
        headers=headers,
    )


@router.get("/runs/{run_id}/raw")
def download_run_raw_archive(request: Request, run_id: str) -> Response:
    """Download every stored raw output of one run as a zip archive.

    The archive carries one member per stored raw artifact plus a
    ``manifest.json`` with each member's identity, size and sha256.
    Runs without stored raw outputs answer a typed 404.
    """
    record = _get_run(request, run_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=f"unknown run_id {run_id!r}",
        )
    persistence = _optional_persistence(request)
    if persistence is None:
        raise HTTPException(
            status_code=404,
            detail="raw output storage requires persistence (data_dir)",
        )
    try:
        data, manifest = build_run_raw_archive(persistence, record)
    except (ValueError, OSError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    archive_sha = hashlib.sha256(data).hexdigest()
    audit = getattr(request.app.state, "audit_store", None)
    if audit is not None:
        try:
            audit.record(
                "workflow.raw_archive",
                "workflow_run",
                run_id,
                detail={
                    "files": len(manifest["files"]),
                    "sha256": archive_sha,
                },
            )
        except Exception:
            _logger.debug("raw archive audit failed", exc_info=True)
    safe_run = re.sub(r"[^A-Za-z0-9._-]+", "_", run_id) or "run"
    headers = {
        "Content-Disposition": (
            f'attachment; filename="workflow-run-{safe_run}-raw.zip"'
        ),
        "ETag": f'"{archive_sha}"',
        "X-Artifact-SHA256": archive_sha,
        "X-Raw-Kind": "archive",
    }
    return Response(
        content=data,
        media_type="application/zip",
        headers=headers,
    )


@router.post("/compare")
def compare(request: Request, body: WorkflowCompareRequest) -> dict:
    """Compare two or more workflow runs (§5.3).

    Compatibility-gated: only runs over the same workflow and the
    same canonical spec digest compare; a mismatch is a 422 naming
    the dimension, never a silent coercion."""
    records = []
    for run_id in body.run_ids:
        record = _get_run(request, run_id)
        if record is None:
            raise HTTPException(
                status_code=404,
                detail=(
                f"unknown run_id {run_id!r} (in-session ledger; "
                "persisted run records when persistence is on)"
            ),
            )
        records.append(record)
    try:
        return compare_runs(records)
    except WorkflowComparisonError as exc:
        raise HTTPException(status_code=422, detail=exc.reason) from exc


@router.post("/runs/{run_id}/replay")
def replay_run(request: Request, run_id: str, body: WorkflowReplayRequest) -> dict:
    """Replay a stored workflow run (item 12): reuse its spec, re-execute.

    The run's stored spec is required; a run without one is refused
    verbatim.  Optional overrides change the seed/records/params.
    """
    record = _get_run(request, run_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"unknown run_id {run_id!r} (in-session ledger; "
                "persisted run records when persistence is on)"
            ),
        )
    if not isinstance(record.spec, dict):
        raise HTTPException(
            status_code=422,
            detail=(
                f"run {run_id!r} has no stored spec to replay; rerun it "
                "with a current build first"
            ),
        )
    try:
        resolved = WorkflowSpec.from_dict(record.spec)
        resolved = _apply_overrides(resolved, body.param_overrides)
        resolved = _resolved_with_assets(resolved)
        errors = resolved.validate()
        if errors:
            raise WorkflowValidationError(errors)
    except WorkflowValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail={"message": "the workflow failed validation",
                    "errors": exc.errors},
        ) from exc
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    seed = body.seed if body.seed is not None else record.seed
    if body.records is not None:
        records = list(body.records)[:(
            _MAX_RECORDS_SYNC if body.mode == "sync" else _MAX_RECORDS_JOB
        )]
        _validate_records(records)
    elif body.n_synthetic is not None:
        records = _synthetic_records(seed, body.n_synthetic)
    else:
        records = _synthetic_records(seed, 30)
        # prefer the original inputs summary shape when available
        summary = (
            record.inputs_summary
            if isinstance(record.inputs_summary, dict)
            else {}
        )
        record_summary = summary.get("records")
        original_rows = (
            record_summary.get("rows")
            if isinstance(record_summary, dict)
            else None
        )
        if isinstance(original_rows, int) and original_rows > 0:
            records = _synthetic_records(seed, min(original_rows, 30))
    if len(resolved.nodes) > (
        _MAX_NODES_SYNC if body.mode == "sync" else _MAX_NODES_JOB
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                f"a {body.mode}-mode replay is bounded to "
                f"{(_MAX_NODES_SYNC if body.mode == 'sync' else _MAX_NODES_JOB)}"
                " nodes"
            ),
        )

    persistence = _optional_persistence(request)
    if body.mode == "sync":
        new_run = _ENGINE.execute(
            resolved,
            initial_inputs={"records": records},
            seed=seed,
            use_cache=body.use_cache,
            capture_outputs=True,
        )
        _persist_run(persistence, new_run)
        return {"mode": "sync", "replayed_from": run_id, "run": new_run.public()}

    manager = request.app.state.job_manager

    def _job_body(
        cancel_event: Any = None,
        job_id: str | None = None,
    ) -> dict[str, Any]:
        def _progress(done: int, total: int, node_id: str, state: str) -> None:
            if job_id:
                manager.report_progress(
                    job_id,
                    int(100 * done // max(total, 1)),
                    stage=f"node {done}/{total}: {node_id} {state}",
                )

        new_run = _ENGINE.execute(
            resolved,
            initial_inputs={"records": records},
            seed=seed,
            cancel_event=cancel_event,
            progress=_progress,
            use_cache=body.use_cache,
            capture_outputs=True,
        )
        _persist_run(persistence, new_run)
        return new_run.public()

    job = manager.submit(
        operation="workflow.run",
        workspace="workflow",
        fn=_job_body,
        configuration={
            "workflow": resolved.name,
            "replayed_from": run_id,
            "mode": "job",
            "nodes": len(resolved.nodes),
            "seed": seed,
            "spec_digest": resolved.canonical_digest(),
        },
        expensive=True,
    )
    return {
        "mode": "job",
        "replayed_from": run_id,
        "job_id": job.job_id,
        "job_state": job.state.value,
    }

"""``/api/v1/datasets`` — the Datasets workspace's API surface
(part10's queued row: datasets + the file **upload** contract).

The science is 100% the existing backend:
:func:`pharmaml.data.load_dataset` (target auto-detection, task
inference, non-numeric column policy), ``profile_frame`` and
``split_table`` (stratified splits).  Nothing is reimplemented here.

Upload contract (the Phase-Eight preview delivered with this row):

* multipart ``POST /api/v1/datasets`` — one CSV/TSV/TXT/XLSX file per
  request, size-capped (:data:`MAX_UPLOAD_BYTES`), extension-checked,
  parsed by the REAL reader, registered in the session store, and
  answered with a JSON-safe view (shape, columns, dtypes, target,
  task, classes, preview rows).  ``mode="job"`` runs the parse through
  the JobManager exactly like the chemistry routes.
"""

from __future__ import annotations

import gzip
import hashlib
import json
import tempfile
from math import ceil
from pathlib import Path
from typing import Any, Literal

import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field, StrictInt

from pharmaml.chem.converters import prepare_pic50_dataset, sdf_to_table, smi_to_csv
from pharmaml.chem.csv_standardize import detect_smiles_column
from pharmaml.data import load_dataset, split_table
from pharmaml.data_profiling import profile_frame
from pharmaml.data_quality import data_quality_report
from pharmaml.exceptions import DataValidationError
from pharmaml.ml.feature_selection import top_k_report
from pharmaml.utils.io import safe_filename, write_table

# part29 Phase H — the splits engine (the measured 342 ms sklearn chain
# through pharmaml.ml.splits) is DEFERRED to first call: the first
# /datasets/{id}/split request pays the one-time import; the catalog,
# upload and preview lanes never need it.
from ..audit import AuditStore
from ..jobs import CancelledJob
from ..stores import MAX_UPLOAD_BYTES, DatasetStore, frame_payload, json_safe

router = APIRouter(prefix="/datasets", tags=["datasets"])

#: part25 Phase 9 — the bulk lane's per-request bound (a readable
#: batch, not a dump; mirrors the sibling caps).
MAX_BULK_IDS = 100

#: The reader's documented file families (load_dataset's own contract).
ALLOWED_UPLOAD_SUFFIXES = {".csv", ".tsv", ".txt", ".xlsx", ".xls", ".xlsm"}

#: DS-4 — the molecule file families the REAL converters ship:
#: ``chem/converters.py``'s ``sdf_to_table`` (SDF/MOL through RDKit's
#: SDMolSupplier: title -> ``name``, SD properties -> typed columns,
#: the canonical SMILES column, the unparseable-record accounting) and
#: ``smi_to_csv`` (the streamed ``<SMILES> <ID>`` reader). The lane
#: converts to the tabular form FIRST, then registers through the SAME
#: DatasetRecord path every table upload takes (one ingest contract,
#: however the compounds arrived).
MOLECULE_UPLOAD_FORMATS = {"sdf", "mol", "smi"}


def _molecule_format(filename: str) -> str | None:
    """The molecule lane's format for a filename, else ``None``.

    ``.sdf.gz`` is the gzipped SDF (a double suffix — ``Path.suffix``
    alone would see only ``.gz`` and 415 it); ``.mol`` is a
    single-record SD file (SDMolSupplier reads both shapes).
    """
    lower = filename.lower()
    if lower.endswith(".sdf.gz"):
        return "sdf-gz"
    suffix = Path(lower).suffix
    if suffix in {f".{fmt}" for fmt in MOLECULE_UPLOAD_FORMATS}:
        return suffix[1:]
    return None

MAX_PREVIEW_ROWS = 500


class ProfileRequest(BaseModel):
    mode: Literal["job", "sync"] = "sync"


class QualityRequest(BaseModel):
    """The §15.4 scan's knobs: column overrides + execution mode.

    ``smiles_column`` left null = the honest auto-detection; an
    explicit name overrides it (an empty string disables the
    chemistry pair). ``target`` left null = the record's own target.
    """

    smiles_column: str | None = None
    target: str | None = None
    mode: Literal["job", "sync"] = "sync"


class SplitRequest(BaseModel):
    """The split lane's knobs (DS-1: the engine's strategy vocabulary).

    ``strategy=None`` keeps the legacy ``split_table`` path exactly as
    it has always answered (the ``stratify`` boolean decides random vs
    stratified, with target auto-detection). Setting ``strategy``
    routes the split through :func:`pharmaml.ml.splits.split_indices`
    -- the same engine the CLI and the ML templates already use --
    adding the scaffold (Bemis-Murcko groups held out whole), group
    (explicit labels), kennard_stone and temporal strategies the
    legacy lane cannot express. ``smiles_column`` is the scaffold
    lane's input (auto-detected when omitted); ``group_column`` is the
    group lane's input (required there, never guessed).
    """

    target: str | None = None
    test_size: float = Field(default=0.2, gt=0.0, lt=1.0)
    val_size: float | None = Field(default=None, gt=0.0, lt=1.0)
    stratify: bool = True
    random_state: int = 42
    strategy: Literal["random", "stratified", "scaffold", "group", "kennard_stone", "temporal"] | None = None
    smiles_column: str | None = None
    group_column: str | None = None
    mode: Literal["job", "sync"] = "sync"


# DS-5 — the endpoint-preparation request: the engine's own knobs,
# verbatim (``chem/converters.py``'s ``prepare_pic50_dataset``
# contract -- nothing re-declared, nothing re-defaulted). ``unit``'s
# Literal is the engine's own scale dict; ``aggregate`` its own
# duplicate-resolution vocabulary; ``upper_limit`` its own magnitude
# cap (the engine validates finite-and-positive itself -- the honest
# 422 surfaces the engine's own message, never pydantic's).
class EndpointRequest(BaseModel):
    """``POST /{dataset_id}/endpoint`` -- the pIC50/pKi target prep.

    ``value_column`` left null = the engine's own candidate list (the
    upload's ``EC50 (nM)`` / ``IC50_nM`` / bare spellings); an
    explicit name must exist (the engine names every column it
    tried). ``smiles_column`` the same (``Ligand SMILES`` first).
    """

    value_column: str | None = None
    smiles_column: str | None = None
    unit: Literal["M", "mM", "uM", "µM", "nM", "pM"] = "nM"
    out_col: str = "pEC50"
    aggregate: Literal["median", "mean", "first", "keep"] = "median"
    upper_limit: float = 1e9
    mode: Literal["job", "sync"] = "sync"


def _molecule_frame(path: Path, fmt: str, tmp: Path) -> tuple[pd.DataFrame, dict]:
    """DS-4: a molecule file to a frame, through the REAL converters.

    Returns the frame plus the honest ``molecule_ingestion`` block that
    rides the record's ``derived`` provenance: the format, the total
    record count, the dropped (unparseable) count — never a silent
    drop — and which column carries the canonical SMILES the rest of
    the toolkit (descriptors, fingerprints, docking) consumes. The
    ``.smi`` reader streams lines without validating them as SMILES;
    the block says so instead of claiming a parse it did not do.
    """
    if fmt == "smi":
        smi_csv = tmp / "smi-converted.csv"
        smi_to_csv(path, smi_csv)
        frame = pd.read_csv(smi_csv, encoding="utf-8-sig")
        ingestion = {
            # part27 Phase 15 (r688) — the owning workflow rides the
            # derived provenance (the ownership guard's approved shape)
            "workflow": "datasets",
            "kind": "molecule-ingestion",
            "format": "smi",
            "records_total": len(frame),
            "records_dropped": 0,
            "smiles_column": "SMILES",
            "note": (
                "the streamed <SMILES> <ID> reader; lines are not "
                "validated as SMILES at ingest (the chemistry lanes "
                "validate at use)"
            ),
        }
        return frame, ingestion

    source = path
    if fmt == "sdf-gz":
        plain = tmp / "upload.sdf"
        with gzip.open(path, "rb") as compressed, open(plain, "wb") as out:
            out.write(compressed.read())
        source = plain
    frame = sdf_to_table(source)
    dropped = int(frame.attrs.get("sdf_dropped_records", 0))
    total = int(frame.attrs.get("sdf_total_records", len(frame)))
    ingestion = {
        # part27 Phase 15 (r688) — the owning workflow rides the
        # derived provenance (the ownership guard's approved shape)
        "workflow": "datasets",
        "kind": "molecule-ingestion",
        "format": fmt,
        "records_total": total,
        "records_dropped": dropped,
        "smiles_column": "SMILES",
        "note": (
            "sdf_to_table: canonical SMILES + the ``name`` title column "
            "+ every SD property as a typed column; unparseable "
            "records are counted, never silently dropped"
        ),
    }
    return frame, ingestion


def _load_and_register(
    data: bytes,
    suffix: str,
    name: str,
    source_filename: str,
    target: str | None,
    task: str | None,
    store: DatasetStore,
    cancel_event=None,
) -> dict:
    """Job body/sync body: parse via the REAL loader, register, view.

    DS-4: a molecule-format upload (SDF / MOL / SMI / gzipped SDF)
    converts to the tabular form through the REAL converters first
    (:func:`_molecule_frame`), then takes the SAME ``load_dataset`` +
    ``store.register`` path every table upload takes — one ingest
    contract, however the compounds arrived. The ingestion accounting
    rides ``derived`` (durable in the persisted view), never a silent
    record drop.
    """
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the parse stage.")
    fmt = _molecule_format(source_filename)
    derived: dict | None = None
    with tempfile.TemporaryDirectory(prefix="pharmaml-ds-") as tmp_str:
        tmp = Path(tmp_str)
        path = tmp / f"upload{suffix}"
        path.write_bytes(data)
        if fmt is not None:
            frame, ingestion = _molecule_frame(path, fmt, tmp)
            table_csv = tmp / "converted.csv"
            write_table(frame, table_csv)
            dataset = load_dataset(table_csv, target=target, task=task)
            derived = ingestion
        else:
            dataset = load_dataset(path, target=target, task=task)
    record = store.register(
        dataset, name=name, source_bytes=len(data),
        source_filename=source_filename,
        raw_bytes=data,  # part11 Phase Eleven: durable write-through
        derived=derived,
    )
    return record.view(preview_rows=10)


def _profile_body(frame: pd.DataFrame, cancel_event=None) -> dict:
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the profile stage.")
    return {"profile": json_safe(profile_frame(frame))}


def _quality_body(
    frame: pd.DataFrame,
    target: str | None,
    smiles_column: str | None,
    cancel_event=None,
) -> dict:
    """Job body/sync body: the read-only §15.4 report.

    ``smiles_column`` passes through raw: ``None`` = auto-detection,
    ``""`` = the explicit disable, any other string = the override
    (the engine's own documented contract).
    """
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the quality stage.")
    return {
        "quality": json_safe(
            data_quality_report(
                frame, target=target, smiles_column=smiles_column
            )
        )
    }


def _side_view(frame: pd.DataFrame, target: str | None) -> dict:
    view: dict = {"rows": len(frame), "columns": [str(c) for c in frame.columns]}
    if target is not None and target in frame.columns:
        counts = frame[target].value_counts()
        if len(counts) <= 20:  # label-like target: show the balance
            view["target_balance"] = json_safe(
                {str(k): int(v) for k, v in counts.items()}
            )
    view["preview"] = frame_payload(frame, 3)
    return view


def _split_body(
    frame: pd.DataFrame,
    target: str | None,
    test_size: float,
    val_size: float | None,
    stratify: bool,
    random_state: int,
    strategy: str | None = None,
    smiles_column: str | None = None,
    group_column: str | None = None,
    cancel_event=None,
) -> dict:
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the split stage.")
    if strategy is not None:
        return _strategy_split(
            frame,
            target=target,
            strategy=strategy,
            test_size=test_size,
            val_size=val_size,
            random_state=random_state,
            smiles_column=smiles_column,
            group_column=group_column,
        )
    result = split_table(
        frame=frame,
        target=target,
        test_size=test_size,
        val_size=val_size,
        stratify=stratify,
        random_state=random_state,
    )
    sides = {name: _side_view(fr, result.target)
             for name, fr in result.sides().items()}
    return {
        "target": result.target,
        "stratified": result.stratified,
        "random_state": result.random_state,
        "strategy": None,
        "sides": sides,
        "n_rows": len(frame),
        "group_census": None,
    }


def _strategy_split(
    frame: pd.DataFrame,
    *,
    target: str | None,
    strategy: str,
    test_size: float,
    val_size: float | None,
    random_state: int,
    smiles_column: str | None,
    group_column: str | None,
) -> dict:
    """The DS-1 strategy lane: one frame, one honest strategy split.

    Splits the frame through :func:`pharmaml.ml.splits.split_indices`
    -- the same engine the CLI and the in-backend workflow templates
    use -- instead of the legacy ``split_table`` boolean. The response
    keeps the legacy sides-view shape and adds ``strategy`` /
    ``smiles_column`` / ``group_column`` / ``group_census`` fields. The
    optional val side is carved by a SECOND pass of the same strategy
    over the train remainder: each pass only ever moves whole
    scaffold/group cohorts, so groups stay intact across all three
    sides. The census reports each side's group count, its eight
    largest cohorts, and the ``shared_groups`` list -- which must be
    empty for scaffold/group (a shared entry is a leakage verdict, not
    a warning).
    """
    # part29 Phase H — the deferred splits engine (first call pays the
    # one-time sklearn import; the names keep every use-site identical)
    from pharmaml.ml.splits import SPLIT_STRATEGIES, scaffold_groups, split_indices

    if strategy not in SPLIT_STRATEGIES:
        raise DataValidationError(
            f"unknown split strategy {strategy!r} -- valid strategies: "
            + ", ".join(SPLIT_STRATEGIES)
        )
    n = len(frame)

    # -- prerequisites: honest 422s, never guesses --------------------
    if target is not None and target not in frame.columns:
        raise DataValidationError(
            f"target column {target!r} not found; available: "
            f"{[str(c) for c in frame.columns][:20]}"
        )
    if strategy == "stratified" and target is None:
        raise DataValidationError(
            "the 'stratified' strategy needs a target column "
            "(the legacy stratify lane auto-detects; pick the target "
            "explicitly here)"
        )
    smiles_col: str | None = None
    if strategy == "scaffold":
        smiles_col = smiles_column
        if smiles_col is None:
            # the same auto-pick the §15.4 quality card uses; raises
            # DataValidationError naming every column it tried
            smiles_col = detect_smiles_column(frame)
        elif smiles_col not in frame.columns:
            raise DataValidationError(
                f"smiles column {smiles_col!r} not found; available: "
                f"{[str(c) for c in frame.columns][:20]}"
            )
    group_col: str | None = None
    if strategy == "group":
        group_col = group_column
        if group_col is None:
            raise DataValidationError(
                "the 'group' strategy needs an explicit group_column "
                "(group labels are never guessed)"
            )
        if group_col not in frame.columns:
            raise DataValidationError(
                f"group column {group_col!r} not found; available: "
                f"{[str(c) for c in frame.columns][:20]}"
            )
    feature_cols: list[str] = []
    if strategy == "kennard_stone":
        feature_cols = [
            str(c)
            for c in frame.columns
            if str(c) != target and pd.api.types.is_numeric_dtype(frame[c])
        ]
        if not feature_cols:
            raise DataValidationError(
                "kennard_stone needs at least one numeric feature column "
                "(distances are computed on the numeric matrix)"
            )

    def _engine(sub: pd.DataFrame, frac: float):
        """One engine call over a sub-frame (positional, never index)."""
        if strategy == "kennard_stone":
            X: object = sub[feature_cols].to_numpy(dtype=float)
        else:
            X = sub
        y: object = sub[target].to_numpy() if strategy == "stratified" else None
        smiles = (
            [str(v) for v in sub[smiles_col].tolist()]
            if strategy == "scaffold"
            else None
        )
        groups = sub[group_col].tolist() if strategy == "group" else None
        return split_indices(
            X=X,
            y=y,
            strategy=strategy,
            test_size=frac,
            random_state=random_state,
            smiles=smiles,
            groups=groups,
        )

    train_idx, test_idx = _engine(frame, test_size)
    train_frame = frame.iloc[train_idx]
    test_frame = frame.iloc[test_idx]
    val_frame = None
    if val_size is not None:
        n_val_target = ceil(val_size * n)
        frac_val = n_val_target / max(len(train_frame), 1)
        if not 0.0 < frac_val < 1.0:
            raise DataValidationError(
                f"val_size={val_size} leaves no rows to train after the "
                f"test carve (train remainder is {len(train_frame)} rows)"
            )
        tr2_idx, val_idx = _engine(train_frame, frac_val)
        val_frame = train_frame.iloc[val_idx]
        train_frame = train_frame.iloc[tr2_idx]

    sides: dict[str, pd.DataFrame] = {"train": train_frame}
    if val_frame is not None:
        sides["val"] = val_frame
    sides["test"] = test_frame

    response: dict = {
        "target": target,
        "stratified": strategy == "stratified",
        "random_state": random_state,
        "strategy": strategy,
        "smiles_column": smiles_col,
        "group_column": group_col,
        "sides": {name: _side_view(fr, target) for name, fr in sides.items()},
        "n_rows": n,
        "group_census": None,
    }

    if strategy in ("scaffold", "group"):
        per_side: dict[str, dict[str, int]] = {}
        for name, fr in sides.items():
            if strategy == "scaffold":
                keys = scaffold_groups(
                    [str(v) for v in fr[smiles_col].tolist()]
                )
            else:
                keys = [str(v) for v in fr[group_col].tolist()]
            counts: dict[str, int] = {}
            for key in keys:
                counts[key] = counts.get(key, 0) + 1
            per_side[name] = counts
        shared: set[str] = set()
        names = list(per_side)
        for i, a in enumerate(names):
            for b in names[i + 1:]:
                shared |= set(per_side[a]) & set(per_side[b])
        census: dict[str, object] = {
            name: {
                "n_groups": len(counts),
                "top_groups": [
                    [key, count]
                    for key, count in sorted(
                        counts.items(), key=lambda kv: (-kv[1], kv[0])
                    )[:8]
                ],
            }
            for name, counts in per_side.items()
        }
        census["shared_groups"] = sorted(shared)
        response["group_census"] = census
    return response


@router.post("")
async def upload_dataset(
    request: Request,
    file: UploadFile = File(..., description="CSV/TSV/TXT/XLSX table"),
    target: str | None = Form(None),
    task: str | None = Form(None),
    mode: str = Form("job"),
) -> dict:
    store: DatasetStore = request.app.state.dataset_store
    filename = file.filename or "upload.csv"
    suffix = Path(filename).suffix.lower()
    molecule_fmt = _molecule_format(filename)
    if suffix not in ALLOWED_UPLOAD_SUFFIXES and molecule_fmt is None:
        raise HTTPException(
            status_code=415,
            detail=(
                f"Unsupported upload type {suffix or '<none>'!r}; allowed: "
                + ", ".join(sorted(ALLOWED_UPLOAD_SUFFIXES))
                + " plus molecule files .sdf / .sdf.gz / .mol / .smi"
            ),
        )
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=(
                f"Upload of {len(data)} bytes exceeds the "
                f"{MAX_UPLOAD_BYTES}-byte session cap."
            ),
        )
    if not data:
        raise HTTPException(status_code=422, detail="Empty upload.")
    name = safe_filename(Path(filename).stem) or "dataset"
    manager = request.app.state.job_manager
    if mode == "sync":
        try:
            return {
                "mode": "sync",
                "dataset": _load_and_register(
                    data, suffix, name, filename, target, task, store
                ),
            }
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    record = manager.submit(
        "datasets.load",
        "datasets",
        _load_and_register,
        configuration={
            "filename": filename,
            "size_bytes": len(data),
            "target": target,
            "task": task,
        },
        data=data,
        suffix=suffix,
        name=name,
        source_filename=filename,
        target=target,
        task=task,
        store=store,
    )
    return {"mode": "job", "job": record.public()}


@router.get("")
def list_datasets(request: Request) -> dict:
    store: DatasetStore = request.app.state.dataset_store
    return {"datasets": store.list()}


# ----------------------------------------------------------------------
# part25 Phase 9 — the managed bulk lifecycle (soft delete / trash /
# restore / the two-step purge) + the dependency preview.
# ----------------------------------------------------------------------


class BulkDatasetDeleteRequest(BaseModel):
    """The bulk-delete request: validated, bounded, explicit.

    ``mode="soft"`` moves each dataset to the trash (restorable; the
    default).  ``mode="purge"`` permanently removes TRASHED datasets
    and requires ``confirm_purge=true`` — the second confirmation
    (the UI's double-confirm and the API's own guard).
    """

    dataset_ids: list[str] = Field(min_length=1, max_length=MAX_BULK_IDS)
    mode: Literal["soft", "purge"] = "soft"
    confirm_purge: bool = False


class BulkDatasetRestoreRequest(BaseModel):
    dataset_ids: list[str] = Field(min_length=1, max_length=MAX_BULK_IDS)


def _dataset_dependencies(request: Request, dataset_id: str) -> dict:
    """The dependency preview for ONE dataset — what references it
    and will therefore SURVIVE its deletion (the no-cascade rule:
    deleting a dataset never deletes a model, a run, an artifact or
    another dataset's derived frame)."""
    model_store = request.app.state.model_store
    run_store = request.app.state.run_store
    artifact_store = request.app.state.artifact_store
    models = [
        {"model_id": m["model_id"], "name": m["name"]}
        for m in model_store.list()
        if m.get("dataset_id") == dataset_id
    ]
    runs = [
        {"run_id": r["run_id"], "family": r["family"], "status": r["status"]}
        for r in run_store.list(limit=200)
        if r.get("dataset_id") == dataset_id
    ]
    artifacts = [
        {"artifact_id": a["artifact_id"], "kind": a["kind"]}
        for a in artifact_store.list(dataset_id=dataset_id)
    ]
    persistence = request.app.state.persistence
    source_file = {
        "present": (
            persistence.load_dataset_source(dataset_id) is not None
            if persistence is not None
            else False
        ),
        "note": (
            "the durable vault copy is removed only by the permanent "
            "purge; the soft delete keeps it for the restore"
        ),
    }
    return {
        "models": models,
        "runs": runs,
        "artifacts": artifacts,
        "source_file": source_file,
        "cascade_policy": (
            "deleting this dataset never deletes these records — they "
            "keep their honest references (a restored dataset relinks)"
        ),
    }


@router.get("/trash")
def list_dataset_trash(request: Request) -> dict:
    """The trashed datasets (restorable; the Phase-9 trash view)."""
    store: DatasetStore = request.app.state.dataset_store
    items = store.list_trash()
    return {"datasets": items, "count": len(items)}


@router.post("/bulk-delete")
def bulk_delete_datasets(req: BulkDatasetDeleteRequest, request: Request) -> dict:
    """The validated, idempotent, per-ID-outcome bulk delete.

    Duplicates in the request are collapsed (and reported); unknown
    IDs are reported per-ID (never a blanket 404 — a batch is a
    partial-success contract); the per-ID outcomes are explicit
    (``deleted`` / ``already_deleted`` / ``blocked`` / ``unknown``).
    Every action is audited per ID.  The dependency preview rides the
    answer so the UI can show exactly what SURVIVED.
    """
    if req.mode == "purge" and not req.confirm_purge:
        raise HTTPException(
            status_code=422,
            detail=(
                "the permanent purge requires the explicit second "
                "confirmation (confirm_purge=true)"
            ),
        )
    store: DatasetStore = request.app.state.dataset_store
    audit: AuditStore = request.app.state.audit_store
    # duplicates: collapsed + reported (the caller sees them)
    seen: dict[str, int] = {}
    for dataset_id in req.dataset_ids:
        seen[dataset_id] = seen.get(dataset_id, 0) + 1
    duplicates = sorted(k for k, n in seen.items() if n > 1)
    unique_ids = list(seen.keys())
    # the dependency previews are computed BEFORE the mutation (the
    # UI's confirmation dialog and the answer's summary share them)
    dependencies = {
        dataset_id: _dataset_dependencies(request, dataset_id)
        for dataset_id in unique_ids
        if store.get_any(dataset_id) is not None
    }
    action = "soft_delete" if req.mode == "soft" else "purge"
    outcomes = store.bulk_lifecycle(unique_ids, action)
    for row in outcomes:
        audit.record(
            f"dataset.{req.mode}_delete",
            "dataset",
            row["dataset_id"],
            detail={
                "outcome": row["outcome"],
                "mode": req.mode,
                "dependencies": dependencies.get(row["dataset_id"]),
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
def bulk_restore_datasets(
    req: BulkDatasetRestoreRequest, request: Request
) -> dict:
    """The undo lane: bring trashed datasets back (idempotent,
    per-ID outcomes, audited)."""
    store: DatasetStore = request.app.state.dataset_store
    audit: AuditStore = request.app.state.audit_store
    seen: dict[str, int] = {}
    for dataset_id in req.dataset_ids:
        seen[dataset_id] = seen.get(dataset_id, 0) + 1
    duplicates = sorted(k for k, n in seen.items() if n > 1)
    unique_ids = list(seen.keys())
    outcomes = store.bulk_lifecycle(unique_ids, "restore")
    for row in outcomes:
        audit.record(
            "dataset.restore",
            "dataset",
            row["dataset_id"],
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


class BulkPreviewRequest(BaseModel):
    """The pre-execution confirmation surface's request (REQ-37).

    The SAME validated shape the bulk-delete lane rides (the mode it
    will preview), without the purge confirmation — a preview never
    mutates anything.
    """

    dataset_ids: list[str] = Field(min_length=1, max_length=MAX_BULK_IDS)
    mode: Literal["soft", "purge"] = "soft"


@router.post("/bulk-preview")
def bulk_preview_datasets(req: BulkPreviewRequest, request: Request) -> dict:
    """The pre-execution names + dependencies preview (REQ-37).

    What the bulk action WOULD do, computed BEFORE any mutation: each
    dataset's own name, its trash state, the dependency counts (what
    SURVIVES the deletion — the no-cascade rule), the per-mode
    reversibility verdict, and whether the id is actionable at all in
    this mode (a live id under ``soft``, an already-trashed id under
    ``purge``; the wrong-state and unknown ids are named honestly,
    never silently skipped).  Read-only by design — the bulk-delete
    lane stays the only mutation.
    """
    store: DatasetStore = request.app.state.dataset_store
    seen: dict[str, int] = {}
    for dataset_id in req.dataset_ids:
        seen[dataset_id] = seen.get(dataset_id, 0) + 1
    duplicates = sorted(k for k, n in seen.items() if n > 1)
    unique_ids = list(seen.keys())
    rows: list[dict] = []
    n_actionable = 0
    for dataset_id in unique_ids:
        record = store.get_any(dataset_id)
        if record is None:
            rows.append(
                {
                    "dataset_id": dataset_id,
                    "name": None,
                    "known": False,
                    "in_trash": False,
                    "actionable": False,
                    "reason": "unknown dataset id (nothing by that id "
                    "is registered in this session)",
                    "n_models": 0,
                    "n_runs": 0,
                    "n_artifacts": 0,
                    "n_rows": 0,
                }
            )
            continue
        deps = _dataset_dependencies(request, dataset_id)
        in_trash = record.deleted_at is not None
        actionable = (
            not in_trash if req.mode == "soft" else in_trash
        )
        if actionable:
            n_actionable += 1
        reason = (
            "already in the trash (soft delete is a no-op; the purge "
            "mode is the actionable one)"
            if in_trash and req.mode == "soft"
            else (
                "live (the purge only removes trashed datasets — "
                "soft-delete it first)"
                if not in_trash and req.mode == "purge"
                else None
            )
        )
        rows.append(
            {
                "dataset_id": dataset_id,
                "name": record.name,
                "known": True,
                "in_trash": in_trash,
                "actionable": actionable,
                "reason": reason,
                "n_models": len(deps["models"]),
                "n_runs": len(deps["runs"]),
                "n_artifacts": len(deps["artifacts"]),
                "n_rows": int(record.frame.shape[0]),
            }
        )
    return {
        "action": "bulk-preview",
        "mode": req.mode,
        "rows": rows,
        "n_ids": len(unique_ids),
        "n_actionable": n_actionable,
        "reversibility": (
            "every soft deletion is restorable from the trash "
            "(deleted_at keeps its timestamp; the vault copy survives)"
            if req.mode == "soft"
            else "the purge is PERMANENT — trashed datasets and their "
            "vault copies are removed for good (the surviving models/"
            "runs/artifacts keep their honest references)"
        ),
        "duplicates": duplicates,
        "cascade_policy": (
            "deleting a dataset never deletes the records that "
            "reference it — the preview names them and they survive"
        ),
    }


@router.get("/{dataset_id}")
def dataset_view(dataset_id: str, request: Request) -> dict:
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    return record.view(preview_rows=10)


@router.get("/{dataset_id}/dependencies")
def dataset_dependencies(dataset_id: str, request: Request) -> dict:
    """The Phase-9 dependency preview for one dataset (live OR
    trashed): the models trained on it, the runs that used it, the
    artifacts derived from it and the source-file state — what will
    SURVIVE its deletion (nothing cascades)."""
    store: DatasetStore = request.app.state.dataset_store
    record = store.get_any(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    payload = _dataset_dependencies(request, dataset_id)
    payload["dataset_id"] = dataset_id
    payload["name"] = record.name
    payload["in_trash"] = record.deleted_at is not None
    return payload


@router.get("/{dataset_id}/preview")
def dataset_preview(
    dataset_id: str,
    request: Request,
    limit: int = 10,
) -> dict:
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if not 1 <= limit <= MAX_PREVIEW_ROWS:
        raise HTTPException(
            status_code=422,
            detail=f"limit must be in [1, {MAX_PREVIEW_ROWS}].",
        )
    return frame_payload(record.frame, limit)


#: The chemistry engine's own request cap (``DescriptorsRequest.smiles``
#: / ``FingerprintsRequest.smiles`` ``max_length`` in routes/chemistry.py)
#: — the single limit this route's bound mirrors, so the GUI feeds the
#: chemistry step inside the engine's own documented ceiling (§11.1's
#: Descriptor/Fingerprint stage) instead of shipping an unbounded column.
CHEMISTRY_MAX_SMILES = 500


@router.get("/{dataset_id}/column/{column}")
def dataset_column(
    dataset_id: str,
    column: str,
    request: Request,
    limit: int = CHEMISTRY_MAX_SMILES,
) -> dict:
    """One column's values — the §11.1 chemistry-stage bridge.

    Bounded by the chemistry request models' own ``max_length`` cap and
    explicit about it: ``n_rows`` + ``truncated`` state the dataset's
    real size so a bounded view never masquerades as the whole column
    (§17.3's "a display limit must never silently truncate" rule).
    Values ride ``json_safe`` (NaN/Inf → ``null``).
    """
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if column not in [str(c) for c in record.frame.columns]:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown column {column!r}.",
        )
    if not 1 <= limit <= CHEMISTRY_MAX_SMILES:
        raise HTTPException(
            status_code=422,
            detail=f"limit must be in [1, {CHEMISTRY_MAX_SMILES}].",
        )
    series = record.frame[column]
    values = [json_safe(v) for v in series.iloc[:limit].tolist()]
    return {
        "column": column,
        "dtype": str(series.dtype),
        "n_rows": len(series),
        "returned": len(values),
        "truncated": len(series) > limit,
        "values": values,
    }


#: part33 Phase 3.1 (VIZ-01) — the aligned batch lane's own bounds: a
#: chart-preview pull, bounded and disclosed (§17.3), never a dump.
MAX_BATCH_COLUMNS = 12
MAX_BATCH_ROWS = 2000
DEFAULT_BATCH_ROWS = 1000

#: the honest schema kinds ``kinds`` may carry — the stat lanes use
#: them to select numeric columns only, never a fabricated cast.
BATCH_COLUMN_KINDS = ("numeric", "integer", "boolean", "string", "datetime", "other")


def _dtype_kind(dtype) -> str:
    """The honest schema kind for one column's dtype (no inference)."""
    if pd.api.types.is_bool_dtype(dtype):
        return "boolean"
    if pd.api.types.is_integer_dtype(dtype):
        return "integer"
    if pd.api.types.is_numeric_dtype(dtype):
        return "numeric"
    if pd.api.types.is_datetime64_any_dtype(dtype):
        return "datetime"
    if pd.api.types.is_string_dtype(dtype):
        return "string"
    return "other"


class ColumnsBatchRequest(BaseModel):
    """The aligned batch pull's body (part33 Phase 3.1, VIZ-01).

    ``columns`` — 1..12 registered column names, duplicates refused.
    ``limit`` — the deterministic chart-preview bound (1..2000,
    default 1000); the answer's ``truncated``/``n_rows``/``returned``
    name every exclusion so a bounded view never masquerades as the
    whole dataset.
    """

    columns: list[str] = Field(min_length=1, max_length=MAX_BATCH_COLUMNS)
    limit: int = DEFAULT_BATCH_ROWS


@router.post("/{dataset_id}/columns/batch")
def dataset_columns_batch(
    dataset_id: str, req: ColumnsBatchRequest, request: Request
) -> dict:
    """Several registered columns in ONE aligned, bounded pull — the
    part33 Phase 3.1 (VIZ-01) contract the VisualizationPage's
    regression-pair and matrix pulls ride: the original row order rides
    ``row_index``, every column carries its own null mask over the SAME
    rows, and the schema metadata (``dtypes`` + ``kinds``) lets the stat
    lanes pick numeric columns honestly.  Columns assembled from this
    one answer keep row identity — never from separately truncated
    single-column pulls.  The §11.1 single-column bridge keeps its
    contract for the one-dimensional kinds.
    """
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if len(set(req.columns)) != len(req.columns):
        raise HTTPException(
            status_code=422,
            detail="columns must not contain duplicates.",
        )
    if not 1 <= req.limit <= MAX_BATCH_ROWS:
        raise HTTPException(
            status_code=422,
            detail=f"limit must be in [1, {MAX_BATCH_ROWS}].",
        )
    frame_columns = [str(c) for c in record.frame.columns]
    unknown = [c for c in req.columns if c not in frame_columns]
    if unknown:
        raise HTTPException(
            status_code=404,
            detail=(
                "Unknown column(s): "
                + ", ".join(repr(c) for c in unknown)
                + "."
            ),
        )
    row_index = list(range(len(record.frame)))[: req.limit]
    values: dict = {}
    null_masks: dict = {}
    null_counts: dict = {}
    dtypes: dict = {}
    kinds: dict = {}
    for column in req.columns:
        series = record.frame[column]
        column_values = [json_safe(v) for v in series.iloc[: req.limit].tolist()]
        values[column] = column_values
        null_masks[column] = [v is None for v in column_values]
        null_counts[column] = sum(1 for v in column_values if v is None)
        dtypes[column] = str(series.dtype)
        kinds[column] = _dtype_kind(series.dtype)
    return {
        "dataset_id": dataset_id,
        "columns": list(req.columns),
        "dtypes": dtypes,
        "kinds": kinds,
        "n_rows": len(record.frame),
        "returned": len(row_index),
        "truncated": len(record.frame) > req.limit,
        "row_index": row_index,
        "values": values,
        "null_masks": null_masks,
        "null_counts": null_counts,
    }


#: The merged freebuff lane's request bound (ordered columns per request).
#: The six StatPlots kinds need at most nine columns; 40 leaves room for
#: wider explorations without allowing an unbounded fan-out.
COLUMNS_LANE_MAX_COLUMNS = 40
#: Mirror of the stat lane's own point window (StatRequest / statplots.py).
BATCH_MAX_ROWS = 5000


class DatasetColumnsRequest(BaseModel):
    """Ordered, bounded multi-column retrieval from one dataset."""

    columns: list[str] = Field(min_length=1, max_length=COLUMNS_LANE_MAX_COLUMNS)
    limit: int = Field(default=BATCH_MAX_ROWS, ge=1, le=BATCH_MAX_ROWS)
    sampling: Literal["head", "evenly"] = "evenly"


def _batch_positions(
    n_rows: int, limit: int, sampling: str
) -> tuple[list[int], str]:
    """Deterministic row positions + the named sampling method."""
    if n_rows <= limit:
        return list(range(n_rows)), "none"
    if sampling == "head":
        return list(range(limit)), "head"
    if limit == 1:
        return [0], "evenly"
    step = (n_rows - 1) / (limit - 1)
    positions: list[int] = []
    last = -1
    for i in range(limit):
        pos = round(i * step)
        if pos <= last:
            pos = last + 1
        if pos >= n_rows:
            pos = n_rows - 1
        positions.append(pos)
        last = pos
    return positions, "evenly"


@router.post("/{dataset_id}/columns")
def dataset_columns(
    dataset_id: str, req: DatasetColumnsRequest, request: Request
) -> dict:
    """Ordered multi-column retrieval for the statplots dataset lane.

    One bounded request replaces the per-column fan-out: columns come
    back in the requested order with aligned null masks, original
    row-index labels and per-column schema/type/units metadata. The
    row selection is deterministic and explicit (``sampling_method`` +
    ``n_rows``/``returned``/``truncated``); the single-column bridge
    (``GET /{dataset_id}/column/{column}``) stays unchanged for the
    one-dimensional consumers.
    """
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    frame = record.frame
    known = [str(c) for c in frame.columns]
    duplicates = sorted(
        {c for c in req.columns if req.columns.count(c) > 1}
    )
    if duplicates:
        raise HTTPException(
            status_code=422,
            detail=(
                "columns lists duplicate name(s): "
                + ", ".join(repr(c) for c in duplicates)
                + " -- each column may appear once"
            ),
        )
    missing = [c for c in req.columns if c not in known]
    if missing:
        raise HTTPException(
            status_code=422,
            detail=(
                "unknown column(s): "
                + ", ".join(repr(c) for c in missing)
                + f"; the dataset has {len(known)} column(s): "
                + ", ".join(known)
            ),
        )
    n_rows = len(frame)
    if n_rows == 0:
        raise HTTPException(
            status_code=422,
            detail="the dataset has no rows to retrieve",
        )
    positions, method = _batch_positions(n_rows, req.limit, req.sampling)
    row_index = [json_safe(frame.index[pos]) for pos in positions]
    columns_meta: list[dict] = []
    values: dict[str, list] = {}
    null_masks: dict[str, list[bool]] = {}
    for name in req.columns:
        series = frame[name]
        column_values = [json_safe(series.iloc[pos]) for pos in positions]
        mask = [value is None for value in column_values]
        columns_meta.append(
            {
                "name": name,
                "dtype": str(series.dtype),
                "numeric": bool(pd.api.types.is_numeric_dtype(series)),
                "unit": None,
                "non_null": int(sum(1 for v in column_values if v is not None)),
            }
        )
        values[name] = column_values
        null_masks[name] = mask
    return {
        "dataset_id": dataset_id,
        "dataset_name": record.name,
        "columns": columns_meta,
        "n_rows": n_rows,
        "returned": len(positions),
        "truncated": n_rows > len(positions),
        "sampling_method": method,
        "row_index": row_index,
        "values": values,
        "null_masks": null_masks,
    }


class DatasetFeatureProjectionRequest(BaseModel):
    """Create an immutable derived dataset from an explicit feature subset."""

    selected_columns: list[str] = Field(min_length=1, max_length=5000)
    source_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    method: Literal["f_classif", "mutual_info", "variance", "redundancy"]
    k: StrictInt = Field(ge=1, le=5000)
    cv: StrictInt | None = Field(default=None, ge=2, le=10)
    random_state: StrictInt | None = Field(default=None, ge=0, le=2**32 - 1)
    selection_report: dict[str, Any]


@router.post("/{dataset_id}/select-features")
def project_selected_features(
    dataset_id: str,
    req: DatasetFeatureProjectionRequest,
    request: Request,
) -> dict:
    """Register a new dataset with exactly the user-approved Top-K features.

    The source is never mutated.  The expected SHA-256 binds the apply
    action to the exact dataset version whose feature-selection report was
    displayed.  Target, task, row order and cell values are preserved; the
    selected columns are kept in the user's explicit order.
    """
    store: DatasetStore = request.app.state.dataset_store
    source = store.get(dataset_id)
    if source is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if source.sha256 is None:
        raise HTTPException(
            status_code=409,
            detail="The source dataset has no registered SHA-256; a provenance-safe projection cannot be created.",
        )
    if source.sha256 != req.source_sha256:
        raise HTTPException(
            status_code=409,
            detail="The source dataset changed after feature selection. Re-run Top-K on the current dataset.",
        )
    if source.target is None or source.task is None:
        raise HTTPException(
            status_code=422,
            detail="Apply selected features requires a dataset with a registered target and task. Unsupervised selection can still be inspected without a target.",
        )
    if len(set(req.selected_columns)) != len(req.selected_columns):
        raise HTTPException(
            status_code=422,
            detail="selected_columns contains duplicate feature names.",
        )
    if len(req.selected_columns) > req.k:
        raise HTTPException(
            status_code=422,
            detail=f"Selected feature count ({len(req.selected_columns)}) exceeds the requested Top-K ({req.k}).",
        )
    target = source.target
    if target in req.selected_columns:
        raise HTTPException(
            status_code=422,
            detail="The target column cannot be selected as an input feature.",
        )
    available = set(source.X.columns)
    missing = [name for name in req.selected_columns if name not in available]
    if missing:
        raise HTTPException(
            status_code=422,
            detail=f"Unknown or non-feature column(s): {', '.join(missing[:8])}.",
        )
    if req.method in {"f_classif", "mutual_info"} and req.cv is None:
        raise HTTPException(
            status_code=422,
            detail="Supervised feature-selection provenance requires the CV fold count.",
        )
    if req.method in {"variance", "redundancy"} and req.cv is not None:
        raise HTTPException(
            status_code=422,
            detail="Unsupervised feature-selection provenance must not claim CV folds.",
        )

    # Never trust a browser-supplied selection summary. Recompute the full
    # report from the exact registered source and compare canonical JSON
    # before permitting an immutable projection to be registered.
    try:
        expected_report = top_k_report(
            source.X,
            source.y if req.method in {"f_classif", "mutual_info"} else None,
            k=req.k,
            method=req.method,
            cv=req.cv if req.cv is not None else 5,
            random_state=req.random_state,
            task=source.task,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    expected_report.update({
        "dataset_id": dataset_id,
        "source_dataset_sha256": source.sha256,
        "target": source.target,
        "task": source.task,
        "n_rows": len(source.X),
    })
    try:
        expected_report_json = json.dumps(
            expected_report,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
            allow_nan=False,
        )
        supplied_report_json = json.dumps(
            req.selection_report,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
            allow_nan=False,
        )
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=422,
            detail="The supplied Top-K report is not canonical JSON data.",
        ) from exc
    if supplied_report_json != expected_report_json:
        raise HTTPException(
            status_code=409,
            detail=(
                "The supplied Top-K report does not match a fresh calculation "
                "on the exact source dataset and requested parameters. Re-run selection."
            ),
        )
    stable_columns = expected_report.get("selected_columns")
    if not isinstance(stable_columns, list) or set(req.selected_columns) != set(stable_columns):
        raise HTTPException(
            status_code=422,
            detail=(
                "selected_columns must be exactly the stable Top-K set emitted "
                "by the verified report; order may be chosen explicitly."
            ),
        )

    selection_report_sha256 = hashlib.sha256(
        expected_report_json.encode("utf-8")
    ).hexdigest()
    # Keep source metadata/identifier columns in the derived frame, but
    # exclude them from the model matrix. Numeric identifiers can otherwise
    # be mistaken for candidate predictors after the CSV round-trip.
    feature_column_set = set(source.X.columns)
    metadata_columns = [
        str(column)
        for column in source.frame.columns
        if column != target and column not in feature_column_set
    ]
    ordered_columns = [*req.selected_columns, *metadata_columns, target]
    projected = source.frame.loc[:, ordered_columns].copy()
    if projected.empty or len(projected) != len(source.frame):
        raise HTTPException(
            status_code=422,
            detail="Feature projection would change the source row count; the derived dataset was not created.",
        )
    row_order_digest = hashlib.sha256(
        json.dumps(
            [str(index) for index in source.frame.index.tolist()],
            ensure_ascii=False,
            separators=(",", ":"),
        ).encode("utf-8")
    ).hexdigest()
    def _projected_values_sha256(frame: pd.DataFrame) -> str:
        """Hash selected values in row/column order, normalizing missing cells."""
        rows = [
            [None if pd.isna(value) else str(value) for value in row]
            for row in frame.itertuples(index=False, name=None)
        ]
        return hashlib.sha256(
            json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        ).hexdigest()

    projected_values_sha256 = _projected_values_sha256(projected)
    with tempfile.TemporaryDirectory(prefix="pharmaml-topk-") as tmp_str:
        csv_path = Path(tmp_str) / "selected-features.csv"
        projected.to_csv(csv_path, index=False)
        raw_bytes = csv_path.read_bytes()
        derived_dataset = load_dataset(
            csv_path,
            target=target,
            task=source.task,
            drop_cols=metadata_columns,
        )
    # Preserve the source's non-feature columns as metadata, not predictors.
    derived_dataset.dropped_columns = list(metadata_columns)

    # CSV transports cell values and column order, not the source table's
    # index. Restore the exact row identifiers on every Dataset view so
    # downstream ML/DL consumers retain the source alignment contract.
    source_row_index = projected.index.copy()
    derived_dataset.frame.index = source_row_index.copy()
    derived_dataset.X.index = source_row_index.copy()
    derived_dataset.y.index = source_row_index.copy()

    if len(derived_dataset.frame) != len(source.frame):
        raise HTTPException(
            status_code=422,
            detail="The derived dataset loader changed the row count; the source was left untouched.",
        )
    if list(derived_dataset.X.columns) != req.selected_columns:
        raise HTTPException(
            status_code=422,
            detail="The derived dataset feature order does not match the requested selection.",
        )
    derived_values_sha256 = _projected_values_sha256(
        derived_dataset.frame.loc[:, ordered_columns]
    )
    if derived_values_sha256 != projected_values_sha256:
        raise HTTPException(
            status_code=422,
            detail=(
                "The derived dataset changed selected values, missing cells, or row order "
                "during serialization; the source was left untouched."
            ),
        )

    source_provenance = source.derived if isinstance(source.derived, dict) else {}
    derived_dataset_sha256 = hashlib.sha256(raw_bytes).hexdigest()
    provenance = {
        "workflow": "ml",
        "kind": "feature-selected",
        "source_dataset_id": dataset_id,
        "source_dataset_sha256": source.sha256,
        "source_row_count": len(source.frame),
        "source_row_order_sha256": row_order_digest,
        "source_row_index_name": source.frame.index.name,
        "source_row_index_dtype": str(source.frame.index.dtype),
        "projected_values_sha256": projected_values_sha256,
        "derived_dataset_sha256": derived_dataset_sha256,
        "selected_columns": list(req.selected_columns),
        "target": target,
        "task": source.task,
        "selection_method": req.method,
        "selection_k": req.k,
        "selection_cv": req.cv,
        "selection_random_state": req.random_state,
        "selection_split_strategy": expected_report.get("split_strategy"),
        "selection_split_fingerprint": expected_report.get("split_fingerprint"),
        "selection_report_sha256": selection_report_sha256,
        "selection_report": expected_report,
        "feature_catalog_version": source_provenance.get("feature_catalog_version"),
        "row_order_preserved": True,
        "target_preserved": True,
        "missing_values_preserved": True,
    }
    record = store.register(
        derived_dataset,
        name=f"{source.name} (Top-{len(req.selected_columns)} features)",
        source_bytes=len(raw_bytes),
        source_filename=f"{safe_filename(source.name) or 'dataset'}-topk.csv",
        raw_bytes=raw_bytes,
        derived=provenance,
    )
    return {
        "source_dataset_id": dataset_id,
        "source_sha256": source.sha256,
        "selected_columns": list(req.selected_columns),
        "dataset": record.view(preview_rows=10),
        "provenance": provenance,
    }

@router.delete("/{dataset_id}")
def delete_dataset(dataset_id: str, request: Request) -> dict:
    store: DatasetStore = request.app.state.dataset_store
    if not store.evict(dataset_id):
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    return {"evicted": True, "dataset_id": dataset_id}


@router.post("/{dataset_id}/profile")
def profile_dataset(
    dataset_id: str, req: ProfileRequest, request: Request
) -> dict:
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if req.mode == "sync":
        return {"mode": "sync", **_profile_body(record.frame)}
    manager = request.app.state.job_manager
    job = manager.submit(
        "datasets.profile",
        "datasets",
        _profile_body,
        configuration={"dataset_id": dataset_id, "columns": len(record.frame.columns)},
        frame=record.frame,
    )
    return {"mode": "job", "job": job.public()}


@router.post("/{dataset_id}/quality")
def quality_dataset(
    dataset_id: str, req: QualityRequest, request: Request
) -> dict:
    """``POST /api/v1/datasets/{id}/quality`` -- the §15.4 scan.

    The part16 §15.4 report (SMILES/structure validation, duplicate
    detection, the leakage family, class imbalance, the pinned unit
    ranges) over one registered dataset -- read-only by
    construction: the report describes the frame, it never edits a
    user-provided cell (the ``read_only`` flag rides the payload).
    """
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    target = req.target if req.target is not None else record.target
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_quality_body(record.frame, target, req.smiles_column),
        }
    manager = request.app.state.job_manager
    job = manager.submit(
        "datasets.quality",
        "datasets",
        _quality_body,
        configuration={
            "dataset_id": dataset_id,
            "smiles_column": req.smiles_column,
            "target": target,
        },
        frame=record.frame,
        target=target,
        smiles_column=req.smiles_column,
    )
    return {"mode": "job", "job": job.public()}


@router.post("/{dataset_id}/split")
def split_dataset(
    dataset_id: str, req: SplitRequest, request: Request
) -> dict:
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    # DS-1: the strategy lane falls back to the registration-resolved
    # target when the request leaves it null (the legacy lane keeps its
    # own auto-detection inside split_table -- untouched).
    target = req.target
    if req.strategy is not None and target is None:
        target = record.target
    if req.mode == "sync":
        try:
            return {
                "mode": "sync",
                **_split_body(
                    record.frame, target, req.test_size, req.val_size,
                    req.stratify, req.random_state,
                    strategy=req.strategy,
                    smiles_column=req.smiles_column,
                    group_column=req.group_column,
                ),
            }
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except ValueError as exc:
            # sklearn's stratification boundary (e.g. the test fold is
            # smaller than the target's class count) is a user-input
            # problem, not a server fault — a clean 422, never a 500
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    manager = request.app.state.job_manager
    job = manager.submit(
        "datasets.split",
        "datasets",
        _split_body,
        configuration={
            "dataset_id": dataset_id,
            "test_size": req.test_size,
            "val_size": req.val_size,
            "stratify": req.stratify,
            "random_state": req.random_state,
            "strategy": req.strategy,
            "smiles_column": req.smiles_column,
            "group_column": req.group_column,
        },
        frame=record.frame,
        target=target,
        test_size=req.test_size,
        val_size=req.val_size,
        stratify=req.stratify,
        random_state=req.random_state,
        strategy=req.strategy,
        smiles_column=req.smiles_column,
        group_column=req.group_column,
    )
    return {"mode": "job", "job": job.public()}


def _endpoint_prepare_body(
    frame: pd.DataFrame,
    dataset_id: str,
    name: str,
    *,
    value_column: str | None,
    smiles_column: str | None,
    unit: str,
    out_col: str,
    aggregate: str,
    upper_limit: float,
    store: DatasetStore,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL endpoint engine + the derived registration.

    Runs ``chem/converters.py``'s ``prepare_pic50_dataset`` over the
    source record's frame -- never writing it: the modelling-ready
    result (one row per unique SMILES, the aggregated raw magnitude,
    the converted ``out_col``) is staged into a temp CSV and
    registered through the SAME ``load_dataset`` +
    ``DatasetStore.register`` path every upload takes (the DS-2/DS-3
    derived-dataset precedent). The ``EndpointDatasetReport`` rides
    the answer verbatim: every row that did not survive is accounted
    for by exactly one bucket -- an unconvertible row is REPORTED,
    never silently dropped.

    The derived dataset registers with ``target=out_col`` /
    ``task="regression"`` -- the row's own scientific claim: pIC50
    (not IC50) is the regression target every QSAR model expects.
    """
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the endpoint preparation.")
    result, report = prepare_pic50_dataset(
        frame,
        smiles_col=smiles_column,
        endpoint_col=value_column,
        unit=unit,
        out_col=out_col,
        upper_limit=upper_limit,
        aggregate=aggregate,
    )
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled after the endpoint preparation.")
    with tempfile.TemporaryDirectory(prefix="pharmaml-endpoint-") as tmp:
        path = Path(tmp) / "endpoint.csv"
        result.to_csv(path, index=False)
        data = path.read_bytes()
        dataset = load_dataset(path, target=out_col, task="regression")
    provenance = {
        # part27 Phase 15 (r688) — the owning workflow rides the
        # derived provenance (the ownership guard's approved shape)
        "workflow": "datasets",
        "kind": "endpoint-prepared",
        "source_dataset_id": dataset_id,
        "smiles_column": report.smiles_col,
        "endpoint_column": report.endpoint_col,
        "unit": unit,
        "out_col": out_col,
        "aggregate": aggregate,
        "upper_limit": float(upper_limit),
    }
    record = store.register(
        dataset,
        name=f"{name} ({out_col})",
        source_bytes=len(data),
        source_filename=f"{safe_filename(name) or 'dataset'}-{out_col}.csv",
        raw_bytes=data,  # the durable write-through, same as uploads
        derived=provenance,
    )
    return {
        "source_dataset_id": dataset_id,
        "dataset": record.view(),
        "report": report.as_dict(),
    }


@router.post("/{dataset_id}/endpoint")
def prepare_endpoint(
    dataset_id: str, req: EndpointRequest, request: Request
) -> dict:
    """DS-5: the potency-target preparation stage (``POST .../endpoint``).

    One frame with a SMILES side and an IC50/Ki/EC50 magnitude side
    becomes a NEW derived dataset whose target column is the
    log-transformed ``out_col`` (pIC50/pKi/pEC50 = ``-log10(value
    [M])`` with the input ``unit`` respected) -- through the REAL
    engine, with the honest per-molecule convertibility report riding
    the answer (censored ``<``/``>`` magnitudes counted, duplicates
    collapsed under the requested rule, every dropped row bucketed).
    """
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if req.mode == "sync":
        try:
            return {
                "mode": "sync",
                **_endpoint_prepare_body(
                    record.frame,
                    dataset_id,
                    record.name,
                    value_column=req.value_column,
                    smiles_column=req.smiles_column,
                    unit=req.unit,
                    out_col=req.out_col,
                    aggregate=req.aggregate,
                    upper_limit=req.upper_limit,
                    store=store,
                ),
            }
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    manager = request.app.state.job_manager
    job = manager.submit(
        "datasets.endpoint",
        "datasets",
        _endpoint_prepare_body,
        configuration={
            "dataset_id": dataset_id,
            "value_column": req.value_column,
            "smiles_column": req.smiles_column,
            "unit": req.unit,
            "out_col": req.out_col,
            "aggregate": req.aggregate,
            "upper_limit": req.upper_limit,
        },
        frame=record.frame,
        dataset_id=dataset_id,
        name=record.name,
        value_column=req.value_column,
        smiles_column=req.smiles_column,
        unit=req.unit,
        out_col=req.out_col,
        aggregate=req.aggregate,
        upper_limit=req.upper_limit,
        store=store,
    )
    return {"mode": "job", "job": job.public()}


# ------------------------------------------------------------------ dataset card


class DatasetCardRequest(BaseModel):
    """``GET /api/v1/datasets/{id}/dataset-card`` — render a dataset card."""

    dataset_id: str | None = None
    target: str | None = None
    task: str | None = None
    name: str | None = None
    fmt: str = "md"
    mode: Literal["job", "sync"] = "sync"


def _dataset_card_format(fmt: str | None) -> str:
    value = (fmt or "md").strip().lower()
    if value in {"markdown", "md", "text", "txt"}:
        return "md"
    if value in {"html", "htm"}:
        return "html"
    if value in {"json"}:
        return "json"
    if value in {"pdf"}:
        return "pdf"
    return "md"


def _dataset_card_body(req: DatasetCardRequest, request: Request) -> dict:
    dataset_id = req.dataset_id
    if not dataset_id:
        raise HTTPException(status_code=422, detail="dataset_id is required.")
    store = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")

    target = req.target if req.target is not None else record.target
    task = req.task if req.task is not None else record.task
    name = req.name if req.name is not None else record.name

    from pharmaml.ml.dataset_card import (
        build_dataset_card,
        dataset_card_html,
        dataset_card_markdown,
        dataset_card_pdf,
    )

    card = build_dataset_card(record.frame, name=name, target=target, task=task)
    markdown = dataset_card_markdown(card)
    html_text = dataset_card_html(card)

    fmt = _dataset_card_format(req.fmt)
    if fmt == "html":
        content: str | None = html_text
    elif fmt == "json":
        content = json.dumps(card, indent=2, sort_keys=True, default=str)
    else:
        content = markdown

    if fmt == "pdf":
        data = dataset_card_pdf(card)
    else:
        data = str(content).encode("utf-8")

    artifact_store = request.app.state.artifact_store
    artifact = None
    try:
        artifact = artifact_store.register(
            kind="dataset_card",
            filename=f"{name or 'dataset'}-card.{fmt}",
            content_type=(
                "text/html; charset=utf-8"
                if fmt == "html"
                else "application/json"
                if fmt == "json"
                else "application/pdf"
                if fmt == "pdf"
                else "text/markdown; charset=utf-8"
            ),
            data=data,
            meta={"dataset_id": record.dataset_id, "fmt": fmt},
            provenance={"workflow": "datasets", "dataset_id": record.dataset_id},
        ).view()
    except Exception:  # pragma: no cover  # noqa: BLE001
        # the artifact store's documented size cap (ValueError) and any
        # other registration refusal: the card still returns, artifact-less
        artifact = None

    answer = {
        "mode": "sync",
        "engine": "pharmaml.ml.dataset_card",
        "dataset_id": record.dataset_id,
        "fmt": fmt,
        "format": fmt,
        "card": card,
        "dataset_card": card,
        "markdown": markdown,
        "md": markdown,
        "text": markdown,
        "html": html_text,
        "artifact": artifact,
        "pdf_bytes": len(data) if fmt == "pdf" else None,
        "pdf_note": (
            "the PDF bytes ride the registered artifact (the digest-"
            "verified artifacts lane); JSON never carries the binary"
            if fmt == "pdf"
            else None
        ),
    }
    if fmt != "pdf":
        answer["content"] = content
    return answer


@router.get("/{dataset_id}/dataset-card")
def dataset_card_get(
    dataset_id: str,
    request: Request,
    target: str | None = None,
    task: str | None = None,
    name: str | None = None,
    fmt: str = "md",
) -> dict:
    """``GET /api/v1/datasets/{dataset_id}/dataset-card`` — render a
    dataset card (md / html / json) and register it as an artifact."""
    req = DatasetCardRequest(
        dataset_id=dataset_id, target=target, task=task, name=name, fmt=fmt
    )
    return _dataset_card_body(req, request)

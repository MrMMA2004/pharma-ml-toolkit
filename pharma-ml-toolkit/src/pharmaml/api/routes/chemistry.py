"""``/api/v1/chemistry`` — descriptors & fingerprints over the REAL
backend (part10: "Preserve scientifically validated backend
functionality. Reuse existing algorithms… Avoid duplicating scientific
algorithms in C#").

Two request shapes:

* **small/synchronous** (``mode="sync"``): a handful of SMILES,
  computed inline — the endpoint is *thin*, the science is 100% the
  existing :func:`pharmaml.chem.descriptors.compute_descriptors`;
* **managed job** (default): any input size, runs through the Job
  Manager with cooperative cancellation and ``descriptor.progress``
  events — the GUI path for the Datasets workspace's sequential
  workflow.

Fingerprints honour the previous-requirement clauses: *exact* Morgan
``radius`` and ``n_bits`` (configurable, validated, never clamped),
the four ``kind`` values the backend supports, and honest validation
errors.

DS-3 adds the registration verb: ``POST /chemistry/frames/register``
computes the descriptor frame or fingerprint matrix over a dataset
SMILES column (re-read server-side, row-aligned) and registers the
featurized frame as a NEW derived dataset -- the source columns plus
the appended features -- through the same store path every upload
takes.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Annotated, Any, Literal

import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator

# part29 Phase H — the heavy application-layer imports (the measured
# 692 ms chain through pharmaml.application.descriptors → sklearn) are
# DEFERRED to first call: the descriptor/standardize/register bodies
# pay the one-time import; the catalog, estimate and sa-score lanes
# never need it. The three historical aliases below resolve lazily
# through the module __getattr__ (the architecture-boundary tests'
# identity contract preserved).
from pharmaml.chem.csv_standardize import detect_smiles_column
from pharmaml.chem.descriptor_catalog import (
    estimate_selection,
    resolve_catalog_apply_selection,
    search_catalog,
)
from pharmaml.chem.sa_scoring import (
    SA_SCORE_LIMITATIONS,
    SA_SCORE_METHOD,
    filter_by_sa,
    fpscores_provenance,
    sa_scores,
)
from pharmaml.chem.standardize import require_rdkit_standardize
from pharmaml.exceptions import DataValidationError, DependencyError

from ..events import EventType
from ..jobs import CancelledJob, JobManager
from ..stores import DatasetStore

router = APIRouter(prefix="/chemistry", tags=["chemistry"])


StrictInt = Annotated[int, Field(strict=True)]


class DescriptorsRequest(BaseModel):
    smiles: list[str] = Field(min_length=1, max_length=500)
    descriptor_set: Literal["rdkit_all", "morgan", "mordred"] = "rdkit_all"
    # part25 Phase 3 item 18 — exact-column selection by catalog id
    # (rdkit.* descriptor ids only; the body maps them to engine names)
    columns: list[str] | None = None
    mode: Literal["job", "sync"] = "job"

    @field_validator("smiles")
    @classmethod
    def _nonempty_strings(cls, v: list[str]) -> list[str]:
        if any(not isinstance(s, str) or not s.strip() for s in v):
            raise ValueError("Every SMILES must be a non-empty string.")
        return v


class DescriptorEstimateRequest(BaseModel):
    """Item 20 — the pre-run column/memory estimate."""

    selection: list[str | dict[str, object]] = Field(min_length=1)
    n_rows: int = Field(gt=0)


class FingerprintsRequest(BaseModel):
    smiles: list[str] = Field(min_length=1, max_length=500)
    kind: Literal["morgan", "rdkit", "atom_pair", "avalon"] = "morgan"
    radius: StrictInt = Field(default=2, ge=0, le=6)
    n_bits: StrictInt = Field(default=2048, gt=32, le=16384)
    as_counts: bool = False
    include_chirality: bool = False
    mode: Literal["job", "sync"] = "job"

    @field_validator("radius", "n_bits")
    @classmethod
    def _not_bool(cls, v: int) -> int:
        # the backend rejects bools for these ints; so does the API
        if isinstance(v, bool):
            raise TypeError("Booleans are not valid radius/n_bits.")
        return v


class StandardizeRequest(BaseModel):
    """DS-2 -- the Clean stage's missing verb, over the REAL engine.

    ``ops`` is the ordered list of standardization passes, each a real
    :mod:`pharmaml.chem.standardize` callable applied in sequence:

    * ``"canonical_tautomer"`` -- the REINVENT ligprep pipeline's
      TautomerEnumerator pass (keto/enol forms collapse to one);
    * ``"reinvent"`` -- the REINVENT4 ``default`` chain (largest
      fragment -> RemoveHs -> salt removal -> neutralisation -> cleanup
      -> unwanted-pattern/size/element gates).

    ``neutralize`` toggles the chain's own step-4 pass (the engine's
    documented knob; honoured only when ``"reinvent"`` rides ``ops``).
    The standardized frame registers as a NEW dataset with full
    provenance (``derived`` block: source id + column + ops); the
    source record is never mutated. Rows the engine rejects are NOT
    silently dropped: they leave the derived frame but ride the
    response's ``rejected`` list (row, input, reason).
    """

    dataset_id: str
    column: str | None = None  # None = the honest auto-detection
    ops: list[Literal["canonical_tautomer", "reinvent"]] = Field(
        default=["reinvent"], min_length=1
    )
    neutralize: bool = True
    mode: Literal["job", "sync"] = "job"

    @field_validator("ops")
    @classmethod
    def _unique_nonempty(cls, v: list[str]) -> list[str]:
        if not v:
            raise ValueError("ops must list at least one pass.")
        if len(set(v)) != len(v):
            raise ValueError("ops must not repeat a pass.")
        return v


class StructureConvertRequest(BaseModel):
    """Bounded direct-SMILES conversion for canonical and 3D structure output."""

    smiles: list[str] = Field(min_length=1, max_length=30)
    names: list[str] | None = Field(default=None, max_length=30)
    output: Literal["smiles", "tautomer", "sdf3d"] = "smiles"
    num_confs: StrictInt = Field(default=3, ge=1, le=20)
    canonicalize: bool = True
    seed: StrictInt = Field(default=0xF00D, ge=1, le=2_147_483_647)

    @field_validator("smiles")
    @classmethod
    def _validate_structure_smiles(cls, values: list[str]) -> list[str]:
        if any(not value.strip() for value in values):
            raise ValueError("Every SMILES entry must be non-empty.")
        if any(len(value) > 4096 for value in values):
            raise ValueError("Each SMILES entry is limited to 4096 characters.")
        return values

    @field_validator("names")
    @classmethod
    def _validate_structure_names(
        cls, values: list[str] | None
    ) -> list[str] | None:
        if values is not None and any(len(value) > 128 for value in values):
            raise ValueError("Molecule names are limited to 128 characters.")
        return values


class FramesRegisterRequest(BaseModel):
    """DS-3 -- the Descriptor/Fingerprint stage's missing verb.

    Registers the computed descriptor frame or fingerprint matrix as a
    NEW derived dataset through the same load-and-register path every
    upload takes. The engine re-reads the source record's SMILES
    column server-side (row-aligned with the source frame -- the one
    source of truth), computes the REAL features through
    :func:`pharmaml.chem.descriptors.compute_descriptors` /
    :func:`compute_fingerprints`, and appends the feature columns to a
    staged copy of the source frame: every source column (the target
    included) rides the derived dataset, so the ML/DL workspaces can
    train over the featurized matrix directly -- the classical
    SMILES -> descriptors -> model loop, closed inside the GUI.

    ``target`` is optional: ``None`` inherits the source record's own
    target; an explicit override must name an existing source column
    (the task is then re-inferred at load time). The source record is
    never mutated; rows the engine rejects (unparseable, or a
    per-molecule descriptor failure) leave the derived frame but ride
    the response's ``rejected`` list -- never silently dropped.
    """

    dataset_id: str
    column: str | None = None  # None = the honest auto-detection
    featurization: Literal["descriptors", "fingerprints"] = "descriptors"
    # the descriptors branch (featurization="descriptors")
    descriptor_set: Literal["rdkit_all", "morgan", "mordred"] = "rdkit_all"
    # the fingerprints branch (featurization="fingerprints")
    kind: Literal["morgan", "rdkit", "atom_pair", "avalon"] = "morgan"
    radius: StrictInt = Field(default=2, ge=0, le=6)
    n_bits: StrictInt = Field(default=2048, gt=32, le=16384)
    as_counts: bool = False
    include_chirality: bool = False
    # Optional stable catalog selection: validated by the backend and
    # carried into the new derived dataset's provenance.
    catalog_selection: list[dict[str, Any]] | None = Field(
        default=None, min_length=1, max_length=20
    )
    # the target column to carry into the derived dataset (None = the
    # source's own target when it has one)
    target: str | None = None
    mode: Literal["job", "sync"] = "job"

    @field_validator("radius", "n_bits")
    @classmethod
    def _not_bool(cls, v: int) -> int:
        # the backend rejects bools for these ints; so does the API
        if isinstance(v, bool):
            raise TypeError("Booleans are not valid radius/n_bits.")
        return v


# ---------------------------------------------------------------------------
# part27 Phase 4 (R441) — the SMILES featurization use case (descriptor
# + fingerprint generation) moved to ``pharmaml.application.descriptors``
# (the Application layer; ADR: docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md).
# The names below are the **compatibility facades**: the job-body
# signatures, the JobManager wiring and the public API contract are
# unchanged.  This adapter layer translates the use case's
# ``UseCaseCancelled`` into the Job Manager's ``CancelledJob`` and
# builds the progress port that carries ``descriptor.progress``
# events; auth, validation and DTO policy stay at this boundary.
# ---------------------------------------------------------------------------

#: Facades — the payload projections moved to the application layer;
#: the aliases keep the historical import surface of this module
#: stable for every existing importer. part29 Phase H — they resolve
#: LAZILY now (the module __getattr__ below), so importing this route
#: module no longer pays the application layer's sklearn chain.


def __getattr__(name: str):
    """PEP 562 — the historical aliases, resolved on first access."""
    if name in ("_frame_to_payload", "frame_to_payload"):
        from pharmaml.application.descriptors import frame_to_payload
        return frame_to_payload
    if name in ("_fp_to_payload", "fingerprint_payload"):
        from pharmaml.application.descriptors import fingerprint_payload
        return fingerprint_payload
    if name in ("_reject_accounting", "reject_accounting"):
        from pharmaml.application.descriptors import reject_accounting
        return reject_accounting
    if name == "generate_descriptors":
        from pharmaml.application.descriptors import generate_descriptors
        return generate_descriptors
    if name == "generate_fingerprints":
        from pharmaml.application.descriptors import generate_fingerprints
        return generate_fingerprints
    if name == "UseCaseCancelled":
        from pharmaml.application.descriptors import UseCaseCancelled
        return UseCaseCancelled
    if name in ("register_feature_frame", "register_family_feature_frame", "standardize_dataset"):
        import importlib
        return getattr(importlib.import_module("pharmaml.application.registration"), name)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def _progress_port(manager: JobManager | None, job_id: str | None):
    """Adapt the Job Manager into the use case's progress port.

    ``None`` unless both the manager and the job id are present —
    the exact condition the pre-migration bodies checked.
    """
    if manager is None or job_id is None:
        return None

    def _report(percent: int, message: str) -> None:
        manager.report_progress(
            job_id, percent, message, event=EventType.DESCRIPTOR_PROGRESS
        )

    return _report


def _descriptors_body(
    smiles: list[str],
    descriptor_set: str,
    columns: list[str] | None = None,
    cancel_event=None,
    job_id: str | None = None,
    manager: JobManager | None = None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.descriptors.generate_descriptors`.

    Job body: the real backend call, cooperative between stages —
    the orchestration lives in the application layer now.
    """
    # part29 Phase H — the deferred application-layer import (first call pays)
    from pharmaml.application.descriptors import UseCaseCancelled, generate_descriptors

    try:
        return generate_descriptors(
            smiles,
            descriptor_set,
            columns,
            cancel_event=cancel_event,
            report_progress=_progress_port(manager, job_id),
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


def _fingerprints_body(
    smiles: list[str],
    kind: str,
    radius: int,
    n_bits: int,
    as_counts: bool,
    include_chirality: bool = False,
    cancel_event=None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.descriptors.generate_fingerprints`."""
    # part29 Phase H — the deferred application-layer import (first call pays)
    from pharmaml.application.descriptors import UseCaseCancelled, generate_fingerprints

    try:
        return generate_fingerprints(
            smiles,
            kind,
            radius,
            n_bits,
            as_counts,
            include_chirality,
            cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


#: How many values the SMILES-column gate probes before declaring a
#: column non-molecular (the §15.4 detector's own 100-value window).
_SMILES_GATE_PROBE = 100


def _column_is_smiles_bearing(frame: pd.DataFrame, column: str) -> bool:
    """The honest non-SMILES-column gate (DS-2's 422 clause).

    Probes up to :data:`_SMILES_GATE_PROBE` non-null values with the
    engine's own parser; a column where NOTHING parses is not a
    SMILES column and gets a 422 naming it (never a silent
    all-rejected run that masquerades as a valid standardization).
    """
    Chem = require_rdkit_standardize()
    seen = 0
    parsed = 0
    for value in frame[column].tolist():
        if not isinstance(value, str) or not value.strip():
            continue
        seen += 1
        try:
            probe = Chem.MolFromSmiles(value)
        except Exception:  # noqa: BLE001 - a probe, never a crash
            probe = None
        if probe is not None:
            parsed += 1
        if seen >= _SMILES_GATE_PROBE:
            break
    return parsed > 0


def _resolve_std_column(frame: pd.DataFrame, column: str | None) -> str:
    """Resolve + validate the SMILES column (both 422s are honest)."""
    if column is None:
        # the same auto-pick the §15.4 quality card and the scaffold
        # split lane use; raises naming every column it tried
        return detect_smiles_column(frame)
    available = [str(c) for c in frame.columns]
    if column not in available:
        raise DataValidationError(
            f"column {column!r} not found; available: {available[:20]}"
        )
    if not _column_is_smiles_bearing(frame, column):
        detected = "none"
        try:
            detected = detect_smiles_column(frame)
        except DataValidationError:
            pass
        raise DataValidationError(
            f"column {column!r} is not a SMILES column (no probed "
            f"value parses as a molecule); the frame's detected SMILES "
            f"column is {detected!r}"
        )
    return column


# ---------------------------------------------------------------------------
# part27 Phase 4 (R460) — the register-lane use cases (standardize,
# frames/register, feature-frames/register) moved to
# ``pharmaml.application.registration`` (the Application layer; ADR:
# docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md).  The names below are the
# **compatibility facades**: the job-body signatures, the JobManager
# wiring and the public API contract are unchanged.  This adapter layer
# translates the use cases' ``UseCaseCancelled`` into the Job
# Manager's ``CancelledJob`` and builds the progress port that carries
# ``descriptor.progress`` events; auth, validation and DTO policy stay
# at this boundary.
# ---------------------------------------------------------------------------

def _standardize_body(
    frame: pd.DataFrame,
    dataset_id: str,
    name: str,
    target: str,
    task: str,
    column: str,
    ops: Sequence[str],
    neutralize: bool,
    store: DatasetStore,
    cancel_event=None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.registration.standardize_dataset`.

    Job body: the real engine per row + the derived registration —
    the orchestration lives in the application layer now.
    """
    # part29 Phase H — the deferred application-layer import (first call pays)
    from pharmaml.application.descriptors import UseCaseCancelled
    from pharmaml.application.registration import standardize_dataset

    try:
        return standardize_dataset(
            frame,
            dataset_id,
            name,
            target,
            task,
            column,
            ops,
            neutralize,
            store,
            cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


def _frames_register_body(
    frame: pd.DataFrame,
    dataset_id: str,
    name: str,
    column: str,
    featurization: str,
    descriptor_set: str,
    kind: str,
    radius: int,
    n_bits: int,
    as_counts: bool,
    include_chirality: bool,
    target: str | None,
    task: str | None,
    store: DatasetStore,
    cancel_event=None,
    catalog_selection: list[dict[str, Any]] | None = None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.registration.register_feature_frame`.

    Job body: the real featurization engines + the derived
    registration (DS-3) — the orchestration lives in the application
    layer now.
    """
    # part29 Phase H — the deferred application-layer import (first call pays)
    from pharmaml.application.descriptors import UseCaseCancelled
    from pharmaml.application.registration import register_feature_frame

    try:
        return register_feature_frame(
            frame,
            dataset_id,
            name,
            column,
            featurization,
            descriptor_set,
            kind,
            radius,
            n_bits,
            as_counts,
            include_chirality,
            target,
            task,
            store,
            cancel_event=cancel_event,
            catalog_selection=catalog_selection,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.get("/descriptor-catalog")
def descriptor_catalog(
    family: str | None = None,
    kind: str | None = None,
    q: str | None = None,
) -> dict:
    """part25 Phase 3 item 18 — the stable-ID descriptor catalog with
    family/kind filters and free-text search."""
    entries = search_catalog(family=family, kind=kind, query=q)
    return {
        "total": len(entries),
        "entries": [e.public() for e in entries],
    }


@router.post("/descriptor-estimate")
def descriptor_estimate(req: DescriptorEstimateRequest) -> dict:
    """part25 Phase 3 item 20 — the pre-run column/memory estimate
    (typed 422 on unknown ids or undeclared family controls)."""
    return estimate_selection(req.selection, req.n_rows)


@router.post("/descriptors")
def descriptors(req: DescriptorsRequest, request: Request) -> dict:
    manager: JobManager = request.app.state.job_manager
    if req.mode == "sync":
        return {
            "mode": "sync",
            "result": _descriptors_body(
                req.smiles, req.descriptor_set, req.columns
            ),
        }
    record = manager.submit(
        "chemistry.descriptors",
        "datasets",
        _descriptors_body,
        configuration={
            "smiles_count": len(req.smiles),
            "descriptor_set": req.descriptor_set,
            "columns": req.columns,
        },
        smiles=req.smiles,
        descriptor_set=req.descriptor_set,
        columns=req.columns,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


@router.post("/fingerprints")
def fingerprints(req: FingerprintsRequest, request: Request) -> dict:
    manager: JobManager = request.app.state.job_manager
    if req.mode == "sync":
        return {
            "mode": "sync",
            "result": _fingerprints_body(
                req.smiles, req.kind, req.radius, req.n_bits,
                req.as_counts, req.include_chirality,
            ),
        }
    record = manager.submit(
        "chemistry.fingerprints",
        "datasets",
        _fingerprints_body,
        configuration={
            "smiles_count": len(req.smiles),
            "kind": req.kind,
            "radius": req.radius,
            "n_bits": req.n_bits,
            "as_counts": req.as_counts,
            "include_chirality": req.include_chirality,
        },
        smiles=req.smiles,
        kind=req.kind,
        radius=req.radius,
        n_bits=req.n_bits,
        as_counts=req.as_counts,
        include_chirality=req.include_chirality,
    )
    return {"mode": "job", "job": record.public()}


@router.post("/standardize")
def standardize(req: StandardizeRequest, request: Request) -> dict:
    """DS-2 -- ``POST /api/v1/chemistry/standardize``.

    Runs the REAL REINVENT-style standardization engine over one
    dataset SMILES column and registers the standardized frame as a
    NEW derived dataset (source untouched -- sha-256-pinned by the API
    tests, scanned by the frontend drift guard).
    """
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(req.dataset_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown dataset_id {req.dataset_id!r}.",
        )
    try:
        column = _resolve_std_column(record.frame, req.column)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    manager: JobManager = request.app.state.job_manager
    if req.mode == "sync":
        try:
            return {
                "mode": "sync",
                **_standardize_body(
                    record.frame,
                    req.dataset_id,
                    record.name,
                    record.target,
                    record.task,
                    column,
                    req.ops,
                    req.neutralize,
                    store,
                ),
            }
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    job = manager.submit(
        "chemistry.standardize",
        "datasets",
        _standardize_body,
        configuration={
            "dataset_id": req.dataset_id,
            "column": column,
            "ops": req.ops,
            "neutralize": req.neutralize,
        },
        frame=record.frame,
        dataset_id=req.dataset_id,
        name=record.name,
        target=record.target,
        task=record.task,
        column=column,
        ops=req.ops,
        neutralize=req.neutralize,
        store=store,
    )
    return {"mode": "job", "job": job.public()}


@router.post("/frames/register")
def frames_register(req: FramesRegisterRequest, request: Request) -> dict:
    """DS-3 -- ``POST /api/v1/chemistry/frames/register``.

    Runs the REAL descriptor/fingerprint engines over one dataset
    SMILES column (re-read server-side -- the row-aligned source of
    truth) and registers the featurized frame as a NEW derived
    dataset: every source column (the target included) plus the
    appended feature columns. The source record is untouched
    (sha-256-pinned by the API tests, scanned by the frontend drift
    guard); rejected rows are accounted, never silently dropped.
    """
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(req.dataset_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown dataset_id {req.dataset_id!r}.",
        )
    try:
        column = _resolve_std_column(record.frame, req.column)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # the target resolution: an explicit override must name an existing
    # source column (the task is re-inferred at load time); None inherits
    # the source record's own target + task verbatim
    if req.target is not None:
        available = [str(c) for c in record.frame.columns]
        if req.target not in available:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"target column {req.target!r} not found; "
                    f"available: {available[:20]}"
                ),
            )
        target, task = req.target, None
    else:
        target, task = record.target, record.task
    catalog_options = None
    if req.catalog_selection is not None:
        try:
            catalog_options = resolve_catalog_apply_selection(
                req.catalog_selection, route="frames"
            )
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        if req.featurization != "fingerprints":
            raise HTTPException(
                status_code=422,
                detail="catalog fingerprint entries require featurization='fingerprints'",
            )
        if (
            req.kind != catalog_options["kind"]
            or req.radius != catalog_options["radius"]
            or req.n_bits != catalog_options["n_bits"]
            or req.as_counts != catalog_options["as_counts"]
            or req.include_chirality != catalog_options["include_chirality"]
        ):
            raise HTTPException(
                status_code=422,
                detail="fingerprint request does not match its catalog IDs and declared controls",
            )
    manager: JobManager = request.app.state.job_manager
    configuration: dict = {
        "dataset_id": req.dataset_id,
        "column": column,
        "featurization": req.featurization,
        "target": target,
    }
    if catalog_options is not None:
        configuration["catalog_selection"] = catalog_options["catalog_selection"]
    if req.featurization == "descriptors":
        configuration["descriptor_set"] = req.descriptor_set
    else:
        configuration.update({
            "kind": req.kind,
            "radius": req.radius,
            "n_bits": req.n_bits,
            "as_counts": req.as_counts,
            "include_chirality": req.include_chirality,
        })
    if req.mode == "sync":
        try:
            return {
                "mode": "sync",
                **_frames_register_body(
                    record.frame,
                    req.dataset_id,
                    record.name,
                    column,
                    req.featurization,
                    req.descriptor_set,
                    req.kind,
                    req.radius,
                    req.n_bits,
                    req.as_counts,
                    req.include_chirality,
                    target,
                    task,
                    store,
                    catalog_selection=(
                        catalog_options["catalog_selection"]
                        if catalog_options is not None
                        else None
                    ),
                ),
            }
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    job = manager.submit(
        "chemistry.frames.register",
        "datasets",
        _frames_register_body,
        configuration=configuration,
        frame=record.frame,
        dataset_id=req.dataset_id,
        name=record.name,
        column=column,
        featurization=req.featurization,
        descriptor_set=req.descriptor_set,
        kind=req.kind,
        radius=req.radius,
        n_bits=req.n_bits,
        as_counts=req.as_counts,
        include_chirality=req.include_chirality,
        target=target,
        task=task,
        store=store,
        catalog_selection=(
            catalog_options["catalog_selection"]
            if catalog_options is not None
            else None
        ),
    )
    return {"mode": "job", "job": job.public()}


# -- part26 Phase 6 (R433): the playground-parity feature-frame lane --------


class FeatureFrameRegisterRequest(BaseModel):
    """R433, part26 Phase 6 — the retired playground's Feature factory
    over the dataset column, through the REAL 21-family engine (20 historical
    defaults plus opt-in Mordred 3D)
    (:func:`pharmaml.chem.features.compute_feature_frame`).

    ``families`` names ENGINE families verbatim (the catalog's
    ``ENGINE_FAMILIES`` vocabulary == ``FEATURE_FAMILIES``); unknown
    names are the engine's own typed refusal, surfaced as a 422 with
    the valid list.  The morgan knobs are the engine's global
    ``FeatureConfig`` settings scoped to the Morgan-style families
    (its own docstring is the contract). ``n_conformers`` bounds the
    ETKDG embedding for ``shape_3d`` and ``mordred_3d``; ``n_jobs``
    bounds the per-molecule batch loop (threads; RDKit releases the GIL).

    The registered derived dataset carries every source column (the
    target included) plus the family-prefixed feature columns, with
    the ``derived-feature-frame`` provenance block; rows the engine
    dropped (unparseable or per-molecule failure) ride the response's
    ``rejected`` list — never silently discarded.
    """

    dataset_id: str
    column: str | None = None  # None = the honest auto-detection
    families: list[str] = Field(min_length=1)
    morgan_radius: StrictInt = Field(default=2, ge=0, le=6)
    morgan_bits: StrictInt = Field(default=2048, gt=32, le=16384)
    as_counts: bool = False
    include_chirality: bool = False
    n_conformers: StrictInt = Field(default=3, ge=1, le=10)
    n_jobs: StrictInt = Field(default=1, ge=1, le=32)
    # Stable catalog selection, retained in registration provenance.
    catalog_selection: list[dict[str, Any]] | None = Field(
        default=None, min_length=1, max_length=20
    )
    target: str | None = None
    mode: Literal["job", "sync"] = "job"

    @field_validator("families")
    @classmethod
    def _dedupe_preserving_order(cls, v: list[str]) -> list[str]:
        seen: list[str] = []
        for name in v:
            if name not in seen:
                seen.append(name)
        return seen

    @field_validator("morgan_radius", "morgan_bits", "n_conformers", "n_jobs")
    @classmethod
    def _not_bool(cls, v: int) -> int:
        if isinstance(v, bool):
            raise TypeError("Booleans are not valid integer knobs.")
        return v


def _feature_frames_body(
    frame: pd.DataFrame,
    dataset_id: str,
    name: str,
    column: str,
    families: list[str],
    morgan_radius: int,
    morgan_bits: int,
    as_counts: bool,
    include_chirality: bool,
    n_conformers: int,
    n_jobs: int,
    target: str | None,
    task: str | None,
    store: DatasetStore,
    cancel_event=None,
    job_id: str | None = None,
    manager: JobManager | None = None,
    catalog_selection: list[dict[str, Any]] | None = None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.registration.register_family_feature_frame`.

    Job body: the 21-family engine (20 historical defaults plus opt-in
    Mordred 3D) + the derived registration (R433) — the orchestration
    lives in the application layer now.
    The adapter builds the progress port from the manager/job_id pair
    (the exact condition the pre-migration body checked).
    """
    # part29 Phase H — the deferred application-layer import (first call pays)
    from pharmaml.application.descriptors import UseCaseCancelled
    from pharmaml.application.registration import register_family_feature_frame

    try:
        return register_family_feature_frame(
            frame,
            dataset_id,
            name,
            column,
            families,
            morgan_radius,
            morgan_bits,
            as_counts,
            include_chirality,
            n_conformers,
            n_jobs,
            target,
            task,
            store,
            cancel_event=cancel_event,
            report_progress=_progress_port(manager, job_id),
            catalog_selection=catalog_selection,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/feature-frames/register")
def feature_frames_register(req: FeatureFrameRegisterRequest, request: Request) -> dict:
    """R433 — ``POST /api/v1/chemistry/feature-frames/register``.

    The playground-parity lane: the exact-family feature frame over
    one dataset SMILES column through the 21-family engine (20 historical
    defaults plus opt-in Mordred 3D), registered
    as a derived dataset (the DS-3 twin for the feature-frame
    vocabulary). Unknown families are typed 422s carrying the engine's
    own valid-family list.
    """
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(req.dataset_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown dataset_id {req.dataset_id!r}.",
        )
    try:
        column = _resolve_std_column(record.frame, req.column)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # the target resolution mirrors frames/register: an explicit
    # override must name an existing source column; None inherits
    if req.target is not None:
        available = [str(c) for c in record.frame.columns]
        if req.target not in available:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"target column {req.target!r} not found; "
                    f"available: {available[:20]}"
                ),
            )
        target, task = req.target, None
    else:
        target, task = record.target, record.task
    catalog_options = None
    if req.catalog_selection is not None:
        try:
            catalog_options = resolve_catalog_apply_selection(
                req.catalog_selection, route="feature-frames"
            )
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        if (
            req.families != catalog_options["families"]
            or req.morgan_radius != catalog_options["radius"]
            or req.morgan_bits != catalog_options["n_bits"]
            or req.as_counts != catalog_options["as_counts"]
            or req.include_chirality != catalog_options["include_chirality"]
            or req.n_conformers != catalog_options["n_conformers"]
        ):
            raise HTTPException(
                status_code=422,
                detail="feature-frame request does not match its catalog IDs and declared controls",
            )
    manager: JobManager = request.app.state.job_manager
    configuration: dict = {
        "dataset_id": req.dataset_id,
        "column": column,
        "families": req.families,
        "morgan_radius": req.morgan_radius,
        "morgan_bits": req.morgan_bits,
        "as_counts": req.as_counts,
        "include_chirality": req.include_chirality,
        "n_conformers": req.n_conformers,
        "n_jobs": req.n_jobs,
        "target": target,
    }
    if catalog_options is not None:
        configuration["catalog_selection"] = catalog_options["catalog_selection"]
    if req.mode == "sync":
        try:
            return {
                "mode": "sync",
                **_feature_frames_body(
                    record.frame,
                    req.dataset_id,
                    record.name,
                    column,
                    req.families,
                    req.morgan_radius,
                    req.morgan_bits,
                    req.as_counts,
                    req.include_chirality,
                    req.n_conformers,
                    req.n_jobs,
                    target,
                    task,
                    store,
                    catalog_selection=(
                        catalog_options["catalog_selection"]
                        if catalog_options is not None
                        else None
                    ),
                ),
            }
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    job = manager.submit(
        "chemistry.feature-frames.register",
        "datasets",
        _feature_frames_body,
        configuration=configuration,
        frame=record.frame,
        dataset_id=req.dataset_id,
        name=record.name,
        column=column,
        families=req.families,
        morgan_radius=req.morgan_radius,
        morgan_bits=req.morgan_bits,
        as_counts=req.as_counts,
        include_chirality=req.include_chirality,
        n_conformers=req.n_conformers,
        n_jobs=req.n_jobs,
        target=target,
        task=task,
        store=store,
        catalog_selection=(
            catalog_options["catalog_selection"]
            if catalog_options is not None
            else None
        ),
    )
    return {"mode": "job", "job": job.public()}


# -- part27 Phase 9: the feature-frame pre-run estimate ---------------------


class FeatureFrameEstimateRequest(BaseModel):
    """part27 Phase 9 — ``POST /api/v1/chemistry/feature-frames/estimate``.

    The pre-run plan estimate for the feature-frame lane: which knobs
    each requested family actually consumes, the planned per-family
    widths (the engine's own plan), the total column count and the
    honest memory arithmetic (columns x rows x 8 -- the output frame's
    own float64).  Sync-only: the plan touches no molecule, so there
    is nothing to background.

    ``n_rows`` is the row count the estimate scales memory against
    (the caller's dataset size).
    """

    families: list[str] = Field(min_length=1)
    morgan_radius: StrictInt = Field(default=2, ge=0, le=6)
    morgan_bits: StrictInt = Field(default=2048, gt=32, le=16384)
    as_counts: bool = False
    include_chirality: bool = False
    n_conformers: StrictInt = Field(default=3, ge=1, le=10)
    n_rows: StrictInt = Field(gt=0, le=1_000_000)

    @field_validator("families")
    @classmethod
    def _dedupe_preserving_order(cls, v: list[str]) -> list[str]:
        seen: list[str] = []
        for name in v:
            if name not in seen:
                seen.append(name)
        return seen

    @field_validator("morgan_radius", "morgan_bits", "n_conformers", "n_rows")
    @classmethod
    def _not_bool(cls, v: int) -> int:
        if isinstance(v, bool):
            raise TypeError("Booleans are not valid integer knobs.")
        return v


@router.post("/feature-frames/estimate")
def feature_frames_estimate(req: FeatureFrameEstimateRequest) -> dict:
    """part27 Phase 9 — the family-aware pre-run estimate.

    The engine's own plan answers the widths (``_family_plan`` -- the
    same column-building loop the compute runs), the control map
    answers which knobs each family consumes, and the honest cost
    class replaces any wall-clock fabrication.  Unknown families are
    the engine's own typed refusal, surfaced as a 422 with the valid
    list.
    """
    from pharmaml.chem.features import FeatureConfig, family_estimate

    try:
        config = FeatureConfig(
            families=tuple(req.families),
            morgan_radius=req.morgan_radius,
            morgan_bits=req.morgan_bits,
            as_counts=req.as_counts,
            include_chirality=req.include_chirality,
            n_conformers=req.n_conformers,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    try:
        return family_estimate(config, req.n_rows)
    except DependencyError as exc:
        raise HTTPException(status_code=424, detail=str(exc)) from exc


# -- part27 Phase 10: the 2D structure depiction -----------------------------


class StructureSvgRequest(BaseModel):
    """part27 Phase 10 — ``POST /api/v1/chemistry/structure/svg``.

    One SMILES in, one RDKit-generated 2D SVG out (the point-click
    inspector's structure lane).  Sync-only: a depiction is
    sub-second.  An unparseable SMILES is the honest 422 (the
    inspector's explicit unavailable state -- never a blank drawing or
    a placeholder image).
    """

    smiles: str = Field(min_length=1, max_length=2000)
    width: StrictInt = Field(default=300, ge=100, le=800)
    height: StrictInt = Field(default=200, ge=100, le=800)

    @field_validator("smiles")
    @classmethod
    def _bounded_smiles(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("smiles must not be blank")
        return value

    @field_validator("width", "height")
    @classmethod
    def _not_bool(cls, v: int) -> int:
        if isinstance(v, bool):
            raise TypeError("Booleans are not valid size knobs.")
        return v


@router.post("/structures/convert")
def structures_convert(req: StructureConvertRequest, request: Request) -> dict:
    """Convert up to 30 pasted SMILES using the maintained RDKit structure engine.

    When at least one row converts, the generated file is a normal session
    artifact and is downloaded through the same SHA-256-verified Tauri Save As
    path as other workflow outputs. All-invalid batches return their row errors
    without registering an empty file. No user-supplied path is accepted.
    """
    from pharmaml.chem.structures import convert_structures

    if req.names is not None and len(req.names) != len(req.smiles):
        raise HTTPException(
            status_code=422,
            detail="names must contain exactly one value per SMILES row.",
        )
    try:
        report = convert_structures(
            req.smiles,
            names=req.names,
            output=req.output,
            num_confs=req.num_confs,
            canonicalize=req.canonicalize,
            seed=req.seed,
        )
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    is_sdf = report.output == "sdf3d"
    filename = "structures.sdf" if is_sdf else "structures.smi"
    content_type = (
        "chemical/x-mdl-sdfile; charset=utf-8"
        if is_sdf
        else "chemical/x-daylight-smiles; charset=utf-8"
    )
    data = report.output_text.encode("utf-8")
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(
            status_code=422,
            detail="The generated structure file exceeds the 8 MiB artifact limit.",
        )
    artifact = None
    if data:
        artifact = request.app.state.artifact_store.register(
            kind="table",
            filename=filename,
            content_type=content_type,
            data=data,
            meta={
                "format": "sdf" if is_sdf else "smi",
                "output": report.output,
                "molecule_count": report.n_valid,
                "input_count": report.n_input,
                "model_count": report.n_models,
                "seed": req.seed,
                "num_conformers_per_molecule": req.num_confs if is_sdf else None,
                "canonicalize_tautomer": req.canonicalize if is_sdf else None,
                "rdkit_version": report.rdkit_version,
            },
            provenance={
                "workflow": "datasets",
                "source": "structure-converter",
            },
        )
    return {
        "output": report.output,
        "rows": report.rows,
        "nInput": report.n_input,
        "nValid": report.n_valid,
        "nModels": report.n_models,
        "notes": report.notes,
        "rdkitVersion": report.rdkit_version,
        "seed": req.seed,
        "artifact": artifact.view() if artifact is not None else None,
        "scientific_note": (
            "ETKDGv3 conformers are generated reproducibly from the supplied seed. "
            "MMFF is preferred and UFF is attempted as a fallback; force-field "
            "convergence is not evidence of experimental bioactivity or a stable "
            "solution-phase conformation. Invalid rows remain visible."
            if is_sdf
            else "Canonical SMILES and canonical tautomers are RDKit-normalized "
            "representations; they do not assert experimental tautomer populations."
        ),
    }


@router.post("/structure/svg")
def structure_svg(req: StructureSvgRequest) -> dict:
    """part27 Phase 10 — the 2D structure depiction (RDKit's own
    ``MolDraw2DSVG``, deterministic per SMILES on a fixed build)."""
    from pharmaml.chem.depiction import structure_svg as depict

    try:
        svg = depict(req.smiles, width=req.width, height=req.height)
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"svg": svg, "width": req.width, "height": req.height}


# -- part25 Phase 4: Synthetic Accessibility scoring -----------------------


class SAScoreRequest(BaseModel):
    """``POST /chemistry/sa-score`` body (part25 Phase 4).

    The score is synchronous (sub-millisecond per molecule once the
    fragment table has loaded); the batch cap keeps one request bounded.
    ``min_sa``/``max_sa`` enable the part3 §24.4 filter -- both ``None``
    means no filtering, and nothing is ever discarded: rejected rows
    come back alongside the kept indices.
    """

    smiles: list[str] = Field(min_length=1, max_length=500)
    min_sa: float | None = Field(default=None, ge=1.0, le=10.0)
    max_sa: float | None = Field(default=None, ge=1.0, le=10.0)

    @field_validator("smiles")
    @classmethod
    def _bounded_rows(cls, value: list[str]) -> list[str]:
        if any(len(s) > 2000 for s in value):
            raise ValueError("each SMILES must be at most 2000 characters")
        return value


def _sa_statistics(scores: list[float]) -> dict[str, float] | None:
    """Direction-aware statistics over the VALID subset only."""
    if not scores:
        return None
    arr = np.asarray(scores, dtype=float)
    return {
        "min": round(float(arr.min()), 3),
        "max": round(float(arr.max()), 3),
        "mean": round(float(arr.mean()), 3),
        "median": round(float(np.median(arr)), 3),
        "std": round(float(arr.std(ddof=1)) if len(scores) > 1 else 0.0, 3),
    }


@router.post("/sa-score")
def sa_score_route(req: SAScoreRequest) -> dict:
    """Ertl-Schuffenhauer SA scores over the official RDKit fragment database.

    The reference lane for the installed-app acceptance test (part25
    Phase 4: reference molecules, batch accounting and invalid SMILES
    on the frozen/installed sidecar -- ``packaging/windows/
    verify_sidecar.py`` exercises exactly this route).  The payload
    carries the method, the direction and the limitations copy, the
    §24.4 filter's kept AND rejected indices, and the fragment
    database's provenance (source, SHA-256, verified flag, license) so
    no interface can present a bare number or an unverified database.
    A missing or modified database is a typed 422 -- never a degraded
    score.
    """
    try:
        batch = sa_scores(req.smiles)
        filtered = filter_by_sa(batch.results, min_sa=req.min_sa, max_sa=req.max_sa)
        provenance = fpscores_provenance()
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    kept_ids = {id(r) for r in filtered.kept}
    return {
        "results": [r.as_dict() for r in batch.results],
        "n_total": len(batch.results),
        "n_scored": batch.n_scored,
        "n_invalid": batch.n_invalid,
        "filter": {
            "min_sa": req.min_sa,
            "max_sa": req.max_sa,
            "active": req.min_sa is not None or req.max_sa is not None,
            "kept_indices": [i for i, r in enumerate(batch.results) if id(r) in kept_ids],
            "rejected_indices": [
                i for i, r in enumerate(batch.results) if id(r) not in kept_ids
            ],
        },
        "statistics": _sa_statistics(batch.valid_scores),
        "method": SA_SCORE_METHOD,
        "direction": "lower = estimated easier to synthesise",
        "limitations": SA_SCORE_LIMITATIONS,
        "provenance": provenance,
        "elapsed_seconds": batch.elapsed_seconds,
    }


# -- part35 Phase 4: SAR analytics (MMP / activity cliffs / R-groups) -------


class SarMmpRequest(BaseModel):
    """``POST /chemistry/sar/mmp`` body over one dataset's activity table.

    A thin contract over :mod:`pharmaml.ml.sar` (``matched_pairs``,
    ``activity_cliffs``, ``mmp_deltas``): the engine owns the chemistry,
    the route only resolves the dataset frame and serialises the tables.
    ``min_shared=0`` is the engine's own default (no context filter);
    ``min_delta`` is the activity-cliff threshold (the engine requires
    a value >= 0); ``min_pairs`` filters the aggregated transformations.
    """

    dataset_id: str
    smiles_column: str
    activity_column: str
    min_shared: StrictInt = Field(default=0, ge=0)
    min_delta: float = Field(default=1.0, ge=0.0)
    min_pairs: StrictInt = Field(default=1, ge=1)


class SarRgroupsRequest(BaseModel):
    """``POST /chemistry/sar/rgroups`` body (R-group decomposition).

    ``core`` is the marked core (SMARTS or SMILES with ``[*:n]``
    attachments) that :func:`pharmaml.ml.sar.rgroup_table` reads the
    substituents against. The engine needs RDKit; without it the route
    returns the engine's typed refusal as a 422, never a fake table.
    """

    dataset_id: str
    smiles_column: str
    core: str = Field(min_length=1, max_length=500)
    activity_column: str | None = None


def _sar_record(request: Request, dataset_id: str) -> Any:
    """Resolve one live dataset record or raise the route's 404."""
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown dataset_id {dataset_id!r}.",
        )
    return record


def _sar_records(frame: pd.DataFrame) -> list[dict[str, Any]]:
    """JSON-safe records: numpy scalars to Python, NaN/inf to ``None``."""
    out: list[dict[str, Any]] = []
    for row in frame.to_dict("records"):
        clean: dict[str, Any] = {}
        for key, value in row.items():
            if isinstance(value, float) and not np.isfinite(value):
                value = None
            elif hasattr(value, "item"):
                value = value.item()
            clean[str(key)] = value
        out.append(clean)
    return out


@router.post("/sar/mmp")
def sar_mmp(req: SarMmpRequest, request: Request) -> dict:
    """Matched molecular pairs, activity cliffs and transformation deltas.

    The REAL :mod:`pharmaml.ml.sar` engines over one dataset column pair
    (pure Python fragmentation over the toolkit's molecular graph; no
    RDKit needed). Missing columns or a non-numeric activity column are
    the engine's typed ``DataValidationError`` surfaced as a 422.
    """
    from pharmaml.ml.sar import activity_cliffs, matched_pairs, mmp_deltas

    record = _sar_record(request, req.dataset_id)
    frame = record.frame
    try:
        pairs = matched_pairs(
            frame,
            req.smiles_column,
            req.activity_column,
            min_shared=req.min_shared,
        )
        cliffs = activity_cliffs(
            frame,
            req.smiles_column,
            req.activity_column,
            min_delta=req.min_delta,
        )
        deltas = mmp_deltas(
            frame,
            req.smiles_column,
            req.activity_column,
            min_pairs=req.min_pairs,
        )
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "dataset_id": req.dataset_id,
        "smiles_column": req.smiles_column,
        "activity_column": req.activity_column,
        "settings": {
            "min_shared": req.min_shared,
            "min_delta": req.min_delta,
            "min_pairs": req.min_pairs,
        },
        "counts": {
            "n_rows": int(frame.shape[0]),
            "n_pairs": len(pairs),
            "n_cliffs": len(cliffs.pairs),
            "n_transformations": len(deltas),
        },
        "pairs": _sar_records(pairs),
        "cliffs": _sar_records(cliffs.pairs),
        "deltas": _sar_records(deltas),
        "summary": cliffs.summary(),
        "engine": "pharmaml.ml.sar",
    }


@router.post("/sar/rgroups")
def sar_rgroups(req: SarRgroupsRequest, request: Request) -> dict:
    """R-group decomposition of one dataset column against a marked core.

    Thin contract over :func:`pharmaml.ml.sar.rgroup_table`. The engine
    requires RDKit; when RDKit is absent its typed ``DependencyError``
    is returned as a 422 carrying the engine's own message — never an
    empty table that looks like a clean result.
    """
    from pharmaml.ml.sar import rgroup_table

    record = _sar_record(request, req.dataset_id)
    frame = record.frame
    available = [str(c) for c in frame.columns]
    if req.smiles_column not in available:
        raise HTTPException(
            status_code=422,
            detail=(
                f"column {req.smiles_column!r} not in frame; "
                f"available: {available[:20]}"
            ),
        )
    if req.activity_column is not None and req.activity_column not in available:
        raise HTTPException(
            status_code=422,
            detail=(
                f"column {req.activity_column!r} not in frame; "
                f"available: {available[:20]}"
            ),
        )
    try:
        table = rgroup_table(
            frame,
            req.smiles_column,
            req.core,
            activity_col=req.activity_column,
        )
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    rows = _sar_records(table)
    return {
        "dataset_id": req.dataset_id,
        "smiles_column": req.smiles_column,
        "activity_column": req.activity_column,
        "core": req.core,
        "columns": [str(c) for c in table.columns],
        "counts": {
            "n_rows": len(rows),
            "n_valid": sum(1 for row in rows if bool(row.get("valid"))),
        },
        "rows": rows,
        "engine": "pharmaml.ml.sar",
    }


# -- part35 Phase 4: scaffold-network analytics -----------------------------


class ScaffoldNetworkRequest(BaseModel):
    """``POST /chemistry/scaffold-network`` body over one dataset column.

    A thin contract over :mod:`pharmaml.ml.scaffold_network`
    (``build_scaffold_network`` + ``scaffold_network_summary``): the
    engine owns scaffold extraction and input accounting; the route
    resolves the dataset column and serialises the two-tier graph.
    The engine requires RDKit; without it the route returns the
    engine's typed refusal as a 422, never an empty network.
    """

    dataset_id: str
    smiles_column: str


@router.post("/scaffold-network")
def scaffold_network(req: ScaffoldNetworkRequest, request: Request) -> dict:
    """Bemis–Murcko scaffold network for one dataset's SMILES column.

    Thin contract over
    :func:`pharmaml.ml.scaffold_network.build_scaffold_network`: nodes
    and edges carry molecule counts; invalid rows are counted and
    listed verbatim (never silently dropped). The engine requires
    RDKit; when RDKit is absent its typed ``DependencyError`` is
    returned as a 422 carrying the engine's own message.
    """
    from pharmaml.ml.scaffold_network import (
        build_scaffold_network,
        scaffold_network_summary,
    )

    store: DatasetStore = request.app.state.dataset_store
    record = store.get(req.dataset_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown dataset_id {req.dataset_id!r}.",
        )
    frame = record.frame
    available = [str(c) for c in frame.columns]
    if req.smiles_column not in available:
        raise HTTPException(
            status_code=422,
            detail=(
                f"column {req.smiles_column!r} not in frame; "
                f"available: {available[:20]}"
            ),
        )
    try:
        network = build_scaffold_network(frame[req.smiles_column].tolist())
        summary = scaffold_network_summary(network)
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "dataset_id": req.dataset_id,
        "smiles_column": req.smiles_column,
        "counts": {
            "n_input": network.n_input,
            "n_valid": network.n_valid,
            "n_acyclic": network.n_acyclic,
            "n_invalid": network.n_invalid,
            "n_murcko_nodes": summary["n_murcko_nodes"],
            "n_generic_nodes": summary["n_generic_nodes"],
            "n_edges": summary["n_edges"],
        },
        "nodes": [
            {
                "node_id": node.node_id,
                "tier": node.tier,
                "n_molecules": node.n_molecules,
            }
            for node in network.nodes
        ],
        "edges": [
            {
                "parent": edge.parent,
                "child": edge.child,
                "n_molecules": edge.n_molecules,
            }
            for edge in network.edges
        ],
        "invalid_rows": summary["invalid_rows"],
        "summary": summary,
        "engine": "pharmaml.ml.scaffold_network",
    }


# -- part35 Phase 4: similarity scan / campaign ------------------------------


class SimilarityScanRequest(BaseModel):
    """``POST /chemistry/similarity/scan`` body.

    A thin contract over :mod:`pharmaml.chem.similarity`: reference
    SMILES are scanned against either an explicit target list or one
    dataset's SMILES column. ``mode="scan"`` calls ``similarity_scan``;
    ``mode="campaign"`` calls ``run_similarity_campaign`` (the same
    math in reference chunks; checkpoint persistence stays a library
    feature and is not kept by this synchronous route).
    """

    reference_smiles: list[str] = Field(min_length=1, max_length=500)
    target_smiles: list[str] | None = Field(
        default=None, min_length=1, max_length=2000
    )
    target_dataset_id: str | None = None
    target_smiles_column: str | None = None
    threshold: float = Field(default=0.9, ge=0.0, le=1.0)
    fingerprint: Literal["rdkit", "morgan"] = "rdkit"
    n_bits: StrictInt = Field(default=2048, gt=32, le=16384)
    radius: StrictInt = Field(default=2, ge=0, le=6)
    mode: Literal["scan", "campaign"] = "scan"

    @field_validator("reference_smiles", "target_smiles")
    @classmethod
    def _nonempty_strings(
        cls, v: list[str] | None
    ) -> list[str] | None:
        if v is None:
            return v
        if any(not isinstance(s, str) or not s.strip() for s in v):
            raise ValueError("Every SMILES must be a non-empty string.")
        return v

    @field_validator("n_bits", "radius")
    @classmethod
    def _not_bool(cls, v: int) -> int:
        if isinstance(v, bool):
            raise TypeError("Booleans are not valid integer knobs.")
        return v


@router.post("/similarity/scan")
def similarity_scan_route(req: SimilarityScanRequest, request: Request) -> dict:
    """Tanimoto similarity scan (or chunked campaign) over real fingerprints.

    Thin contract over :mod:`pharmaml.chem.similarity`: the engine owns
    fingerprinting, the Tanimoto math, the drop of below-threshold
    pairs and the stable descending sort. Both engine entry points
    require RDKit; when RDKit is absent the engine's typed
    ``DependencyError`` is returned as a 422 carrying the engine's own
    message, never an empty result that looks like success.
    """
    from pharmaml.chem.similarity import run_similarity_campaign
    from pharmaml.chem.similarity import similarity_scan as scan

    has_list = req.target_smiles is not None
    has_dataset = (
        req.target_dataset_id is not None
        or req.target_smiles_column is not None
    )
    if has_list == has_dataset:
        raise HTTPException(
            status_code=422,
            detail=(
                "Provide exactly one target source: target_smiles, or "
                "target_dataset_id + target_smiles_column."
            ),
        )
    if has_dataset:
        if req.target_dataset_id is None or req.target_smiles_column is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "target_dataset_id and target_smiles_column must be "
                    "provided together."
                ),
            )
        store: DatasetStore = request.app.state.dataset_store
        record = store.get(req.target_dataset_id)
        if record is None:
            raise HTTPException(
                status_code=404,
                detail=f"Unknown dataset_id {req.target_dataset_id!r}.",
            )
        frame = record.frame
        available = [str(c) for c in frame.columns]
        if req.target_smiles_column not in available:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"column {req.target_smiles_column!r} not in frame; "
                    f"available: {available[:20]}"
                ),
            )
        target_smiles: list = frame[req.target_smiles_column].tolist()
        target_kind = "dataset"
    else:
        target_smiles = list(req.target_smiles or [])
        target_kind = "smiles"

    try:
        if req.mode == "campaign":
            pairs = run_similarity_campaign(
                req.reference_smiles,
                target_smiles,
                threshold=req.threshold,
                fingerprint=req.fingerprint,
                n_bits=req.n_bits,
                radius=req.radius,
            )
        else:
            pairs = scan(
                req.reference_smiles,
                target_smiles,
                threshold=req.threshold,
                fingerprint=req.fingerprint,
                n_bits=req.n_bits,
                radius=req.radius,
            )
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "mode": req.mode,
        "target_kind": target_kind,
        "dataset_id": (
            req.target_dataset_id if target_kind == "dataset" else None
        ),
        "smiles_column": (
            req.target_smiles_column if target_kind == "dataset" else None
        ),
        "settings": {
            "threshold": req.threshold,
            "fingerprint": req.fingerprint,
            "n_bits": req.n_bits,
            "radius": req.radius,
        },
        "counts": {
            "n_reference": len(req.reference_smiles),
            "n_target": len(target_smiles),
            "n_pairs": len(pairs),
        },
        "pairs": _sar_records(pairs),
        "engine": "pharmaml.chem.similarity",
    }



# -- bounded dataset-wide Tanimoto matrix (legacy Image Lab parity) ----------


class SimilarityMatrixRequest(BaseModel):
    """Bounded all-vs-all molecular similarity matrix for one registered dataset.

    The matrix is intentionally limited to 64 source rows so its O(n²)
    payload remains safe for the offline desktop renderer. The request never
    accepts caller-supplied SMILES arrays: the registered dataset is the
    source of truth and invalid source rows are reported explicitly.
    """

    dataset_id: str = Field(min_length=1, max_length=128)
    smiles_column: str = Field(min_length=1, max_length=128)
    threshold: float = Field(default=0.7, ge=0.0, le=1.0)
    fingerprint: Literal["rdkit", "morgan"] = "morgan"
    n_bits: StrictInt = Field(default=2048, gt=32, le=16384)
    radius: StrictInt = Field(default=2, ge=0, le=6)

    @field_validator("n_bits", "radius")
    @classmethod
    def _not_bool(cls, v: int) -> int:
        if isinstance(v, bool):
            raise TypeError("Booleans are not valid integer knobs.")
        return v


@router.post("/similarity/matrix")
def similarity_matrix_route(req: SimilarityMatrixRequest, request: Request) -> dict:
    """Return the real RDKit Tanimoto matrix and its thresholded unordered pairs.

    Unlike the seeded throughput benchmark, this route returns the matrix
    calculated from actual registered molecules. It refuses source datasets
    above 64 rows rather than silently truncating them. Fingerprinting and
    the Tanimoto kernel remain in the scientific Python engine; the frontend
    only visualizes the returned values.
    """
    from pharmaml.chem.descriptors import compute_fingerprints
    from pharmaml.chem.similarity import tanimoto_matrix

    dataset_store: DatasetStore = request.app.state.dataset_store
    record = dataset_store.get(req.dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Unknown dataset_id {req.dataset_id!r}.")

    frame = record.frame
    n_rows = int(frame.shape[0])
    if n_rows < 2:
        raise HTTPException(
            status_code=422,
            detail=f"At least two source rows are required; dataset contains {n_rows}.",
        )
    if n_rows > 64:
        raise HTTPException(
            status_code=422,
            detail=(
                "The all-vs-all similarity matrix is limited to 64 source rows "
                f"to bound O(n²) computation and response size; dataset contains {n_rows}. "
                "Select a smaller derived dataset first."
            ),
        )

    available = [str(column) for column in frame.columns]
    if req.smiles_column not in available:
        raise HTTPException(
            status_code=422,
            detail=(
                f"column {req.smiles_column!r} not in frame; "
                f"available: {available[:20]}"
            ),
        )

    source_smiles = [
        value if isinstance(value, str) else ""
        for value in frame[req.smiles_column].tolist()
    ]
    try:
        fingerprints, valid_indices = compute_fingerprints(
            source_smiles,
            kind=req.fingerprint,
            radius=req.radius,
            n_bits=req.n_bits,
            as_counts=False,
        )
        if len(valid_indices) < 2:
            raise HTTPException(
                status_code=422,
                detail=(
                    "At least two valid SMILES are required to build a similarity matrix; "
                    f"the dataset supplied {len(valid_indices)} valid molecule(s)."
                ),
            )
        similarities = tanimoto_matrix(fingerprints, fingerprints)
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if similarities.shape != (len(valid_indices), len(valid_indices)):
        raise HTTPException(
            status_code=500,
            detail="The similarity engine returned an unexpected matrix shape.",
        )

    valid_set = set(valid_indices)
    invalid_rows = [
        {
            "row_index": index,
            "input": source_smiles[index],
            "reason": "Blank or invalid SMILES rejected by RDKit.",
        }
        for index in range(n_rows)
        if index not in valid_set
    ]
    smiles_by_valid_row = [source_smiles[index] for index in valid_indices]
    pair_scores = similarities[np.triu_indices(len(valid_indices), k=1)]
    pairs: list[dict[str, Any]] = [
        {
            "row_a_index": int(valid_indices[row_a]),
            "row_b_index": int(valid_indices[row_b]),
            "smiles_a": smiles_by_valid_row[row_a],
            "smiles_b": smiles_by_valid_row[row_b],
            "similarity": float(similarities[row_a, row_b]),
        }
        for row_a in range(len(valid_indices))
        for row_b in range(row_a + 1, len(valid_indices))
        if float(similarities[row_a, row_b]) >= req.threshold
    ]
    pairs.sort(
        key=lambda pair: (
            -float(pair["similarity"]),
            int(pair["row_a_index"]),
            int(pair["row_b_index"]),
        )
    )

    return {
        "dataset_id": req.dataset_id,
        "smiles_column": req.smiles_column,
        "settings": {
            "threshold": req.threshold,
            "fingerprint": req.fingerprint,
            "n_bits": req.n_bits,
            "radius": req.radius,
        },
        "counts": {
            "n_input_rows": n_rows,
            "n_valid_molecules": len(valid_indices),
            "n_invalid_rows": len(invalid_rows),
            "n_pairs": len(pairs),
        },
        "source_row_indices": [int(index) for index in valid_indices],
        "smiles": smiles_by_valid_row,
        "matrix": similarities.tolist(),
        "pairs": pairs,
        "invalid_rows": invalid_rows,
        "stats": {
            "min": float(pair_scores.min()),
            "mean": float(pair_scores.mean()),
            "max": float(pair_scores.max()),
        },
        "engine": "pharmaml.chem.similarity.tanimoto_matrix",
    }


# -- legacy Image Lab: bounded Tanimoto performance benchmark ------------


class SimilarityBenchmarkRequest(BaseModel):
    """Bounded seeded benchmark over the production Tanimoto matrix engine."""

    n_molecules: StrictInt = Field(default=1024, ge=64, le=4096, multiple_of=64)
    seed: StrictInt = Field(default=42, ge=0, le=2_147_483_647)


@router.post("/similarity/benchmark")
def similarity_benchmark(req: SimilarityBenchmarkRequest, request: Request) -> dict:
    """Queue a bounded, reproducible Tanimoto throughput benchmark.

    The run mirrors the retired Image Lab performance tab: seeded binary
    fingerprints (2048 bits, density 0.15) are passed to the real
    :func:`pharmaml.chem.similarity.tanimoto_matrix`. Only timing and matrix
    integrity statistics are retained; the large similarity matrix itself
    is discarded and is never serialized into the job result.

    The peak-memory estimate reserves five output-matrix equivalents plus
    the input bit matrix and a bounded random-generation scratch block for
    the global ComputeScheduler. Cancellation is cooperative at native-kernel
    boundaries; a running NumPy matrix product is not forcibly interrupted.
    """
    from time import perf_counter

    from numpy.random import default_rng

    from pharmaml.chem.similarity import tanimoto_matrix

    n = req.n_molecules
    n_bits = 2048
    density = 0.15
    pair_count = n * n
    output_bytes = pair_count * np.dtype(np.float64).itemsize
    scratch_bytes = min(n, 64) * n_bits * np.dtype(np.float64).itemsize
    matrix_bytes = output_bytes * 5 + n * n_bits + scratch_bytes

    manager: JobManager = request.app.state.job_manager

    def execute(*, cancel_event, job_id: str) -> dict[str, Any]:
        if cancel_event.is_set():
            raise CancelledJob("Similarity benchmark cancelled before fingerprint generation.")
        manager.report_progress(job_id, 10, "generate seeded bit matrix")
        rng = default_rng(req.seed)
        bits = np.zeros((n, n_bits), dtype=np.uint8)
        # Bounded row chunks keep the temporary float64 random block below 1 MiB.
        for start_row in range(0, n, 64):
            if cancel_event.is_set():
                raise CancelledJob("Similarity benchmark cancelled during fingerprint generation.")
            end_row = min(n, start_row + 64)
            bits[start_row:end_row] = (
                rng.random((end_row - start_row, n_bits)) < density
            ).astype(np.uint8)
        if cancel_event.is_set():
            raise CancelledJob("Similarity benchmark cancelled before the Tanimoto matrix.")
        manager.report_progress(job_id, 25, "calculate Tanimoto matrix")
        started = perf_counter()
        similarities = tanimoto_matrix(bits, bits)
        elapsed = max(0.0, perf_counter() - started)
        if cancel_event.is_set():
            raise CancelledJob(
                "Similarity benchmark cancellation was requested during the NumPy kernel; "
                "the completed matrix was discarded."
            )
        manager.report_progress(job_id, 90, "validate and summarize matrix")
        diagonal = np.diag(similarities)
        off_diagonal_count = pair_count - n
        off_diagonal_sum = float(
            similarities.sum(dtype=np.float64) - diagonal.sum(dtype=np.float64)
        )
        off_diagonal_mean = off_diagonal_sum / off_diagonal_count
        pairs_per_second = pair_count / elapsed if elapsed > 0.0 else None
        result = {
            "n_molecules": n,
            "n_bits": n_bits,
            "density": density,
            "seed": req.seed,
            "n_pairs": pair_count,
            "elapsed_seconds": elapsed,
            "pairs_per_second": pairs_per_second,
            "million_pairs_per_second": (
                pairs_per_second / 1_000_000.0
                if pairs_per_second is not None
                else None
            ),
            "matrix_shape": [int(similarities.shape[0]), int(similarities.shape[1])],
            "matrix_dtype": str(similarities.dtype),
            "diagonal_all_ones": bool(np.allclose(diagonal, 1.0)),
            "diagonal_min": float(diagonal.min()),
            "diagonal_max": float(diagonal.max()),
            "off_diagonal_mean": float(off_diagonal_mean),
            "engine": "pharmaml.chem.similarity.tanimoto_matrix",
            "timing_note": (
                "Wall-clock timing is load-dependent and is an observation, "
                "not a performance guarantee."
            ),
        }
        del similarities, bits, diagonal
        if cancel_event.is_set():
            raise CancelledJob("Similarity benchmark cancelled before its result was committed.")
        return result

    try:
        job = manager.submit(
            "chemistry.similarity-benchmark",
            "datasets",
            execute,
            configuration={
                "n_molecules": n,
                "n_bits": n_bits,
                "density": density,
                "seed": req.seed,
                "n_pairs": pair_count,
                "estimated_peak_matrix_bytes": matrix_bytes,
                "cancellation_boundary": "between fingerprint generation and the NumPy matrix kernel",
            },
            expensive=True,
            requested_workers=1,
            matrix_bytes=matrix_bytes,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=f"Could not queue the similarity benchmark: {exc}") from exc
    return {
        "mode": "job",
        "job": job.public(),
        "estimated_peak_matrix_bytes": matrix_bytes,
        "cancellation_note": (
            "Cancellation is cooperative. A running NumPy matrix product completes "
            "before a pending cancellation is acknowledged and its result discarded."
        ),
    }

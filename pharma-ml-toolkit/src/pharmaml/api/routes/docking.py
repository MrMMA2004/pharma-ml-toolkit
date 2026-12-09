"""``/api/v1/docking`` — the Docking workspace's API surface over the
REAL backend (part10's row four).

* ``GET /api/v1/docking/engines`` — the engine catalog: what
  :func:`pharmaml.docking.workflow.locate_engine_binary` finds on this
  host, whether :func:`engine_argv` can actually launch it (the bundled
  ``vina``/``autogrid4``/``autodock4`` are Windows PE executables — on
  a non-Windows host without Wine the launch check fails honestly),
  plus the DOCKSTRING target/objective inventory.
* ``GET /api/v1/docking/dockstring/targets`` — the 58-target catalog
  (:func:`pharmaml.docking.dockstring.target_frame`); single-target
  view at ``/dockstring/targets/{name}``.
* ``POST /api/v1/docking/dockstring/objective`` —
  :func:`evaluate_objective` (F2 / promiscuous_PPAR / selective_JAK2)
  over precomputed docking scores.
* ``POST /api/v1/docking/receptor/prepare`` —
  :func:`pharmaml.docking.receptor.prepare_protein` on pasted PDBQT
  text; the cleaned receptor registers as a downloadable artifact.
* ``POST /api/v1/docking/ligand/pdbqt`` —
  :func:`pharmaml.docking.preparation.smiles_to_pdbqt` (RDKit ETKDG
  embedding + Meeko typing), the ligand PDBQT registered as artifact.
* ``POST /api/v1/docking/import`` — the real structure file import lane
  (part23 §3.1): two optional multipart file parts (at least one
  required) — a receptor ``.pdb`` / ``.pdbqt`` / ``.cif`` / ``.mmcif``
  through the SAME :func:`prepare_protein` the paste lane rides (the
  engine detects mmCIF itself) and a ligand ``.sdf`` / ``.mol`` /
  ``.smi`` parsed server-side by RDKit; both originals register as
  ``kind="structure"`` artifacts, the cleaned receptor additionally as
  the download lane's own ``kind="receptor-pdbqt"`` artifact.  Sync
  only — the parsing is sub-second, so no job mode.
* ``POST /api/v1/docking/parse/vina`` /
  ``POST /api/v1/docking/parse/dlg`` — the REAL parsers
  (:func:`parse_vina_output`, :func:`parse_dlg_summary` +
  :func:`parse_dlg_cluster_table`) over pasted engine logs.
* ``POST /api/v1/docking/scoring/consensus`` /
  ``POST /api/v1/docking/scoring/ligand-efficiency`` —
  :func:`consensus_breakdown` / :func:`ligand_efficiency`.
* ``POST /api/v1/docking/contacts`` — :func:`compute_contacts` +
  :func:`plif_matrix` (protein-ligand interaction fingerprint).
* ``POST /api/v1/docking/pose-rmsd`` —
  :func:`pharmaml.docking.pose_rmsd.best_pose_rmsd` (symmetry-aware).
* ``POST /api/v1/docking/dock`` —
  :func:`pharmaml.docking.smiles_docking.dock_smiles_array` as a
  managed job: the backend's own ``progress(done, total, note)``
  callback drives ``job.progress`` events per finished ligand and
  returning ``False`` from the adapter when the job's cancel flag is
  set triggers the backend's native ``JobCancelled`` (partial results
  preserved) — the job lands CANCELLED, never FAILED.
"""

from __future__ import annotations

import math
import re
import sys
import tempfile
import uuid
from pathlib import Path
from typing import Any, Literal

import pandas as pd
from fastapi import APIRouter, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field, field_validator

from pharmaml.docking.contacts import (
    INTERACTION_CLASSES,
    ContactAtom,
    compute_contacts,
    plif_matrix,
)
from pharmaml.docking.dockstring import (
    DOCKSTRING_OBJECTIVES,
    DOCKSTRING_TARGETS,
    evaluate_objective,
    get_target,
    target_frame,
)
from pharmaml.docking.grid_sites import (
    CENTROID_REFUSAL_NOTE,
    SiteCandidate,
    parse_structure_atoms,
    scan_pockets,
    site_from_ligand_coordinates,
    site_from_ligand_text,
    site_from_selected_residues,
)
from pharmaml.docking.parsing import (
    VinaPose,
    parse_dlg_cluster_table,
    parse_dlg_summary,
    parse_vina_output,
)
from pharmaml.docking.pose_rmsd import best_pose_rmsd
from pharmaml.docking.preparation import smiles_to_pdbqt
from pharmaml.docking.receptor import prepare_protein
from pharmaml.docking.scoring import (
    consensus_breakdown,
    ligand_efficiency,
)
from pharmaml.docking.smiles_docking import dock_smiles_array
from pharmaml.docking.workflow import (
    engine_argv,
    locate_engine_binary,
    run_vina_batch,
    vina_batch_progress,
)
from pharmaml.exceptions import (
    DataValidationError,
    DependencyError,
    DockingError,
    DockingParseError,
)
from pharmaml.exceptions import (
    JobCancelled as BackendJobCancelled,
)
from pharmaml.viz.docking_plots import (
    plot_consensus_ranking,
    plot_contact_map,
    plot_energy_distribution,
    plot_plif_heatmap,
    plot_pose_scores_vs_control,
    plot_receptor_atom_types,
    plot_top_ligands,
)
from pharmaml.viz.export import export_figure

from ..jobs import CancelledJob
from ..stores import MAX_UPLOAD_BYTES, json_safe

router = APIRouter(prefix="/docking", tags=["docking"])

_MAX_RECEPTOR_TEXT = 4_000_000
_MAX_SMILES = 2000
_MAX_CONTACT_ATOMS = 400
_MAX_POSES = 200
_MAX_ROWS = 2000

_ENGINES = ("vina", "autogrid4", "autodock4")


def _engine_catalog() -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []
    boundary: str | None = None
    for name in _ENGINES:
        path = locate_engine_binary(name, None)
        entry: dict[str, Any] = {
            "name": name,
            "bundled": path is not None,
            "binary": Path(path).name if path is not None else None,
            "launchable": False,
        }
        try:
            engine_argv(name, None)
            entry["launchable"] = True
        except DockingError as exc:
            if boundary is None:
                boundary = str(exc)
        entries.append(entry)
    for entry in entries:
        entry["boundary_note"] = (
            boundary
            if not entry["launchable"]
            else "engine resolves and launches on this host"
        )
    return entries


class ReceptorPrepareRequest(BaseModel):
    pdbqt_text: str = Field(min_length=1, max_length=_MAX_RECEPTOR_TEXT)
    # DOCK-3 — the receptor format toggle: ``"pdb"`` runs the engine's
    # Meeko branch (the pasted PDB text is written as ``<stem>.pdb`` in
    # the temp workspace, so ``prepare_protein`` takes its Meeko polymer
    # pipeline — AutoDock4 typing, Gasteiger charges, polar hydrogens;
    # the report answers ``mode: "meeko"``); ``"pdbqt"`` (the default,
    # the only lane before this row) is the passthrough re-filter the
    # route has always served — byte-identical, the regression pin.
    format: Literal["pdbqt", "pdb"] = "pdbqt"
    filename: str = "receptor.pdbqt"
    remove_waters: bool = True
    keep_hetatm: bool = False
    chain: str | None = None
    strip_hydrogens: bool = True
    # part25 Phase 5 -- the opt-in bad-residue fallback (OFF by
    # default: the strict refusal is the honest default; the residues a
    # strict run names are exactly the ones a user must consciously
    # decide to drop).
    allow_bad_res: bool = False
    # the reference site removed residues are checked against (the
    # grid-box center the docking stage will use); None skips the
    # proximity check.
    binding_site: BindingSiteSpec | None = None
    # the explicit confirmation the near-site refusal demands: the
    # route answers 422 (confirmation_required, naming the residues)
    # whenever allow_bad_res removed something near binding_site and
    # this flag is not set.
    confirm_bad_res: bool = False


class BindingSiteSpec(BaseModel):
    """part25 Phase 5 -- the reference site for bad-residue proximity.

    ``center`` is the docking grid-box center (angstrom, exactly three
    finite values); ``radius`` the proximity radius around it.
    """

    center: list[float] = Field(min_length=3, max_length=3)
    radius: float = Field(gt=0, le=100)

    @field_validator("center")
    @classmethod
    def _finite_center(cls, value: list[float]) -> list[float]:
        if not all(math.isfinite(v) for v in value):
            raise ValueError("binding-site center coordinates must be finite")
        return value

    def as_tuple(self) -> tuple[float, float, float, float]:
        return (self.center[0], self.center[1], self.center[2], self.radius)


class LigandPdbqtRequest(BaseModel):
    smiles: str = Field(min_length=1, max_length=2000)
    name: str | None = Field(default=None, max_length=80)
    charge: int | None = Field(default=None, ge=-10, le=10)
    seed: int = Field(default=0, ge=0, le=2**31 - 1)


class ParseTextRequest(BaseModel):
    text: str = Field(min_length=1, max_length=_MAX_RECEPTOR_TEXT)


class ConsensusRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=1, max_length=_MAX_ROWS)
    columns: list[str] = Field(min_length=1, max_length=12)
    weights: list[float] | None = Field(default=None, min_length=1, max_length=12)
    higher_is_better: dict[str, bool] | None = None


class LigandEfficiencyRequest(BaseModel):
    affinity_kcal_mol: float
    num_heavy_atoms: int = Field(ge=1, le=500)


class ContactAtomSpec(BaseModel):
    serial: int = Field(ge=1, le=99999)
    name: str = Field(max_length=4)
    element: str = Field(max_length=2)
    resname: str = Field(max_length=3)
    chain: str = Field(max_length=1)
    resseq: int = Field(ge=0, le=99999)
    x: float
    y: float
    z: float
    autodock_type: str | None = Field(default=None, max_length=2)


class ContactsRequest(BaseModel):
    ligand: list[ContactAtomSpec] = Field(min_length=1, max_length=_MAX_CONTACT_ATOMS)
    receptor: list[ContactAtomSpec] = Field(min_length=1, max_length=_MAX_CONTACT_ATOMS)
    cutoff: float = Field(default=5.0, gt=0.0, le=20.0)


class PoseRmsdRequest(BaseModel):
    smiles: str = Field(min_length=1, max_length=2000)
    coords_ref: list[list[float]] = Field(min_length=3, max_length=500)
    poses: list[list[list[float]]] = Field(min_length=1, max_length=_MAX_POSES)

    @staticmethod
    def _check_rows(coords: Any, what: str) -> None:
        if not coords:
            raise ValueError(f"{what} cannot be empty")
        width = len(coords[0])
        if width != 3:
            raise ValueError(f"{what} rows must be [x, y, z] triples")

    def _validate(self) -> None:
        self._check_rows(self.coords_ref, "coords_ref")
        n_atoms = len(self.coords_ref)
        for i, pose in enumerate(self.poses):
            self._check_rows(pose, f"poses[{i}]")
            if len(pose) != n_atoms:
                raise ValueError(
                    f"poses[{i}] has {len(pose)} atoms; the reference has {n_atoms}"
                )


class GridProvenance(BaseModel):
    """part25 Phase 6 -- where the submitted grid box came from.

    The UI records it on every apply (auto candidate, DOCKSTRING
    target, or the honest ``manual`` fallback) and the dock route
    echoes it into the run's configuration -- the provenance the
    master prompt demands on the docking run.
    """

    method: str = Field(min_length=1, max_length=80)
    source: str = Field(min_length=1, max_length=200)
    chain: str | None = Field(default=None, max_length=8)
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    pocket_id: str | None = Field(default=None, max_length=40)
    margin: float | None = Field(default=None, ge=0.0, le=100.0)
    receptor_atoms_in_box: int | None = Field(default=None, ge=0)
    note: str | None = Field(default=None, max_length=400)


class GridSiteRequest(BaseModel):
    """part25 Phase 6 -- the auto-grid preview request.

    ``method`` is one of the four valid sources (the master prompt's
    own list); ``protein_centroid`` is not among them and never will
    be (the pinned refusal note rides every answer).  Each method's
    input is validated per-request: the typed 422 names what is
    missing, never a silent default.
    """

    receptor_pdbqt: str = Field(min_length=1, max_length=_MAX_RECEPTOR_TEXT)
    method: Literal[
        "reference_ligand", "ligand_coordinates", "selected_residues", "pocket_scan"
    ]
    ligand_text: str | None = Field(default=None, max_length=_MAX_RECEPTOR_TEXT)
    ligand_coordinates: list[list[float]] | None = Field(
        default=None, min_length=1, max_length=500
    )
    residues: list[str] | None = Field(
        default=None, min_length=1, max_length=100
    )
    padding: float = Field(default=4.0, ge=0.0, le=30.0)
    # the pocket-scan knobs (ignored by the other methods)
    scan_step: float = Field(default=1.0, gt=0.25, le=2.0)
    max_pockets: int = Field(default=5, ge=1, le=10)


class DockRequest(BaseModel):
    smiles: list[str] = Field(min_length=1, max_length=_MAX_SMILES)
    receptor_pdbqt: str = Field(min_length=1, max_length=_MAX_RECEPTOR_TEXT)
    engine: Literal["vina", "autodock4"] = "vina"
    center: list[float] = Field(default=[0.0, 0.0, 0.0], min_length=3, max_length=3)
    size: list[float] = Field(
        default=[22.5, 22.5, 22.5], min_length=3, max_length=3
    )
    # DOCK-1 — the AutoDock4 grid quantization the engine has always
    # carried (``dock_smiles_array(..., spacing=0.375)``): the box is
    # quantised to npts = round(size / spacing) + 1 per axis.  Vina
    # IGNORES it (its box is sized in Å directly) — stated here so
    # the knob is never mistaken for a Vina control.  The bounds
    # mirror the engine's own finite-and-positive validation with the
    # route's sanity cap (0.375 is AutoDock's own default).
    spacing: float = Field(default=0.375, gt=0.0, le=2.0)
    exhaustiveness: int = Field(default=8, ge=1, le=64)
    num_modes: int = Field(default=9, ge=1, le=36)
    workers: int = Field(default=1, ge=1, le=16)
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    timeout_s: float = Field(default=3600.0, gt=0.0, le=7200.0)
    mode: Literal["job", "sync"] = "job"
    # part25 Phase 6 -- the grid-box provenance (where the submitted
    # center/size came from); echoed into the run configuration so the
    # docking run records it.  Optional and never validated against
    # the numbers (an edited box is honestly "manual").
    grid_provenance: GridProvenance | None = None


@router.get("/engines")
def engines(request: Request) -> dict:
    return {
        "engines": _engine_catalog(),
        "platform": sys.platform,
        "dockstring": {
            "n_targets": len(DOCKSTRING_TARGETS),
            "objectives": list(DOCKSTRING_OBJECTIVES),
        },
    }


@router.get("/dockstring/targets")
def dockstring_targets(request: Request) -> dict:
    frame = target_frame()
    return {
        "total": len(frame),
        "targets": json_safe(frame.to_dict(orient="records")),
    }


@router.get("/dockstring/targets/{name}")
def dockstring_target_view(name: str, request: Request) -> dict:
    target = get_target(name)  # DataValidationError -> honest 422
    return {
        "name": target.name,
        "center": [float(v) for v in target.center],
        "size": [float(v) for v in target.size],
        "config": target.config_text(),
    }


class ObjectiveRequest(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    scores: dict[str, float] = Field(default_factory=dict)
    qed: float = Field(ge=0.0, le=1.0)


@router.post("/dockstring/objective")
def dockstring_objective(req: ObjectiveRequest, request: Request) -> dict:
    value = evaluate_objective(req.name, req.scores, qed=req.qed)
    return {"objective": req.name, "scores": req.scores, "qed": req.qed, "value": float(value)}


@router.post("/receptor/prepare")
def receptor_prepare(req: ReceptorPrepareRequest, request: Request) -> dict:
    store = request.app.state.artifact_store
    # DOCK-3 — the pdb lane's temp source must carry a ``.pdb`` suffix
    # (the engine's own mode branch keys on it); the stem is the
    # caller's filename's own stem (basename-only, never a path).  The
    # pdbqt lane keeps the caller's filename exactly as before.
    if req.format == "pdb":
        stem = Path(req.filename).stem or "receptor"
        source_name = f"{stem}.pdb"
    else:
        source_name = req.filename
    try:
        with tempfile.TemporaryDirectory(prefix="pharmaml-dock-") as tmp:
            source = Path(tmp) / source_name
            source.write_text(req.pdbqt_text)
            output = Path(tmp) / "receptor-clean.pdbqt"
            report = prepare_protein(
                source,
                output,
                remove_waters=req.remove_waters,
                keep_hetatm=req.keep_hetatm,
                chain=req.chain,
                strip_hydrogens=req.strip_hydrogens,
                allow_bad_res=req.allow_bad_res,
                binding_site=(
                    req.binding_site.as_tuple()
                    if req.binding_site is not None else None
                ),
            )
            payload = report.as_dict()
            data = output.read_bytes()
    except (DockingError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # part25 Phase 5 -- the confirmation gate: when the opt-in fallback
    # removed residues whose centroid lies inside binding_site, the
    # receptor is NOT handed over until the caller explicitly confirms
    # (deleting structure inside the docking site changes the physics of
    # every pose scored there).  The refusal is a typed 422 carrying the
    # residue names + their atom counts so the UI can show exactly what
    # would be lost.
    if (
        req.allow_bad_res
        and report.bad_residues_near_site
        and not req.confirm_bad_res
    ):
        raise HTTPException(
            status_code=422,
            detail={
                "confirmation_required": True,
                "message": (
                    "The bad-residue fallback would remove residues near "
                    "the binding site: "
                    + ", ".join(
                        f"{rid} ({report.bad_residue_atoms.get(rid, '?')} atoms)"
                        for rid in report.bad_residues_near_site
                    )
                    + ". Deleting structure inside the docking site changes "
                    "the physics of every pose scored there. Re-send with "
                    "confirm_bad_res=true to accept, or move the binding "
                    "site."
                ),
                "near_residues": list(report.bad_residues_near_site),
                "removed_residues": list(report.bad_residue_ids),
                "removed_atom_counts": dict(report.bad_residue_atoms),
            },
        )
    # the ephemeral tempdir paths are dead after the request: report
    # the caller's filename instead (no sandbox paths in payloads)
    payload["source"] = source_name
    payload["output_pdbqt"] = "receptor-clean.pdbqt"
    record = store.register(
        kind="receptor-pdbqt",
        filename="receptor-clean.pdbqt",
        content_type="text/plain; charset=utf-8",
        data=data,
        meta={
            "input_atoms": report.input_atoms,
            "output_atoms": report.output_atoms,
            # DOCK-3 — the lane the request rode (the report's own mode
            # is the authoritative answer: "meeko" for the pdb lane,
            # "pdbqt" for the passthrough)
            "format": req.format,
            "mode": report.mode,
            # part25 Phase 5 — the removal provenance rides the artifact
            # (source + fallback flag + every removed residue + count).
            "source": source_name,
            "allow_bad_res": req.allow_bad_res,
            "bad_residue_ids": list(report.bad_residue_ids),
            "bad_residue_atoms": dict(report.bad_residue_atoms),
            "bad_residues_near_site": list(report.bad_residues_near_site),
        },
        provenance={"workflow": "docking"},
    )
    return {"report": json_safe(payload), "artifact": record.view()}


@router.post("/ligand/pdbqt")
def ligand_pdbqt(req: LigandPdbqtRequest, request: Request) -> dict:
    store = request.app.state.artifact_store
    try:
        with tempfile.TemporaryDirectory(prefix="pharmaml-lig-") as tmp:
            target = smiles_to_pdbqt(
                req.smiles, tmp, name=req.name, charge=req.charge, seed=req.seed
            )
            data = target.read_bytes()
            filename = target.name
    except (DockingError, DependencyError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    record = store.register(
        kind="ligand-pdbqt",
        filename=filename,
        content_type="text/plain; charset=utf-8",
        data=data,
        meta={"smiles": req.smiles, "seed": req.seed},
        provenance={"workflow": "docking"},
    )
    return {
        "smiles": req.smiles,
        "name": req.name or filename,
        "size_bytes": len(data),
        "artifact": record.view(),
    }


# --------------------------------------------------------------------------- #
# part23 §3.1 — the real structure file import lane (receptor + ligand)
# --------------------------------------------------------------------------- #

#: the receptor upload whitelist — the suffixes :func:`prepare_protein`
#: itself accepts (``.cif``/``.mmcif`` ride the engine's own gemmi
#: conversion branch, a lane the paste route's pdb/pdbqt ``Literal``
#: does not cover)
_IMPORT_RECEPTOR_SUFFIXES = (".pdb", ".pdbqt", ".cif", ".mmcif")

#: the ligand upload whitelist (``.smiles`` is the ``.smi`` alias)
_IMPORT_LIGAND_SUFFIXES = (".sdf", ".mol", ".smi", ".smiles")

#: the reject rows served in a response / a 422 detail (part23 §2.1's
#: bounded honesty — the count always rides alongside)
_IMPORT_REJECT_LIMIT = 10

#: the bounded snippet a rejected SDF/MOL record contributes to its
#: ``input`` field (the record's own title line)
_IMPORT_SNIPPET_CHARS = 80

#: the chemical MIME types the original uploads register under
_RECEPTOR_CONTENT_TYPES = {
    ".pdb": "chemical/x-pdb",
    ".pdbqt": "chemical/x-pdb",
    ".cif": "chemical/x-mmcif",
    ".mmcif": "chemical/x-mmcif",
}
_LIGAND_CONTENT_TYPES = {
    ".sdf": "chemical/x-mdl-sdfile",
    ".mol": "chemical/x-mdl-sdfile",
    ".smi": "chemical/x-daylight-smiles",
    ".smiles": "chemical/x-daylight-smiles",
}


async def _read_structure_upload(
    file: UploadFile | None, label: str, allowed: tuple[str, ...]
) -> tuple[bytes, str, str] | None:
    """Read one structure upload part — part23 §3.1's transport rules.

    The md.py load lane's own order, verbatim in spirit: the suffix
    whitelist answers 415 first (wheel-independent), the datasets lane's
    shared 64 MiB cap 413, an empty file 422.  ``None`` means the part
    was absent (the caller states the at-least-one-file rule).
    """
    if file is None or not file.filename:
        return None
    name = Path(file.filename).name  # basename-only, never a path
    suffix = Path(name).suffix.lower()
    if suffix not in allowed:
        raise HTTPException(
            status_code=415,
            detail=(
                f"Unsupported {label} file type {suffix or '<none>'!r}; "
                "allowed: " + ", ".join(allowed)
            ),
        )
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=(
                f"Upload of {label} ({len(data)} bytes) exceeds the "
                f"{MAX_UPLOAD_BYTES}-byte session cap."
            ),
        )
    if not data:
        raise HTTPException(
            status_code=422, detail=f"Empty {label} upload."
        )
    return data, name, suffix


def _require_chem():
    """Import and return RDKit's ``Chem`` module, or raise the honest 422.

    This module used to import RDKit at the top, so a host without the
    optional ``chem`` extra could not start the API server at all: the
    import failure killed ``pharmaml.api`` before the app existed. Every
    other chem surface imports RDKit inside its function and answers a
    typed :class:`DependencyError` (mapped to 422). This does the same.
    """
    try:
        from rdkit import Chem
    except ImportError as exc:
        raise DependencyError(
            "RDKit is required for structure parsing and pose RMSD. "
            "From the toolkit package root, run:  python -m pip install -e '.[chem]'"
        ) from exc
    return Chem


def _parse_ligand_structure(
    text: str, suffix: str
) -> tuple[list[str], list[str], list[dict[str, Any]]]:
    """Parse the ligand structure text server-side with RDKit.

    The backend stays the scientific authority (part23 §3.1: no RDKit
    work in TypeScript).  ``.sdf`` rides ``Chem.SDMolSupplier`` over the
    whole text (a multi-molecule SDF yields a list), ``.mol`` the
    single-record ``Chem.MolFromMolBlock``, and ``.smi`` / ``.smiles``
    the per-line ``SMILES name`` dialect — the first
    whitespace-delimited token is the SMILES, the rest the name.

    Returns ``(smiles, names, rejected)``: the canonical SMILES
    (``Chem.MolToSmiles``), the names (the SDF record titles / the
    rest-of-line names), and one ``{row, input, reason}`` reject row per
    molecule that failed to parse — part23 §2.1's reject accounting,
    never a silent drop.
    """
    Chem = _require_chem()
    smiles: list[str] = []
    names: list[str] = []
    rejected: list[dict[str, Any]] = []
    if suffix == ".sdf":
        supplier = Chem.SDMolSupplier()
        supplier.SetData(text)
        rows = list(supplier)
        # the $$$$-delimited records, for the bounded snippet a reject
        # carries (its own title line — honest, never the whole CTAB)
        records = [record.strip() for record in text.split("$$$$")]
        if records and records[-1] == "":
            records.pop()
    elif suffix == ".mol":
        rows = [Chem.MolFromMolBlock(text)]
        records = [text.strip()]
    else:  # .smi / .smiles — the SMILES-name dialect, one per line
        for row, line in enumerate(text.splitlines(), start=1):
            stripped = line.strip()
            if stripped == "":
                continue
            tokens = stripped.split()
            raw = tokens[0]
            mol = Chem.MolFromSmiles(raw)
            if mol is None:
                rejected.append(
                    {
                        "row": row,
                        "input": raw[:_IMPORT_SNIPPET_CHARS],
                        "reason": f"RDKit could not parse the SMILES {raw!r}",
                    }
                )
                continue
            smiles.append(Chem.MolToSmiles(mol))
            names.append(" ".join(tokens[1:]))
        return smiles, names, rejected
    for row, mol in enumerate(rows, start=1):
        if mol is None:
            snippet = (
                records[row - 1].splitlines()[0]
                if row - 1 < len(records) and records[row - 1] != ""
                else f"record {row}"
            )
            rejected.append(
                {
                    "row": row,
                    "input": snippet[:_IMPORT_SNIPPET_CHARS],
                    "reason": "RDKit could not parse this MOL/SDF record "
                    "(malformed CTAB)",
                }
            )
            continue
        smiles.append(Chem.MolToSmiles(mol))
        names.append(
            mol.GetProp("_Name").strip() if mol.HasProp("_Name") else ""
        )
    return smiles, names, rejected


@router.post("/import")
async def import_structures(
    request: Request,
    receptor: UploadFile | None = None,
    ligand: UploadFile | None = None,
    # part25 Phase 5: the same opt-in the paste lane rides (OFF by
    # default); no binding site here -- the upload lane has no grid box
    # yet, so removals are only reported, never proximity-checked.
    allow_bad_res: bool = Form(False),
) -> dict:
    """The real structure file import lane (part23 §3.1).

    Two OPTIONAL multipart file parts, at least one required: a
    ``receptor`` (``.pdb`` / ``.pdbqt`` / ``.cif`` / ``.mmcif``) and a
    ``ligand`` (``.sdf`` / ``.mol`` / ``.smi`` / ``.smiles``).  The
    transport rules answer first and are wheel-independent (the suffix
    whitelist 415, the datasets lane's shared 64 MiB cap 413, the empty
    file 422); the decode boundary then rides the SAME engines the
    paste lanes serve, never a parallel implementation:

    * the receptor runs the existing :func:`prepare_protein` — the
      engine itself detects mmCIF (gemmi) and picks the Meeko/passthrough
      branch from the temp source's own suffix, so ``.cif`` / ``.mmcif``
      imports work here even though the paste route's format ``Literal``
      covers only pdb/pdbqt.  The cleaned receptor registers as the
      download lane's own ``kind="receptor-pdbqt"`` artifact exactly
      like ``/receptor/prepare``; the ORIGINAL upload additionally
      registers as a ``kind="structure"`` artifact (its meta carries
      the filename + byte size; the store computes the sha256 itself).
    * the ligand parses server-side with RDKit
      (:func:`_parse_ligand_structure`) into canonical SMILES + names;
      every molecule that failed is a served ``{row, input, reason}``
      reject row (bounded to the first 10, the count alongside — the
      part23 §2.1 pattern), and a file where NO molecule parses is the
      honest 422 listing those rejects.  The original file registers as
      a ``kind="structure"`` artifact too.

    Sync only by design: structure parsing is sub-second, so no job
    mode rides this route (the dock lane's own job envelope stays the
    long-running boundary).
    """
    store = request.app.state.artifact_store
    receptor_upload = await _read_structure_upload(
        receptor, "receptor", _IMPORT_RECEPTOR_SUFFIXES
    )
    ligand_upload = await _read_structure_upload(
        ligand, "ligand", _IMPORT_LIGAND_SUFFIXES
    )
    if receptor_upload is None and ligand_upload is None:
        raise HTTPException(
            status_code=422,
            detail=(
                "upload at least one structure file (a receptor "
                "(.pdb / .pdbqt / .cif / .mmcif) and/or a ligand "
                "(.sdf / .mol / .smi))"
            ),
        )

    receptor_payload: dict[str, Any] | None = None
    if receptor_upload is not None:
        data, name, suffix = receptor_upload
        stem = Path(name).stem or "receptor"
        source_name = f"{stem}{suffix}"
        try:
            with tempfile.TemporaryDirectory(prefix="pharmaml-import-") as tmp:
                source = Path(tmp) / source_name
                source.write_bytes(data)
                output = Path(tmp) / "receptor-clean.pdbqt"
                report = prepare_protein(source, output, allow_bad_res=allow_bad_res)
                payload = report.as_dict()
                cleaned = output.read_bytes()
        except (DockingError, DependencyError, DataValidationError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        # the ephemeral tempdir paths are dead after the request: report
        # the caller's filename instead (no sandbox paths in payloads)
        payload["source"] = source_name
        payload["output_pdbqt"] = "receptor-clean.pdbqt"
        original = store.register(
            kind="structure",
            filename=name,
            content_type=_RECEPTOR_CONTENT_TYPES[suffix],
            data=data,
            meta={
                "role": "receptor",
                "filename": name,
                "size_bytes": len(data),
            },
            provenance={"workflow": "docking"},
        )
        cleaned_record = store.register(
            kind="receptor-pdbqt",
            filename="receptor-clean.pdbqt",
            content_type="text/plain; charset=utf-8",
            data=cleaned,
            meta={
                "input_atoms": report.input_atoms,
                "output_atoms": report.output_atoms,
                "format": suffix.lstrip("."),
                "mode": report.mode,
                "imported_from_artifact_id": original.artifact_id,
            },
            provenance={"workflow": "docking"},
        )
        receptor_payload = {
            "report": json_safe(payload),
            "original_artifact_id": original.artifact_id,
            "original_artifact": original.view(),
            "cleaned_artifact_id": cleaned_record.artifact_id,
            "cleaned_artifact": cleaned_record.view(),
        }

    ligand_payload: dict[str, Any] | None = None
    if ligand_upload is not None:
        data, name, suffix = ligand_upload
        text = data.decode("utf-8-sig", errors="ignore")
        smiles, names, rejected = _parse_ligand_structure(text, suffix)
        if not smiles:
            if rejected:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"no molecule in {name!r} could be parsed — the "
                        f"rejected rows (first {_IMPORT_REJECT_LIMIT}): "
                        + "; ".join(
                            f"row {r['row']} ({r['input']!r}): {r['reason']}"
                            for r in rejected[:_IMPORT_REJECT_LIMIT]
                        )
                    ),
                )
            raise HTTPException(
                status_code=422,
                detail=f"no molecule records found in {name!r}",
            )
        original = store.register(
            kind="structure",
            filename=name,
            content_type=_LIGAND_CONTENT_TYPES[suffix],
            data=data,
            meta={
                "role": "ligand",
                "filename": name,
                "size_bytes": len(data),
                "n_molecules": len(smiles),
                "n_rejected": len(rejected),
            },
            provenance={"workflow": "docking"},
        )
        ligand_payload = {
            "smiles": smiles,
            "names": names,
            "rejected": rejected[:_IMPORT_REJECT_LIMIT],
            "n_molecules": len(smiles),
            "n_rejected": len(rejected),
            "original_artifact_id": original.artifact_id,
            "original_artifact": original.view(),
        }

    return {"receptor": receptor_payload, "ligand": ligand_payload}


@router.post("/parse/vina")
def vina_parse(req: ParseTextRequest, request: Request) -> dict:
    try:
        poses = parse_vina_output(req.text)
    except DockingParseError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "n_poses": len(poses),
        "poses": [
            {
                "mode": int(p.mode),
                "affinity": float(p.affinity),
                "rmsd_ub": float(p.rmsd_ub),
                "rmsd_lb": float(p.rmsd_lb),
            }
            for p in poses
        ],
    }


@router.post("/parse/dlg")
def dlg_parse(req: ParseTextRequest, request: Request) -> dict:
    try:
        summary = parse_dlg_summary(req.text)
        clusters = parse_dlg_cluster_table(req.text)
    except DockingParseError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "summary": json_safe(summary),
        "clusters": json_safe(
            [
                {
                    "rank": int(c.rank),
                    "lowest_energy": float(c.lowest_energy),
                    "mean_energy": float(c.mean_energy),
                    "num_in_cluster": int(c.num_in_cluster),
                }
                for c in clusters
            ]
        ),
    }


@router.post("/scoring/consensus")
def scoring_consensus(req: ConsensusRequest, request: Request) -> dict:
    if req.weights is not None and len(req.weights) != len(req.columns):
        raise HTTPException(
            status_code=422,
            detail="weights must align with the columns list",
        )
    frame = pd.DataFrame(req.rows)
    if req.weights is not None:
        req.weights = [float(w) for w in req.weights]
    try:
        breakdown = consensus_breakdown(
            frame,
            req.columns,
            weights=req.weights,
            higher_is_better=req.higher_is_better,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    rows = breakdown.to_dict(orient="records")
    return {
        "columns": req.columns,
        "n_rows": len(breakdown),
        "rows": json_safe(rows),
    }


@router.post("/scoring/ligand-efficiency")
def scoring_ligand_efficiency(
    req: LigandEfficiencyRequest, request: Request
) -> dict:
    value = ligand_efficiency(req.affinity_kcal_mol, req.num_heavy_atoms)
    return {
        "affinity_kcal_mol": req.affinity_kcal_mol,
        "num_heavy_atoms": req.num_heavy_atoms,
        "ligand_efficiency": float(value),
    }


@router.post("/contacts")
def contacts(req: ContactsRequest, request: Request) -> dict:
    ligand = [
        ContactAtom(**spec.model_dump()) for spec in req.ligand
    ]
    receptor = [
        ContactAtom(**spec.model_dump()) for spec in req.receptor
    ]
    records = compute_contacts(ligand, receptor, cutoff=req.cutoff)
    plif = plif_matrix(records)
    plif_rows = []
    if len(records) > 0:
        for residue, row in zip(plif.index, plif.to_numpy()):
            entry: dict[str, Any] = {"residue": str(residue)}
            for cls, value in zip(INTERACTION_CLASSES, row[: len(INTERACTION_CLASSES)]):
                entry[cls] = int(value)
            entry["total"] = int(row[-1])
            plif_rows.append(entry)
    return {
        "cutoff": req.cutoff,
        "n_contacts": len(records),
        "interaction_classes": list(INTERACTION_CLASSES),
        "contacts": [
            {
                "ligand_serial": int(c.ligand_atom.serial),
                "ligand_atom": c.ligand_atom.name,
                "receptor_residue": c.receptor_atom.residue_key,
                "receptor_atom": c.receptor_atom.name,
                "distance": float(c.distance),
                "interaction": c.interaction,
            }
            for c in records[:_MAX_CONTACT_ATOMS]
        ],
        "plif": plif_rows,
    }


@router.post("/pose-rmsd")
def pose_rmsd(req: PoseRmsdRequest, request: Request) -> dict:
    try:
        req._validate()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    Chem = _require_chem()
    mol = Chem.MolFromSmiles(req.smiles)
    if mol is None:
        raise HTTPException(
            status_code=422, detail=f"invalid SMILES {req.smiles!r}"
        )
    import numpy as np

    ref = np.asarray(req.coords_ref, dtype=float)
    poses = [np.asarray(p, dtype=float) for p in req.poses]
    values = best_pose_rmsd(mol, ref, poses)
    return {
        "smiles": req.smiles,
        "n_atoms": int(mol.GetNumAtoms()),
        "n_poses": len(poses),
        "rmsd": [float(v) for v in values],
    }


# ---------------------------------------------------------------------------
# DOCK-4 — the docking figure families as registered artifacts
# ---------------------------------------------------------------------------

#: the six figure families ``viz/docking_plots.py`` ships (the roadmap's
#: row 27: the engines were always Implemented, no route ever served
#: them).  Each renders through the REAL engine then rides the shared
#: ``export_figure`` four-format stack + the artifact store.  part26
#: R17 adds the seventh: the two-panel all-poses / best-pose vs
#: control figure.
DOCKING_FIGURE_FAMILIES: tuple[str, ...] = (
    "energy-distribution",
    "top-ligands",
    "consensus-ranking",
    "contact-map",
    "plif-heatmap",
    "receptor-atom-types",
    "poses-vs-control",
)
_FIGURE_EXTENSIONS = {"PNG": ".png", "SVG": ".svg", "TIFF": ".tiff", "JPEG": ".jpg"}
_FIGURE_CONTENT_TYPES = {
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".tiff": "image/tiff",
    ".jpg": "image/jpeg",
}


class DockFigureRequest(BaseModel):
    """One figure render across the seven docking families.

    The family-specific fields ride one request model (the unused
    fields are ignored per family); the summary-frame families take
    the rows the dock/parse routes answer (``folder`` + the energy
    column vocabulary :func:`plot_energy_distribution` pins), the
    contact families take the SAME atom-spec rows the ``/contacts``
    route takes (contacts are recomputed through the REAL
    ``compute_contacts`` — the engine's own empty-map 422 surfaces
    verbatim), ``receptor-atom-types`` takes the ``atom_types``
    mapping the receptor/prepare report answers, and the part26 R17
    ``poses-vs-control`` family takes the per-ligand pose rows (the
    ``parse_vina_output`` vocabulary) plus the control score with its
    provenance label.
    """

    # summary-frame families: energy-distribution / top-ligands /
    # consensus-ranking (rows as the scan vocabulary: folder + the
    # best_lowest_energy / top_lowest_energy columns, or the rescored
    # consensus frame)
    rows: list[dict[str, Any]] | None = Field(
        default=None, min_length=1, max_length=_MAX_ROWS
    )
    energy_column: str | None = Field(default=None, max_length=64)
    bins: int = Field(default=20, ge=1, le=1000)
    top_n: int | None = Field(default=None, ge=1, le=100)
    identity_column: str | None = Field(default=None, max_length=64)
    consensus_column: str = Field(default="consensus", max_length=64)
    # contact families: the contacts route's own atom-spec rows
    ligand: list[ContactAtomSpec] | None = Field(
        default=None, min_length=1, max_length=_MAX_CONTACT_ATOMS
    )
    receptor: list[ContactAtomSpec] | None = Field(
        default=None, min_length=1, max_length=_MAX_CONTACT_ATOMS
    )
    cutoff: float = Field(default=5.0, gt=0.0, le=20.0)
    atom_level: bool = False
    bits: bool = False
    # receptor-atom-types: the {type: count} mapping
    atom_types: dict[str, int] | None = None
    # poses-vs-control (part26 R17): the per-ligand pose rows
    # (ligand / mode / affinity / rmsd_lb / rmsd_ub — the parse_vina_output
    # vocabulary) + the control score with its provenance label
    pose_rows: list[dict[str, Any]] | None = Field(
        default=None, min_length=1, max_length=_MAX_ROWS
    )
    control_score: float | None = None
    control_source: str | None = Field(default=None, max_length=120)
    title: str | None = Field(default=None, max_length=120)
    format: Literal["PNG", "SVG", "TIFF", "JPEG"] = "PNG"
    dpi: int = Field(default=150, ge=72, le=300)


def _render_docking_figure(family: str, req: DockFigureRequest) -> Any:
    """Dispatch one family onto its REAL engine (matplotlib Figure)."""
    if family in ("energy-distribution", "top-ligands", "consensus-ranking"):
        if req.rows is None:
            raise DataValidationError(
                f"the {family} family needs the summary rows (the scan "
                f"vocabulary: folder + the energy column)"
            )
        frame = pd.DataFrame(req.rows)
        title_kwargs: dict[str, Any] = {} if req.title is None else {"title": req.title}
        if family == "energy-distribution":
            return plot_energy_distribution(
                frame,
                energy_column=req.energy_column,
                bins=req.bins,
                **title_kwargs,
            )
        if family == "top-ligands":
            return plot_top_ligands(
                frame,
                top_n=req.top_n,
                energy_column=req.energy_column,
                **title_kwargs,
            )
        return plot_consensus_ranking(
            frame,
            identity_column=req.identity_column,
            consensus_column=req.consensus_column,
            top_n=req.top_n,
            **title_kwargs,
        )
    if family in ("contact-map", "plif-heatmap"):
        if req.ligand is None or req.receptor is None:
            raise DataValidationError(
                f"the {family} family needs the ligand + receptor atom "
                f"rows (the contacts route's own vocabulary)"
            )
        ligand = [ContactAtom(**spec.model_dump()) for spec in req.ligand]
        receptor = [ContactAtom(**spec.model_dump()) for spec in req.receptor]
        records = compute_contacts(ligand, receptor, cutoff=req.cutoff)
        if family == "contact-map":
            return plot_contact_map(records, atom_level=req.atom_level,
                                    **({} if req.title is None else {"title": req.title}))
        return plot_plif_heatmap(records, bits=req.bits,
                                 **({} if req.title is None else {"title": req.title}))
    if family == "poses-vs-control":
        return _render_poses_vs_control(req)
    # receptor-atom-types
    if req.atom_types is None:
        raise DataValidationError(
            "the receptor-atom-types family needs the atom_types mapping "
            "(the receptor/prepare report answers it)"
        )
    return plot_receptor_atom_types(
        req.atom_types,
        **({} if req.title is None else {"title": req.title}),
    )


def _parse_pose_rows(rows: list[dict[str, Any]]) -> dict[str, list[VinaPose]]:
    """Validate + group the pose-row vocabulary (parse_vina_output)."""
    poses_by_ligand: dict[str, list[VinaPose]] = {}
    for row in rows:
        ligand = str(row.get("ligand", "")).strip()
        if not ligand:
            raise DataValidationError(
                "every pose row needs a non-empty 'ligand' id"
            )
        try:
            pose = VinaPose(
                mode=int(row["mode"]),
                affinity=float(row["affinity"]),
                rmsd_ub=float(row.get("rmsd_ub", 0.0)),
                rmsd_lb=float(row.get("rmsd_lb", 0.0)),
            )
        except (KeyError, TypeError, ValueError) as exc:
            raise DataValidationError(
                f"pose row for ligand {ligand!r} is malformed (needs "
                f"numeric 'mode' and 'affinity'): {exc}"
            ) from exc
        poses_by_ligand.setdefault(ligand, []).append(pose)
    return poses_by_ligand


def _render_poses_vs_control(req: DockFigureRequest) -> Any:
    """The part26 R17 two-panel figure over the pose-row vocabulary."""
    if req.pose_rows is None:
        raise DataValidationError(
            "the poses-vs-control family needs the pose rows (the "
            "parse_vina_output vocabulary: ligand / mode / affinity / "
            "rmsd_lb / rmsd_ub per row)"
        )
    if req.control_score is None:
        raise DataValidationError(
            "the poses-vs-control family needs control_score (the "
            "reference docking score in kcal/mol, with its provenance "
            "in control_source)"
        )
    poses_by_ligand = _parse_pose_rows(req.pose_rows)
    kwargs: dict[str, Any] = {}
    if req.title is not None:
        kwargs["title"] = req.title
    if req.control_source is not None:
        kwargs["control_source"] = req.control_source
    return plot_pose_scores_vs_control(
        poses_by_ligand, req.control_score, **kwargs
    )


@router.post("/figures/{family}")
def docking_figure(family: str, req: DockFigureRequest, request: Request) -> dict:
    """Render one docking figure family as a registered artifact.

    DOCK-4 (the roadmap's row 27): ``viz/docking_plots.py``'s six
    figure engines, unreachable from any route until now, served
    through the shared ``export_figure`` four-format stack; the
    registered artifact rides the existing artifact-row download lane
    (digest-verified).  Rendering is sub-second matplotlib — the sync
    figure-lane pattern every ``routes/visualization.py`` figure rides.
    """
    if family not in DOCKING_FIGURE_FAMILIES:
        raise DataValidationError(
            f"unknown docking figure family {family!r}; the served "
            f"families are: {', '.join(DOCKING_FIGURE_FAMILIES)}"
        )
    store = request.app.state.artifact_store
    try:
        figure = _render_docking_figure(family, req)
        extension = _FIGURE_EXTENSIONS[req.format]
        with tempfile.TemporaryDirectory(prefix="pharmaml-dock-fig-") as tmp:
            target = Path(tmp) / f"figure{extension}"
            result = export_figure(figure, target, dpi=float(req.dpi))
            data = target.read_bytes()
    except (DockingError, DependencyError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    meta: dict[str, Any] = {
        "family": family,
        "format": result.format,
        "width": result.width,
        "height": result.height,
        "dpi": req.dpi,
        "export_warnings": list(result.warnings or []),
    }
    if family == "poses-vs-control" and req.control_score is not None:
        # part26 R17 -- the strict-better statistics ride the artifact
        # metadata so the headline survives the download lane
        from pharmaml.viz.docking_plots import pose_control_statistics

        stats = pose_control_statistics(
            _parse_pose_rows(req.pose_rows or []), req.control_score
        )
        meta.update({
            "control_score": stats.control,
            "n_better": stats.n_better,
            "n_valid": stats.n_valid,
            "n_no_pose": stats.n_no_pose,
            "n_ligands": stats.n_ligands,
            "median": stats.median,
            "q1": stats.q1,
            "q3": stats.q3,
        })
    record = store.register(
        kind="figure",
        filename=f"docking-{family}{extension}",
        content_type=_FIGURE_CONTENT_TYPES[extension],
        data=data,
        meta=meta,
        provenance={"workflow": "docking"},
    )
    return {"family": family, "artifact": record.view()}


@router.post("/grid-site/preview")
def grid_site_preview(req: GridSiteRequest, request: Request) -> dict:
    """part25 Phase 6 -- the auto-grid preview over the four valid
    sources (the master prompt's own list).

    Every candidate carries the full preview the prompt demands:
    center, size X/Y/Z, margin, Å units, chain, input source, method,
    confidence and atom coverage.  The pocket scan answers every
    candidate it found (the multi-pocket ambiguity the UI makes the
    user resolve); the ligand/residue lanes answer exactly one.

    The whole-protein centroid is NOT a source and never becomes one:
    :data:`CENTROID_REFUSAL_NOTE` rides every answer verbatim (an apo
    structure's centroid is a geometric average, not a pocket).
    """
    try:
        receptor_atoms = parse_structure_atoms(req.receptor_pdbqt)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    def _require(condition: bool, message: str) -> None:
        if not condition:
            raise HTTPException(
                status_code=422,
                detail={
                    "method_requires": True,
                    "message": message,
                    "method": req.method,
                },
            )

    candidates: list[SiteCandidate]
    if req.method == "reference_ligand":
        _require(
            req.ligand_text is not None and req.ligand_text.strip() != "",
            "reference_ligand needs ligand_text -- the co-crystal "
            "ligand's own PDB/PDBQT records (its experimental position "
            "is the evidence; the receptor's centroid is not a site).",
        )
        assert req.ligand_text is not None and req.ligand_text.strip() != ""
        try:
            candidates = [
                site_from_ligand_text(
                    req.ligand_text, receptor_atoms, padding=req.padding
                )
            ]
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    elif req.method == "ligand_coordinates":
        _require(
            req.ligand_coordinates is not None,
            "ligand_coordinates needs ligand_coordinates -- the known "
            "ligand position as [x, y, z] rows (Å, the receptor's own "
            "coordinate frame).",
        )
        assert req.ligand_coordinates is not None
        try:
            candidates = [
                site_from_ligand_coordinates(
                    req.ligand_coordinates, receptor_atoms, padding=req.padding
                )
            ]
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    elif req.method == "selected_residues":
        _require(
            req.residues is not None and len(req.residues) > 0,
            "selected_residues needs residues -- the curated site "
            "residues as <chain>:<number> ids (e.g. A:972).",
        )
        assert req.residues is not None and len(req.residues) > 0
        try:
            candidates = [
                site_from_selected_residues(
                    receptor_atoms, req.residues, padding=req.padding
                )
            ]
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    else:  # pocket_scan -- the documented LIGSITE-style detector
        try:
            candidates = scan_pockets(
                receptor_atoms,
                step=req.scan_step,
                padding=req.padding,
                max_pockets=req.max_pockets,
            )
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    notes = [CENTROID_REFUSAL_NOTE]
    if req.method == "pocket_scan" and not candidates:
        notes.append(
            "No enclosed cavities were found at this step/reach -- the "
            "scan is geometric (LIGSITE-style burial); shallow or "
            "exposed depressions are invisible to it. Try a finer step, "
            "or use one of the evidence-based sources; the protein "
            "centroid is NOT offered as a fallback (it is not a binding "
            "site)."
        )
    return {
        "units": "angstrom",
        "method": req.method,
        "receptor_atoms": len(receptor_atoms),
        "padding": req.padding,
        "candidates": [c.as_dict() for c in candidates],
        "ambiguity": len(candidates) > 1,
        "honesty_notes": notes,
    }


def _dock_body(
    smiles: list[str],
    receptor_pdbqt: str,
    engine: str,
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    spacing: float,
    exhaustiveness: int,
    num_modes: int,
    workers: int,
    seed: int,
    timeout_s: float,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL dock_smiles_array over a temp workspace."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the docking stage.")

    def progress_adapter(done: int, total: int, note: Any = None) -> bool:
        if manager is not None and job_id is not None:
            pct = min(99, int(100.0 * done / max(1, total)))
            stage = f"ligand {done}/{total}"
            if note:
                stage = f"{stage} ({note})"
            manager.report_progress(job_id, pct, stage)
        # returning False stops the batch at its own checkpoint: the
        # backend raises its native JobCancelled with partial results
        return not (cancel_event is not None and cancel_event.is_set())

    with tempfile.TemporaryDirectory(prefix="pharmaml-dock-run-") as tmp:
        receptor = Path(tmp) / "receptor.pdbqt"
        receptor.write_text(receptor_pdbqt)
        out_dir = Path(tmp) / "results"
        try:
            frame = dock_smiles_array(
                smiles,
                receptor,
                out_dir,
                engine=engine,
                center=center,
                size=size,
                spacing=spacing,
                exhaustiveness=exhaustiveness,
                num_modes=num_modes,
                workers=workers,
                seed=seed,
                timeout_s=timeout_s,
                keep_folders=False,
                progress=progress_adapter,
            )
        except BackendJobCancelled as exc:
            raise CancelledJob(str(exc)) from exc
        except DockingError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    rows = frame.to_dict(orient="records")
    n_ok = sum(1 for r in rows if r.get("ok"))
    return {
        "n_ligands": len(rows),
        "n_ok": n_ok,
        "n_failed": len(rows) - n_ok,
        "rows": json_safe(rows),
    }


@router.post("/dock")
def dock(req: DockRequest, request: Request) -> dict:
    """Dock ligands against one prepared receptor (the REAL engine).

    DOCK-1: the request now carries ``spacing`` — the AutoDock4 grid
    quantization the engine has always taken (``npts = round(size /
    spacing) + 1`` per axis, 0.375 = AutoDock's own default),
    forwarded verbatim; **vina ignores it** (its box is sized in Å
    directly) — the stated-not-silently-dropped rule.
    """
    # pre-validate the engine launch up front (both modes): an
    # unlaunchable engine is an environmental boundary, not a job
    try:
        engine_argv("vina" if req.engine == "vina" else "autodock4", None)
    except DockingError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"docking engine unavailable on this host: {exc}",
        ) from exc
    center = (float(req.center[0]), float(req.center[1]), float(req.center[2]))
    size = (float(req.size[0]), float(req.size[1]), float(req.size[2]))
    # part25 Phase 6 -- the grid-box provenance rides the run record
    # (job configuration / sync answer) verbatim; absent means the UI
    # never recorded one (never fabricated here).
    provenance = (
        req.grid_provenance.model_dump() if req.grid_provenance is not None else None
    )
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_dock_body(
                req.smiles, req.receptor_pdbqt, req.engine, center, size,
                req.spacing, req.exhaustiveness, req.num_modes, req.workers,
                req.seed, req.timeout_s,
            ),
            "grid_provenance": provenance,
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "docking.dock",
        "docking",
        _dock_body,
        configuration={
            "engine": req.engine,
            "n_smiles": len(req.smiles),
            "center": req.center,
            "size": req.size,
            "spacing": req.spacing,
            "exhaustiveness": req.exhaustiveness,
            "num_modes": req.num_modes,
            "workers": req.workers,
            "seed": req.seed,
            "timeout_s": req.timeout_s,
            "grid_provenance": provenance,
        },
        smiles=req.smiles,
        receptor_pdbqt=req.receptor_pdbqt,
        engine=req.engine,
        center=center,
        size=size,
        spacing=req.spacing,
        exhaustiveness=req.exhaustiveness,
        num_modes=req.num_modes,
        workers=req.workers,
        seed=req.seed,
        timeout_s=req.timeout_s,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


# ---------------------------------------------------------------------------
# DOCK-2 — durable, resumable docking campaigns (the roadmap's row 20)
# ---------------------------------------------------------------------------

#: filename-safe campaign/ligand identifiers (no path traversal, ever)
_SAFE_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")

#: the campaign lane's own ligand bound (a multi-hour screen, not a
#: quick dock: 256 ligands is the honest ceiling of one request)
_MAX_CAMPAIGN_LIGANDS = 256


class PdbqtLigand(BaseModel):
    """One named ligand PDBQT text riding a campaign request."""

    name: str = Field(min_length=1, max_length=64)
    text: str = Field(min_length=1, max_length=_MAX_RECEPTOR_TEXT)


class CampaignRequest(BaseModel):
    """POST /api/v1/docking/campaign — the durable, resumable campaign.

    The engine (``run_vina_batch``) docks every ligand PDBQT against
    one receptor with one Vina config, writing ``<stem>_out.pdbqt`` +
    ``<stem>.log`` into a DURABLE per-campaign folder under the
    persistence data dir (``<data_dir>/campaigns/<campaign_id>/``):
    cancel at ligand 90 of 100 and every completed pose survives on
    disk — re-submit with the same ``campaign_id`` and
    ``skip_existing=True`` skips the completed ligands (the engine's
    own file-presence heuristic, its caveats stated in the answer).
    """

    # the resume lane: re-submit with an existing campaign's id; None
    # mints a fresh durable campaign folder
    campaign_id: str | None = None
    ligands: list[PdbqtLigand] = Field(min_length=1, max_length=_MAX_CAMPAIGN_LIGANDS)
    receptor_pdbqt: str = Field(min_length=1, max_length=_MAX_RECEPTOR_TEXT)
    center: list[float] = Field(default=[0.0, 0.0, 0.0], min_length=3, max_length=3)
    size: list[float] = Field(
        default=[22.5, 22.5, 22.5], min_length=3, max_length=3
    )
    # DOCK-1's own vocabulary rides here too (the campaign conf is
    # Vina's, whose box is sized in Å directly — spacing is stated,
    # never silently applied)
    spacing: float = Field(default=0.375, gt=0.0, le=2.0)
    exhaustiveness: int = Field(default=8, ge=1, le=64)
    num_modes: int = Field(default=9, ge=1, le=36)
    workers: int = Field(default=1, ge=1, le=16)
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    timeout_s: float = Field(default=3600.0, gt=0.0, le=7200.0)
    # the resume lane: True skips ligands whose pose + non-empty log
    # already exist (the engine's own heuristic)
    skip_existing: bool = True


def _campaign_root(request: Request) -> Path:
    """The durable campaigns root under the persistence data dir."""
    persistence = request.app.state.persistence
    if persistence is None:
        raise HTTPException(
            status_code=422,
            detail=(
                "the campaign lane needs the durable data dir "
                "(create_app(data_dir=...) or PHARMAML_STUDIO_DATA) — "
                "an ephemeral session never silently throws a campaign "
                "away (the exact defect DOCK-2 closes)"
            ),
        )
    root = Path(persistence.data_dir) / "campaigns"
    root.mkdir(parents=True, exist_ok=True)
    return root


def _census_view(campaign_dir: Path) -> dict:
    """The pre-flight resume census over one campaign's folders."""
    try:
        progress = vina_batch_progress(
            campaign_dir / "ligands", campaign_dir / "out"
        )
    except DockingError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "total": int(progress.total),
        "docked": int(progress.docked),
        "remaining": int(progress.remaining),
        "collisions": int(progress.collisions),
    }


@router.post("/campaign")
def campaign_submit(req: CampaignRequest, request: Request) -> dict:
    """DOCK-2 — the durable, resumable docking campaign (job mode).

    ``run_vina_batch(skip_existing=...)`` over a DURABLE per-campaign
    folder under the persistence data dir: the ligand PDBQTs and the
    Vina conf are written before the job starts, the pre-flight
    resume census (``vina_batch_progress`` — the engine's own skip
    rule) rides the submit answer, and cancellation lands BETWEEN
    ligands through the engine's own ``on_ligand`` seam — every pose
    already promoted stays on disk (the durable folder IS the partial
    result).  The conf is Vina's own vocabulary: the box is sized in
    Å directly — DOCK-1's ``spacing`` is stated in the answer, never
    silently applied.
    """
    # the durability precondition FIRST (the structural one: an app
    # without the durable data dir can never host a campaign,
    # regardless of the engine boundary) — then the client-error
    # validations — then the engine pre-flight (the environmental
    # boundary) — then the writes
    root = _campaign_root(request)

    campaign_id = req.campaign_id
    if campaign_id is not None:
        if not _SAFE_NAME.match(campaign_id):
            raise HTTPException(
                status_code=422,
                detail=(
                    "campaign_id must be filename-safe "
                    "[A-Za-z0-9][A-Za-z0-9._-]{0,63}"
                ),
            )
        campaign_dir = root / campaign_id
        if not campaign_dir.is_dir():
            raise HTTPException(
                status_code=404,
                detail=f"Unknown campaign_id {campaign_id!r}.",
            )
    else:
        campaign_id = f"campaign-{uuid.uuid4().hex[:12]}"
        campaign_dir = root / campaign_id

    # the ligand-name validations BEFORE any write (a doomed request
    # is a client error, never a half-written campaign folder)
    names = []
    for ligand in req.ligands:
        if not _SAFE_NAME.match(ligand.name):
            raise HTTPException(
                status_code=422,
                detail=(
                    f"ligand name {ligand.name!r} must be filename-safe "
                    "[A-Za-z0-9][A-Za-z0-9._-]{0,63} (the campaign folder "
                    "writes it as <name>.pdbqt)"
                ),
            )
        names.append(ligand.name)
    if len(set(names)) != len(names):
        raise HTTPException(
            status_code=422,
            detail="ligand names must be unique within the campaign",
        )

    # the engine pre-flight (the DL-1 rule): an unlaunchable engine is
    # an environmental boundary, not a job failure — and never an
    # orphan campaign folder: nothing is written before this passes
    try:
        engine_argv("vina", None)
    except DockingError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"docking engine unavailable on this host: {exc}",
        ) from exc

    campaign_dir.mkdir(parents=True, exist_ok=True)

    # the ligand PDBQTs land in the durable folder BEFORE the job
    # starts (re-submission overwrites: the engine's own skip
    # heuristic does not match ligand CONTENT — its stated caveat)
    ligands_dir = campaign_dir / "ligands"
    ligands_dir.mkdir(parents=True, exist_ok=True)
    for ligand in req.ligands:
        (ligands_dir / f"{ligand.name}.pdbqt").write_text(
            ligand.text, encoding="utf-8"
        )

    # the receptor + the Vina conf (the engine resolves the receptor
    # relative to the conf's own directory)
    (campaign_dir / "receptor.pdbqt").write_text(
        req.receptor_pdbqt, encoding="utf-8"
    )
    conf_lines = [
        "receptor = receptor.pdbqt",
        f"center_x = {float(req.center[0])}",
        f"center_y = {float(req.center[1])}",
        f"center_z = {float(req.center[2])}",
        f"size_x = {float(req.size[0])}",
        f"size_y = {float(req.size[1])}",
        f"size_z = {float(req.size[2])}",
        f"exhaustiveness = {int(req.exhaustiveness)}",
        f"num_modes = {int(req.num_modes)}",
        f"seed = {int(req.seed)}",
    ]
    conf_path = campaign_dir / "vina.conf"
    conf_path.write_text("\n".join(conf_lines) + "\n", encoding="utf-8")

    out_dir = campaign_dir / "out"
    out_dir.mkdir(parents=True, exist_ok=True)

    # the pre-flight resume census BEFORE the job starts (the honest
    # "N ligands already docked, M to go" promise the run keeps)
    census = _census_view(campaign_dir)

    manager = request.app.state.job_manager

    def _campaign_body(
        conf_path=conf_path,
        ligands_dir=ligands_dir,
        out_dir=out_dir,
        workers=req.workers,
        timeout_s=req.timeout_s,
        skip_existing=req.skip_existing,
        n_total=len(req.ligands),
        campaign_id=campaign_id,
        campaign_dir=campaign_dir,
        manager=None,
        job_id=None,
        cancel_event=None,
    ) -> dict:
        if cancel_event is not None and cancel_event.is_set():
            raise CancelledJob("Cancelled before the campaign stage.")

        def on_ligand(index: int) -> None:
            # the cancellation seam (the engine's own hook): a mid-run
            # cancel lands BETWEEN ligands — every pose already
            # promoted stays on disk (the durable folder IS the
            # partial result)
            if cancel_event is not None and cancel_event.is_set():
                raise CancelledJob(
                    f"Cancelled between campaign ligands (after {index})"
                )
            if manager is not None and job_id is not None:
                manager.report_progress(
                    job_id,
                    min(90, int(90.0 * index / max(1, n_total))),
                    f"campaign ligand {index + 1}/{n_total}",
                )

        try:
            results = run_vina_batch(
                conf_path,
                ligands_dir,
                out_dir,
                max_parallel=workers,
                timeout_s=timeout_s,
                skip_existing=skip_existing,
                on_ligand=on_ligand,
            )
        except DockingError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        if manager is not None and job_id is not None:
            manager.report_progress(job_id, 92, "the post-run census")
        post_census = _census_view(campaign_dir)
        # the engine's own rows: one DockingRunResult per ligand (the
        # stem rides the log/pose filename)
        rows = [
            {
                "log_file": str(result.log_file) if result.log_file else None,
                "ok": bool(result.ok),
                "skipped": bool(result.skipped),
                "seconds": float(result.seconds),
                "error": result.error,
            }
            for result in results
        ]
        n_ok = sum(1 for r in rows if r["ok"])
        n_skipped = sum(1 for r in rows if r["skipped"])
        return {
            "campaign_id": campaign_id,
            "n_ligands": len(rows),
            "n_ok": n_ok,
            "n_failed": len(rows) - n_ok,
            "n_skipped": n_skipped,
            "rows": rows,
            "census": post_census,
            "note": (
                "the durable, resumable campaign over the REAL engine: "
                "run_vina_batch(skip_existing) writing every pose + log "
                "under the campaign folder — cancel at ligand N and every "
                "completed pose survives on disk; re-submit with the same "
                "campaign_id to skip the completed ligands (the engine's "
                "own file-presence heuristic: it does not match ligand "
                "content, configuration, engine, or seed — its stated "
                "caveat). The conf is Vina's own vocabulary (the box "
                "sized in Å directly; spacing is stated, never applied)."
            ),
        }

    record = manager.submit(
        "docking.campaign",
        "docking",
        _campaign_body,
        configuration={
            "campaign_id": campaign_id,
            "n_ligands": len(req.ligands),
            "skip_existing": req.skip_existing,
            "workers": req.workers,
            "seed": req.seed,
            "census_at_submit": census,
        },
        manager=manager,
    )
    return {
        "mode": "job",
        "campaign_id": campaign_id,
        "census": census,
        "job": record.public(),
    }


@router.get("/campaign/{campaign_id}/census")
def campaign_census(campaign_id: str, request: Request) -> dict:
    """DOCK-2's resume read lane — the pre-flight census of a campaign.

    ``vina_batch_progress`` over the durable campaign folder: the
    same skip rule the engine applies, with the same
    collision-disambiguated output names — "N ligands already docked,
    M to go" is a promise the resumed run keeps.
    """
    if not _SAFE_NAME.match(campaign_id):
        raise HTTPException(
            status_code=422,
            detail="campaign_id must be filename-safe",
        )
    root = _campaign_root(request)
    campaign_dir = root / campaign_id
    if not campaign_dir.is_dir():
        raise HTTPException(
            status_code=404, detail=f"Unknown campaign_id {campaign_id!r}."
        )
    return {
        "campaign_id": campaign_id,
        "census": _census_view(campaign_dir),
    }

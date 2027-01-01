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
  ``.mol2`` / ``.smi`` parsed server-side by RDKit (part27 Phase 11:
  the ``.mol2`` lane rides RDKit's own MolFromMol2Block, the
  file's-own-tables provenance cross-check served as
  ``mol2_provenance``); both originals register as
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

part27 Phase 4 (R463): the lane bodies and the machinery they own
(the engine catalog projection, the RDKit ligand parse with the
honest reject accounting, the dock job/sync body, and the campaign
lane's durable root + resume census + job body) moved verbatim to
``pharmaml.application.docking`` (the Application layer — the R462 dl
precedent's shape).  This route module keeps the **compatibility
facades** (identical job-body signatures and JobManager wiring),
translates the use cases' ``UseCaseCancelled`` into the Job
Manager's ``CancelledJob``, and keeps auth/validation/DTO policy at
this boundary (the direction api → application → runtime → domain
is enforced by ``tests/test_architecture_boundaries_r441.py``).
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import shutil
import sys
import tempfile
import uuid
from pathlib import Path
from typing import Any, Literal

import pandas as pd
from fastapi import APIRouter, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field, field_validator

from pharmaml.application import docking as docking_service
from pharmaml.application.docking import (
    ENGINES,
    campaigns_root,
    dock_smiles_batch,
    engine_catalog,
    parse_ligand_structure,
    run_docking_campaign,
    summarize_mol2,
)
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
from pharmaml.docking.pose_rmsd import (
    best_pose_rmsd,
    extract_pocket,
    pose_evaluation_report,
)
from pharmaml.docking.preparation import (
    receptor_atom_type_refusal,
    smiles_to_pdbqt,
    unknown_receptor_atom_types,
)
from pharmaml.docking.receptor import prepare_protein
from pharmaml.docking.scoring import (
    consensus_breakdown,
    ligand_efficiency,
)
from pharmaml.docking.workflow import engine_argv
from pharmaml.exceptions import (
    DataValidationError,
    DependencyError,
    DockingError,
    DockingParseError,
)
from pharmaml.utils.io import (
    SAFE_NAME_PATTERN,
    is_safe_name,
    path_within,
    safe_path_component,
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

from ..content_types import CONTENT_TYPES
from ..jobs import CancelledJob
from ..stores import MAX_UPLOAD_BYTES, json_safe

router = APIRouter(prefix="/docking", tags=["docking"])

# ---------------------------------------------------------------------------
# part27 Phase 4 (R463) — the docking route-family migration: the lane
# bodies and the machinery they own (the engine catalog projection, the
# RDKit ligand parse with the honest reject accounting, the dock
# job/sync body, the campaign lane's durable root + resume census +
# job body) moved verbatim to ``pharmaml.application.docking`` (the
# Application layer; ADR: docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md).
# The names below are the **compatibility facades**: the job-body
# signatures, the JobManager wiring and the public API contract are
# unchanged.  This adapter layer translates the use cases'
# ``UseCaseCancelled`` into the Job Manager's ``CancelledJob``; auth,
# validation and DTO policy stay at this boundary.
# ---------------------------------------------------------------------------

#: Facades — the implementation moved to the application layer; the
#: aliases keep the historical import surface of this module stable for
#: every existing importer (identity-pinned to the owning module).
_engine_catalog = engine_catalog
_parse_ligand_structure = parse_ligand_structure
# Reached through the module: the route handler below keeps the plain name,
# because FastAPI derives the public operationId from it and the committed
# contract carries that id. Two bindings of one name was mypy's no-redef catch.
_census_view = docking_service.campaign_census
_ENGINES = ENGINES  # the system route's device block iterates this registry

_MAX_RECEPTOR_TEXT = 4_000_000
_MAX_SMILES = 2000
_MAX_CONTACT_ATOMS = 400
_MAX_POSES = 200
_MAX_ROWS = 2000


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


class CanonicalLigandRecord(BaseModel):
    name: str | None = Field(default=None, max_length=200)
    smiles: str = Field(min_length=1, max_length=2000)


class LigandReconciliationRequest(BaseModel):
    left: list[CanonicalLigandRecord] = Field(min_length=1, max_length=500)
    right: list[CanonicalLigandRecord] = Field(min_length=1, max_length=500)


class ParseTextRequest(BaseModel):
    text: str = Field(min_length=1, max_length=_MAX_RECEPTOR_TEXT)


class ConsensusRequest(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=1, max_length=_MAX_ROWS)
    columns: list[str] = Field(min_length=1, max_length=12)
    weights: list[float] | None = Field(default=None, min_length=1, max_length=12)
    higher_is_better: dict[str, bool] | None = None


class LigandEfficiencyRequest(BaseModel):
    affinity_kcal_mol: float = Field(allow_inf_nan=False)
    num_heavy_atoms: int = Field(ge=1, le=500)

    @field_validator("affinity_kcal_mol")
    @classmethod
    def _finite_score(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("affinity_kcal_mol must be finite")
        return value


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
    # One- and two-atom molecules are valid RMSD inputs too.
    coords_ref: list[list[float]] = Field(min_length=1, max_length=500)
    poses: list[list[list[float]]] = Field(min_length=1, max_length=_MAX_POSES)
    cluster_threshold: float = Field(default=2.0, gt=0.0, le=15.0)

    @field_validator("cluster_threshold")
    @classmethod
    def _finite_cluster_threshold(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("cluster_threshold must be finite")
        return value

    @staticmethod
    def _check_rows(coords: Any, what: str) -> None:
        if not coords:
            raise ValueError(f"{what} cannot be empty")
        for index, row in enumerate(coords):
            if (
                len(row) != 3
                or not all(math.isfinite(float(value)) for value in row)
            ):
                raise ValueError(
                    f"{what}[{index}] must be a finite [x, y, z] triple in angstroms"
                )

    @field_validator("coords_ref")
    @classmethod
    def _finite_reference_rows(cls, value: list[list[float]]) -> list[list[float]]:
        cls._check_rows(value, "coords_ref")
        return value

    @field_validator("poses")
    @classmethod
    def _finite_pose_rows(
        cls, value: list[list[list[float]]]
    ) -> list[list[list[float]]]:
        for index, pose in enumerate(value):
            cls._check_rows(pose, f"poses[{index}]")
        return value

    def _validate(self) -> None:
        self._check_rows(self.coords_ref, "coords_ref")
        n_atoms = len(self.coords_ref)
        for i, pose in enumerate(self.poses):
            self._check_rows(pose, f"poses[{i}]")
            if len(pose) != n_atoms:
                raise ValueError(
                    f"poses[{i}] has {len(pose)} atoms; the reference has {n_atoms}"
                )


class PocketExtractRequest(BaseModel):
    """MOAD-style residue-level PDB pocket extraction."""

    protein_pdb_text: str = Field(min_length=1, max_length=_MAX_RECEPTOR_TEXT)
    ligand_coords: list[list[float]] = Field(min_length=1, max_length=500)
    residue_cutoff: float = Field(default=5.0, gt=0.0, le=50.0)
    keep_whole_chains: bool = False
    include_hetatm: bool = False

    def _validate(self) -> None:
        for index, row in enumerate(self.ligand_coords):
            if len(row) != 3 or not all(math.isfinite(value) for value in row):
                raise ValueError(
                    f"ligand_coords[{index}] must be a finite [x, y, z] triple"
                )
        if not math.isfinite(self.residue_cutoff):
            raise ValueError("residue_cutoff must be finite")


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


def _validated_docking_triplet(
    value: list[float], label: str, *, positive: bool = False
) -> list[float]:
    """Validate a 3D box vector in angstroms at the HTTP boundary."""
    if len(value) != 3 or not all(math.isfinite(float(item)) for item in value):
        raise ValueError(f"{label} must contain exactly three finite values in angstroms")
    if positive and any(float(item) <= 0 for item in value):
        raise ValueError(f"{label} edges must all be positive angstrom values")
    return value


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

    @field_validator("center")
    @classmethod
    def _center_is_finite(cls, value: list[float]) -> list[float]:
        return _validated_docking_triplet(value, "center")

    @field_validator("size")
    @classmethod
    def _size_is_positive(cls, value: list[float]) -> list[float]:
        return _validated_docking_triplet(value, "size", positive=True)

    @field_validator("spacing", "timeout_s")
    @classmethod
    def _positive_finite_parameters(cls, value: float) -> float:
        if not math.isfinite(float(value)) or float(value) <= 0:
            raise ValueError("spacing and timeout_s must be finite and positive")
        return value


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
    source_name = safe_path_component(req.filename, "receptor.pdbqt")
    if req.format == "pdb":
        stem = Path(source_name).stem or "receptor"
        source_name = f"{stem}.pdb"
    try:
        with tempfile.TemporaryDirectory(prefix="pharmaml-dock-") as tmp:
            source = path_within(tmp, source_name)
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


@router.post("/ligands/reconcile")
def reconcile_ligand_libraries(req: LigandReconciliationRequest) -> dict:
    """Compare two ligand libraries using canonical Standard InChI identity.

    Names, filenames, formula-only equality and similarity do not establish
    molecular identity. Invalid SMILES are returned as rejects; RDKit/InChI
    capability failures fail the request rather than silently degrading.
    """
    def canonicalize_side(side: str, records: list[CanonicalLigandRecord]) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]:
        grouped: dict[str, dict[str, Any]] = {}
        rejected: list[dict[str, Any]] = []
        for index, record in enumerate(records, start=1):
            name = record.name.strip() if record.name and record.name.strip() else f"{side} row {index}"
            try:
                identity = docking_service.canonical_ligand_identity(record.smiles)
            except DataValidationError as exc:
                rejected.append({
                    "side": side,
                    "row": index,
                    "name": name,
                    "smiles": record.smiles,
                    "error": str(exc),
                })
                continue
            standard_inchi = identity["standard_inchi"]
            entry = grouped.setdefault(
                standard_inchi,
                {
                    "standard_inchi": standard_inchi,
                    "standard_inchi_key": identity["standard_inchi_key"],
                    "molecular_formula": identity["molecular_formula"],
                    "canonical_isomeric_smiles": [],
                    "records": [],
                },
            )
            if identity["canonical_isomeric_smiles"] not in entry["canonical_isomeric_smiles"]:
                entry["canonical_isomeric_smiles"].append(identity["canonical_isomeric_smiles"])
            entry["records"].append({
                "row": index,
                "name": name,
                "input_smiles": record.smiles,
                "canonical_isomeric_smiles": identity["canonical_isomeric_smiles"],
            })
        return grouped, rejected

    left, left_rejected = canonicalize_side("left", req.left)
    right, right_rejected = canonicalize_side("right", req.right)
    matched: list[dict[str, Any]] = []
    left_only: list[dict[str, Any]] = []
    right_only: list[dict[str, Any]] = []

    for identity_key, left_entry in left.items():
        right_entry = right.get(identity_key)
        if right_entry is None:
            left_only.append(left_entry)
            continue
        matched.append({
            "standard_inchi": identity_key,
            "standard_inchi_key": left_entry["standard_inchi_key"],
            "molecular_formula": left_entry["molecular_formula"],
            "canonical_isomeric_smiles": left_entry["canonical_isomeric_smiles"],
            "left_records": left_entry["records"],
            "right_records": right_entry["records"],
            "left_count": len(left_entry["records"]),
            "right_count": len(right_entry["records"]),
        })
    for identity_key, right_entry in right.items():
        if identity_key not in left:
            right_only.append(right_entry)

    rejected = left_rejected + right_rejected
    return json_safe({
        "identity_basis": "exact full Standard InChI 1S equality generated by RDKit",
        "identity_policy": {
            "stereochemistry": "retained where specified in the input molecular graph",
            "names_and_filenames": "display metadata only; never used to establish identity",
            "formula": "reported as metadata only; never used as an identity key",
            "normalization": "Standard InChI normalization only; no separate salt stripping, neutralization, tautomer enumeration, substructure or similarity matching",
        },
        "counts": {
            "left_input_records": len(req.left),
            "right_input_records": len(req.right),
            "left_unique_valid_structures": len(left),
            "right_unique_valid_structures": len(right),
            "exact_matches": len(matched),
            "left_only": len(left_only),
            "right_only": len(right_only),
            "rejected": len(rejected),
        },
        "matched": matched,
        "left_only": left_only,
        "right_only": right_only,
        "rejected": rejected,
    })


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

#: the ligand upload whitelist (``.smiles`` is the ``.smi`` alias;
#: ``.mol2`` — part27 Phase 11, r664 — the SYBYL MOL2 record route
#: through RDKit's own MolFromMol2Block)
_IMPORT_LIGAND_SUFFIXES = (".sdf", ".mol", ".mol2", ".smi", ".smiles")

#: the reject rows served in a response / a 422 detail (part23 §2.1's
#: bounded honesty — the count always rides alongside)
_IMPORT_REJECT_LIMIT = 10

#: the chemical MIME types the original uploads register under (the
#: shared CONTENT_TYPES registry; the suffix whitelists above stay
#: route-local because they are transport policy, not MIME data)
_RECEPTOR_CONTENT_TYPES = CONTENT_TYPES
_LIGAND_CONTENT_TYPES = CONTENT_TYPES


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
    name = safe_path_component(file.filename, "upload")  # basename-only, never a path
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
    ``ligand`` (``.sdf`` / ``.mol`` / ``.mol2`` / ``.smi`` / ``.smiles``).
    The transport rules answer first and are wheel-independent (the suffix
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
                "(.sdf / .mol / .mol2 / .smi))"
            ),
        )

    receptor_payload: dict[str, Any] | None = None
    if receptor_upload is not None:
        data, name, suffix = receptor_upload
        stem = Path(name).stem or "receptor"
        source_name = f"{stem}{suffix}"
        try:
            with tempfile.TemporaryDirectory(prefix="pharmaml-import-") as tmp:
                source = path_within(tmp, source_name)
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
        # part27 Phase 11 (r664) — the MOL2 provenance cross-check: the
        # file's own tables as the comparison surface (the per-block
        # removeHs=False counts), served only on the .mol2 lane
        if suffix == ".mol2":
            ligand_payload["mol2_provenance"] = json_safe(
                summarize_mol2(text)
            )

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
        "metric_note": (
            "signed docking-score magnitude per heavy atom; a screening proxy, "
            "not experimental ligand efficiency or measured binding free energy"
        ),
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
        "classification_note": (
            "distance/atom-name heuristics only: salt_bridge is putative "
            "carboxylate-N proximity and hbond is N/O proximity, not a confirmed "
            "charge-state or donor/acceptor assignment. No hydrogen-bond angle, "
            "formal charge, protonation state, aromatic pi interaction or "
            "interaction energy is computed."
        ),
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


def require_rdkit():
    """Import and return RDKit's ``Chem`` module or raise the typed 422.

    RDKit is an optional wheel: importing it at module scope killed the
    API server on hosts without the ``chem`` extra. Every chem surface
    in the package (see ``pharmaml.chem.descriptors.require_rdkit``)
    uses this lazy-gate pattern; this route keeps its own copy so the
    message names the docking surfaces it guards.
    """
    try:
        from rdkit import Chem
    except ImportError as exc:
        raise DependencyError(
            "RDKit is required for structure parsing and pose RMSD. "
            "From the toolkit package root, run:  python -m pip install -e '.[chem]'"
        ) from exc
    return Chem


@router.post("/pose-rmsd")
def pose_rmsd(req: PoseRmsdRequest, request: Request) -> dict:
    try:
        req._validate()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    Chem = require_rdkit()
    mol = Chem.MolFromSmiles(req.smiles)
    if mol is None:
        raise HTTPException(
            status_code=422, detail=f"invalid SMILES {req.smiles!r}"
        )
    import numpy as np

    ref = np.asarray(req.coords_ref, dtype=float)
    if len(ref) != mol.GetNumAtoms():
        raise HTTPException(
            status_code=422,
            detail=(
                f"coords_ref has {len(ref)} atoms but the SMILES contains "
                f"{mol.GetNumAtoms()} atoms; provide coordinates in the "
                "same atom order as the parsed molecule"
            ),
        )
    poses = [np.asarray(p, dtype=float) for p in req.poses]
    try:
        values = best_pose_rmsd(mol, ref, poses, minimize=False)
        # The full DiffDock-style report includes minimum intra-ligand
        # distances and therefore needs at least two atoms. Keep the
        # historical one-atom RMSD contract intact and make that
        # diagnostic limitation explicit instead of rejecting a valid
        # one-atom RMSD request.
        evaluation = (
            pose_evaluation_report(
                mol, ref, poses, cluster_threshold=req.cluster_threshold
            )
            if mol.GetNumAtoms() >= 2
            else None
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "smiles": req.smiles,
        "n_atoms": int(mol.GetNumAtoms()),
        "n_poses": len(poses),
        "rmsd": [float(v) for v in values],
        "evaluation": None if evaluation is None else {
            "rmsd_mean": evaluation.rmsd_mean,
            "rmsd_median": evaluation.rmsd_median,
            "rmsd_below_2_fraction": evaluation.rmsd_below_2_fraction,
            "rmsd_below_5_fraction": evaluation.rmsd_below_5_fraction,
            "rmsd_p25": evaluation.rmsd_p25,
            "rmsd_p75": evaluation.rmsd_p75,
            "best_rmsd": evaluation.best_rmsd,
            "centroid_mean": evaluation.centroid_mean,
            "centroid_below_2_fraction": evaluation.centroid_below_2_fraction,
            "min_intra_distance_min": evaluation.min_intra_distance_min,
            "self_clash_fraction": evaluation.self_clash_fraction,
            "clusters": evaluation.clusters,
            "cluster_threshold": evaluation.cluster_threshold,
            "summary": evaluation.summary(),
        },
    }


@router.post("/pocket/extract")
def pocket_extract(req: PocketExtractRequest, request: Request) -> dict:
    """Extract a MOAD-style residue pocket and register its PDB as an artifact."""
    try:
        req._validate()
        report = extract_pocket(
            req.protein_pdb_text,
            ligand_coords=req.ligand_coords,
            residue_cutoff=req.residue_cutoff,
            keep_whole_chains=req.keep_whole_chains,
            include_hetatm=req.include_hetatm,
        )
    except (ValueError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if report.n_atoms <= 0 or not report.pdb_text.strip():
        raise HTTPException(
            status_code=422,
            detail="Pocket extraction returned no ATOM/HETATM records.",
        )

    data = report.pdb_text.encode("utf-8")
    artifact = request.app.state.artifact_store.register(
        kind="docking-pocket-pdb",
        filename="pocket.pdb",
        content_type="chemical/x-pdb",
        data=data,
        meta={
            "residues": [list(row) for row in report.residues],
            "chains": list(report.chains),
            "n_atoms": report.n_atoms,
            "min_ligand_distance": report.min_ligand_distance,
            "residue_cutoff": req.residue_cutoff,
            "keep_whole_chains": req.keep_whole_chains,
            "include_hetatm": req.include_hetatm,
        },
        provenance={"workflow": "docking"},
    )
    return {
        "residues": [list(row) for row in report.residues],
        "chains": list(report.chains),
        "n_atoms": report.n_atoms,
        "min_ligand_distance": report.min_ligand_distance,
        "residue_cutoff": req.residue_cutoff,
        "pdb_text": report.pdb_text,
        "artifact": artifact.view(),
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
_FIGURE_CONTENT_TYPES = CONTENT_TYPES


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
    # part27 Phase 15 (r687) — the caller's run context (the dock
    # job's id at hand) riding the figure's provenance; the sync lane
    # answers none (never a fabricated run reference)
    job_id: str | None = Field(default=None, max_length=64)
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
        # part27 Phase 15 (r687) — the caller's run context rides the
        # owned artifact's provenance (the job lane's own id; the
        # sync lane answers none)
        provenance={
            "workflow": "docking",
            **({"job_id": req.job_id} if req.job_id else {}),
        },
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
    """Compatibility facade →
    :func:`pharmaml.application.docking.dock_smiles_batch`.

    Job/sync body: the REAL dock_smiles_array over a temp workspace —
    the orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return dock_smiles_batch(
            smiles, receptor_pdbqt, engine, center, size, spacing,
            exhaustiveness, num_modes, workers, seed, timeout_s,
            manager=manager, job_id=job_id, cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/dock")
def dock(req: DockRequest, request: Request) -> dict:
    """Dock ligands against one prepared receptor (the REAL engine).

    DOCK-1: the request now carries ``spacing`` — the AutoDock4 grid
    quantization the engine has always taken (``npts = round(size /
    spacing) + 1`` per axis, 0.375 = AutoDock's own default),
    forwarded verbatim; **vina ignores it** (its box is sized in Å
    directly) — the stated-not-silently-dropped rule.
    """
    # r762 — the pre-launch AD4 receptor atom-type verification (the
    # raw-PDB-element leak class): refused up front in BOTH modes with
    # the typed remediation, before any engine check or job dispatch —
    # the observed Windows autogrid4 "receptor file contains
    # unknown type: 'O'" class never reaches an engine on this tree
    # (r770 note: the line break moved — a line-initial "# type:" tail
    # is a PEP 484 type comment to ast.parse(type_comments=True), the
    # backend installability audit's parse-error catch)
    if req.engine == "autodock4":
        _unknown = unknown_receptor_atom_types(req.receptor_pdbqt)
        if _unknown:
            raise HTTPException(
                status_code=422,
                detail=receptor_atom_type_refusal(_unknown),
            )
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

def _require_safe_name(value: str) -> str:
    """Refuse a value that cannot name one file (a 422 at parse time).

    The rule lives once, in :func:`pharmaml.utils.io.is_safe_name`, so
    a request field that becomes a filename can never carry a path
    part, a drive prefix or a Windows device name.
    """
    if not is_safe_name(value):
        raise ValueError(
            f"{value!r} must be a filename-safe name matching "
            f"{SAFE_NAME_PATTERN} and not a reserved device name"
        )
    return value


#: the campaign lane's own ligand bound (a multi-hour screen, not a
#: quick dock: 256 ligands is the honest ceiling of one request)
_MAX_CAMPAIGN_LIGANDS = 256


class PdbqtLigand(BaseModel):
    """One named ligand PDBQT text riding a campaign request."""

    name: str = Field(min_length=1, max_length=64)
    text: str = Field(min_length=1, max_length=_MAX_RECEPTOR_TEXT)

    @field_validator("name")
    @classmethod
    def _name_is_a_filename(cls, value: str) -> str:
        """The campaign folder writes ``<name>.pdbqt``: one file only."""
        return _require_safe_name(value)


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

    @field_validator("center")
    @classmethod
    def _campaign_center_is_finite(cls, value: list[float]) -> list[float]:
        return _validated_docking_triplet(value, "center")

    @field_validator("size")
    @classmethod
    def _campaign_size_is_positive(cls, value: list[float]) -> list[float]:
        return _validated_docking_triplet(value, "size", positive=True)

    @field_validator("spacing", "timeout_s")
    @classmethod
    def _campaign_positive_finite(cls, value: float) -> float:
        if not math.isfinite(float(value)) or float(value) <= 0:
            raise ValueError("spacing and timeout_s must be finite and positive")
        return value

    @field_validator("campaign_id")
    @classmethod
    def _campaign_id_is_a_filename(cls, value: str | None) -> str | None:
        """A supplied id names the campaign folder, so it is one file name."""
        return None if value is None else _require_safe_name(value)


def _campaign_root(request: Request) -> Path:
    """Compatibility facade →
    :func:`pharmaml.application.docking.campaigns_root` (the
    persistence port supplies the durable data dir; the honest
    ephemeral-session refusal is the application layer's
    ``DataValidationError`` — the same ``422 {"detail": ...}`` wire
    shape the app handler serves)."""
    return campaigns_root(request.app.state.persistence)


def _campaign_request_manifest(req: CampaignRequest, engine_command: list[str]) -> dict[str, Any]:
    """Build an immutable identity for every scientific input and engine build.

    The Vina batch worker's low-level resume switch is intentionally only a
    file-presence heuristic.  This higher-level campaign contract closes its
    provenance gap by allowing that heuristic only when the full request and
    the executable bytes match the original campaign.
    """
    engine_files: list[dict[str, Any]] = []
    for token in engine_command:
        executable = Path(token)
        # Native executable paths are usually absolute.  A Wine wrapper may
        # still be represented by its PATH name ("wine"), so resolve and
        # fingerprint that executable too rather than merely recording its
        # unchanged command token.
        resolved = executable if executable.is_file() else Path(shutil.which(token) or "")
        if not str(resolved) or not resolved.is_file():
            continue
        try:
            content = resolved.read_bytes()
        except OSError as exc:
            raise HTTPException(
                status_code=422,
                detail=f"cannot fingerprint Vina executable {resolved}: {exc}",
            ) from exc
        engine_files.append(
            {
                "path": str(resolved.resolve()),
                "size": len(content),
                "sha256": hashlib.sha256(content).hexdigest(),
            }
        )

    inputs = {
        "schema_version": 1,
        "engine": "vina",
        "engine_command": engine_command,
        "engine_files": engine_files,
        "receptor_sha256": hashlib.sha256(
            req.receptor_pdbqt.encode("utf-8")
        ).hexdigest(),
        "ligands": [
            {
                "name": ligand.name,
                "sha256": hashlib.sha256(ligand.text.encode("utf-8")).hexdigest(),
            }
            for ligand in req.ligands
        ],
        "center_angstrom": [float(value) for value in req.center],
        "size_angstrom": [float(value) for value in req.size],
        "spacing_angstrom_note_only": float(req.spacing),
        "exhaustiveness": int(req.exhaustiveness),
        "num_modes": int(req.num_modes),
        "seed": int(req.seed),
        "workers": int(req.workers),
        "timeout_s": float(req.timeout_s),
        "skip_existing": bool(req.skip_existing),
    }
    digest = hashlib.sha256(
        json.dumps(inputs, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    return {"schema_version": 1, "fingerprint": digest, "inputs": inputs}


def _guard_campaign_resume(campaign_dir: Path, manifest: dict[str, Any]) -> None:
    """Refuse changed or unverifiable resumes before overwriting campaign files."""
    manifest_path = campaign_dir / "campaign.request.json"
    if manifest_path.is_file():
        try:
            previous = json.loads(manifest_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise HTTPException(
                status_code=409,
                detail=(
                    "campaign request manifest is unreadable; create a new "
                    "campaign_id rather than reusing unverifiable outputs"
                ),
            ) from exc
        if previous.get("fingerprint") != manifest["fingerprint"]:
            raise HTTPException(
                status_code=409,
                detail=(
                    "campaign_id belongs to different docking inputs, settings, "
                    "or engine binary; create a new campaign_id to avoid reusing "
                    "stale poses and scores"
                ),
            )
        return

    # Legacy campaigns predate the manifest and cannot prove which inputs
    # produced their output files.  Never accept them as a resumable campaign.
    legacy_out = campaign_dir / "out"
    if legacy_out.is_dir() and any(path.is_file() for path in legacy_out.iterdir()):
        raise HTTPException(
            status_code=409,
            detail=(
                "campaign_id has outputs but no provenance manifest; its previous "
                "results cannot be matched to the submitted inputs. Create a new "
                "campaign_id for a verified run."
            ),
        )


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

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    # the durability precondition FIRST (the structural one: an app
    # without the durable data dir can never host a campaign,
    # regardless of the engine boundary) — then the client-error
    # validations — then the engine pre-flight (the environmental
    # boundary) — then the writes
    root = _campaign_root(request)

    campaign_id = req.campaign_id
    if campaign_id is not None:
        campaign_dir = path_within(root, campaign_id)
        if not campaign_dir.is_dir():
            raise HTTPException(
                status_code=404,
                detail=f"Unknown campaign_id {campaign_id!r}.",
            )
    else:
        campaign_id = f"campaign-{uuid.uuid4().hex[:12]}"
        campaign_dir = path_within(root, campaign_id)

    # the ligand-name validations BEFORE any write (a doomed request
    # is a client error, never a half-written campaign folder).  The
    # safety rule itself rides the DTO (``PdbqtLigand``); only the
    # uniqueness rule, which needs the whole list, lives here.
    names = [ligand.name for ligand in req.ligands]
    if len(set(names)) != len(names):
        raise HTTPException(
            status_code=422,
            detail="ligand names must be unique within the campaign",
        )

    # the engine pre-flight (the DL-1 rule): an unlaunchable engine is
    # an environmental boundary, not a job failure — and never an
    # orphan campaign folder: nothing is written before this passes
    try:
        engine_command = engine_argv("vina", None)
    except DockingError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"docking engine unavailable on this host: {exc}",
        ) from exc

    manifest = _campaign_request_manifest(req, engine_command)
    if req.campaign_id is not None:
        # Check the identity BEFORE replacing receptor/ligand/config files.
        # A mismatch is a client conflict, never a partial campaign mutation.
        _guard_campaign_resume(campaign_dir, manifest)

    campaign_dir.mkdir(parents=True, exist_ok=True)

    # the ligand PDBQTs land in the durable folder BEFORE the job
    # starts (re-submission overwrites: the engine's own skip
    # heuristic does not match ligand CONTENT — its stated caveat)
    ligands_dir = campaign_dir / "ligands"
    ligands_dir.mkdir(parents=True, exist_ok=True)
    for ligand in req.ligands:
        path_within(ligands_dir, f"{ligand.name}.pdbqt").write_text(
            ligand.text, encoding="utf-8"
        )

    # the receptor + the Vina conf (the engine resolves the receptor
    # relative to the conf's own directory)
    path_within(campaign_dir, "receptor.pdbqt").write_text(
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
    conf_path = path_within(campaign_dir, "vina.conf")
    conf_path.write_text("\n".join(conf_lines) + "\n", encoding="utf-8")

    # Publish the manifest last: if an interrupted first submission leaves
    # partial inputs, no trusted resume marker claims that they are complete.
    manifest_path = path_within(campaign_dir, "campaign.request.json")
    staged_manifest = campaign_dir / ".campaign.request.json.tmp"
    staged_manifest.write_text(
        json.dumps(manifest, sort_keys=True, indent=2) + "\n",
        encoding="utf-8",
    )
    os.replace(staged_manifest, manifest_path)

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
        """Compatibility facade →
        :func:`pharmaml.application.docking.run_docking_campaign`
        (the historical closure shape preserved: the JobManager wires
        only ``manager`` here — the default-arg binding carries the
        campaign state — and injects ``job_id`` / ``cancel_event``
        from the signature)."""
        try:
            return run_docking_campaign(
                conf_path, ligands_dir, out_dir, workers, timeout_s,
                skip_existing, n_total, campaign_id, campaign_dir,
                manager=manager, job_id=job_id, cancel_event=cancel_event,
            )
        except UseCaseCancelled as exc:
            raise CancelledJob(str(exc)) from exc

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
    if not is_safe_name(campaign_id):
        raise HTTPException(
            status_code=422,
            detail="campaign_id must be filename-safe",
        )
    root = _campaign_root(request)
    campaign_dir = path_within(root, campaign_id)
    if not campaign_dir.is_dir():
        raise HTTPException(
            status_code=404, detail=f"Unknown campaign_id {campaign_id!r}."
        )
    return {
        "campaign_id": campaign_id,
        "census": _census_view(campaign_dir),
    }

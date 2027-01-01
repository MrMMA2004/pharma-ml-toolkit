"""``/api/v1/md`` — the Molecular Dynamics workspace's API surface
over the REAL backend (part10's row four).

All analysis is the toolkit's own in-memory trajectory layer (numpy
only, no file dependencies for the demo path):

* ``GET /api/v1/md/catalog`` — the route inventory.
* ``POST /api/v1/md/synthetic`` —
  :func:`pharmaml.md.trajectory.synthetic_trajectory` (the seeded
  deterministic demo: alpha-helix + flexible loop) followed by the
  REAL metric suite — :func:`rmsd_trajectory`, :func:`rmsf`,
  :func:`radius_of_gyration_trajectory`,
  :func:`native_contact_fraction`, :func:`contact_map` occupancy
  summary and :func:`pharmaml.md.dimred.trajectory_pca`.
* ``POST /api/v1/md/analyze`` — the same metric bundle over inline
  coordinates (``frames x atoms x 3``).
* ``POST /api/v1/md/hbond`` — the hydrogen-bond / salt-bridge
  timeline lane (MD-1) over :mod:`pharmaml.md.hbond` (the ``gmx
  hbond`` criterion — donor-acceptor distance + the H angle — plus
  the charged-pair salt bridges), over the same inline/synthetic
  trajectory sources the analyze route accepts.
* ``POST /api/v1/md/study/import`` — a bounded folder upload for
  multi-ligand GROMACS/MM-PBSA exports. Relative browser paths are
  validated and decoded into temporary per-ligand folders, then
  ``pharmaml.md.study.read_ligand_folder`` + ``metric_correlations``
  produce the same normalized series, per-ligand correlations and
  summary CSV as the productionized upload pipeline; the CSV is a
  digest-registered table artifact.
* ``POST /api/v1/md/xvg`` — :func:`pharmaml.md.xvg.parse_xvg` over
  pasted GROMACS ``.xvg`` text with ``metric_stats`` +
  ``moving_average``.
* ``POST /api/v1/md/enm`` — :func:`pharmaml.md.enm.anm_fluctuations`.
* ``POST /api/v1/md/pca`` — standalone
  :func:`pharmaml.md.dimred.trajectory_pca`.
* ``POST /api/v1/md/load`` — the real trajectory file ingestion lane
  (MD-5): an ``.xtc`` / ``.dcd`` / multi-model ``.pdb`` upload (the
  datasets lane's own 64 MiB cap + extension whitelist) decoded by
  the OPTIONAL ``MDAnalysis`` wheel (``pharmaml.md.readers``) into
  the SAME in-memory ``Trajectory`` the synthetic demo feeds, then
  run through the REAL metric bundle; the parsed trajectory is
  registered in the session store so the hbond / plif / cv lanes
  re-analyze it via ``source: "session"``.  Without the wheel the
  lane answers the honest ``DependencyError`` (the pip hint), never
  a silent 500 — the probe rides ``/api/v1/system/diagnostics``'s
  optional tier.
* ``POST /api/v1/md/study`` — the full bundle as a managed job:
  the synthetic trajectory, the metric suite, and two REAL figures
  (RMSD + Rg rendered by :func:`pharmaml.viz.md_plots.plot_md_series`)
  registered as downloadable artifacts; every stage reports honest
  ``job.progress`` events and cancelling between stages lands the
  job CANCELLED, never FAILED.
"""

from __future__ import annotations

import tempfile
from itertools import pairwise
from pathlib import Path
from typing import Any, Literal

import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field

from pharmaml.exceptions import (
    DataValidationError,
    DependencyError,
    MDAnalysisError,
)
from pharmaml.md.cv import (
    cv_angle,
    cv_coordination,
    cv_dihedral,
    cv_distance,
    cv_gyration,
    cv_rmsd,
    cv_table,
    parse_plumed_cvs,
)
from pharmaml.md.dimred import trajectory_pca
from pharmaml.md.enm import anm_fluctuations
from pharmaml.md.hbond import (
    HBOND_ANGLE_CUTOFF,
    HBOND_DISTANCE_CUTOFF,
    SALT_BRIDGE_CUTOFF,
    find_hbonds,
    hbond_timeline,
    salt_bridge_timeline,
)
from pharmaml.md.metrics import (
    contact_map,
    dihedral,
    native_contact_fraction,
    radial_distribution_function,
    radius_of_gyration_trajectory,
    rmsd_trajectory,
    rmsf,
)
from pharmaml.md.plif import (
    INTERACTION_ORDER,
    interaction_fingerprint,
)
from pharmaml.md.readers import (
    TOPOLOGY_SUFFIXES,
    TRAJECTORY_SUFFIXES,
    load_trajectory,
    mdanalysis_available,
)
from pharmaml.md.study import MDStudy, metric_correlations, read_ligand_folder
from pharmaml.md.trajectory import Topology, Trajectory, synthetic_trajectory
from pharmaml.md.xvg import (
    XvgSeries,
    classify_metric,
    metric_stats,
    moving_average,
    parse_ndx_hbnum,
    parse_xvg,
)
from pharmaml.viz.md_plots import plot_md_series

from ..content_types import CONTENT_TYPES
from ..jobs import CancelledJob
from ..stores import MAX_UPLOAD_BYTES, json_safe

router = APIRouter(prefix="/md", tags=["md"])

_MAX_FRAMES = 2000
_MAX_ATOMS = 300
_MAX_COORD_ELEMENTS = 240_000
_MAX_XVG_POINTS = 10000


class SyntheticRequest(BaseModel):
    n_frames: int = Field(default=80, ge=1, le=_MAX_FRAMES)
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    n_residues: int = Field(default=10, ge=1, le=100)
    noise: float = Field(default=0.25, ge=0.0, le=10.0)
    drift_radians: float = Field(default=0.05, ge=0.0, le=3.0)
    flexible_residues: list[int] | None = Field(
        default=None, max_length=50
    )


class DihedralSelection(BaseModel):
    """MD-4 — one dihedral: the four distinct atom indices."""

    atoms: list[int] = Field(min_length=4, max_length=4)


class MDAnalyzeRequest(BaseModel):
    # renamed for a unique OpenAPI component name — see the note in
    # routes/applicability_domain.py
    coords: list[list[list[float]]] = Field(min_length=1, max_length=_MAX_FRAMES)
    masses: list[float] | None = Field(default=None, max_length=_MAX_ATOMS)
    # MD-4 (the roadmap's row 35) — the optional structure selections:
    # absent/None keeps the answer byte-identical to the pre-MD-4
    # bundle (the regression clause); "rdf" adds the time-averaged
    # g(r) curve, "dihedrals" the per-dihedral series + histogram.
    include: list[Literal["rdf", "dihedrals"]] | None = Field(
        default=None, min_length=1, max_length=2
    )
    rdf_a: list[int] | None = Field(
        default=None, min_length=1, max_length=_MAX_ATOMS
    )
    rdf_b: list[int] | None = Field(
        default=None, min_length=1, max_length=_MAX_ATOMS
    )
    rdf_r_max: float = Field(default=10.0, gt=0.0, le=50.0)
    rdf_bins: int = Field(default=50, ge=5, le=200)
    dihedrals: list[DihedralSelection] | None = Field(
        default=None, min_length=1, max_length=100
    )
    dihedral_bins: int = Field(default=36, ge=12, le=180)


class XvgRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2_000_000)
    moving_average_window: int = Field(default=3, ge=1, le=101)


class EnmRequest(BaseModel):
    coords: list[list[float]] = Field(min_length=3, max_length=2000)
    cutoff: float = Field(default=13.0, gt=0.0, le=100.0)
    gamma: float = Field(default=1.0, gt=0.0, le=1e6)


class PcaRequest(BaseModel):
    coords: list[list[list[float]]] = Field(min_length=2, max_length=_MAX_FRAMES)
    n_components: int = Field(default=2, ge=1, le=10)


class HbondDonor(BaseModel):
    """One donor selection — the (heavy atom, hydrogen) index pair."""

    donor: int = Field(ge=0, le=_MAX_ATOMS - 1)
    hydrogen: int = Field(ge=0, le=_MAX_ATOMS - 1)


class HbondRequest(BaseModel):
    """MD-1 — the H-bond / salt-bridge timeline lane.

    ``source`` picks the trajectory the same way the analyze route
    does (the seeded synthetic demo, the inline coordinate stack, or
    MD-5's session store: a file uploaded through ``POST /md/load``,
    picked by ``trajectory_id``); ``donors`` are the (heavy atom,
    hydrogen) index pairs,
    ``acceptors`` the acceptor indices — the engine's own ``gmx
    hbond`` criterion (distance + angle) runs per frame.  ``positive``
    + ``negative`` (both or neither) add the salt-bridge timeline.
    """

    source: Literal["synthetic", "inline", "session"]
    trajectory_id: str | None = None
    # the synthetic knobs (source="synthetic"):
    n_frames: int = Field(default=80, ge=1, le=_MAX_FRAMES)
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    n_residues: int = Field(default=10, ge=1, le=100)
    noise: float = Field(default=0.25, ge=0.0, le=10.0)
    drift_radians: float = Field(default=0.05, ge=0.0, le=3.0)
    flexible_residues: list[int] | None = Field(
        default=None, max_length=50
    )
    # the inline source (source="inline"):
    coords: list[list[list[float]]] | None = Field(
        default=None, min_length=1, max_length=_MAX_FRAMES
    )
    # the interaction selections:
    donors: list[HbondDonor] = Field(min_length=1, max_length=200)
    acceptors: list[int] = Field(min_length=1, max_length=_MAX_ATOMS)
    positive: list[int] | None = Field(
        default=None, min_length=1, max_length=_MAX_ATOMS
    )
    negative: list[int] | None = Field(
        default=None, min_length=1, max_length=_MAX_ATOMS
    )
    distance_cutoff: float = Field(
        default=HBOND_DISTANCE_CUTOFF, gt=0.0, le=20.0
    )
    angle_cutoff: float = Field(
        default=HBOND_ANGLE_CUTOFF, ge=0.0, le=180.0
    )
    salt_bridge_cutoff: float = Field(
        default=SALT_BRIDGE_CUTOFF, gt=0.0, le=20.0
    )


class PlifAtom(BaseModel):
    """MD-2 — one typed selection row: the ProLIF atom type rides the
    index (the engine's own ``INTERACTION_TYPES`` vocabulary)."""

    index: int = Field(ge=0, le=_MAX_ATOMS - 1)
    type: Literal["HBD", "HBA", "HYD", "POS", "NEG", "PI"]


class PlifRequest(BaseModel):
    """MD-2 — the protein-ligand interaction fingerprint lane.

    ``source`` picks the trajectory the same way the analyze/hbond
    routes do (the seeded synthetic demo or the inline coordinate
    stack); ``ligand`` + ``protein`` are the typed selections — one
    row per interaction-capable atom (index + ProLIF type).  The
    engine's own ProLIF defaults (hydrophobic 4.5 A, H-bond 3.5 A,
    ionic 4.0 A, pi 5.5 A) run every frame; the selections must be
    non-empty, duplicate-free, in-range and disjoint (an atom is
    either ligand or protein, never both).
    """

    source: Literal["synthetic", "inline", "session"]
    trajectory_id: str | None = None
    # the synthetic knobs (source="synthetic"):
    n_frames: int = Field(default=80, ge=1, le=_MAX_FRAMES)
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    n_residues: int = Field(default=10, ge=1, le=100)
    noise: float = Field(default=0.25, ge=0.0, le=10.0)
    drift_radians: float = Field(default=0.05, ge=0.0, le=3.0)
    flexible_residues: list[int] | None = Field(
        default=None, max_length=50
    )
    # the inline source (source="inline"):
    coords: list[list[list[float]]] | None = Field(
        default=None, min_length=1, max_length=_MAX_FRAMES
    )
    # the typed selections:
    ligand: list[PlifAtom] = Field(min_length=1, max_length=_MAX_ATOMS)
    protein: list[PlifAtom] = Field(min_length=1, max_length=_MAX_ATOMS)


class CvSpec(BaseModel):
    """MD-3 — one structured CV declaration.

    The structured lane speaks the toolkit's own 0-based indices
    (the PLUMED paste lane is 1-based per PLUMED semantics — an
    honest, documented difference); ``action`` is the engine's own
    ``PLUMED_ACTIONS`` vocabulary; ``atoms`` serves the geometric
    CVs, ``group_a``/``group_b``/``r_0`` the COORDINATION CV, and
    ``mass`` the GYRATION mass-weighting flag (needs topology
    masses — the engine's own refusal otherwise).
    """

    name: str = Field(min_length=1, max_length=32)
    action: Literal[
        "DISTANCE", "ANGLE", "DIHEDRAL", "COORDINATION", "RMSD", "GYRATION"
    ]
    atoms: list[int] = Field(default_factory=list, max_length=_MAX_ATOMS)
    group_a: list[int] | None = Field(
        default=None, min_length=1, max_length=_MAX_ATOMS
    )
    group_b: list[int] | None = Field(
        default=None, min_length=1, max_length=_MAX_ATOMS
    )
    r_0: float | None = Field(default=None, gt=0.0, le=50.0)
    mass: bool = False


class CvRequest(BaseModel):
    """MD-3 — the collective-variables lane (PLUMED-style).

    ``source`` picks the trajectory the same way the analyze route
    does; the CVs come EITHER as a pasted ``plumed.dat``-style
    ``definitions`` string (1-based PLUMED atom numbering, the
    engine's own parser — its malformed-definition errors surface
    verbatim) OR as structured ``specs`` rows (0-based indices).
    Both at once is the route's own honest 422; neither is too.
    """

    source: Literal["synthetic", "inline", "session"]
    trajectory_id: str | None = None
    # the synthetic knobs (source="synthetic"):
    n_frames: int = Field(default=80, ge=1, le=_MAX_FRAMES)
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    n_residues: int = Field(default=10, ge=1, le=100)
    noise: float = Field(default=0.25, ge=0.0, le=10.0)
    drift_radians: float = Field(default=0.05, ge=0.0, le=3.0)
    flexible_residues: list[int] | None = Field(
        default=None, max_length=50
    )
    # the inline source (source="inline"):
    coords: list[list[list[float]]] | None = Field(
        default=None, min_length=1, max_length=_MAX_FRAMES
    )
    # the CV declarations — either the PLUMED paste or the specs:
    definitions: str | None = Field(
        default=None, min_length=1, max_length=100_000
    )
    specs: list[CvSpec] | None = Field(
        default=None, min_length=1, max_length=32
    )


class StudyRequest(BaseModel):
    n_frames: int = Field(default=60, ge=2, le=_MAX_FRAMES)
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    n_residues: int = Field(default=10, ge=1, le=60)
    noise: float = Field(default=0.25, ge=0.0, le=10.0)
    drift_radians: float = Field(default=0.05, ge=0.0, le=3.0)
    title: str = "MD study"
    mode: Literal["job", "sync"] = "job"
    # MD-4 (the roadmap's row 35) — the study job answers the same
    # optional structure selections the analyze route takes; absent
    # keeps the study body byte-identical to the pre-MD-4 shape.
    include: list[Literal["rdf", "dihedrals"]] | None = Field(
        default=None, min_length=1, max_length=2
    )
    rdf_a: list[int] | None = Field(
        default=None, min_length=1, max_length=_MAX_ATOMS
    )
    rdf_b: list[int] | None = Field(
        default=None, min_length=1, max_length=_MAX_ATOMS
    )
    rdf_r_max: float = Field(default=10.0, gt=0.0, le=50.0)
    rdf_bins: int = Field(default=50, ge=5, le=200)
    dihedrals: list[DihedralSelection] | None = Field(
        default=None, min_length=1, max_length=100
    )
    dihedral_bins: int = Field(default=36, ge=12, le=180)


@router.get("/catalog")
def md_catalog(request: Request) -> dict:
    return {
        "groups": [
            {"group": "trajectory", "routes": ["/synthetic", "/analyze"],
             "backend": "pharmaml.md.trajectory + pharmaml.md.metrics "
                        "(+ md/metrics rdf/dihedral on the include lane)"},
            {"group": "interactions", "routes": ["/hbond", "/plif"],
             "backend": "pharmaml.md.hbond (the gmx hbond criterion + "
                        "salt bridges) + pharmaml.md.plif (the ProLIF "
                        "typed-geometry fingerprint)"},
            {"group": "collective-variables", "routes": ["/cv"],
             "backend": "pharmaml.md.cv (PLUMED-style CVs + the "
                        "plumed.dat parser)"},
            {"group": "xvg", "routes": ["/xvg"], "backend": "pharmaml.md.xvg"},
            {"group": "enm", "routes": ["/enm"], "backend": "pharmaml.md.enm"},
            {"group": "dimred", "routes": ["/pca"], "backend": "pharmaml.md.dimred"},
            {"group": "study", "routes": ["/study"],
             "backend": "metrics + viz.md_plots (figure artifacts)"},
        ]
    }


def _topology_for(n_atoms: int) -> Topology:
    return Topology(atom_names=[f"A{i}" for i in range(n_atoms)])


class _SourceTrajectory:
    """The validated source the MD-2/MD-3 lanes share (a plain
    attribute bag so both routes read the same stage-one rule)."""

    def __init__(self, traj: Trajectory) -> None:
        self.traj = traj


def _trajectory_from_source(
    lane: str,
    *,
    source: str,
    coords: list[list[list[float]]] | None,
    n_frames: int,
    seed: int,
    n_residues: int,
    noise: float,
    drift_radians: float,
    flexible_residues: list[int] | None,
    md_store=None,
    trajectory_id: str | None = None,
) -> _SourceTrajectory:
    """Resolve the inline/synthetic/session trajectory source (the
    analyze and hbond routes' own stage-one rule, shared by the
    plif/cv lanes; the MD-5 "session" branch reads a file uploaded
    through ``POST /md/load`` from the app's trajectory store)."""
    if source == "session":
        if trajectory_id is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "source 'session' needs trajectory_id (the id "
                    "POST /md/load answered)"
                ),
            )
        if md_store is None:
            raise HTTPException(
                status_code=422,
                detail="the session trajectory store is unavailable",
            )
        record = md_store.get(trajectory_id)
        if record is None:
            raise HTTPException(
                status_code=404, detail="Unknown trajectory_id."
            )
        return _SourceTrajectory(record.traj)
    if source == "inline":
        if coords is None:
            raise HTTPException(
                status_code=422,
                detail="source 'inline' needs coords (frames x atoms x 3)",
            )
        try:
            arr = np.asarray(coords, dtype=float)
        except (TypeError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        if arr.ndim != 3 or arr.shape[2] != 3:
            raise HTTPException(
                status_code=422,
                detail="coords must be a frames x atoms x 3 array",
            )
        n_atoms = int(arr.shape[1])
        if n_atoms > _MAX_ATOMS or arr.size > _MAX_COORD_ELEMENTS:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"coords too large for the inline path ({arr.shape[0]} x "
                    f"{n_atoms}); limits: atoms <= {_MAX_ATOMS}, elements "
                    f"<= {_MAX_COORD_ELEMENTS}"
                ),
            )
        if trajectory_id is not None:
            raise HTTPException(
                status_code=422,
                detail="trajectory_id only applies to source 'session'",
            )
        return _SourceTrajectory(
            Trajectory(
                coords=arr,
                topology=Topology(
                    atom_names=[f"A{i}" for i in range(n_atoms)]
                ),
            )
        )
    if coords is not None:
        raise HTTPException(
            status_code=422,
            detail=(
                "source 'synthetic' builds its own trajectory — do not "
                "also send coords"
            ),
        )
    if trajectory_id is not None:
        raise HTTPException(
            status_code=422,
            detail="trajectory_id only applies to source 'session'",
        )
    if flexible_residues is not None and not flexible_residues:
        raise HTTPException(
            status_code=422,
            detail="flexible_residues must be non-empty when given",
        )
    kwargs: dict[str, Any] = {
        "n_frames": n_frames,
        "seed": seed,
        "n_residues": n_residues,
        "noise": noise,
        "drift_radians": drift_radians,
    }
    if flexible_residues is not None:
        kwargs["flexible_residues"] = tuple(flexible_residues)
    return _SourceTrajectory(synthetic_trajectory(**kwargs))


def _metric_bundle(traj: Trajectory) -> dict[str, Any]:
    """The REAL metric suite over one trajectory."""
    rmsd = rmsd_trajectory(traj)
    per_atom_rmsf = rmsf(traj)
    rg = radius_of_gyration_trajectory(traj)
    q = native_contact_fraction(traj)
    cmap = contact_map(traj)
    n_pairs = cmap.shape[0] * max(0, cmap.shape[1] - 1) // 2
    strong_pairs = int((cmap[np.triu_indices(cmap.shape[0], k=1)] >= 0.5).sum())
    # PCA needs >= 2 frames (the engine's own refusal) — a single-frame
    # trajectory (only possible through the MD-5 file lane) reports the
    # honest None + note instead of an error; every multi-frame caller
    # answers byte-identically to the pre-MD-5 bundle.
    if traj.n_frames >= 2:
        md_pca = trajectory_pca(traj, n_components=2)
        projections = md_pca.transform_trajectory(traj)
        pca_block: dict[str, Any] = {
            "method": md_pca.method,
            "explained_variance_ratio": json_safe(
                [float(v) for v in md_pca.explained_variance_ratio]
            ),
            "projections": json_safe(
                [[float(v) for v in row] for row in np.asarray(projections)]
            ),
        }
    else:
        pca_block = {
            "method": None,
            "explained_variance_ratio": None,
            "projections": None,
            "note": "PCA needs at least two frames -- the uploaded file "
            "carries one (add the trajectory file pair for a real "
            "time series)",
        }
    return {
        "n_frames": int(traj.n_frames),
        "n_atoms": int(traj.n_atoms),
        "rmsd": json_safe([float(v) for v in rmsd]),
        "rmsf": json_safe([float(v) for v in per_atom_rmsf]),
        "radius_of_gyration": json_safe([float(v) for v in rg]),
        "native_contact_fraction": json_safe([float(v) for v in q]),
        "contact_map": {
            "n_pairs": int(n_pairs),
            "strong_pairs": strong_pairs,
            "strong_pair_fraction": float(strong_pairs / n_pairs) if n_pairs else 0.0,
        },
        "pca": pca_block,
    }


@router.post("/synthetic")
def synthetic(req: SyntheticRequest, request: Request) -> dict:
    kwargs: dict[str, Any] = {
        "n_frames": req.n_frames,
        "seed": req.seed,
        "n_residues": req.n_residues,
        "noise": req.noise,
        "drift_radians": req.drift_radians,
    }
    if req.flexible_residues is not None:
        if not req.flexible_residues:
            raise HTTPException(
                status_code=422,
                detail="flexible_residues must be non-empty when given",
            )
        kwargs["flexible_residues"] = tuple(req.flexible_residues)
    traj = synthetic_trajectory(**kwargs)
    return {"source": "synthetic", **_metric_bundle(traj)}


def _check_indices(indices: list[int], n_atoms: int, label: str) -> list[int]:
    """MD-4 — validate one atom-index list (in-range; the honest 422
    names the offending index and the trajectory's own atom count)."""
    for i in indices:
        if not 0 <= i < n_atoms:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"{label} atom index {i} out of range for the "
                    f"trajectory's {n_atoms} atoms (valid: 0..{n_atoms - 1})"
                ),
            )
    return indices


def _rdf_block(
    traj: Trajectory,
    a_idx: list[int],
    b_idx: list[int],
    *,
    r_max: float,
    bins: int,
) -> dict[str, Any]:
    """MD-4 — the time-averaged g(r) over the two requested groups
    (the engine's own ``radial_distribution_function`` per frame; the
    groups may overlap — a self g(r) is the ``gmx rdf`` default)."""
    n_frames = len(traj)
    acc = np.zeros(bins, dtype=float)
    centers: np.ndarray | None = None
    for frame in traj.coords:
        centers, g = radial_distribution_function(
            frame[a_idx], frame[b_idx], r_max=r_max, bins=bins
        )
        acc += g
    assert centers is not None
    return {
        "r": json_safe([float(v) for v in centers]),
        "g": json_safe([float(v) for v in acc / n_frames]),
        "r_max": float(r_max),
        "bins": int(bins),
        "n_frames_averaged": int(n_frames),
        "n_a": len(a_idx),
        "n_b": len(b_idx),
    }


def _dihedral_blocks(
    traj: Trajectory,
    quads: list[DihedralSelection],
    *,
    bins: int,
) -> list[dict[str, Any]]:
    """MD-4 — the per-dihedral series + histogram (the engine's own
    ``dihedral`` per frame; the histogram rides numpy's own edges over
    the [-180, 180] window)."""
    edges = np.linspace(-180.0, 180.0, bins + 1)
    centers = 0.5 * (edges[:-1] + edges[1:])
    rows: list[dict[str, Any]] = []
    for quad in quads:
        a, b, c, d = _check_indices(
            list(quad.atoms), traj.n_atoms, "dihedral"
        )
        if len({a, b, c, d}) != 4:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"dihedral {quad.atoms} needs four distinct atoms"
                ),
            )
        series = [
            dihedral(frame[a], frame[b], frame[c], frame[d])
            for frame in traj.coords
        ]
        counts, _ = np.histogram(series, bins=bins, range=(-180.0, 180.0))
        rows.append(
            {
                "atoms": [int(a), int(b), int(c), int(d)],
                "series": json_safe([float(v) for v in series]),
                "histogram": {
                    "bin_centers": json_safe(
                        [float(v) for v in centers]
                    ),
                    "counts": json_safe([int(v) for v in counts]),
                },
            }
        )
    return rows


def _structure_extras(traj: Trajectory, req: MDAnalyzeRequest | StudyRequest) -> dict[str, Any]:
    """MD-4 — the ``include`` selections' answer blocks (empty when the
    include list is absent: the answer stays byte-identical to the
    pre-MD-4 bundle — the roadmap's own regression clause)."""
    if not req.include:
        return {}
    extras: dict[str, Any] = {}
    if "rdf" in req.include:
        if req.rdf_a is None or req.rdf_b is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "include 'rdf' needs both rdf_a and rdf_b atom-index "
                    "lists (the g(r) groups — they may overlap; a self "
                    "g(r) is the gmx rdf default)"
                ),
            )
        extras["rdf"] = _rdf_block(
            traj,
            _check_indices(req.rdf_a, traj.n_atoms, "rdf_a"),
            _check_indices(req.rdf_b, traj.n_atoms, "rdf_b"),
            r_max=req.rdf_r_max,
            bins=req.rdf_bins,
        )
    if "dihedrals" in req.include:
        if not req.dihedrals:
            raise HTTPException(
                status_code=422,
                detail=(
                    "include 'dihedrals' needs the dihedrals list (four "
                    "distinct atom indices each)"
                ),
            )
        extras["dihedrals"] = _dihedral_blocks(
            traj, list(req.dihedrals), bins=req.dihedral_bins
        )
    return extras


@router.post("/analyze")
def md_analyze(req: MDAnalyzeRequest, request: Request) -> dict:
    try:
        coords = np.asarray(req.coords, dtype=float)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if coords.ndim != 3 or coords.shape[2] != 3:
        raise HTTPException(
            status_code=422,
            detail="coords must be a frames x atoms x 3 array",
        )
    n_frames, n_atoms = coords.shape[0], coords.shape[1]
    if n_atoms > _MAX_ATOMS or coords.size > _MAX_COORD_ELEMENTS:
        raise HTTPException(
            status_code=422,
            detail=(
                f"coords too large for the inline path ({n_frames} x {n_atoms}); "
                f"limits: atoms <= {_MAX_ATOMS}, elements <= {_MAX_COORD_ELEMENTS}"
            ),
        )
    masses = (
        np.asarray(req.masses, dtype=float)
        if req.masses is not None
        else None
    )
    if masses is not None and len(masses) != n_atoms:
        raise HTTPException(
            status_code=422,
            detail=f"masses has {len(masses)} entries; the trajectory has {n_atoms} atoms",
        )
    try:
        traj = Trajectory(
            coords=coords,
            topology=Topology(
                atom_names=[f"A{i}" for i in range(n_atoms)],
                masses=masses,
            ),
        )
        extras = _structure_extras(traj, req)
        return {"source": "inline", **_metric_bundle(traj), **extras}
    except MDAnalysisError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/hbond")
def hbond(req: HbondRequest, request: Request) -> dict:
    """The hydrogen-bond / salt-bridge timeline lane (``gmx hbond``).

    MD-1 (the roadmap's row 31): the interaction metrics the GROMACS
    user reaches for first — per-frame H-bond counts, the donor-acceptor
    pair occupancy table, and the salt-bridge timeline — over the REAL
    geometric engines (distance + angle criterion), on the same
    inline/synthetic/session trajectory sources the other lanes accept.
    """
    if req.source == "session":
        if req.trajectory_id is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "source 'session' needs trajectory_id (the id "
                    "POST /md/load answered)"
                ),
            )
        md_record = request.app.state.md_trajectory_store.get(
            req.trajectory_id
        )
        if md_record is None:
            raise HTTPException(
                status_code=404, detail="Unknown trajectory_id."
            )
        traj = md_record.traj
    elif req.source == "inline":
        if req.coords is None:
            raise HTTPException(
                status_code=422,
                detail="source 'inline' needs coords (frames x atoms x 3)",
            )
        try:
            coords = np.asarray(req.coords, dtype=float)
        except (TypeError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        if coords.ndim != 3 or coords.shape[2] != 3:
            raise HTTPException(
                status_code=422,
                detail="coords must be a frames x atoms x 3 array",
            )
        n_frames, n_atoms = coords.shape[0], coords.shape[1]
        if n_atoms > _MAX_ATOMS or coords.size > _MAX_COORD_ELEMENTS:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"coords too large for the inline path ({n_frames} x "
                    f"{n_atoms}); limits: atoms <= {_MAX_ATOMS}, elements "
                    f"<= {_MAX_COORD_ELEMENTS}"
                ),
            )
        traj = Trajectory(
            coords=coords,
            topology=Topology(atom_names=[f"A{i}" for i in range(n_atoms)]),
        )
    else:
        if req.coords is not None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "source 'synthetic' builds its own trajectory — do not "
                    "also send coords"
                ),
            )
        if req.flexible_residues is not None and not req.flexible_residues:
            raise HTTPException(
                status_code=422,
                detail="flexible_residues must be non-empty when given",
            )
        kwargs: dict[str, Any] = {
            "n_frames": req.n_frames,
            "seed": req.seed,
            "n_residues": req.n_residues,
            "noise": req.noise,
            "drift_radians": req.drift_radians,
        }
        if req.flexible_residues is not None:
            kwargs["flexible_residues"] = tuple(req.flexible_residues)
        traj = synthetic_trajectory(**kwargs)
    donor_pairs = [(row.donor, row.hydrogen) for row in req.donors]
    acceptors = list(req.acceptors)
    try:
        timeline = hbond_timeline(
            traj,
            donor_pairs,
            acceptors,
            distance_cutoff=req.distance_cutoff,
            angle_cutoff=req.angle_cutoff,
        )
    except MDAnalysisError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # the residue-pair table: per (donor, acceptor) pair, the frames it
    # held and the occupancy fraction (a persistent bond is 1.0)
    pair_counts: dict[tuple[int, int], int] = {}
    for frame in traj.coords:
        for pair in find_hbonds(
            frame,
            donor_pairs,
            acceptors,
            distance_cutoff=req.distance_cutoff,
            angle_cutoff=req.angle_cutoff,
        ):
            pair_counts[pair] = pair_counts.get(pair, 0) + 1
    n_frames = int(traj.n_frames)
    pair_rows = [
        {
            "donor": int(d),
            "acceptor": int(a),
            "frames": int(count),
            "occupancy": float(count) / n_frames,
        }
        for (d, a), count in sorted(
            pair_counts.items(), key=lambda kv: (-kv[1], kv[0])
        )
    ]
    salt_block: dict[str, Any] | None = None
    if req.positive is not None or req.negative is not None:
        if req.positive is None or req.negative is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the salt-bridge lane needs both positive and negative "
                    "charged-atom index lists (or neither)"
                ),
            )
        if not req.positive or not req.negative:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the salt-bridge lane needs non-empty positive and "
                    "negative index lists"
                ),
            )
        try:
            salt_series = salt_bridge_timeline(
                traj,
                req.positive,
                req.negative,
                cutoff=req.salt_bridge_cutoff,
            )
        except MDAnalysisError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        salt_block = {
            "timeline": json_safe([float(v) for v in salt_series]),
            "mean": float(np.mean(salt_series)) if n_frames else 0.0,
        }
    return {
        "source": req.source,
        "n_frames": n_frames,
        "n_atoms": int(traj.n_atoms),
        "distance_cutoff": req.distance_cutoff,
        "angle_cutoff": req.angle_cutoff,
        "salt_bridge_cutoff": req.salt_bridge_cutoff,
        "hbond": {
            "timeline": json_safe([float(v) for v in timeline]),
            "mean": float(np.mean(timeline)) if n_frames else 0.0,
            "min": float(np.min(timeline)) if n_frames else 0.0,
            "max": float(np.max(timeline)) if n_frames else 0.0,
        },
        "pairs": pair_rows,
        "salt_bridges": salt_block,
    }


@router.post("/plif")
def plif(req: PlifRequest, request: Request) -> dict:
    """The protein-ligand interaction fingerprint lane (MD-2).

    The roadmap's row 33: ``pharmaml.md.plif`` — the ProLIF-style
    typed-geometry fingerprint (hydrophobic, H-bond both directions,
    ionic, pi-stacking with the plane-normal test) — runs over every
    frame of the same inline/synthetic trajectory sources the
    analyze route accepts, sliced by the typed ligand/protein
    selections.  The answer carries the per-frame fingerprint
    matrix (bits + counts in the engine's own ``INTERACTION_ORDER``)
    and the per-residue interaction census (which ligand-selection
    row interacts with which protein-selection row, how many frames,
    sorted worst-first).
    """
    source = _trajectory_from_source(
        "plif",
        source=req.source,
        coords=req.coords,
        n_frames=req.n_frames,
        seed=req.seed,
        n_residues=req.n_residues,
        noise=req.noise,
        drift_radians=req.drift_radians,
        flexible_residues=req.flexible_residues,
        md_store=request.app.state.md_trajectory_store,
        trajectory_id=req.trajectory_id,
    )
    traj = source.traj
    lig_rows = [(row.index, row.type) for row in req.ligand]
    prot_rows = [(row.index, row.type) for row in req.protein]
    lig_indices = [i for i, _ in lig_rows]
    prot_indices = [i for i, _ in prot_rows]
    for label, indices in (("ligand", lig_indices), ("protein", prot_indices)):
        for i in indices:
            if not 0 <= i < traj.n_atoms:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"{label} atom index {i} out of range for the "
                        f"trajectory's {traj.n_atoms} atoms (valid: "
                        f"0..{traj.n_atoms - 1})"
                    ),
                )
        if len(set(indices)) != len(indices):
            raise HTTPException(
                status_code=422,
                detail=(
                    f"the {label} selection repeats an atom — each atom "
                    f"appears at most once (got {sorted(indices)})"
                ),
            )
    overlap = sorted(set(lig_indices) & set(prot_indices))
    if overlap:
        raise HTTPException(
            status_code=422,
            detail=(
                f"the ligand and protein selections must be disjoint — "
                f"atom(s) {overlap} appear in both"
            ),
        )
    lig_types = [t for _, t in lig_rows]
    prot_types = [t for _, t in prot_rows]
    matrix: list[list[int]] = []
    counts_rows: list[list[int]] = []
    census: dict[tuple[int, int, str], int] = {}
    for frame in traj.coords:
        try:
            fp = interaction_fingerprint(
                frame[lig_indices],
                lig_types,
                frame[prot_indices],
                prot_types,
            )
        except MDAnalysisError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        matrix.append([int(bool(b)) for b in fp.bits])
        counts_rows.append([int(fp.counts[k]) for k in INTERACTION_ORDER])
        for family in INTERACTION_ORDER:
            for pair in fp.pairs[family]:
                census[(pair[0], pair[1], family)] = (
                    census.get((pair[0], pair[1], family), 0) + 1
                )
    n_frames = int(traj.n_frames)
    census_rows = [
        {
            "ligand": int(i),
            "protein": int(j),
            "interaction": family,
            "frames": int(count),
            "occupancy": float(count) / n_frames,
        }
        for (i, j, family), count in sorted(
            census.items(), key=lambda kv: (-kv[1], kv[0])
        )
    ]
    totals = {
        family: int(sum(1 for row in counts_rows if row[k] > 0))
        for k, family in enumerate(INTERACTION_ORDER)
    }
    return {
        "source": req.source,
        "n_frames": n_frames,
        "n_atoms": int(traj.n_atoms),
        "n_ligand": len(lig_indices),
        "n_protein": len(prot_indices),
        "interaction_order": list(INTERACTION_ORDER),
        "matrix": matrix,
        "counts": counts_rows,
        "census": census_rows,
        "totals": totals,
    }


@router.post("/cv")
def cv(req: CvRequest, request: Request) -> dict:
    """The collective-variables lane (MD-3, PLUMED-style).

    The roadmap's row 34: ``pharmaml.md.cv`` — the geometric /
    coordination CVs (``DISTANCE`` / ``ANGLE`` / ``DIHEDRAL`` /
    ``COORDINATION`` / ``RMSD`` / ``GYRATION``) over the same
    inline/synthetic trajectory sources, declared EITHER as a pasted
    ``plumed.dat``-style definitions string (the engine's own
    parser, 1-based PLUMED atom numbering, its malformed-definition
    errors surfaced verbatim) OR as structured specs (0-based
    indices).  The answer is the engine's own ``CVTable`` (time
    axis, per-CV series), the per-CV summary stats, and the
    ``COLVAR`` text PLUMED's ``PRINT`` would have written.
    """
    source = _trajectory_from_source(
        "cv",
        source=req.source,
        coords=req.coords,
        n_frames=req.n_frames,
        seed=req.seed,
        n_residues=req.n_residues,
        noise=req.noise,
        drift_radians=req.drift_radians,
        flexible_residues=req.flexible_residues,
        md_store=request.app.state.md_trajectory_store,
        trajectory_id=req.trajectory_id,
    )
    traj = source.traj
    if req.definitions is not None and req.specs is not None:
        raise HTTPException(
            status_code=422,
            detail=(
                "pass either the PLUMED definitions or the structured "
                "specs, not both"
            ),
        )
    if req.definitions is None and req.specs is None:
        raise HTTPException(
            status_code=422,
            detail=(
                "the cv lane needs the CV declarations — either the "
                "PLUMED definitions text or the structured specs list"
            ),
        )
    try:
        if req.definitions is not None:
            table = parse_plumed_cvs(traj, req.definitions)
            mode = "plumed"
        else:
            cvs: dict[str, np.ndarray] = {}
            spec_names = [spec.name for spec in req.specs or []]
            if len(set(spec_names)) != len(spec_names):
                raise MDAnalysisError(
                    f"duplicate CV labels in {tuple(spec_names)}"
                )
            for spec in req.specs or []:
                if spec.action == "DISTANCE":
                    series = cv_distance(traj, spec.atoms)
                elif spec.action == "ANGLE":
                    series = cv_angle(traj, spec.atoms)
                elif spec.action == "DIHEDRAL":
                    series = cv_dihedral(traj, spec.atoms)
                elif spec.action == "COORDINATION":
                    if (
                        spec.group_a is None
                        or spec.group_b is None
                        or spec.r_0 is None
                    ):
                        raise MDAnalysisError(
                            "COORDINATION needs group_a, group_b and r_0 "
                            "(the rational switching keywords D_0/NN/MM are "
                            "not the honest subset)"
                        )
                    series = cv_coordination(
                        traj,
                        spec.group_a,
                        spec.group_b,
                        r_0=spec.r_0,
                    )
                elif spec.action == "RMSD":
                    series = cv_rmsd(traj, spec.atoms)
                else:  # GYRATION
                    masses = (
                        np.asarray(traj.topology.masses, dtype=float)
                        if spec.mass
                        else None
                    )
                    if spec.mass and traj.topology.masses is None:
                        raise MDAnalysisError(
                            "GYRATION mass=True needs topology masses, but "
                            "this trajectory carries none"
                        )
                    series = cv_gyration(traj, spec.atoms, masses=masses)
                cvs[spec.name] = series
            table = cv_table(traj, cvs)
            mode = "structured"
    except MDAnalysisError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    stats = {
        name: json_safe(
            {
                "mean": float(np.mean(table.series[:, k])),
                "std": float(np.std(table.series[:, k])),
                "min": float(np.min(table.series[:, k])),
                "max": float(np.max(table.series[:, k])),
            }
        )
        for k, name in enumerate(table.names)
    }
    return {
        "source": req.source,
        "n_frames": int(traj.n_frames),
        "n_atoms": int(traj.n_atoms),
        "n_cvs": int(table.n_cvs),
        "definitions_mode": mode,
        "table": table.to_dict(),
        "stats": stats,
        "colvar": table.to_colvar(),
    }


@router.post("/xvg")
def xvg(req: XvgRequest, request: Request) -> dict:
    try:
        series = parse_xvg(req.text)
    except MDAnalysisError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    n = len(series)
    values = series.values
    smoothed = (
        moving_average(values, req.moving_average_window)
        if req.moving_average_window <= n
        else None
    )
    return {
        "source": series.source,
        "label": series.label,
        "n_points": int(n),
        "time": json_safe([float(v) for v in series.time]),
        "values": json_safe([float(v) for v in values]),
        "stats": json_safe(metric_stats(values)),
        "moving_average": (
            json_safe([float(v) for v in smoothed])
            if smoothed is not None
            else None
        ),
    }


@router.post("/enm")
def enm(req: EnmRequest, request: Request) -> dict:
    try:
        coords = np.asarray(req.coords, dtype=float)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if coords.ndim != 2 or coords.shape[1] != 3:
        raise HTTPException(
            status_code=422, detail="coords must be an atoms x 3 array"
        )
    try:
        fluctuations = anm_fluctuations(coords, req.cutoff, req.gamma)
    except MDAnalysisError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "n_atoms": int(coords.shape[0]),
        "cutoff": req.cutoff,
        "gamma": req.gamma,
        "fluctuations": json_safe([float(v) for v in fluctuations]),
    }


@router.post("/pca")
def md_pca(req: PcaRequest, request: Request) -> dict:
    try:
        coords = np.asarray(req.coords, dtype=float)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if coords.ndim != 3 or coords.shape[2] != 3:
        raise HTTPException(
            status_code=422,
            detail="coords must be a frames x atoms x 3 array",
        )
    traj = Trajectory(coords=coords, topology=_topology_for(coords.shape[1]))
    try:
        result = trajectory_pca(traj, n_components=req.n_components)
    except MDAnalysisError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    projections = np.asarray(result.transform_trajectory(traj))
    return {
        "method": result.method,
        "n_frames": int(traj.n_frames),
        "n_components": int(req.n_components),
        "explained_variance_ratio": json_safe(
            [float(v) for v in result.explained_variance_ratio]
        ),
        "projections": json_safe(
            [[float(v) for v in row] for row in projections]
        ),
    }


def _study_body(
    n_frames: int,
    seed: int,
    n_residues: int,
    noise: float,
    drift_radians: float,
    title: str,
    artifact_store=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
    structure: StudyRequest | None = None,
) -> dict:
    """Job/sync body: the full REAL metric suite + two figure artifacts
    (+ the MD-4 structure extras when the request selected them)."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the trajectory stage.")

    def _report(pct: int, stage: str) -> None:
        if manager is not None and job_id is not None:
            manager.report_progress(job_id, pct, stage)

    _report(10, "building the synthetic trajectory")
    traj = synthetic_trajectory(
        n_frames=n_frames, seed=seed, n_residues=n_residues,
        noise=noise, drift_radians=drift_radians,
    )
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled after the trajectory stage.")
    _report(30, "computing RMSD / RMSF / Rg")
    rmsd = rmsd_trajectory(traj)
    per_atom_rmsf = rmsf(traj)
    rg = radius_of_gyration_trajectory(traj)
    _report(55, "computing contact map + PCA")
    q = native_contact_fraction(traj)
    md_pca = trajectory_pca(traj, n_components=2)
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled after the metric stage.")
    # MD-4 — the study job answers the same structure selections the
    # analyze route takes (absent: no extra keys, the body unchanged)
    extras = _structure_extras(traj, structure) if structure is not None else {}
    metrics = {
        "n_frames": int(traj.n_frames),
        "n_atoms": int(traj.n_atoms),
        "rmsd_first": float(rmsd[0]),
        "rmsd_last": float(rmsd[-1]),
        "rmsf_max": float(np.max(per_atom_rmsf)),
        "rg_first": float(rg[0]),
        "rg_last": float(rg[-1]),
        "native_contact_fraction_last": float(q[-1]),
        "pca_explained_variance_ratio": [
            float(v) for v in md_pca.explained_variance_ratio
        ],
    }
    _report(75, "rendering the figures")
    artifacts: list[dict] = []
    if artifact_store is not None:
        time_axis = np.arange(traj.n_frames, dtype=float)
        panels = {
            "rmsd": XvgSeries(time_axis, rmsd, "rmsd.xvg", "RMSD (nm->A)"),
            "rg": XvgSeries(time_axis, rg, "gyrate.xvg", "Radius of gyration"),
        }
        with tempfile.TemporaryDirectory(prefix="pharmaml-md-") as tmp:
            for name, series in panels.items():
                plot_md_series(
                    series, Path(tmp) / f"{name}.png", title=f"{title} — {name}"
                )
                data = (Path(tmp) / f"{name}.png").read_bytes()
                record = artifact_store.register(
                    kind="figure",
                    filename=f"md-{name}.png",
                    content_type="image/png",
                    data=data,
                    meta={"panel": name, "n_frames": traj.n_frames, "seed": seed},
                    # part27 Phase 15 (r686) — the run context at hand
                    # rides the owned artifacts' provenance (the job
                    # lane's own id; the sync lane answers none)
                    provenance={
                        "workflow": "md",
                        **({"job_id": job_id} if job_id else {}),
                    },
                )
                artifacts.append(record.view())
    _report(95, "registering the artifacts")
    return {"title": title, "seed": seed, "metrics": metrics, "artifacts": artifacts, **extras}


@router.post("/study")
def study(req: StudyRequest, request: Request) -> dict:
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_study_body(
                req.n_frames, req.seed, req.n_residues, req.noise,
                req.drift_radians, req.title,
                artifact_store=request.app.state.artifact_store,
                structure=req,
            ),
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "md.study",
        "molecular_dynamics",
        _study_body,
        configuration={
            "n_frames": req.n_frames,
            "n_residues": req.n_residues,
            "seed": req.seed,
            "noise": req.noise,
            "drift_radians": req.drift_radians,
            "title": req.title,
            "include": req.include,
        },
        n_frames=req.n_frames,
        seed=req.seed,
        n_residues=req.n_residues,
        noise=req.noise,
        drift_radians=req.drift_radians,
        title=req.title,
        artifact_store=request.app.state.artifact_store,
        manager=manager,
        structure=req,
    )
    return {"mode": "job", "job": record.public()}


# --------------------------------------------------------------------------- #
# MD-5 -- real trajectory file ingestion (the roadmap's row 41)
# --------------------------------------------------------------------------- #

#: The upload whitelist (the topology/trajectory suffixes the reader
#: itself accepts, minus the dual-role `.pdb` overlap).
_LOAD_SUFFIXES = sorted(TOPOLOGY_SUFFIXES | TRAJECTORY_SUFFIXES)

def _suffix_of(filename: str | None) -> str:
    suffix = Path(filename or "").suffix.lower()
    if suffix not in _LOAD_SUFFIXES:
        raise HTTPException(
            status_code=415,
            detail=(
                f"Unsupported trajectory file type {suffix or '<none>'!r}; "
                "allowed: " + ", ".join(_LOAD_SUFFIXES)
            ),
        )
    return suffix


async def _read_upload(file: UploadFile | None, label: str) -> bytes | None:
    if file is None or not file.filename:
        return None
    _suffix_of(file.filename)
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
    return data


@router.post("/load")
async def load_trajectory_route(
    request: Request,
    topology: UploadFile | None = None,
    trajectory: UploadFile | None = None,
) -> dict:
    """MD-5: the real trajectory file ingestion lane.

    A multi-model ``.pdb`` (topology + frames in one file) or an
    ``.xtc`` / ``.dcd`` / ``.trr`` upload WITH its topology file
    arrives, is decoded by the OPTIONAL ``MDAnalysis`` wheel
    (:func:`pharmaml.md.readers.load_trajectory` — the honest
    ``DependencyError`` with the pip hint when absent), registered in
    the session trajectory store, and run through the SAME REAL metric
    bundle the analyze route serves; the hbond / plif / cv lanes
    re-analyze the stored trajectory via ``source: "session"`` +
    ``trajectory_id``.  The upload rides the datasets lane's own
    64 MiB cap and extension whitelist — those transport rules are
    wheel-independent and answer FIRST; the dependency gate rides
    the decode boundary, and the decode bounds (frames / atoms /
    elements) live in :mod:`pharmaml.md.readers` and fail the
    request BEFORE the coordinates are materialised.
    """
    top_bytes = await _read_upload(topology, "topology")
    traj_bytes = await _read_upload(trajectory, "trajectory")
    top_name = (topology.filename if topology else "") or ""
    traj_name = (trajectory.filename if trajectory else "") or ""
    top_suffix = Path(top_name).suffix.lower()
    traj_suffix = Path(traj_name).suffix.lower()
    # the file-pair rule: a multi-model pdb is self-contained; an
    # xtc/dcd/trr needs its topology; a topology-only upload of a
    # single-model pdb is still a (one-frame) trajectory
    if top_suffix == "" and traj_suffix == "":
        raise HTTPException(
            status_code=422,
            detail="upload at least one file (a multi-model .pdb, or a "
            "topology + trajectory pair)",
        )
    if traj_suffix in {".xtc", ".dcd", ".trr"} and top_suffix == "":
        raise HTTPException(
            status_code=422,
            detail=(
                f"a {traj_suffix} trajectory needs its topology file "
                "(.pdb / .gro / .psf / .tpr) uploaded alongside it"
            ),
        )
    if top_bytes is None and traj_bytes is None:
        raise HTTPException(status_code=422, detail="Empty upload.")

    # the honest dependency gate rides AT THE DECODE BOUNDARY — the
    # transport rules above (the byte cap, the extension whitelist,
    # the file-pair grammar) are wheel-independent by design and
    # answer first, so a mis-formed upload is refused identically on
    # every host, wheel or no wheel
    if not mdanalysis_available():
        raise HTTPException(
            status_code=422,
            detail=(
                "MDAnalysis is required to read real trajectory files "
                "(.xtc / .dcd / multi-model .pdb) but is not installed "
                "— install the optional wheel with "
                "`pip install MDAnalysis` (the toolkit's `mdanalysis` "
                "extra pins the compatible range); the probe rides "
                "/api/v1/system/diagnostics's optional tier"
            ),
        )

    import tempfile

    store = request.app.state.md_trajectory_store
    with tempfile.TemporaryDirectory(prefix="md-load-") as workdir:
        top_path: Path | None = None
        traj_path: Path | None = None
        if top_bytes is not None:
            top_path = Path(workdir) / ("topology" + top_suffix)
            top_path.write_bytes(top_bytes)
        if traj_bytes is not None:
            traj_path = Path(workdir) / ("trajectory" + traj_suffix)
            traj_path.write_bytes(traj_bytes)
        effective_top = top_path if top_path is not None else traj_path
        if effective_top is None:
            raise HTTPException(
                status_code=422, detail="no topology-like file arrived"
            )
        try:
            traj = load_trajectory(effective_top, traj_path)
        except DependencyError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except MDAnalysisError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    record = store.register(
        traj,
        {
            "topology": top_name or traj_name,
            "trajectory": traj_name or None,
            "n_frames": int(traj.n_frames),
            "n_atoms": int(traj.n_atoms),
        },
    )
    # part27 Phase 12 (r672) — the uploaded ORIGINALS preserved as the
    # session's own ``kind="md-source"`` artifacts (the same
    # digest-verified registration every upload lane rides): the
    # topology and the trajectory bytes both survive their own decode,
    # linked to the trajectory record that owns them — the study/figure
    # lanes' provenance cites them by id, never a re-derivation.
    artifact_store = request.app.state.artifact_store
    source_artifacts: dict[str, Any] = {}
    _source_parts = [
        ("topology", top_bytes, top_name),
        ("trajectory", traj_bytes, traj_name),
    ]
    for role, data, name in _source_parts:
        if data is None or not name:
            continue
        suffix = Path(name).suffix.lower()
        content_type = CONTENT_TYPES.get(
            suffix, "application/octet-stream"
        )
        original = artifact_store.register(
            kind="md-source",
            filename=name,
            content_type=content_type,
            data=data,
            meta={
                "role": role,
                "filename": name,
                "size_bytes": len(data),
                "trajectory_id": record.trajectory_id,
            },
            provenance={"workflow": "md"},
        )
        source_artifacts[role] = original.view()
    bundle = _metric_bundle(traj)
    # part23 §3.2 — the time axis + unit metadata: first/last/dt over
    # the DECODED frames (MDAnalysis reports time in ps; coordinates
    # are angstrom), the honest null for a topology-only load whose
    # reader carries no time axis. Never fabricated, never assumed.
    time_axis: dict[str, object] | None = None
    if traj.time is not None and len(traj.time) > 0:
        times = [float(t) for t in traj.time]
        dt = None
        if len(times) > 1:
            diffs = [
                b - a for a, b in pairwise(times) if b > a
            ]
            if diffs:
                dt = sorted(diffs)[len(diffs) // 2]
        time_axis = {
            "first": times[0],
            "last": times[-1],
            "dt": dt,
            "n": len(times),
            "units": "ps",
        }
    return {
        "trajectory_id": record.trajectory_id,
        "meta": record.meta,
        "mdanalysis": True,
        "time_axis": time_axis,
        "source_artifacts": source_artifacts,
        "units": {"coordinates": "angstrom", "time": "ps"},
        **bundle,
    }



# GROMACS/MM-PBSA folder-study ingestion: a safe Windows-GUI port of
# upload/MD_analysis.py. Scientific calculations stay in pharmaml.md.study;
# this route owns bounded multipart decoding, path validation and exports.
_MAX_MD_STUDY_FILES = 500
_MAX_MD_STUDY_FILE_BYTES = 1 * 1024 * 1024
_MAX_MD_STUDY_TOTAL_BYTES = 32 * 1024 * 1024
_MAX_MD_STUDY_LIGANDS = 100
_MAX_MD_STUDY_POINTS = 100_000
_MAX_MD_STUDY_PATH_CHARS = 1024


def _md_study_safe_windows_component(value: str) -> bool:
    """Reject names that cannot safely become a temporary Windows path part."""
    if not value or value in {".", ".."} or value.endswith((".", " ")):
        return False
    if not all(char.isalnum() or char in " _().+-" for char in value):
        return False
    device = value.split(".", 1)[0].upper()
    if device in {"CON", "PRN", "AUX", "NUL"}:
        return False
    # the COM/LPT reservation: exactly four chars with a trailing digit 1-9
    # (COM1..COM9, LPT1..LPT9 — the classic DOS device namespace)
    return not (
        len(device) == 4
        and device[:3] in {"COM", "LPT"}
        and device[3] in "123456789"
    )


def _md_study_relative_parts(raw_path: str) -> tuple[str, str, str | None]:
    """Return (selected-root, metric-filename, optional ligand-folder).

    Browser directory uploads use root/file for a flat single-ligand
    study or root/ligand/file for a campaign. More deeply nested paths
    are refused: uploaded names never become arbitrary filesystem paths.
    """
    from pathlib import PureWindowsPath

    if (
        not isinstance(raw_path, str)
        or not raw_path
        or len(raw_path) > _MAX_MD_STUDY_PATH_CHARS
        or "\\" in raw_path
        or "\x00" in raw_path
        or ":" in raw_path
        or raw_path.startswith("/")
        or PureWindowsPath(raw_path).drive
        or any(ord(char) < 32 or ord(char) == 127 for char in raw_path)
    ):
        raise ValueError("each relative path must be a plain browser directory path")
    parts = raw_path.split("/")
    if len(parts) not in (2, 3) or any(part in {"", ".", ".."} for part in parts):
        raise ValueError(
            "folder layout must be root/metric-file or root/ligand/metric-file"
        )
    root_name = parts[0]
    filename = parts[-1]
    if (
        len(root_name) > 128
        or len(filename) > 128
        or not _md_study_safe_windows_component(root_name)
        or not _md_study_safe_windows_component(filename)
        or PureWindowsPath(filename).name != filename
        or Path(filename).name != filename
    ):
        raise ValueError(
            "folder and metric filenames must be portable Windows-safe names no longer than 128 characters"
        )
    ligand_name = None
    if len(parts) == 3:
        ligand_name = parts[1]
        if (
            len(ligand_name) > 128
            or not _md_study_safe_windows_component(ligand_name)
            or PureWindowsPath(ligand_name).name != ligand_name
            or Path(ligand_name).name != ligand_name
        ):
            raise ValueError(
                "ligand folder names must be portable Windows-safe names no longer than 128 characters"
            )
    return root_name, filename, ligand_name


@router.post("/study/import")
async def import_gromacs_study(
    request: Request,
    files: list[UploadFile] = File(...),
    paths: list[str] = Form(...),
    smooth_hbonds: bool = Form(default=True),
) -> dict[str, Any]:
    """Import a GROMACS/MM-PBSA folder or multi-ligand campaign.

    The browser sends the selected directory's relative paths beside
    repeated files multipart parts. Only recognised .xvg and .ndx
    metric exports are decoded. The route never extracts an archive,
    follows a supplied path, or executes an uploaded file.
    """
    if not files:
        raise HTTPException(status_code=422, detail="Choose a folder containing GROMACS .xvg/.ndx exports.")
    if len(files) > _MAX_MD_STUDY_FILES:
        raise HTTPException(
            status_code=413,
            detail=f"The study contains {len(files)} files; the limit is {_MAX_MD_STUDY_FILES}.",
        )
    if len(paths) != len(files):
        raise HTTPException(
            status_code=422,
            detail="The multipart paths list must contain exactly one relative path per uploaded file.",
        )
    if len({path.casefold() for path in paths}) != len(paths):
        raise HTTPException(status_code=422, detail="The folder contains duplicate relative file paths.")

    parsed_paths: list[tuple[str, str, str | None]] = []
    root_names: set[str] = set()
    for raw_path in paths:
        try:
            root_name, filename, ligand_name = _md_study_relative_parts(raw_path)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        parsed_paths.append((root_name, filename, ligand_name))
        root_names.add(root_name.casefold())
    if len(root_names) != 1:
        raise HTTPException(
            status_code=422,
            detail="All selected files must come from the same directory picker root.",
        )

    total_bytes = 0
    skipped_global_files = 0
    received: list[tuple[str | None, str, bytes]] = []
    for upload, (_, filename, ligand_name) in zip(files, parsed_paths):
        # The legacy study's generated Global_plots directory is not a
        # ligand source; ignore its contents before applying the metric
        # extension whitelist (it may contain PNG/SVG/PDF reports).
        if ligand_name is not None and ligand_name.casefold() == "global_plots":
            skipped_global_files += 1
            continue
        suffix = Path(filename).suffix.lower()
        if suffix not in {".xvg", ".ndx"}:
            raise HTTPException(
                status_code=415,
                detail=f"Unsupported study file {filename!r}; only .xvg and .ndx exports are accepted.",
            )
        data = await upload.read(_MAX_MD_STUDY_FILE_BYTES + 1)
        if len(data) > _MAX_MD_STUDY_FILE_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"{filename!r} exceeds the {_MAX_MD_STUDY_FILE_BYTES}-byte per-file limit.",
            )
        total_bytes += len(data)
        if total_bytes > _MAX_MD_STUDY_TOTAL_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"The selected study exceeds the {_MAX_MD_STUDY_TOTAL_BYTES}-byte total upload limit.",
            )
        received.append((ligand_name, Path(filename).stem + suffix, data))

    study_name = parsed_paths[0][0]
    warnings: list[str] = []
    if skipped_global_files:
        warnings.append(
            f"Skipped {skipped_global_files} file(s) in the legacy Global_plots output folder."
        )
    from collections import defaultdict

    grouped: dict[str, list[str]] = defaultdict(list)
    group_names: dict[str, str] = {}
    file_keys: dict[str, set[str]] = defaultdict(set)
    point_count = 0
    recognized_file_count = 0

    with tempfile.TemporaryDirectory(prefix="pharmaml-gromacs-study-") as workdir:
        base = Path(workdir)
        for ligand_path, filename, data in received:
            # A flat root is one ligand named after the selected directory.
            requested_name = ligand_path or study_name
            group_key = requested_name.casefold()
            ligand_name = group_names.setdefault(group_key, requested_name)
            metric = classify_metric(filename)
            if metric is None:
                warnings.append(f"Skipped unrecognised metric file {filename!r} in {ligand_name!r}.")
                continue
            key = metric.key.casefold()
            if key in file_keys[group_key]:
                raise HTTPException(
                    status_code=422,
                    detail=f"More than one uploaded file resolves to metric {metric.key!r} for ligand {ligand_name!r}.",
                )
            file_keys[group_key].add(key)
            try:
                text = data.decode("utf-8-sig")
                # A one-row text file must be made unambiguously content,
                # not mistaken by the parser for a possible filesystem path.
                if "\n" not in text and "\r" not in text:
                    text += "\n"
                parsed_series = (
                    parse_ndx_hbnum(text)
                    if Path(filename).suffix.lower() == ".ndx"
                    else parse_xvg(text)
                )
                if (
                    not np.all(np.isfinite(parsed_series.time))
                    or not np.all(np.isfinite(parsed_series.values))
                ):
                    raise MDAnalysisError("the export contains non-finite time or metric values")
            except (UnicodeDecodeError, MDAnalysisError, ValueError) as exc:
                warnings.append(
                    f"Skipped unreadable metric file {filename!r} for ligand {ligand_name!r}: {exc}"
                )
                continue
            point_count += len(parsed_series)
            if point_count > _MAX_MD_STUDY_POINTS:
                raise HTTPException(
                    status_code=413,
                    detail=f"The study exceeds the {_MAX_MD_STUDY_POINTS}-point parsed-data limit.",
                )
            ligand_dir = base / ligand_name
            ligand_dir.mkdir(parents=True, exist_ok=True)
            (ligand_dir / filename).write_bytes(data)
            grouped[ligand_name].append(filename)
            recognized_file_count += 1

        if not grouped:
            detail = "No parsable recognised GROMACS metric exports were found."
            if warnings:
                detail += " " + " ".join(warnings[:6])
            raise HTTPException(status_code=422, detail=detail)
        if len(grouped) > _MAX_MD_STUDY_LIGANDS:
            raise HTTPException(
                status_code=413,
                detail=f"The study contains {len(grouped)} ligands; the limit is {_MAX_MD_STUDY_LIGANDS}.",
            )

        ligands: list[dict[str, Any]] = []
        engine_ligands = []
        for ligand_name in sorted(grouped, key=str.casefold):
            try:
                ligand = read_ligand_folder(
                    base / ligand_name,
                    smooth_hbonds=smooth_hbonds,
                )
            except MDAnalysisError as exc:
                warnings.append(f"Skipped ligand {ligand_name!r}: {exc}")
                continue
            engine_ligands.append(ligand)
            correlation = metric_correlations(ligand.series)
            correlation_payload = None
            if correlation is not None:
                labels, matrix = correlation
                correlation_payload = {
                    "labels": labels,
                    "matrix": json_safe(matrix),
                }
            ligands.append({
                "name": ligand.name,
                "metric_keys": sorted(ligand.series),
                "series": {
                    key: series.to_dict()
                    for key, series in ligand.series.items()
                },
                "stats": ligand.stats_rows(),
                "correlations": correlation_payload,
            })

        if not engine_ligands:
            raise HTTPException(
                status_code=422,
                detail="None of the selected ligand folders contained a parsable metric series.",
            )
        study = MDStudy(engine_ligands)
        summary_csv = study.summary_csv().encode("utf-8")
        artifact = request.app.state.artifact_store.register(
            kind="table",
            filename="md-gromacs-study-summary.csv",
            content_type="text/csv; charset=utf-8",
            data=summary_csv,
            meta={
                "format": "csv",
                "study_name": study_name,
                "ligand_count": len(engine_ligands),
                "file_count": recognized_file_count,
                "metric_keys": sorted({
                    key for ligand in engine_ligands for key in ligand.metric_keys
                }),
                "smooth_hbonds": smooth_hbonds,
            },
            provenance={
                "workflow": "md",
                "source": "gromacs-multiligand-study-import",
            },
        )

    return {
        "study_name": study_name,
        "ligand_count": len(engine_ligands),
        "file_count": recognized_file_count,
        "total_bytes": total_bytes,
        "point_count": point_count,
        "smooth_hbonds": smooth_hbonds,
        "metric_keys": sorted({
            key for ligand in engine_ligands for key in ligand.metric_keys
        }),
        "ligands": ligands,
        "warnings": warnings,
        "summary_csv_artifact": artifact.view(),
        "scientific_note": (
            "Metric series are parsed and unit-normalized by pharmaml.md.study. "
            "Cross-metric Pearson correlations use the engine's minimum-common-length alignment "
            "and are descriptive, not causal. Different ligands retain their own time axes."
        ),
    }


class MdCorrelationRequest(BaseModel):
    """POST /api/v1/md/correlation — pairwise metric-correlation heatmap."""

    series: dict[str, str] = Field(min_length=2, max_length=4)
    title: str | None = None
    format: Literal["PNG", "SVG", "TIFF", "JPEG"] = "PNG"
    dpi: int = Field(default=150, ge=72, le=300)


@router.post("/correlation")
def md_correlation(req: MdCorrelationRequest, request: Request) -> dict:
    """Render ``plot_md_correlation`` over parsed ``.xvg`` series."""
    from pharmaml.viz.md_plots import plot_md_correlation

    from ._figure_utils import register_figure

    series_map = {}
    for name, text in req.series.items():
        try:
            series_map[name] = parse_xvg(text)
        except Exception as exc:  # MDAnalysisError -> honest 422
            raise HTTPException(
                status_code=422, detail=f"series {name!r}: {exc}"
            ) from exc
    try:
        payload = plot_md_correlation(
            series_map, title=req.title, close=False
        )
        artifact = register_figure(
            request.app.state.artifact_store,
            payload["figure"],
            "md-correlation",
            format=req.format,
            dpi=req.dpi,
            meta={
                "series": list(series_map),
                "n_series": payload["n_series"],
                "n_points_aligned": payload["n_points_aligned"],
            },
            provenance={"workflow": "md"},
        )
    except HTTPException:
        raise
    except (DataValidationError, DependencyError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "labels": payload["labels"],
        "r": json_safe(payload["r"]),
        "n_series": payload["n_series"],
        "n_points_aligned": payload["n_points_aligned"],
        "nan_cells": payload["nan_cells"],
        "artifact": artifact,
    }

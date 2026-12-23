"""Real trajectory file loading behind the optional MDAnalysis wheel
(MD-5 — the roadmap's row 41).

The in-memory :class:`~pharmaml.md.trajectory.Trajectory` container has
always had the MDAnalysis *shape*; this module adds the *readers* —
``.xtc`` / ``.dcd`` / multi-model ``.pdb`` files from GROMACS, AMBER and
NAMD enter the workflow the same way the seeded synthetic demo does.
The wheel is **optional** (the same tier ``selfies`` / ``meeko`` ride):
every entry point answers the honest
:class:`~pharmaml.exceptions.DependencyError` with the pip hint when it
is absent — never a bare ``ImportError``, never a silent 500.

Bounds are enforced *before* the coordinates are materialised (the
frame/atom caps are read off the universe header, which is cheap), so a
hostile file cannot exhaust memory through the analysis lane.  Positions
come back in Å — MDAnalysis' own convention, the same unit the
synthetic generator writes.

Example
-------
>>> from pharmaml.md.readers import mdanalysis_available
>>> isinstance(mdanalysis_available(), bool)
True
"""

from __future__ import annotations

import gc
from pathlib import Path
from typing import Any

import numpy as np

from pharmaml.exceptions import (
    DataValidationError,
    DependencyError,
    MDAnalysisError,
)
from pharmaml.md.trajectory import Topology, Trajectory

__all__ = [
    "MAX_LOAD_ATOMS",
    "MAX_LOAD_ELEMENTS",
    "MAX_LOAD_FRAMES",
    "TOPOLOGY_SUFFIXES",
    "TRAJECTORY_SUFFIXES",
    "load_trajectory",
    "mdanalysis_available",
    "require_mdanalysis",
]

#: The parse bounds (the file bytes are bounded by the route's upload
#: cap; these bound the DECODED materialisation — a 2 GB DCD of
#: 500k-atom solvated boxes is a client error, not an OOM).
MAX_LOAD_FRAMES = 1_000
MAX_LOAD_ATOMS = 20_000
MAX_LOAD_ELEMENTS = 20_000_000  # frames * atoms * 3 <= 20M floats

#: Accepted file suffixes (the route's own 415 whitelist rides these).
TOPOLOGY_SUFFIXES = frozenset({".pdb", ".gro", ".psf", ".tpr"})
TRAJECTORY_SUFFIXES = frozenset({".xtc", ".dcd", ".trr", ".pdb"})


def mdanalysis_available() -> bool:
    """True when the optional ``MDAnalysis`` wheel is importable."""
    try:
        import MDAnalysis  # noqa: F401 -- the probe itself

        return True
    except ImportError:
        return False


def require_mdanalysis() -> Any:
    """Return the ``MDAnalysis`` module or raise the honest
    :class:`~pharmaml.exceptions.DependencyError` (the pip hint and the
    diagnostics pointer included — the same contract the SELFIES codec
    keeps)."""
    try:
        import MDAnalysis
    except ImportError as exc:
        raise DependencyError(
            "MDAnalysis is required to read real trajectory files "
            "(.xtc / .dcd / multi-model .pdb) but is not installed. "
            "Install the optional wheel with "
            "`pip install MDAnalysis` (the toolkit's `mdanalysis` "
            "extra pins the compatible range) — the "
            "/api/v1/system/diagnostics optional tier reports the live "
            "probe."
        ) from exc
    return MDAnalysis


def load_trajectory(
    topology_path: str | Path,
    trajectory_path: str | Path | None = None,
    *,
    max_frames: int = MAX_LOAD_FRAMES,
    max_atoms: int = MAX_LOAD_ATOMS,
) -> Trajectory:
    """Load a real trajectory file pair into the in-memory container.

    ``trajectory_path`` is optional: a multi-model ``.pdb`` carries its
    own frames (``Universe(pdb)`` exposes every ``MODEL`` entry as one
    trajectory frame), while ``.xtc`` / ``.dcd`` / ``.trr`` need the
    separate topology file the MD engines ship alongside them.

    Raises
    ------
    DependencyError
        The optional wheel is absent (the honest-degrade lane).
    DataValidationError
        The file's frame/atom counts exceed the parse bounds.
    MDAnalysisError
        The reader itself refused the file (its own message, verbatim).
    """
    mda = require_mdanalysis()
    top = Path(topology_path)
    if not top.is_file():
        raise DataValidationError(f"topology file not found: {top}")
    try:
        universe = (
            mda.Universe(str(top))
            if trajectory_path is None
            else mda.Universe(str(top), str(trajectory_path))
        )
    except Exception as exc:
        raise MDAnalysisError(f"MDAnalysis refused the file(s): {exc}") from exc

    n_atoms = int(universe.atoms.n_atoms)
    n_frames = int(universe.trajectory.n_frames)
    if n_atoms > max_atoms:
        raise DataValidationError(
            f"the trajectory has {n_atoms} atoms -- the analysis lane "
            f"caps the parse at {max_atoms} (a larger system needs the "
            "file tools, not the browser workspace)"
        )
    if n_frames > max_frames:
        raise DataValidationError(
            f"the trajectory has {n_frames} frames -- the analysis lane "
            f"caps the parse at {max_frames} frames"
        )
    if n_frames * n_atoms * 3 > MAX_LOAD_ELEMENTS:
        raise DataValidationError(
            f"the trajectory's decoded size ({n_frames} x {n_atoms} x 3 "
            f"= {n_frames * n_atoms * 3} elements) exceeds the "
            f"{MAX_LOAD_ELEMENTS}-element parse bound"
        )

    frames = np.empty((n_frames, n_atoms, 3), dtype=float)
    times = np.empty(n_frames, dtype=float)
    try:
        for i, ts in enumerate(universe.trajectory):
            positions = ts.positions
            if positions is None or not np.all(np.isfinite(positions)):
                raise MDAnalysisError(
                    f"frame {i} carries non-finite or missing positions"
                )
            frames[i] = positions
            times[i] = float(ts.time)
    except MDAnalysisError:
        raise
    except Exception as exc:
        raise MDAnalysisError(f"MDAnalysis failed mid-read: {exc}") from exc

    atoms = universe.atoms
    atom_names = [str(name) for name in atoms.names]
    try:
        residue_names = (
            [str(name) for name in atoms.resnames] if hasattr(atoms, "resnames") else None
        )
        residue_ids = (
            [int(resid) for resid in atoms.resids] if hasattr(atoms, "resids") else None
        )
    except (KeyError, AttributeError):  # topologies without residue records
        residue_names = None
        residue_ids = None

    trajectory = Trajectory(
        coords=frames,
        topology=Topology(
            atom_names=atom_names,
            residue_names=residue_names,
            residue_ids=residue_ids,
        ),
        time=times,
    )
    # r746 (the Windows release catch): MDAnalysis's readers keep the
    # trajectory file handle open inside the Universe -- on Windows the
    # route's ``TemporaryDirectory(prefix="md-load-")`` cleanup then hits
    # WinError 32 because the handle outlives the scope's exit (the frames
    # and times are already copied, so the reader is done). Close the
    # trajectory reader deterministically when it exposes ``close()``,
    # then drop the Universe and collect -- the XDR/mmap handles release
    # before the caller's temporary directory is deleted.
    reader = getattr(universe, "trajectory", None)
    close = getattr(reader, "close", None)
    if callable(close):
        try:
            close()
        except (AttributeError, OSError, ValueError):
            # a reader whose close refused (or has no closable handle):
            # the del+gc below still drops the handle deterministically
            # enough for the route's temporary-directory cleanup lane
            pass
    del universe
    gc.collect()
    return trajectory

"""part25 Phase 6 -- the automatic binding-site / grid-box lane.

The module defines the four scientifically valid auto sources the
master prompt names, and nothing else:

* ``reference_ligand`` -- a co-crystallised (reference) ligand's own
  coordinates, parsed from pasted PDB/PDBQT text.  The experimental
  position of a bound ligand is the strongest geometric evidence a
  box can have.
* ``ligand_coordinates`` -- raw ``[x, y, z]`` rows for a ligand whose
  position is known by other means (a paper, another tool).
* ``selected_residues`` -- a curated residue selection (catalytic or
  site residues the user knows); the box encloses their atoms.
* ``pocket_scan`` -- a documented LIGSITE-style geometric cavity
  detector (below), for apo structures with no ligand evidence.

The one rule that outlives every method (the master prompt's own):

    the protein centroid of an arbitrary apo structure is NEVER a
    binding site.  :data:`CENTROID_REFUSAL_NOTE` states it and the API
    answer carries it verbatim; no code path here computes or returns
    a whole-protein centroid as a site.

Geometry conventions (identical to
:func:`~pharmaml.docking.preparation.compute_grid_box`, stated here so
the two lanes can never drift silently):

* the centre is the midpoint of the source's axis-aligned bounding
  box (symmetric margins never move it);
* each edge is the source extent plus ``2 * padding`` (the margin is
  symmetric and in A);
* everything is in angstrom.

Confidence is a *documented evidence-ranking heuristic*, not a
validated probability: each method carries a fixed base score
(co-crystal evidence 0.9 > known coordinates 0.85 > curated residues
0.75) and the pocket detector's score is the volume formula
``0.3 + 0.5 * min(1, V / 500)`` (a >=500 A^3 cavity ranks 0.8).  The
formulas ride the candidates' ``notes`` so the UI never presents a
number without its derivation.

The pocket detector (documented, parameterised, deterministic)
----------------------------------------------------------------

A LIGSITE-style burial scan (Hendlich, Rippmann & Rarey, 1997) on a
regular lattice:

1. a ``step`` A lattice spans the receptor bounding box padded by the
   burial ``reach`` plus the largest van der Waals radius;
2. a cell is a *protein cell* when it lies within an atom's
   approximate united-atom van der Waals radius
   (:data:`ELEMENT_RADII` -- Bondi-style values used for burial
   geometry only, never for energetics);
3. a cell is *buried* when, along EVERY one of the seven scan
   directions (the three Cartesian axes plus the four cubic
   diagonals), a protein cell is met within ``reach`` A on BOTH sides
   -- a cavity centre, not a surface groove;
4. buried cells are clustered with 6-connectivity
   (``scipy.ndimage.label``); clusters below ``min_points`` cells are
   discarded; the rest are ranked by buried-cell volume (descending)
   and labelled ``pocket-1``, ``pocket-2``, ... (ties broken by pocket
   id, so the output is deterministic);
5. a pocket's box is the bounding box of its buried cells plus the
   symmetric margin -- the same geometry convention as every other
   method.

The scan finds cavities that are geometrically enclosed; it is blind
to chemistry and to shallow/exposed depressions, and it says so in
every candidate's notes.  It never falls back to a centroid.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field

import numpy as np
from scipy import ndimage

from pharmaml.exceptions import DataValidationError

__all__ = [
    "CENTROID_REFUSAL_NOTE",
    "DEFAULT_PADDING",
    "ELEMENT_RADII",
    "MAX_LATTICE_CELLS",
    "SITE_METHODS",
    "AtomCoverage",
    "SiteCandidate",
    "StructureAtom",
    "box_from_coordinates",
    "parse_structure_atoms",
    "scan_pockets",
    "site_from_ligand_coordinates",
    "site_from_ligand_text",
    "site_from_selected_residues",
]

#: The four valid auto sources (the master prompt's own list).
SITE_METHODS: tuple[str, ...] = (
    "reference_ligand",
    "ligand_coordinates",
    "selected_residues",
    "pocket_scan",
)

#: The default symmetric margin around a source's bounding box, in A.
DEFAULT_PADDING = 4.0

#: The pinned apo-structure honesty note (the API answer + the UI
#: render it verbatim; the drift guard pins this string).
CENTROID_REFUSAL_NOTE = (
    "The whole-protein centroid is never offered as a binding site -- for an "
    "arbitrary apo structure it is a geometric average, not a pocket; use a "
    "co-crystal ligand, known ligand coordinates, curated residues, or the "
    "documented pocket scan."
)

#: Approximate united-atom van der Waals radii (A) used ONLY for the
#: burial geometry of the pocket scan (Bondi-style values; never for
#: energetics).  Unknown elements fall back to carbon's 1.7.
ELEMENT_RADII: dict[str, float] = {
    "H": 1.1,
    "C": 1.7,
    "N": 1.55,
    "O": 1.52,
    "S": 1.8,
    "P": 1.8,
    "F": 1.47,
    "CL": 1.75,
    "BR": 1.85,
    "I": 1.98,
}

#: The lattice guard: beyond this many cells the scan refuses with
#: guidance (a coarser step or a smaller structure) instead of
#: stalling the request.
MAX_LATTICE_CELLS = 12_000_000

# The seven LIGSITE scan directions (dx, dy, dz) -- the three Cartesian
# axes and the four cubic diagonals.
_SCAN_DIRECTIONS: tuple[tuple[int, int, int], ...] = (
    (1, 0, 0),
    (0, 1, 0),
    (0, 0, 1),
    (1, 1, 1),
    (1, 1, -1),
    (1, -1, 1),
    (-1, 1, 1),
)

# The documented evidence-ranking bases (the docstring's table).
_METHOD_CONFIDENCE: dict[str, float] = {
    "reference_ligand": 0.9,
    "ligand_coordinates": 0.85,
    "selected_residues": 0.75,
}

#: The pocket-size reference volume of the detector's confidence
#: formula (A^3): a >=500 A^3 cavity ranks 0.8.
_POCKET_VOLUME_REFERENCE_A3 = 500.0


@dataclass(frozen=True)
class StructureAtom:
    """One parsed ATOM/HETATM record (PDB/PDBQT fixed columns)."""

    serial: int
    name: str
    resname: str
    chain: str
    resseq: int
    x: float
    y: float
    z: float
    element: str

    @property
    def residue_id(self) -> str:
        """The ``<chain>:<resseq>`` identifier the residue lane takes."""
        return f"{self.chain}:{self.resseq}"

    @property
    def xyz(self) -> tuple[float, float, float]:
        return (self.x, self.y, self.z)


@dataclass(frozen=True)
class AtomCoverage:
    """The honest census of receptor atoms inside a candidate box.

    ``lining_residue_ids`` is capped (the largest ``resseq`` order
    first) so one huge selection cannot bloat the API answer; the
    count itself is always the full number.
    """

    receptor_atoms_total: int
    receptor_atoms_in_box: int
    lining_residues: int
    lining_residue_ids: tuple[str, ...] = field(default_factory=tuple)

    def as_dict(self) -> dict[str, object]:
        return {
            "receptor_atoms_total": self.receptor_atoms_total,
            "receptor_atoms_in_box": self.receptor_atoms_in_box,
            "lining_residues": self.lining_residues,
            "lining_residue_ids": list(self.lining_residue_ids),
        }


@dataclass(frozen=True)
class SiteCandidate:
    """One previewable auto-grid candidate (every field the UI shows)."""

    method: str
    source: str
    chain: str | None
    center: tuple[float, float, float]
    size: tuple[float, float, float]
    margin: float
    confidence: float
    atom_coverage: AtomCoverage
    pocket_id: str | None = None
    buried_points: int | None = None
    volume_a3: float | None = None
    notes: tuple[str, ...] = field(default_factory=tuple)

    def as_dict(self) -> dict[str, object]:
        payload: dict[str, object] = {
            "method": self.method,
            "source": self.source,
            "chain": self.chain,
            "center": [round(v, 4) for v in self.center],
            "size": [round(v, 4) for v in self.size],
            "margin": self.margin,
            "units": "angstrom",
            "confidence": round(self.confidence, 3),
            "atom_coverage": self.atom_coverage.as_dict(),
            "notes": list(self.notes),
        }
        if self.pocket_id is not None:
            payload["pocket_id"] = self.pocket_id
        if self.buried_points is not None:
            payload["buried_points"] = self.buried_points
        if self.volume_a3 is not None:
            payload["volume_a3"] = round(self.volume_a3, 2)
        return payload


def parse_structure_atoms(text: str) -> list[StructureAtom]:
    """Parse ATOM/HETATM records from PDB/PDBQT text.

    Fixed-column slicing first (the PDB standard columns); a
    whitespace-token fallback keeps loose PDBQT writers working.
    A text with no atom records is a typed refusal (never an empty
    site).

    >>> atoms = parse_structure_atoms(
    ...     "ATOM      1  CA  ALA A   5       1.000   2.000   3.000  "
    ...     "1.00  0.00           C"
    ... )
    >>> atoms[0].residue_id, atoms[0].element, atoms[0].xyz
    ('A:5', 'C', (1.0, 2.0, 3.0))
    """
    atoms: list[StructureAtom] = []
    for line in text.splitlines():
        if not line.startswith(("ATOM", "HETATM")):
            continue
        parsed = _parse_atom_line_fixed(line)
        if parsed is None:
            parsed = _parse_atom_line_tokens(line)
        if parsed is not None:
            atoms.append(parsed)
    if not atoms:
        raise DataValidationError(
            "no ATOM/HETATM records found in the structure text -- a grid "
            "site needs real atom coordinates (the centroid fallback does "
            "not exist)"
        )
    return atoms


def _parse_atom_line_fixed(line: str) -> StructureAtom | None:
    if len(line) < 54:
        return None
    try:
        serial = int(line[6:11])
        name = line[12:16].strip()
        resname = line[17:20].strip()
        chain = line[21:22].strip()
        resseq = int(line[22:26])
        x = float(line[30:38])
        y = float(line[38:46])
        z = float(line[46:54])
    except ValueError:
        return None
    element = _element_of(line, name)
    return StructureAtom(
        serial=serial,
        name=name,
        resname=resname,
        chain=chain,
        resseq=resseq,
        x=x,
        y=y,
        z=z,
        element=element,
    )


def _parse_atom_line_tokens(line: str) -> StructureAtom | None:
    parts = line.split()
    if len(parts) < 8:
        return None
    try:
        serial = int(parts[1])
        name = parts[2]
        resname = parts[3]
        chain = ""
        cursor = 4
        chain_guess = parts[4]
        if len(chain_guess) == 1 and not chain_guess.lstrip("-").isdigit():
            chain = chain_guess
            cursor = 5
        resseq = int(parts[cursor])
        x, y, z = (float(parts[cursor + i]) for i in (1, 2, 3))
    except (ValueError, IndexError):
        return None
    return StructureAtom(
        serial=serial,
        name=name,
        resname=resname,
        chain=chain,
        resseq=resseq,
        x=x,
        y=y,
        z=z,
        element=_element_of("", name),
    )


def _element_of(line: str, atom_name: str) -> str:
    """The element: PDB columns 77-78, else the atom name's own letters."""
    if len(line) >= 78 and line[76:78].strip():
        return line[76:78].strip().upper()
    letters = "".join(ch for ch in atom_name if ch.isalpha())
    if not letters:
        return "C"
    # two-letter elements first (CL/BR/..), else the leading letter
    if len(letters) >= 2 and letters[:2].upper() in ELEMENT_RADII:
        return letters[:2].upper()
    return letters[0].upper()


def _finite_coordinates(
    rows: Sequence[Sequence[float]] | np.ndarray, what: str
) -> np.ndarray:
    """Validate ``[x, y, z]`` rows into an (N, 3) finite array."""
    if rows is None or len(rows) == 0:
        raise DataValidationError(f"{what} cannot be empty")
    coords: list[list[float]] = []
    for i, row in enumerate(rows):
        try:
            values = np.asarray(row, dtype=float).reshape(-1)
        except (TypeError, ValueError) as exc:
            raise DataValidationError(
                f"{what}[{i}] carries a non-numeric value"
            ) from exc
        if values.shape != (3,):
            raise DataValidationError(
                f"{what}[{i}] must be exactly [x, y, z] (got arity "
                f"{values.shape[0]})"
            )
        if not np.isfinite(values).all():
            raise DataValidationError(f"{what}[{i}] carries a non-finite coordinate")
        coords.append([float(v) for v in values])
    return np.asarray(coords, dtype=float)


def box_from_coordinates(
    coords: np.ndarray, padding: float
) -> tuple[tuple[float, float, float], tuple[float, float, float]]:
    """The shared box geometry: midpoint centre, extent + 2*margin edges.

    >>> import numpy as np
    >>> box_from_coordinates(np.array([[0.0, 0.0, 0.0], [10.0, 4.0, 2.0]]), 4.0)
    ((5.0, 2.0, 1.0), (18.0, 12.0, 10.0))
    """
    try:
        coords = np.asarray(coords, dtype=float)
    except (TypeError, ValueError) as exc:
        raise DataValidationError("coords must be a numeric (N, 3) array") from exc
    if coords.ndim != 2 or coords.shape[0] == 0 or coords.shape[1] != 3:
        raise DataValidationError(
            f"coords must be a non-empty (N, 3) array, got shape {coords.shape}"
        )
    if not np.isfinite(coords).all():
        raise DataValidationError("coords must contain only finite angstrom values")
    if (
        isinstance(padding, bool)
        or not isinstance(padding, (int, float, np.integer, np.floating))
        or not math.isfinite(float(padding))
        or padding < 0
    ):
        raise DataValidationError(f"padding must be >= 0 and finite, got {padding!r}")
    mins = coords.min(axis=0)
    maxs = coords.max(axis=0)
    center = (mins + maxs) / 2.0
    size = (maxs - mins) + 2.0 * padding
    return (
        (float(center[0]), float(center[1]), float(center[2])),
        (float(size[0]), float(size[1]), float(size[2])),
    )


def _atom_coverage(
    receptor_atoms: Sequence[StructureAtom],
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    *,
    lining_cap: int = 24,
) -> AtomCoverage:
    """The in-box census + the lining residues (those with >=1 atom in)."""
    half = [s / 2.0 for s in size]
    in_box: list[StructureAtom] = []
    for atom in receptor_atoms:
        if (
            abs(atom.x - center[0]) <= half[0]
            and abs(atom.y - center[1]) <= half[1]
            and abs(atom.z - center[2]) <= half[2]
        ):
            in_box.append(atom)
    lining = sorted({a.residue_id for a in in_box}, key=lambda rid: (rid.split(":")[0], int(rid.split(":")[-1])))
    return AtomCoverage(
        receptor_atoms_total=len(receptor_atoms),
        receptor_atoms_in_box=len(in_box),
        lining_residues=len(lining),
        lining_residue_ids=tuple(lining[:lining_cap]),
    )


def _normalize_residue_ids(ids: Iterable[str]) -> list[str]:
    """Normalize ``A:5``/``:5``/``5`` to ``<chain>:<resseq>`` keys."""
    normalized: list[str] = []
    for raw in ids:
        token = raw.strip()
        if not token:
            raise DataValidationError("a residue id cannot be blank")
        chain, _, seq = token.rpartition(":")
        if not seq.isdigit() or len(seq) > 5:
            raise DataValidationError(
                f"residue id '{raw}' is not <chain>:<number> (e.g. A:972)"
            )
        normalized.append(f"{chain}:{seq.lstrip('0') or '0'}")
    return normalized


def _chain_label(chains: Iterable[str]) -> str | None:
    """The uniform chain, or the comma-joined sorted set (capped)."""
    unique = sorted({c for c in chains if c})
    if not unique:
        return None
    if len(unique) == 1:
        return unique[0]
    return ",".join(unique[:3]) + ("…" if len(unique) > 3 else "")


def site_from_ligand_coordinates(
    coords: Sequence[Sequence[float]] | np.ndarray,
    receptor_atoms: Sequence[StructureAtom],
    *,
    padding: float = DEFAULT_PADDING,
    source: str = "ligand_coordinates",
    chain: str | None = None,
    method: str = "ligand_coordinates",
) -> SiteCandidate:
    """A site from raw ``[x, y, z]`` ligand rows (the known-coordinate lane).

    >>> site = site_from_ligand_coordinates(
    ...     [[0.0, 0.0, 0.0], [10.0, 4.0, 2.0]], [], padding=4.0
    ... )
    >>> site.center, site.size
    ((5.0, 2.0, 1.0), (18.0, 12.0, 10.0))
    """
    array = _finite_coordinates(coords, "ligand coordinates")
    center, size = box_from_coordinates(array, padding)
    coverage = _atom_coverage(receptor_atoms, center, size)
    notes = [
        (
            f"Box = the ligand bounding box plus a symmetric {padding:g} A margin "
            "(midpoint centre, the AutoDock convention)."
        ),
        (
            "confidence 0.85 = the documented evidence rank of user-supplied "
            "ligand coordinates (not a validated probability)."
        ),
    ]
    if coverage.receptor_atoms_total > 0 and coverage.receptor_atoms_in_box == 0:
        notes.append(
            "No receptor atoms fall inside the box -- check that the ligand "
            "coordinates and the receptor share one coordinate frame."
        )
    return SiteCandidate(
        method=method,
        source=source,
        chain=chain,
        center=center,
        size=size,
        margin=padding,
        confidence=_METHOD_CONFIDENCE[method],
        atom_coverage=coverage,
        notes=tuple(notes),
    )


def site_from_ligand_text(
    ligand_text: str,
    receptor_atoms: Sequence[StructureAtom],
    *,
    padding: float = DEFAULT_PADDING,
) -> SiteCandidate:
    """A site from pasted co-crystal ligand PDB/PDBQT text.

    The chain label is the ligand records' own (the uniform chain, or
    the joined set when the ligand spans several).

    >>> ligand = (
    ...     "HETATM    1  C1  LIG B 301       1.000   1.000   1.000  "
    ...     "1.00  0.00           C\\n"
    ...     "HETATM    2  C2  LIG B 301       3.000   1.000   1.000  "
    ...     "1.00  0.00           C\\n"
    ... )
    >>> site = site_from_ligand_text(ligand, [], padding=2.0)
    >>> site.method, site.chain, site.center
    ('reference_ligand', 'B', (2.0, 1.0, 1.0))
    """
    atoms = parse_structure_atoms(ligand_text)
    coords = np.asarray([a.xyz for a in atoms], dtype=float)
    chain = _chain_label(a.chain for a in atoms)
    return site_from_ligand_coordinates(
        coords,
        receptor_atoms,
        padding=padding,
        source=f"co-crystal ligand ({len(atoms)} atoms, "
        f"{len({a.residue_id for a in atoms})} residue(s))",
        chain=chain,
        method="reference_ligand",
    )


def site_from_selected_residues(
    receptor_atoms: Sequence[StructureAtom],
    residue_ids: Sequence[str],
    *,
    padding: float = DEFAULT_PADDING,
) -> SiteCandidate:
    """A site from a curated residue selection (``A:972`` style ids).

    Unknown ids are a typed refusal naming every miss; a bare number
    matching several chains is a typed refusal demanding the chain
    qualifier (the ambiguity is never silently resolved).

    >>> atoms = parse_structure_atoms(
    ...     "ATOM      1  CA  ALA A   5       0.000   0.000   0.000  "
    ...     "1.00  0.00           C\\n"
    ...     "ATOM      2  CA  ALA A   6       6.000   0.000   0.000  "
    ...     "1.00  0.00           C\\n"
    ... )
    >>> site = site_from_selected_residues(atoms, ["A:5", "A:6"], padding=2.0)
    >>> site.center, site.size, site.chain
    ((3.0, 0.0, 0.0), (10.0, 4.0, 4.0), 'A')
    """
    if not receptor_atoms:
        raise DataValidationError(
            "selected residues need the receptor's atom records (an empty "
            "receptor has nothing to select from)"
        )
    wanted = _normalize_residue_ids(residue_ids)
    by_residue: dict[str, list[StructureAtom]] = {}
    for atom in receptor_atoms:
        by_residue.setdefault(atom.residue_id, []).append(atom)
    resolved: list[str] = []
    missing: list[str] = []
    for key in wanted:
        chain, _, seq = key.rpartition(":")
        if chain and key in by_residue:
            resolved.append(key)
            continue
        # a chain-less id resolves against the receptor's own residues:
        # exactly one match is the residue, several matches are the
        # ambiguity the chain qualifier exists to break (never resolved
        # silently), zero matches are a miss
        matches = [rid for rid in by_residue if rid.rpartition(":")[2] == seq]
        if len(matches) == 1 and not chain:
            resolved.append(matches[0])
        elif len(matches) > 1 and not chain:
            raise DataValidationError(
                f"residue '{seq}' exists in chains "
                + ", ".join(m.split(":")[0] or "?" for m in matches)
                + f" -- qualify it (e.g. 'A:{seq}')"
            )
        else:
            missing.append(key)
    if missing:
        raise DataValidationError(
            "residue(s) not found in the receptor: "
            + ", ".join(sorted(set(missing)))
            + f" (the receptor declares {len(by_residue)} residues)"
        )
    selected = [atom for key in resolved for atom in by_residue[key]]
    coords = np.asarray([a.xyz for a in selected], dtype=float)
    center, size = box_from_coordinates(coords, padding)
    coverage = _atom_coverage(receptor_atoms, center, size)
    n_residues = len({a.residue_id for a in selected})
    return SiteCandidate(
        method="selected_residues",
        source=f"{n_residues} selected residue(s), {len(selected)} atoms",
        chain=_chain_label(a.chain for a in selected),
        center=center,
        size=size,
        margin=padding,
        confidence=_METHOD_CONFIDENCE["selected_residues"],
        atom_coverage=coverage,
        notes=(
            (
                f"Box = the selected residues' bounding box plus a symmetric "
                f"{padding:g} A margin."
            ),
            (
                "confidence 0.75 = the documented evidence rank of a curated "
                "residue selection (not a validated probability)."
            ),
        ),
    )


def _lattice(
    atoms: Sequence[StructureAtom], step: float, reach: float
) -> tuple[np.ndarray, tuple[int, int, int], np.ndarray, np.ndarray]:
    """The padded lattice bounds + the atom centre/radius arrays."""
    try:
        coords = np.asarray([a.xyz for a in atoms], dtype=float)
        radii = np.asarray(
            [ELEMENT_RADII.get(a.element, 1.7) for a in atoms], dtype=float
        )
    except (TypeError, ValueError) as exc:
        raise DataValidationError("pocket-scan atoms need numeric coordinates and elements") from exc
    if coords.ndim != 2 or coords.shape[0] == 0 or coords.shape[1] != 3:
        raise DataValidationError("pocket-scan receptor coordinates must be a non-empty (N, 3) array")
    if not np.isfinite(coords).all() or not np.isfinite(radii).all() or np.any(radii <= 0):
        raise DataValidationError("pocket-scan receptor coordinates/radii must be finite and positive")
    pad = reach + float(radii.max()) + step
    mins = coords.min(axis=0) - pad
    maxs = coords.max(axis=0) + pad
    shape = (
        math.floor((maxs[0] - mins[0]) / step) + 1,
        math.floor((maxs[1] - mins[1]) / step) + 1,
        math.floor((maxs[2] - mins[2]) / step) + 1,
    )
    n_cells = shape[0] * shape[1] * shape[2]
    if n_cells > MAX_LATTICE_CELLS:
        raise DataValidationError(
            f"the pocket scan lattice would need {n_cells:,} cells "
            f"(> {MAX_LATTICE_CELLS:,}) -- use a coarser scan_step or a "
            "smaller structure (the scan refuses rather than stall)"
        )
    return coords, shape, mins, radii


def scan_pockets(
    receptor_atoms: Sequence[StructureAtom],
    *,
    step: float = 1.0,
    padding: float = DEFAULT_PADDING,
    reach: float = 8.0,
    max_pockets: int = 5,
    min_points: int = 8,
) -> list[SiteCandidate]:
    """The documented LIGSITE-style pocket scan (the module docstring).

    Deterministic: pockets are ranked by buried-cell volume and ties
    break by pocket id, so the same receptor always answers the same
    candidates in the same order.

    Parameters
    ----------
    receptor_atoms:
        The parsed receptor records (a real structure -- an empty list
        is a typed refusal).
    step:
        Lattice spacing in A (0.25-2.0; coarser is faster and blinder).
    padding:
        The symmetric margin added around each pocket's buried cells.
    reach:
        The burial depth in A: a cavity cell must meet protein within
        this distance along all seven scan directions on both sides.
    max_pockets:
        The candidate cap (ranked, largest first).
    min_points:
        Buried-cell clusters below this size are discarded.
    """
    if not receptor_atoms:
        raise DataValidationError(
            "the pocket scan needs the receptor's atom records (an empty "
            "receptor has no pockets, and no centroid fallback exists)"
        )
    if (
        isinstance(step, bool)
        or not isinstance(step, (int, float, np.integer, np.floating))
        or not math.isfinite(float(step))
        or not 0.25 <= step <= 2.0
    ):
        raise DataValidationError(f"scan step must be finite and 0.25-2.0 A, got {step!r}")
    if (
        isinstance(reach, bool)
        or not isinstance(reach, (int, float, np.integer, np.floating))
        or not math.isfinite(float(reach))
        or reach <= 0
    ):
        raise DataValidationError(f"scan reach must be finite and positive, got {reach!r}")
    if (
        isinstance(padding, bool)
        or not isinstance(padding, (int, float, np.integer, np.floating))
        or not math.isfinite(float(padding))
        or padding < 0
    ):
        raise DataValidationError(f"scan padding must be finite and non-negative, got {padding!r}")
    for label, value in (("max_pockets", max_pockets), ("min_points", min_points)):
        if not isinstance(value, int) or isinstance(value, bool) or value < 1:
            raise DataValidationError(f"{label} must be a positive integer")
    coords, shape, mins, radii = _lattice(receptor_atoms, float(step), float(reach))

    # 1) the protein mask: per-atom sphere stamping (never a full
    #    points x atoms distance matrix -- that is the O(n*m) trap).
    #    Cell i sits at mins + i*step, so the stamping bounds are
    #    solved in INDEX space against the atom centres.
    protein = np.zeros(shape, dtype=bool)
    shape_arr = np.asarray(shape)
    for centre, radius in zip(coords, radii):
        lo = np.maximum(
            np.ceil((centre - radius - mins) / step).astype(int), 0
        )
        hi = np.minimum(
            np.floor((centre + radius - mins) / step).astype(int),
            shape_arr - 1,
        )
        if np.any(lo > hi):
            continue
        gx = mins[0] + (lo[0] + np.arange(hi[0] - lo[0] + 1)) * step
        gy = mins[1] + (lo[1] + np.arange(hi[1] - lo[1] + 1)) * step
        gz = mins[2] + (lo[2] + np.arange(hi[2] - lo[2] + 1)) * step
        dx = gx[:, None, None] - centre[0]
        dy = gy[None, :, None] - centre[1]
        dz = gz[None, None, :] - centre[2]
        protein[
            lo[0] : hi[0] + 1, lo[1] : hi[1] + 1, lo[2] : hi[2] + 1
        ] |= (dx * dx + dy * dy + dz * dz) <= (radius * radius)

    # 2) the burial test: a NON-PROTEIN cell with protein within
    #    `reach` on BOTH sides along all seven directions (vectorised
    #    array shifts) -- bulk-interior protein cells are excluded by
    #    the ~protein term (LIGSITE semantics: pockets are empty
    #    enclosed space, not the atoms around it)
    steps = math.floor(reach / step)
    buried = ~protein.copy()
    for direction in _SCAN_DIRECTIONS:
        hit_pos = np.zeros(shape, dtype=bool)
        hit_neg = np.zeros(shape, dtype=bool)
        negated = (-direction[0], -direction[1], -direction[2])
        for s in range(1, steps + 1):
            shifted = _shift(protein, direction, s)
            if shifted is not None:
                hit_pos |= shifted
            shifted = _shift(protein, negated, s)
            if shifted is not None:
                hit_neg |= shifted
        buried &= hit_pos & hit_neg
    del hit_pos, hit_neg

    # 3) cluster (6-connectivity) + rank
    labels, n_labels = ndimage.label(buried)
    candidates: list[SiteCandidate] = []
    if n_labels > 0:
        slices = ndimage.find_objects(labels)
        # plain Python ints (ndimage's int64 scalars are not
        # pydantic-serializable and must never reach the API answer)
        sizes = [
            int(v)
            for v in ndimage.sum(buried, labels, index=range(1, n_labels + 1))
        ]
        order = sorted(
            range(1, n_labels + 1), key=lambda i: (-sizes[i - 1], i)
        )
        rank = 0
        for label_index in order:
            if sizes[label_index - 1] < min_points:
                continue
            rank += 1
            if rank > max_pockets:
                break
            sl = slices[label_index - 1]
            lo_idx = np.asarray([sl[a].start for a in range(3)], dtype=float)
            hi_idx = np.asarray([sl[a].stop - 1 for a in range(3)], dtype=float)
            cell_lo = mins + lo_idx * step
            cell_hi = mins + hi_idx * step
            center = (cell_lo + cell_hi) / 2.0
            extent = cell_hi - cell_lo
            size = extent + 2.0 * padding
            center_t = (
                float(center[0]),
                float(center[1]),
                float(center[2]),
            )
            size_t = (float(size[0]), float(size[1]), float(size[2]))
            coverage = _atom_coverage(receptor_atoms, center_t, size_t)
            volume = float(sizes[label_index - 1]) * step**3
            confidence = min(
                0.9, 0.3 + 0.5 * min(1.0, volume / _POCKET_VOLUME_REFERENCE_A3)
            )
            lining = coverage.lining_residue_ids
            chains = {rid.split(":")[0] for rid in lining if rid}
            candidates.append(
                SiteCandidate(
                    method="pocket_scan",
                    source=(
                        f"LIGSITE-style burial scan (step {step:g} A, reach "
                        f"{reach:g} A, {len(receptor_atoms)} receptor atoms)"
                    ),
                    chain=_chain_label(chains),
                    center=center_t,
                    size=size_t,
                    margin=padding,
                    confidence=confidence,
                    atom_coverage=coverage,
                    pocket_id=f"pocket-{rank}",
                    buried_points=sizes[label_index - 1],
                    volume_a3=volume,
                    notes=(
                        (
                            "Detector: LIGSITE-style burial scan (Hendlich et "
                            "al., 1997) -- a lattice cell counts as cavity when "
                            f"protein lies within {reach:g} A on both sides "
                            "along all 7 scan directions; pockets are 6-connected "
                            "buried-cell clusters ranked by volume."
                        ),
                        (
                            f"confidence = 0.3 + 0.5 * min(1, {volume:.0f}/500) "
                            "= a documented pocket-size heuristic, not a "
                            "validated probability; the scan sees enclosed "
                            "cavities only -- chemistry and shallow grooves are "
                            "invisible to it."
                        ),
                        CENTROID_REFUSAL_NOTE,
                    ),
                )
            )
    return candidates


def _shift(
    mask: np.ndarray, direction: tuple[int, int, int], cells: int
) -> np.ndarray | None:
    """``mask`` shifted by ``cells`` along ``direction`` (None at edges).

    The result at index i answers whether ``mask[i + cells*direction]``
    is set -- the caller ORs shifts to ask "is there protein within
    ``cells`` steps this way?".  Cells whose ray exits the lattice
    read False (conservative: outside-the-box is not protein).
    """
    dx, dy, dz = (d * cells for d in direction)
    nx, ny, nz = mask.shape
    x0, x1 = (0, nx - abs(dx)) if dx >= 0 else (-dx, nx)
    y0, y1 = (0, ny - abs(dy)) if dy >= 0 else (-dy, ny)
    z0, z1 = (0, nz - abs(dz)) if dz >= 0 else (-dz, nz)
    if x0 >= x1 or y0 >= y1 or z0 >= z1:
        return None
    out = np.zeros_like(mask)
    out[x0:x1, y0:y1, z0:z1] = mask[
        x0 + dx : x1 + dx, y0 + dy : y1 + dy, z0 + dz : z1 + dz
    ]
    return out

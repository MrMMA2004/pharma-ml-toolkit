"""The molgraph core -- element data, the graph classes, the SMILES
parser, the ring perception (the r472 split).

The core half of :mod:`pharmaml.chem.molgraph` -- ``ElementInfo`` with the
``ELEMENTS`` table, ``MolAtom``/``MolBond``/``Molecule``, the bracket-atom
SMILES parser with aromaticity finalisation and kekulisation, the valence
model and the ring perception -- moved VERBATIM when ``molgraph`` split
along its own ``# Descriptors`` banner (the r469 tuner / r470 xai / r471
explain precedent); the hub re-exports both halves so every caller and the
module ``__all__`` keep resolving identically.  This module never imports
the descriptors family -- the dependency is one-directional, no cycle.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field

from pharmaml.exceptions import DataValidationError

# --------------------------------------------------------------------- #
# Element data                                                           #
# --------------------------------------------------------------------- #


@dataclass(frozen=True)
class ElementInfo:
    """Static element data: number, weight, allowed valences, radii."""

    symbol: str
    atomic_num: int
    weight: float
    valences: tuple[int, ...]
    covalent_radius: float
    vdw_radius: float


#: The elements drug-like chemistry needs: average atomic weight (IUPAC
#: 2021), the allowed valences of RDKit's ``AtomTypes`` model (``P``/
#: ``S`` keep their multiple valences; metals keep ``()`` — no implicit
#: hydrogens, no valence ceiling), the single-bond covalent radius
#: (Cordero 2008, Å) and the vdW radius (Bondi/Alvarez, Å) used by the
#: depiction and surface layers.
ELEMENTS: dict[str, ElementInfo] = {
    info.symbol: info
    for info in (
        ElementInfo("H", 1, 1.008, (1,), 0.31, 1.20),
        ElementInfo("Li", 3, 6.94, (), 1.28, 1.82),
        ElementInfo("B", 5, 10.81, (3,), 0.84, 1.92),
        ElementInfo("C", 6, 12.011, (4,), 0.76, 1.70),
        ElementInfo("N", 7, 14.007, (3,), 0.71, 1.55),
        ElementInfo("O", 8, 15.999, (2,), 0.66, 1.52),
        ElementInfo("F", 9, 18.998, (1,), 0.57, 1.47),
        ElementInfo("Na", 11, 22.990, (), 1.66, 2.27),
        ElementInfo("Mg", 12, 24.305, (), 1.41, 1.73),
        ElementInfo("Al", 13, 26.982, (), 1.21, 1.84),
        ElementInfo("Si", 14, 28.085, (4,), 1.11, 2.10),
        ElementInfo("P", 15, 30.974, (3, 5), 1.07, 1.80),
        ElementInfo("S", 16, 32.06, (2, 4, 6), 1.05, 1.80),
        ElementInfo("Cl", 17, 35.45, (1,), 1.02, 1.75),
        ElementInfo("K", 19, 39.098, (), 2.03, 2.75),
        ElementInfo("Ca", 20, 40.078, (), 1.76, 2.31),
        ElementInfo("Mn", 25, 54.938, (), 1.39, 2.04),
        ElementInfo("Fe", 26, 55.845, (), 1.32, 2.04),
        ElementInfo("Co", 27, 58.933, (), 1.26, 2.00),
        ElementInfo("Ni", 28, 58.693, (), 1.24, 1.98),
        ElementInfo("Cu", 29, 63.546, (), 1.32, 1.96),
        ElementInfo("Zn", 30, 65.38, (), 1.22, 2.10),
        ElementInfo("As", 33, 74.916, (3, 5), 1.19, 1.85),
        ElementInfo("Se", 34, 78.971, (2, 4, 6), 1.20, 1.90),
        ElementInfo("Br", 35, 79.904, (1,), 1.20, 1.85),
        ElementInfo("Ag", 47, 107.868, (), 1.45, 2.20),
        ElementInfo("Cd", 48, 112.414, (), 1.44, 2.18),
        ElementInfo("Sn", 50, 118.710, (4,), 1.39, 2.17),
        ElementInfo("I", 53, 126.904, (1,), 1.39, 1.98),
        ElementInfo("Pt", 78, 195.084, (), 1.36, 2.13),
        ElementInfo("Au", 79, 196.967, (), 1.36, 2.14),
        ElementInfo("Hg", 80, 200.592, (), 1.32, 2.23),
        ElementInfo("Pb", 82, 207.2, (), 1.46, 2.02),
    )
}

#: The Daylight organic-subset symbols writable without brackets.
_ORGANIC_SUBSET = frozenset({"B", "C", "N", "O", "P", "S", "F", "I"})
#: Aromatic lowercase single-letter atoms (``se``/``as`` stay bracketed).
_AROMATIC_SINGLE = frozenset({"c", "n", "o", "s", "p"})


# --------------------------------------------------------------------- #
# The graph                                                              #
# --------------------------------------------------------------------- #


@dataclass
class MolAtom:
    """One atom of the molecular graph.

    ``bracket_h`` keeps the bracket-written H count (``None`` means
    "derive implicitly"); ``position`` is the character offset in the
    source SMILES so validation errors can point at the token.
    """

    index: int
    symbol: str
    atomic_num: int
    is_aromatic: bool = False
    charge: int = 0
    isotope: int = 0
    bracket_h: int | None = None
    position: int = 0


@dataclass
class MolBond:
    """One bond: endpoints (atom indices), order 1/2/3, aromatic flag.

    ``stereo`` retains ``/``/``\\`` markers from the source for the
    non-canonical round trip; they are not interpreted (stated in the
    module docstring).
    """

    begin: int
    end: int
    order: int = 1
    is_aromatic: bool = False
    stereo: str = ""


@dataclass
class Molecule:
    """A molecular graph plus parse bookkeeping."""

    source: str
    atoms: list[MolAtom] = field(default_factory=list)
    bonds: list[MolBond] = field(default_factory=list)
    title: str = ""
    stereo_notes: list[str] = field(default_factory=list)

    # -- cheap derived views ------------------------------------------ #

    def adjacency(self) -> list[list[int]]:
        """Neighbour index lists per atom (heavy-atom graph)."""
        adj: list[list[int]] = [[] for _ in self.atoms]
        for bond in self.bonds:
            adj[bond.begin].append(bond.end)
            adj[bond.end].append(bond.begin)
        return adj

    def degree(self, index: int) -> int:
        """Heavy-atom degree of atom ``index``."""
        return sum(
            1 for bond in self.bonds if bond.begin == index or bond.end == index
        )

    def atom_bonds(self, index: int) -> list[MolBond]:
        """The bonds incident to atom ``index``."""
        return [
            bond for bond in self.bonds if bond.begin == index or bond.end == index
        ]

    def other_end(self, bond: MolBond, index: int) -> int:
        """The index at the other end of ``bond`` from ``index``."""
        return bond.end if bond.begin == index else bond.begin

    def __len__(self) -> int:
        return len(self.atoms)


def _valence_for(atom: MolAtom) -> int | None:
    """Allowed valence after the charge adjustment, or ``None``.

    ``None`` marks metals (and unknown valence lists): no implicit
    hydrogens and no valence ceiling — RDKit's behaviour for atoms
    whose default valence is unset.  For N/P/O/S/B the charge shifts
    the valence per unit (``[NH4+]`` 4, ``[O-]`` 1, ``[n+]`` 4);
    carbon loses one per unit of either sign (``[C-]`` and ``[C+]``
    are both trivalent).
    """
    info = ELEMENTS.get(atom.symbol)
    if info is None or not info.valences:
        return None
    allowed = max(info.valences)
    if atom.charge:
        if atom.symbol == "C":
            allowed -= abs(atom.charge)
        elif atom.symbol in {"N", "P", "O", "S", "B"}:
            allowed += atom.charge
    return max(allowed, 0)


def _bond_valence(bond: MolBond) -> float:
    """Valence units consumed by a bond (aromatic bonds count 1.5)."""
    return 1.5 if bond.is_aromatic else float(bond.order)


# --------------------------------------------------------------------- #
# SMILES parsing                                                         #
# --------------------------------------------------------------------- #


def _parse_bracket_atom(text: str, start: int) -> tuple[MolAtom, list[str], int]:
    """Parse ``[isotope symbol H-count charge]`` into an atom scaffold.

    Returns ``(atom, notes, next_offset)`` with ``atom.index`` left at
    0 for the caller to fill.  Stereo markers and atom classes are
    accepted and reported through ``notes`` so the caller records them
    honestly instead of failing mid-string.
    """
    notes: list[str] = []
    i = start + 1  # past '['
    n = len(text)
    isotope = 0
    digits = ""
    while i < n and text[i].isdigit():
        digits += text[i]
        i += 1
    if digits:
        isotope = int(digits)
    symbol = ""
    aromatic = False
    two = text[i : i + 2]
    if two in ("Cl", "Br"):
        symbol, i = two, i + 2
    elif two in ("se", "as"):
        symbol, aromatic, i = two.capitalize(), True, i + 2
    elif two.capitalize() in ELEMENTS:
        symbol, i = two.capitalize(), i + 2
    elif i < n and text[i] in _AROMATIC_SINGLE:
        symbol, aromatic, i = text[i].upper(), True, i + 1
    elif i < n and text[i].upper() in ELEMENTS:
        symbol, i = text[i].upper(), i + 1
    else:
        raise DataValidationError(
            f"unknown element in bracket atom at position {start}: "
            f"{text[start:i + 2]!r}"
        )
    h_count: int | None = None
    charge = 0
    while i < n and text[i] != "]":
        char = text[i]
        if char == "@":
            while i < n and text[i] not in ("]", "H", "+", "-"):
                i += 1
            notes.append("stereo")
            continue
        if char == "H":
            i += 1
            h_digits = ""
            while i < n and text[i].isdigit():
                h_digits += text[i]
                i += 1
            h_count = int(h_digits) if h_digits else 1
            continue
        if char in "+-":
            sign = 1 if char == "+" else -1
            i += 1
            if i < n and text[i] == char:  # '++' / '--'
                charge += sign * 2
                i += 1
            else:
                mag = ""
                while i < n and text[i].isdigit():
                    mag += text[i]
                    i += 1
                charge += sign * (int(mag) if mag else 1)
            continue
        if char == ":":  # atom class -- accepted, ignored
            while i < n and text[i] != "]":
                i += 1
            notes.append("atom class")
            continue
        raise DataValidationError(
            f"unexpected character {char!r} inside bracket atom at position {i}"
        )
    if i >= n:
        raise DataValidationError(
            f"unterminated bracket atom starting at position {start}"
        )
    info = ELEMENTS.get(symbol)
    if info is None:
        raise DataValidationError(
            f"element {symbol!r} (position {start}) is not in the supported table"
        )
    atom = MolAtom(
        index=0,
        symbol=symbol,
        atomic_num=info.atomic_num,
        is_aromatic=aromatic,
        charge=charge,
        isotope=isotope,
        bracket_h=0 if h_count is None else h_count,
        position=start,
    )
    return atom, notes, i + 1


def _ring_key(text: str, i: int) -> tuple[int, int]:
    """Read a ring-closure label at ``i`` -> ``(label, next_offset)``."""
    if text[i] == "%":
        if i + 3 > len(text) or not text[i + 1 : i + 3].isdigit():
            raise DataValidationError(f"malformed %nn ring label at position {i}")
        return int(text[i + 1 : i + 3]), i + 3
    return int(text[i]), i + 1


def parse_smiles(smiles: str, *, strict: bool = True) -> Molecule:
    """Parse a SMILES string into a :class:`Molecule` graph.

    Supports the Daylight subset: organic-subset atoms and aromatic
    lowercase atoms, ``Cl``/``Br``, branches, ring-closure digits
    (``%nn`` included), bond symbols ``- = # :`` and stereo slashes,
    dot-disconnected components, bracket atoms with isotope, H count
    and charge.  Stereo markers (``@``, ``@@``, ``/``, ``\\``) and atom
    classes are *accepted and noted* on ``Molecule.stereo_notes`` —
    never interpreted (the honest limitation of this core; RDKit
    remains the stereochemistry engine).

    After parsing, aromatic spelling is kekulized and aromaticity is
    re-perceived with RDKit's default model
    (:func:`_finalize_aromaticity`) so descriptors agree with RDKit on
    both spellings — the pyrrole hydrogen of an unbracketed ``n`` is
    decided by the Kekulé assignment, exactly as RDKit's sanitization
    does it.  ``strict=True`` (default) then validates: every
    ring label closed, every aromatic atom inside a ring, and every
    atom within its allowed valence — raising
    :class:`~pharmaml.exceptions.DataValidationError` with the
    offending position, the way RDKit's parser messages do.

    Raises
    ------
    DataValidationError
        On any syntax or (with ``strict``) valence problem.
    """
    if not isinstance(smiles, str):
        raise DataValidationError(
            f"smiles must be a string, got {type(smiles).__name__}"
        )
    text = smiles.strip()
    if not text:
        raise DataValidationError("smiles is empty")

    mol = Molecule(source=text)
    prev: int | None = None
    pending: tuple[int, bool, str] | None = None  # order, aromatic, stereo
    branches: list[int | None] = []
    open_rings: dict[int, tuple[int, tuple[int, bool, str] | None]] = {}

    def add_atom(atom: MolAtom) -> int:
        atom.index = len(mol.atoms)
        mol.atoms.append(atom)
        return atom.index

    def connect(a: int, b: int, spec: tuple[int, bool, str] | None) -> None:
        if spec is None:
            both_aromatic = mol.atoms[a].is_aromatic and mol.atoms[b].is_aromatic
            order, aromatic, stereo = 1, both_aromatic, ""
        else:
            order, aromatic, stereo = spec
        mol.bonds.append(
            MolBond(begin=a, end=b, order=order, is_aromatic=aromatic, stereo=stereo)
        )

    i, n = 0, len(text)
    while i < n:
        char = text[i]
        if char == "(":
            branches.append(prev)
            i += 1
            continue
        if char == ")":
            if not branches:
                raise DataValidationError(f"unbalanced ')' at position {i}")
            prev = branches.pop()
            i += 1
            continue
        if char == ".":
            prev = None
            pending = None
            i += 1
            continue
        if char in "-=#:/\\":
            if pending is not None:
                raise DataValidationError(
                    f"doubled bond symbol {char!r} at position {i}"
                )
            pending = (
                {"-": 1, "=": 2, "#": 3}.get(char, 1),
                char == ":",
                char if char in "/\\" else "",
            )
            if char in "/\\":
                mol.stereo_notes.append(f"bond stereo at position {i}")
            i += 1
            continue
        if char.isdigit() or char == "%":
            if prev is None:
                raise DataValidationError(
                    f"ring label without a preceding atom at position {i}"
                )
            label, i = _ring_key(text, i)
            if label in open_rings:
                partner, spec = open_rings.pop(label)
                connect(partner, prev, spec or pending)
            else:
                open_rings[label] = (prev, pending)
            pending = None
            continue
        if char == "[":
            atom, notes, i = _parse_bracket_atom(text, i)
            if notes:
                mol.stereo_notes.extend(
                    f"{note} (position {atom.position})" for note in notes
                )
            idx = add_atom(atom)
            if prev is not None:
                connect(prev, idx, pending)
            prev = idx
            pending = None
            continue
        symbol: str | None = None
        aromatic = False
        two = text[i : i + 2]
        if two in ("Cl", "Br"):
            symbol, i = two, i + 2
        elif char in _ORGANIC_SUBSET:
            symbol, i = char, i + 1
        elif char in _AROMATIC_SINGLE:
            symbol, aromatic, i = char.upper(), True, i + 1
        else:
            raise DataValidationError(
                f"unexpected character {char!r} at position {i}"
            )
        info = ELEMENTS[symbol]
        idx = add_atom(
            MolAtom(
                index=len(mol.atoms),
                symbol=symbol,
                atomic_num=info.atomic_num,
                is_aromatic=aromatic,
                position=i - (2 if symbol in ("Cl", "Br") else 1),
            )
        )
        if prev is not None:
            connect(prev, idx, pending)
        prev = idx
        pending = None

    if branches:
        raise DataValidationError("unclosed branch '(' in the SMILES")
    if open_rings:
        label, (atom_idx, _spec) = min(open_rings.items())
        raise DataValidationError(
            f"unclosed ring bond {label} (opened at position "
            f"{mol.atoms[atom_idx].position})"
        )
    _finalize_aromaticity(mol, strict=strict)
    if strict:
        _validate_graph(mol)
    return mol


def _validate_graph(mol: Molecule) -> None:
    """Post-parse checks: aromaticity-in-ring and valence ceilings.

    The ceiling counts aromatic bonds as one valence unit each —
    RDKit's explicit-valence convention for aromatic bonds (which is
    why ``Cn1cccc1`` parses: the N-methyl pyrrole nitrogen sits at
    three units, not four).
    """
    rings = find_rings(mol)
    ring_atoms: set[int] = set()
    for ring in rings:
        ring_atoms.update(ring)
    for atom in mol.atoms:
        if atom.is_aromatic and atom.index not in ring_atoms:
            raise DataValidationError(
                f"atom {atom.index} ({atom.symbol.lower()}, position "
                f"{atom.position}) is marked aromatic but not in a ring"
            )
        allowed = _valence_for(atom)
        if allowed is None:
            continue
        used = 0.0
        for bond in mol.atom_bonds(atom.index):
            used += 1.0 if bond.is_aromatic else float(bond.order)
        if atom.bracket_h is not None:
            used += atom.bracket_h
        if used > allowed + 1e-9:
            raise DataValidationError(
                f"atom {atom.index} ({atom.symbol}, position "
                f"{atom.position}) exceeds its allowed valence "
                f"{allowed}: bond order sum {round(used, 1):g}"
            )


# --------------------------------------------------------------------- #
# Aromaticity: kekulize the author's flags, then RDKit's default model   #
# --------------------------------------------------------------------- #


def _finalize_aromaticity(mol: Molecule, *, strict: bool) -> None:
    """Kekulize aromatic input, then perceive aromaticity from scratch.

    This is RDKit's sanitization pipeline in miniature: aromatic
    spelling is first *kekulized* (a backtracking assignment of single/
    double over the aromatic bonds under the valence constraints —
    every aromatic carbon needs exactly one pi, aromatic N at most one
    and a degree-3 N none, O/S none), then all aromatic flags are
    cleared and the default aromaticity model (:func:`_perceive_legacy`)
    re-perceives them — so kekulé and aromatic spellings of the same
    molecule land on identical flags, TPSA and hydrogens.

    Raises
    ------
    DataValidationError
        When the aromatic bonds admit no valid Kekulé assignment (the
        "Can't kekulize" failure), only under ``strict``.
    """
    if any(bond.is_aromatic for bond in mol.bonds):
        _kekulize(mol, strict=strict)
    for atom in mol.atoms:
        atom.is_aromatic = False
    for bond in mol.bonds:
        bond.is_aromatic = False
    _perceive_legacy(mol)


def _kekulize(mol: Molecule, *, strict: bool) -> None:
    """Assign alternating single/double bonds over the aromatic set.

    Constraints per atom (its exocyclic doubles counted in): aromatic
    carbon ends with exactly one pi; aromatic N at most one — a
    degree-3 or H-carrying N exactly zero (its valence is spent); O/S
    zero.  The backtracking walks the aromatic bonds in list order and
    prefers ``double`` first, which makes the choice deterministic
    (benzene gets its alternating form; an unbracketed pyrrole nitrogen
    is the one left without a double, so it carries the N-H — RDKit's
    behaviour — while caffeine's bare imidazole N takes the double).
    """
    aromatic_bonds = [b for b in mol.bonds if b.is_aromatic]
    aromatic_atoms = sorted(
        {b.begin for b in aromatic_bonds} | {b.end for b in aromatic_bonds}
    )

    def pi_bounds(atom_index: int) -> tuple[int, int] | None:
        """(lo, hi) ring-pi bounds for one atom (None = unconstrained)."""
        atom = mol.atoms[atom_index]
        exo = sum(
            1
            for b in mol.atom_bonds(atom_index)
            if not b.is_aromatic and b.order == 2
        )
        if atom.symbol == "C":
            return (1 - exo, 1 - exo)
        if atom.symbol in ("O", "S", "Se", "As"):
            return (-exo, -exo)
        if atom.symbol == "N":
            if atom.bracket_h is not None or mol.degree(atom_index) >= 3:
                # valence fully spent: degree + pi + exo + H == 3 + charge
                target = 3 + atom.charge - mol.degree(atom_index) - exo
                target -= atom.bracket_h or 0
                return (target, target)
            return (0, 1 - exo)  # the flexible pyridine/pyrrole nitrogen
        return None

    bounds: dict[int, tuple[int, int] | None] = {
        a: pi_bounds(a) for a in aromatic_atoms
    }
    taken: dict[int, int] = {a: 0 for a in aromatic_atoms}

    def feasible() -> bool:
        for a in aromatic_atoms:
            window = bounds[a]
            if window is None:
                continue
            lo, hi = window
            if not lo <= taken[a] <= hi:
                return False
        return True

    chosen: dict[int, bool] = {}  # bond list index -> is double

    def solve(bond_idx: int) -> bool:
        if bond_idx == len(aromatic_bonds):
            return feasible()
        bond = aromatic_bonds[bond_idx]
        for is_double in (True, False):
            delta = 1 if is_double else 0
            ok = True
            for side in (bond.begin, bond.end):
                window = bounds[side]
                if window is not None and taken[side] + delta > window[1]:
                    ok = False
                    break
            if not ok:
                continue
            for side in (bond.begin, bond.end):
                if bounds[side] is not None:
                    taken[side] += delta
            chosen[bond_idx] = is_double
            if solve(bond_idx + 1):
                return True
            for side in (bond.begin, bond.end):
                if bounds[side] is not None:
                    taken[side] -= delta
            del chosen[bond_idx]
        return False

    if not solve(0):
        if strict:
            raise DataValidationError(
                "cannot kekulize the aromatic bonds of "
                f"{mol.source[:60]!r} -- no valid single/double assignment"
            )
        return  # lenient re-parse: leave the aromatic flags as written
    for idx, bond in enumerate(aromatic_bonds):
        bond.order = 2 if chosen[idx] else 1
        bond.is_aromatic = False


def _perceive_legacy(mol: Molecule) -> None:
    """RDKit's default aromaticity model, transcribed.

    From ``Code/GraphMol/Aromaticity.cpp`` (the default model):
    walk each SSSR ring in cycle order — a double bond to the next ring
    atom adds 2 pi electrons; a ring carbon (or 4-valent nitrogen) with
    an *exocyclic* double to an already-aromatic neighbour adds 1, and
    an exocyclic double to a non-aromatic atom blocks the lone-pair
    bonus; a ring containing N/O/S with no such blocker and an odd size
    adds the 2 lone-pair electrons.  The ring is aromatic when
    ``pi > 2 and (pi - 2) % 4 == 0`` (the 4n+2 rule) and every C/N is
    sp2 (approximated by: incident double, aromatic flag, or a
    double-bearing C/N/O/S neighbour).  Rings are re-evaluated to a
    fixpoint so fused systems cascade (the middle ring of phenothiazine
    only reaches 6 pi once its neighbour is aromatic).  Verified against
    RDKit's ``first_200.tpsa.csv`` NCI set.
    """
    rings = find_rings(mol)
    if not rings:
        return
    aromatic: set[int] = set()

    def sp2_capable(atom_index: int) -> bool:
        if any(
            b.order >= 2 or b.is_aromatic for b in mol.atom_bonds(atom_index)
        ):
            return True
        for bond in mol.atom_bonds(atom_index):
            neighbour = mol.other_end(bond, atom_index)
            if mol.atoms[neighbour].symbol not in ("C", "N", "O", "S"):
                continue
            if any(
                nb.order >= 2 or nb.is_aromatic
                for nb in mol.atom_bonds(neighbour)
            ):
                return True
        return False

    def ring_valence4(atom_index: int) -> int:
        total = sum(
            (1.0 if b.is_aromatic else float(b.order))
            for b in mol.atom_bonds(atom_index)
        )
        return round(total + implicit_h(mol, atom_index))

    for _ in range(len(rings) + 1):
        changed = False
        for ring in rings:
            if all(a in aromatic for a in ring):
                continue
            ordered = _cycle_order(ring, mol)
            ring_set = set(ring)
            pi = 0
            has_nos = any(
                mol.atoms[a].symbol in ("N", "O", "S") for a in ring
            )
            exo_block = False
            for position, atom_index in enumerate(ordered):
                nxt = ordered[(position + 1) % len(ordered)]
                bond = next(
                    b
                    for b in mol.bonds
                    if {b.begin, b.end} == {atom_index, nxt}
                )
                if bond.order == 2:
                    pi += 2
                    continue
                atom = mol.atoms[atom_index]
                if not (
                    atom.symbol == "C"
                    or (atom.symbol == "N" and ring_valence4(atom_index) == 4)
                ):
                    continue
                for side_bond in mol.atom_bonds(atom_index):
                    neighbour = mol.other_end(side_bond, atom_index)
                    if neighbour in ring_set or side_bond.order == 1:
                        continue
                    if side_bond.order == 2:
                        if neighbour in aromatic:
                            pi += 1
                        else:
                            exo_block = True
            if has_nos and not exo_block and len(ring) % 2 == 1:
                pi += 2
            if pi > 2 and (pi - 2) % 4 == 0 and all(
                mol.atoms[a].symbol not in ("C", "N") or sp2_capable(a)
                for a in ring
            ):
                if not aromatic.issuperset(ring):
                    changed = True
                aromatic.update(ring)
        if not changed:
            break
    # apply: atoms aromatic; ring-cycle bonds of aromatic rings aromatic
    for ring in rings:
        if not aromatic.issuperset(ring):
            continue
        for atom_index in ring:
            mol.atoms[atom_index].is_aromatic = True
        ordered = _cycle_order(ring, mol)
        for a, b in zip(ordered, ordered[1:] + ordered[:1]):
            bond = next(
                bd for bd in mol.bonds if {bd.begin, bd.end} == {a, b}
            )
            bond.is_aromatic = True


def implicit_h(mol: Molecule, atom_index: int) -> int:
    """Hydrogen count for a single atom (shared by perception + public API)."""
    atom = mol.atoms[atom_index]
    if atom.bracket_h is not None:
        return atom.bracket_h
    if atom.is_aromatic:
        if atom.symbol == "C":
            return 1 if mol.degree(atom_index) <= 2 else 0
        if atom.symbol == "N":
            # degree-2 aromatic N without any double bond = the pyrrole
            # donor (its Kekulé form left it bare); a pyridine-type N
            # kept a double and stays H-less
            has_double = any(
                b.order == 2 for b in mol.atom_bonds(atom_index)
            )
            return 1 if mol.degree(atom_index) == 2 and not has_double else 0
        return 0
    allowed = _valence_for(atom)
    if allowed is None:
        return 0
    used = sum(_bond_valence(b) for b in mol.atom_bonds(atom_index))
    return max(0, int(allowed - used))


def implicit_hydrogens(mol: Molecule) -> list[int]:
    """Per-atom hydrogen counts from the valence model.

    Bracket atoms use their written H count.  Aromatic atoms follow
    the aromatic table: aromatic carbon keeps one H at ring-degree 2
    (benzene's CH) and none when substituted or fused; aromatic
    nitrogen keeps one H only as a degree-2 pyrrole-type donor (the
    Kekulé assignment left it without a double) and none as
    pyridine-type; aromatic O/S never carry implicit H
    (furan/thiophene).  Aliphatic atoms get
    ``max(0, allowed_valence - bond_order_sum)``; metals take none.
    """
    return [implicit_h(mol, i) for i in range(len(mol.atoms))]


def total_hydrogens(mol: Molecule) -> list[int]:
    """Alias kept for reader symmetry with RDKit's ``GetTotalNumHs``."""
    return implicit_hydrogens(mol)


# --------------------------------------------------------------------- #
# Ring perception -- minimum cycle basis (SSSR)                          #
# --------------------------------------------------------------------- #


def _shortest_path_without_edge(
    adj: list[list[int]], skip: tuple[int, int], start: int, goal: int
) -> list[int] | None:
    """BFS shortest ``start..goal`` path avoiding one edge."""
    if start == goal:
        return [start]
    parent: dict[int, int] = {start: start}
    queue: deque[int] = deque([start])
    while queue:
        node = queue.popleft()
        for nbr in adj[node]:
            if (node, nbr) == skip or (nbr, node) == skip:
                continue
            if nbr in parent:
                continue
            parent[nbr] = node
            if nbr == goal:
                path = [nbr]
                while path[-1] != start:
                    path.append(parent[path[-1]])
                path.reverse()
                return path
            queue.append(nbr)
    return None


def find_rings(mol: Molecule) -> list[frozenset[int]]:
    """The smallest set of smallest rings, as atom-index sets.

    Every bond's shortest cycle is collected, deduplicated, then
    reduced over GF(2) (edge-incidence Gaussian elimination with
    explicit pivots, smallest cycles first) to an independent basis —
    the graph-theoretic SSSR.  The basis size equals the cyclomatic
    number, matching RDKit's ``NumRings``; which *particular* ring set
    survives a tie can differ from RDKit's choice for symmetric fused
    systems (stated honestly).
    """
    adj = mol.adjacency()
    if not mol.atoms:
        return []
    edge_index: dict[frozenset[int], int] = {
        frozenset((b.begin, b.end)): idx for idx, b in enumerate(mol.bonds)
    }
    candidates: list[frozenset[int]] = []
    seen: set[frozenset[int]] = set()
    for bond in mol.bonds:
        skip = (bond.begin, bond.end)
        path = _shortest_path_without_edge(adj, skip, bond.begin, bond.end)
        if path and len(path) >= 3:
            cycle = frozenset(path)
            if cycle not in seen:
                seen.add(cycle)
                candidates.append(cycle)
    if not candidates:
        return []
    candidates.sort(key=lambda c: (len(c), sorted(c)))
    basis: list[tuple[int, int]] = []  # (pivot_bit, reduced_mask)
    basis_rings: list[frozenset[int]] = []
    for cycle in candidates:
        mask = 0
        ordered = sorted(cycle)
        for a, b in zip(ordered, ordered[1:] + ordered[:1]):
            key = frozenset((a, b))
            if key in edge_index:
                mask |= 1 << edge_index[key]
        for pivot, reduced in basis:
            if (mask >> pivot) & 1:
                mask ^= reduced
        if mask:
            pivot = mask.bit_length() - 1
            basis.append((pivot, mask))
            basis_rings.append(cycle)
    return basis_rings


def _ring_bond_set(mol: Molecule, rings: list[frozenset[int]]) -> set[frozenset[int]]:
    """Bonds along each SSSR ring's cycle (consecutive in cycle order)."""
    result: set[frozenset[int]] = set()
    for ring in rings:
        ordered = _cycle_order(ring, mol)
        for a, b in zip(ordered, ordered[1:] + ordered[:1]):
            result.add(frozenset((a, b)))
    return result


def _cycle_order(ring: frozenset[int], mol: Molecule) -> list[int]:
    """Cycle traversal order of a ring's atoms (deterministic walk)."""
    members = sorted(ring)
    adj = {a: [b for b in mol.adjacency()[a] if b in ring] for a in members}
    start = members[0]
    path = [start]
    prev: int | None = None
    current = start
    while True:
        candidates = [n for n in adj[current] if n != prev]
        nxt = candidates[0] if candidates else prev
        if nxt is None or nxt == start:
            return path
        path.append(nxt)
        prev, current = current, nxt
        if len(path) > len(members):
            return path[: len(members)]

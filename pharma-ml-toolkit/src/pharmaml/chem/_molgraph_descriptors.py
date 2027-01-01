"""The molgraph descriptors -- formulae, fingerprints, canonical SMILES,
2D coordinates, the mol block (the r472 split).

The descriptors half of :mod:`pharmaml.chem.molgraph` -- the Hill-order
formula, the average molecular weight, the CSP3 fraction, the rotatable
bonds, the Lipinski profile, the TPSA table, the Morgan fingerprints with
their environments, the substructure queries, the canonical SMILES
canonicalisation, the 2D coordinate generator, the mol block / SDF text
and the ``molecule_profile`` aggregate -- moved VERBATIM when ``molgraph``
split along its own ``# Descriptors`` banner (the r469 tuner / r470 xai /
r471 explain precedent); the hub re-exports both halves so every caller
and the module ``__all__`` keep resolving identically.  The core names
(``Molecule``/``ELEMENTS``/``implicit_hydrogens``/...) import from
:mod:`pharmaml.chem._molgraph_core` -- the single family-to-core
dependency, one-directional (the core never imports this module), no
cycle.
"""
from __future__ import annotations

import hashlib
import math
from collections import deque
from collections.abc import Iterable

import numpy as np

from pharmaml.chem._molgraph_core import (
    _ORGANIC_SUBSET,
    ELEMENTS,
    MolAtom,
    MolBond,
    Molecule,
    _cycle_order,
    _ring_bond_set,
    find_rings,
    implicit_hydrogens,
    parse_smiles,
)
from pharmaml.exceptions import DataValidationError

# --------------------------------------------------------------------- #
# Descriptors                                                            #
# --------------------------------------------------------------------- #


def molecular_formula(mol: Molecule) -> str:
    """Hill-order molecular formula (C, H, then alphabetical)."""
    counts: dict[str, int] = {}
    for atom in mol.atoms:
        counts[atom.symbol] = counts.get(atom.symbol, 0) + 1
    hydrogen = sum(implicit_hydrogens(mol))
    if hydrogen:
        counts["H"] = counts.get("H", 0) + hydrogen
    parts: list[str] = []
    if "C" in counts:
        parts.append(_formula_pair("C", counts.pop("C")))
        if "H" in counts:
            parts.append(_formula_pair("H", counts.pop("H")))
    for symbol in sorted(counts):
        parts.append(_formula_pair(symbol, counts[symbol]))
    return "".join(parts) or "H0"


def _formula_pair(symbol: str, count: int) -> str:
    return symbol if count == 1 else f"{symbol}{count}"


def average_molecular_weight(mol: Molecule) -> float:
    """Average molecular weight (daltons) from the IUPAC tables.

    Isotopes written in brackets use their mass number as the weight
    (``[13C]`` -> 13.0) — a documented approximation.
    """
    weight = 0.0
    for atom, hydrogens in zip(mol.atoms, implicit_hydrogens(mol)):
        if atom.isotope:
            weight += float(atom.isotope)
        else:
            weight += ELEMENTS[atom.symbol].weight
        weight += hydrogens * ELEMENTS["H"].weight
    return weight


def fraction_csp3(mol: Molecule) -> float:
    """The fraction of carbon atoms that are sp3 (all-single, non-aromatic)."""
    carbons = [a for a in mol.atoms if a.symbol == "C"]
    if not carbons:
        return 0.0
    sp3 = 0
    for atom in carbons:
        if all(
            b.order == 1 and not b.is_aromatic for b in mol.atom_bonds(atom.index)
        ):
            sp3 += 1
    return sp3 / len(carbons)


def rotatable_bonds(mol: Molecule, *, strict: bool = False) -> list[MolBond]:
    """Lipinski rotatable bonds — RDKit's default (non-strict) definition.

    Non-strict (the RDKit default): single, non-ring bonds whose two
    endpoints both have heavy degree >= 2 — transcribed from
    ``[!$(*#*)&!D1]-,:;!@[!$(*#*)&!D1]``.  ``strict=True`` adds the
    strict definition's exclusions (amides, CF3/CCl3/CBr3 centres,
    t-butyl junctions, methyls — from the ``Lipinski.cpp`` SMARTS).
    Ring bonds are the SSSR cycle bonds; aromatic bonds never count.
    """
    rings = find_rings(mol)
    ring_bonds = _ring_bond_set(mol, rings)
    result: list[MolBond] = []
    for bond in mol.bonds:
        if bond.is_aromatic or bond.order != 1:
            continue
        if frozenset((bond.begin, bond.end)) in ring_bonds:
            continue
        if mol.degree(bond.begin) < 2 or mol.degree(bond.end) < 2:
            continue
        if strict and _is_strict_excluded(mol, bond):
            continue
        result.append(bond)
    return result


def _is_strict_excluded(mol: Molecule, bond: MolBond) -> bool:
    """The strict definition's structural exclusions for one bond."""
    for side, other in ((bond.begin, bond.end), (bond.end, bond.begin)):
        atom = mol.atoms[side]
        other_atom = mol.atoms[other]
        # amide: C(=O)-N in either orientation
        if (
            atom.symbol == "N"
            and other_atom.symbol == "C"
            and any(
                nb.order == 2
                for nb in mol.atom_bonds(other)
                if mol.atoms[mol.other_end(nb, other)].symbol in {"O", "N", "S"}
            )
        ):
            return True
        if atom.symbol == "C":
            neighbours = [
                mol.atoms[mol.other_end(nb, atom.index)]
                for nb in mol.atom_bonds(atom.index)
                if mol.other_end(nb, atom.index) != other
            ]
            symbols = sorted(n.symbol for n in neighbours)
            if symbols in (["F", "F", "F"], ["Cl", "Cl", "Cl"], ["Br", "Br", "Br"]):
                return True  # CF3 / CCl3 / CBr3 centre
            if len(neighbours) == 3 and all(
                n.symbol == "C" and mol.degree(n.index) == 1 for n in neighbours
            ):
                return True  # t-butyl junction
    return False


def lipinski_profile(mol: Molecule) -> dict[str, float | int]:
    """Lipinski's own HBD/HBA counts plus the rotatable/ring/sp3 numbers.

    ``hba`` counts N and O atoms and ``hbd`` the total hydrogens on
    N and O — *Lipinski's definition*, exactly what RDKit's
    ``calcLipinskiHBA``/``calcLipinskiHBD`` implement.  The stricter
    SMARTS variants (``NumHAcceptors`` excluding amide N, aromatic-O
    donors) stay with the real engine.
    """
    hydrogens = implicit_hydrogens(mol)
    hba = sum(1 for atom in mol.atoms if atom.atomic_num in (7, 8))
    hbd = sum(
        h for atom, h in zip(mol.atoms, hydrogens) if atom.atomic_num in (7, 8)
    )
    return {
        "hbd": hbd,
        "hba": hba,
        "rotatable_bonds": len(rotatable_bonds(mol)),
        "rings": len(find_rings(mol)),
        "heavy_atoms": len(mol.atoms),
        "fraction_csp3": round(fraction_csp3(mol), 3),
    }


#: Ertl's TPSA contributions — transcribed from RDKit's
#: ``Code/GraphMol/Descriptors/MolSurf.cpp`` (nitrogen and oxygen
#: classes; key: element, degree, total H, formal charge, single /
#: double / triple / aromatic bond counts, in-a-3-ring flag; the last
#: entries are the P/S additions behind ``include_sandp=True``).
_TPSA_CONTRIBS: dict[tuple, float] = {
    ("N", 1, 0, 0, 0, 0, 1, 0, False): 23.79,
    ("N", 1, 1, 0, 0, 1, 0, 0, False): 23.85,
    ("N", 1, 2, 0, 1, 0, 0, 0, False): 26.02,
    ("N", 1, 2, 1, 0, 1, 0, 0, False): 25.59,
    ("N", 1, 3, 1, 1, 0, 0, 0, False): 27.64,
    ("N", 2, 0, 0, 1, 1, 0, 0, False): 12.36,
    ("N", 2, 0, 0, 0, 1, 1, 0, False): 13.60,
    ("N", 2, 1, 0, 2, 0, 0, 0, True): 21.94,
    ("N", 2, 1, 0, 2, 0, 0, 0, False): 12.03,
    ("N", 2, 0, 1, 1, 0, 1, 0, False): 4.36,
    ("N", 2, 1, 1, 1, 1, 0, 0, False): 13.97,
    ("N", 2, 2, 1, 2, 0, 0, 0, False): 16.61,
    ("N", 2, 0, 0, 0, 0, 0, 2, False): 12.89,
    ("N", 2, 1, 0, 0, 0, 0, 2, False): 15.79,
    ("N", 2, 1, 1, 0, 0, 0, 2, False): 14.14,
    ("N", 3, 0, 0, 3, 0, 0, 0, True): 3.01,
    ("N", 3, 0, 0, 3, 0, 0, 0, False): 3.24,
    ("N", 3, 0, 0, 1, 2, 0, 0, False): 11.68,
    ("N", 3, 0, 1, 2, 1, 0, 0, False): 3.01,
    ("N", 3, 1, 1, 3, 0, 0, 0, False): 4.44,
    ("N", 3, 0, 0, 0, 0, 0, 3, False): 4.41,
    ("N", 3, 0, 0, 1, 0, 0, 2, False): 4.93,
    ("N", 3, 0, 0, 0, 1, 0, 2, False): 8.39,
    ("N", 3, 0, 1, 0, 0, 0, 3, False): 4.10,
    ("N", 3, 0, 1, 1, 0, 0, 2, False): 3.88,
    ("N", 4, 0, 1, 4, 0, 0, 0, False): 0.0,
    ("O", 1, 0, 0, 0, 1, 0, 0, False): 17.07,
    ("O", 1, 1, 0, 1, 0, 0, 0, False): 20.23,
    ("O", 1, 0, -1, 1, 0, 0, 0, False): 23.06,
    ("O", 2, 0, 0, 2, 0, 0, 0, True): 12.53,
    ("O", 2, 0, 0, 2, 0, 0, 0, False): 9.23,
    ("O", 2, 0, 0, 0, 0, 0, 2, False): 13.14,
    ("P", 2, 0, 0, 1, 1, 0, 0, False): 34.14,
    ("P", 3, 0, 0, 3, 0, 0, 0, False): 13.59,
    ("P", 3, 1, 0, 2, 1, 0, 0, False): 23.47,
    ("P", 4, 0, 0, 3, 1, 0, 0, False): 9.81,
    ("S", 1, 0, 0, 0, 1, 0, 0, False): 32.09,
    ("S", 1, 1, 0, 1, 0, 0, 0, False): 38.80,
    ("S", 2, 0, 0, 2, 0, 0, 0, False): 25.30,
    ("S", 2, 0, 0, 0, 0, 0, 2, False): 28.24,
    ("S", 3, 0, 0, 0, 1, 0, 2, False): 21.70,
    ("S", 3, 0, 0, 2, 1, 0, 0, False): 19.21,
    ("S", 4, 0, 0, 2, 2, 0, 0, False): 8.38,
}


def tpsa(mol: Molecule, *, include_sandp: bool = False) -> float:
    """Topological polar surface area — Ertl's algorithm, transcribed.

    The contribution table and both fallback formulas
    (``30.5 - 8.2*deg + 1.5*nH`` for nitrogen, ``28.5 - 8.6*deg +
    1.5*nH`` for oxygen, floored at zero) are copied from RDKit's
    ``Code/GraphMol/Descriptors/MolSurf.cpp``, so N/O molecules match
    RDKit's ``CalcTPSA`` (aspirin 63.6, caffeine 58.44 — and the 200
    NCI molecules of RDKit's own ``first_200.tpsa.csv`` test file,
    which the development probe replayed end to end).
    ``include_sandp=True`` adds the P/S contributions, as RDKit's
    flag does.  Aromatic bonds are counted in their own census (they
    never inflate the single-bond count), and the 3-ring flag uses
    the SSSR.
    """
    rings = find_rings(mol)
    in3: set[int] = {
        atom for ring in rings if len(ring) == 3 for atom in ring
    }
    hydrogens = implicit_hydrogens(mol)
    total = 0.0
    for atom, n_h in zip(mol.atoms, hydrogens):
        element = atom.symbol
        is_target = element in ("N", "O") or (
            include_sandp and element in ("P", "S")
        )
        if not is_target:
            continue
        sing = doub = trip = arom = 0
        for bond in mol.atom_bonds(atom.index):
            if bond.is_aromatic:
                arom += 1
            elif bond.order == 2:
                doub += 1
            elif bond.order == 3:
                trip += 1
            else:
                sing += 1
        key = (
            element,
            mol.degree(atom.index),
            n_h,
            atom.charge,
            sing,
            doub,
            trip,
            arom,
            atom.index in in3,
        )
        value = _TPSA_CONTRIBS.get(key)
        if value is None:
            if element == "N":
                value = max(0.0, 30.5 - 8.2 * mol.degree(atom.index) + 1.5 * n_h)
            elif element == "O":
                value = max(0.0, 28.5 - 8.6 * mol.degree(atom.index) + 1.5 * n_h)
            else:
                value = 0.0
        total += value
    return round(total, 2)


# --------------------------------------------------------------------- #
# Morgan-style circular fingerprint                                      #
# --------------------------------------------------------------------- #


def _sha_id(payload: tuple) -> int:
    """A stable 64-bit identifier from a canonical tuple."""
    digest = hashlib.sha1(repr(payload).encode("utf-8")).hexdigest()
    return int(digest[:16], 16)


def _environment_identifiers(mol: Molecule, radius: int) -> list[list[int]]:
    """Per-iteration, per-atom identifiers for radii ``0..radius``."""
    if radius < 0:
        raise DataValidationError(f"radius must be >= 0, got {radius}")
    rings = find_rings(mol)
    ring_count = [0] * len(mol.atoms)
    for ring in rings:
        for atom in ring:
            ring_count[atom] += 1
    hydrogens = implicit_hydrogens(mol)
    current = [
        _sha_id(
            (
                mol.atoms[i].atomic_num,
                mol.degree(i),
                hydrogens[i],
                mol.atoms[i].charge,
                mol.atoms[i].is_aromatic,
                ring_count[i],
            )
        )
        for i in range(len(mol.atoms))
    ]
    history = [list(current)]
    for _ in range(radius):
        nxt: list[int] = []
        for i in range(len(mol.atoms)):
            neighbours = sorted(
                (
                    1.5 if b.is_aromatic else float(b.order),
                    current[mol.other_end(b, i)],
                )
                for b in mol.atom_bonds(i)
            )
            nxt.append(_sha_id((current[i], tuple(neighbours))))
        current = nxt
        history.append(list(current))
    return history


def morgan_fingerprint(
    mol: Molecule, radius: int = 2, n_bits: int = 2048
) -> np.ndarray:
    """A folded Morgan/ECFP-style bit fingerprint (``uint8`` 0/1 vector).

    The recipe is the ECFP one: per-atom connectivity invariants
    refined once per radius level with sorted neighbour identifiers,
    all identifiers from iterations ``0..radius`` collected and folded
    modulo ``n_bits``.  The hash is this library's sha1-of-canonical-
    tuple — **bit indices are not comparable with RDKit's Morgan
    output** (the environments, uniqueness and similarity behaviour
    are; the byte-level mapping is not, and is never claimed to be).
    """
    if n_bits < 8:
        raise DataValidationError(f"n_bits must be >= 8, got {n_bits}")
    history = _environment_identifiers(mol, radius)
    bits = np.zeros(n_bits, dtype=np.uint8)
    for level in history:
        for identifier in level:
            bits[identifier % n_bits] = 1
    return bits


def morgan_environments(
    mol: Molecule, radius: int = 2
) -> list[dict[str, int | str]]:
    """Per-atom environment identifiers, for interpretation surfaces.

    Returns one record per atom per radius level (``atom``,
    ``radius``, ``identifier`` as a hex string, ``kind`` =
    ``"elemental"``/``"environment"``) — the interpretability twin of
    :func:`morgan_fingerprint`, the way RDKit's ``bitInfo`` map feeds
    ``Chem.Draw.DrawMorganBit``.
    """
    history = _environment_identifiers(mol, radius)
    records: list[dict[str, int | str]] = []
    for level, identifiers in enumerate(history):
        for atom_index, identifier in enumerate(identifiers):
            records.append(
                {
                    "atom": atom_index,
                    "radius": level,
                    "identifier": f"{identifier:016x}",
                    "kind": "elemental" if level == 0 else "environment",
                }
            )
    return records


# --------------------------------------------------------------------- #
# Substructure search                                                    #
# --------------------------------------------------------------------- #


def _atom_query_matches(query_atom: MolAtom, target_atom: MolAtom, target_h: int) -> bool:
    """Query-SMILES atom semantics (element/aromatic/H/charge constraints)."""
    if query_atom.atomic_num != target_atom.atomic_num:
        return False
    if query_atom.is_aromatic != target_atom.is_aromatic:
        return False
    if query_atom.bracket_h is not None and query_atom.bracket_h != target_h:
        return False
    return not (query_atom.charge and query_atom.charge != target_atom.charge)


def _bond_query_matches(query_bond: MolBond, target_bond: MolBond) -> bool:
    """Query-SMILES bond semantics (order, or aromatic-to-aromatic)."""
    if query_bond.is_aromatic or target_bond.is_aromatic:
        return query_bond.is_aromatic and target_bond.is_aromatic
    return query_bond.order == target_bond.order


def substructure_matches(
    mol: Molecule, query: str | Molecule, *, limit: int = 1000
) -> list[tuple[int, ...]]:
    """All atom-index mappings of ``query`` inside ``mol``.

    The query dialect is SMILES, interpreted as a query the way
    chemists write SMARTS-lite: organic-subset atoms match their
    element and aromaticity class; bracket atoms additionally pin the
    total hydrogen count (``[nH]`` matches aromatic N-H exactly) and,
    when charged, the formal charge.  Bonds match by order, with
    aromatic bonds matching aromatic bonds.  Full SMARTS (wildcards,
    recursion, logic) stays with RDKit — and since this core does not
    kekulize, aromatic queries match aromatic-flagged targets only
    (write target rings lowercase).

    Raises
    ------
    DataValidationError
        If the query is not parseable or ``limit`` is not positive.
    """
    if limit < 1:
        raise DataValidationError(f"limit must be >= 1, got {limit}")
    query_mol = query if isinstance(query, Molecule) else parse_smiles(query)
    if not query_mol.atoms or not mol.atoms:
        return []
    target_h = implicit_hydrogens(mol)
    query_bonds = {frozenset((b.begin, b.end)): b for b in query_mol.bonds}
    target_bond_map = {frozenset((b.begin, b.end)): b for b in mol.bonds}
    target_adj = mol.adjacency()
    order = _query_visit_order(query_mol)
    results: list[tuple[int, ...]] = []
    mapping: dict[int, int] = {}

    def extend(q_idx: int) -> None:
        if len(results) >= limit:
            return
        if q_idx == len(order):
            results.append(
                tuple(mapping[i] for i in range(len(query_mol.atoms)))
            )
            return
        q_atom_index = order[q_idx]
        q_atom = query_mol.atoms[q_atom_index]
        if q_idx == 0:
            candidates: list[int] = list(range(len(mol.atoms)))
        else:
            parent = _query_parent(query_mol, order, q_idx)
            q_bond = query_bonds[frozenset((q_atom_index, parent))]
            candidates = [
                t
                for t in target_adj[mapping[parent]]
                if t not in mapping.values()
                and _bond_query_matches(
                    q_bond, target_bond_map[frozenset((t, mapping[parent]))]
                )
            ]
        for target in candidates:
            if not _atom_query_matches(q_atom, mol.atoms[target], target_h[target]):
                continue
            if q_idx > 0:
                ok = True
                for q_other in query_mol.adjacency()[q_atom_index]:
                    if q_other in mapping:
                        q_b = query_bonds[frozenset((q_atom_index, q_other))]
                        t_b = target_bond_map[
                            frozenset((target, mapping[q_other]))
                        ]
                        if not _bond_query_matches(q_b, t_b):
                            ok = False
                            break
                if not ok:
                    continue
            mapping[q_atom_index] = target
            extend(q_idx + 1)
            del mapping[q_atom_index]
            if len(results) >= limit:
                return

    extend(0)
    return results


def _query_visit_order(query_mol: Molecule) -> list[int]:
    """BFS atom order (each atom after a connected predecessor)."""
    adj = query_mol.adjacency()
    order: list[int] = []
    visited: set[int] = set()
    for start in range(len(query_mol.atoms)):
        if start in visited:
            continue
        queue: deque[int] = deque([start])
        visited.add(start)
        while queue:
            node = queue.popleft()
            order.append(node)
            for nbr in adj[node]:
                if nbr not in visited:
                    visited.add(nbr)
                    queue.append(nbr)
    return order


def _query_parent(query_mol: Molecule, order: list[int], q_idx: int) -> int:
    """The first already-ordered neighbour of ``order[q_idx]``."""
    adj = query_mol.adjacency()
    for earlier in order[:q_idx]:
        if order[q_idx] in adj[earlier]:
            return earlier
    raise DataValidationError("query graph disconnected under visit order")


def has_substructure(mol: Molecule, query: str | Molecule) -> bool:
    """``True`` when ``query`` matches anywhere in ``mol`` (early exit)."""
    return bool(substructure_matches(mol, query, limit=1))


# --------------------------------------------------------------------- #
# Canonical SMILES                                                       #
# --------------------------------------------------------------------- #


def canonical_smiles(mol: Molecule) -> str:
    """A deterministic canonical SMILES for the graph.

    Morgan invariants (element, degree, charge, hydrogens, aromaticity,
    ring count) are refined to stable ranks exactly like a canonical
    labelling pass; traversal starts at the lowest (rank, index) atom,
    neighbours are visited in (rank, index) order, ring-closure digits
    are reassigned in first-use order, and branches are parenthesised
    on backtracking.  The result is **round-trip stable and invariant
    to atom renumbering**; it is *not* guaranteed byte-identical to
    RDKit's canonical SMILES (tie-breaking differs) and stereo markers
    are dropped (they were never interpreted — see the parse notes).

    Round-trip contract -- fused purines included: the kekule and the
    aromatic spelling of caffeine collapse to one form, and that form
    reparses to the same graph (formula, fingerprint, ring count):

    >>> caffeine = parse_smiles("CN1C=NC2=C1C(=O)N(C)C(=O)N2C")
    >>> form = canonical_smiles(caffeine)
    >>> form == canonical_smiles(parse_smiles("Cn1c(=O)c2c(ncn2C)n(C)c1=O"))
    True
    >>> twin = parse_smiles(form)
    >>> molecular_formula(twin)
    'C8H10N4O2'
    >>> bool(
    ...     (morgan_fingerprint(caffeine, radius=2, n_bits=128)
    ...      == morgan_fingerprint(twin, radius=2, n_bits=128)).all()
    ... )
    True
    >>> canonical_smiles(twin) == form
    True
    """
    if not mol.atoms:
        return ""
    n_atoms = len(mol.atoms)
    rings = find_rings(mol)
    ring_count = [0] * n_atoms
    for ring in rings:
        for atom in ring:
            ring_count[atom] += 1
    hydrogens = implicit_hydrogens(mol)
    invariants = [
        (
            mol.atoms[i].atomic_num,
            mol.degree(i),
            mol.atoms[i].charge,
            hydrogens[i],
            mol.atoms[i].is_aromatic,
            ring_count[i],
        )
        for i in range(n_atoms)
    ]
    ranks = _rank_invariants(invariants)
    for _ in range(n_atoms):
        labels = [
            (
                ranks[i],
                tuple(
                    sorted(
                        (
                            1.5 if b.is_aromatic else float(b.order),
                            ranks[mol.other_end(b, i)],
                        )
                        for b in mol.atom_bonds(i)
                    )
                ),
            )
            for i in range(n_atoms)
        ]
        new_ranks = _rank_invariants(labels)
        stable = len(set(new_ranks)) == len(set(ranks))
        ranks = new_ranks
        if stable:
            break
    order_key = ranks

    adj = mol.adjacency()
    ring_bonds = _ring_bond_set(mol, rings)
    components = _connected_components(mol)
    # pass 1: the spanning forest (same traversal order as the writer)
    tree_edges: set[frozenset[int]] = set()
    visited: set[int] = set()
    for component in components:
        start = min(component, key=lambda i: (order_key[i], i))
        stack: list[tuple[int, int | None]] = [(start, None)]
        while stack:
            node, parent = stack.pop()
            if node in visited:
                continue
            visited.add(node)
            if parent is not None:
                tree_edges.add(frozenset((node, parent)))
            for nbr in sorted(adj[node], key=lambda j: (order_key[j], j), reverse=True):
                if nbr not in visited:
                    stack.append((nbr, node))
    closure_bonds = {
        key for key in ring_bonds if key not in tree_edges
    }

    emitted: dict[frozenset[int], int] = {}
    state = {"digit": 1}
    visited = set()

    def digit_text(digit: int) -> str:
        return str(digit) if digit <= 9 else f"%{digit}"

    def write_atom(index: int) -> str:
        text = _atom_text(mol, index, hydrogens[index])
        for bond in mol.atom_bonds(index):
            key = frozenset((bond.begin, bond.end))
            if key in closure_bonds and key in emitted:
                text += digit_text(emitted[key])
        return text

    def write_bond(begin: int, end: int) -> str:
        bond = next(b for b in mol.bonds if {b.begin, b.end} == {begin, end})
        if bond.is_aromatic:
            return ""
        if mol.atoms[begin].is_aromatic and mol.atoms[end].is_aromatic:
            # kekule bond between two aromatic atoms: the explicit
            # symbol keeps it non-aromatic on reparse (plain adjacency
            # between lowercase atoms would be re-read as aromatic)
            return {1: "-", 2: "=", 3: "#"}[bond.order]
        # aromatic-aliphatic junction: the plain kekule symbol -- ":"
        # here would be re-read as an aromatic bond and break kekulization
        return {1: "", 2: "=", 3: "#"}[bond.order]

    pieces: list[str] = []

    def visit(index: int, parent: int | None) -> None:
        visited.add(index)
        pieces.append(write_atom(index))
        for bond in mol.atom_bonds(index):
            key = frozenset((bond.begin, bond.end))
            partner = mol.other_end(bond, index)
            if (
                key in closure_bonds
                and key not in emitted
                and partner not in visited
            ):
                emitted[key] = state["digit"]
                state["digit"] += 1
                pieces.append(digit_text(emitted[key]))
        # SMILES grammar: a '(' branch attaches to the atom written
        # immediately before it -- so every branch is written *before*
        # the one child that continues the chain (the last in the
        # canonical order).  Children are exactly the pass-1 tree
        # edges: closure bonds carry digits, non-tree non-ring back
        # edges are unreachable here by construction.
        children = [
            nbr
            for nbr in sorted(adj[index], key=lambda j: (order_key[j], j))
            if nbr != parent
            and frozenset((index, nbr)) not in closure_bonds
            and frozenset((index, nbr)) in tree_edges
        ]
        for nbr in children[:-1]:
            pieces.append(f"({write_bond(index, nbr)}")
            visit(nbr, index)
            pieces.append(")")
        if children:
            chain = children[-1]
            pieces.append(write_bond(index, chain))
            visit(chain, index)

    for component_index, component in enumerate(components):
        if component_index:
            pieces.append(".")
        visited.difference_update(component)
        start = min(component, key=lambda i: (order_key[i], i))
        visit(start, None)
    return "".join(pieces)


def _rank_invariants(labels: list[tuple]) -> list[int]:
    """Dense ranks (0-based) for a list of comparable tuples."""
    order = {label: rank for rank, label in enumerate(sorted(set(labels)))}
    return [order[label] for label in labels]


def _connected_components(mol: Molecule) -> list[list[int]]:
    """Atom-index components, first-appearance order."""
    adj = mol.adjacency()
    seen: set[int] = set()
    components: list[list[int]] = []
    for start in range(len(mol.atoms)):
        if start in seen:
            continue
        queue: deque[int] = deque([start])
        seen.add(start)
        component: list[int] = []
        while queue:
            node = queue.popleft()
            component.append(node)
            for nbr in adj[node]:
                if nbr not in seen:
                    seen.add(nbr)
                    queue.append(nbr)
        components.append(sorted(component))
    return components


def _atom_text(mol: Molecule, index: int, n_h: int) -> str:
    """The SMILES text for one atom (brackets only when needed)."""
    atom = mol.atoms[index]
    aromatic = atom.is_aromatic
    symbol = atom.symbol.lower() if aromatic else atom.symbol
    needs_bracket = (
        atom.charge != 0
        or atom.isotope != 0
        or (aromatic and atom.symbol == "N" and n_h == 1)
        or (not aromatic and atom.symbol not in _ORGANIC_SUBSET)
    )
    if not needs_bracket:
        return symbol
    parts = [f"{atom.isotope}" if atom.isotope else "", symbol]
    if n_h:
        parts.append(f"H{n_h if n_h > 1 else ''}")
    if atom.charge > 0:
        parts.append("+" if atom.charge == 1 else f"+{atom.charge}")
    elif atom.charge < 0:
        parts.append("-" if atom.charge == -1 else f"{atom.charge}")
    return f"[{''.join(parts)}]"


# --------------------------------------------------------------------- #
# 2D depiction coordinates                                               #
# --------------------------------------------------------------------- #


def generate_2d_coordinates(
    mol: Molecule, bond_length: float = 1.0
) -> np.ndarray:
    """Depiction coordinates — ring templates plus chain growth.

    The concept of ``rdDepictor``/``Chem.Draw`` without its coordinate
    refinement: every ring is a regular polygon (radius
    ``L/(2 sin(pi/n))``); fused rings are grown off a shared edge away
    from the ring system's centroid; chains are walked with
    collision-avoiding direction search (candidate angles ranked by
    distance to every placed atom, straight/trans preferred);
    disconnected components are stacked with a gap.  Good enough for
    sketching and MOL export — not RDKit's aesthetically optimised
    layouts, and said so.  Deterministic: no randomness anywhere.
    """
    n_atoms = len(mol.atoms)
    coords = np.zeros((n_atoms, 2), dtype=float)
    if n_atoms <= 1:
        return coords
    rings = find_rings(mol)
    ring_atoms: set[int] = set()
    for ring in rings:
        ring_atoms.update(ring)
    adj = mol.adjacency()
    placed: set[int] = set()

    # -- ring systems -------------------------------------------------- #
    ring_adj: list[list[int]] = [[] for _ in range(n_atoms)]
    for i in ring_atoms:
        ring_adj[i] = [j for j in adj[i] if j in ring_atoms]
    systems: list[list[int]] = []
    seen: set[int] = set()
    for start in sorted(ring_atoms):
        if start in seen:
            continue
        queue: deque[int] = deque([start])
        seen.add(start)
        system: list[int] = []
        while queue:
            node = queue.popleft()
            system.append(node)
            for nbr in ring_adj[node]:
                if nbr not in seen:
                    seen.add(nbr)
                    queue.append(nbr)
        systems.append(sorted(system))

    for system in systems:
        system_rings = sorted(
            (r for r in rings if r <= set(system)),
            key=lambda r: (len(r), sorted(r)),
        )
        if not system_rings:
            continue
        first = system_rings[0]
        _place_polygon(coords, _cycle_order(first, mol), bond_length)
        placed.update(first)
        pending = system_rings[1:]
        progress = True
        while pending and progress:
            progress = False
            for ring in list(pending):
                if not any(a in placed for a in ring):
                    continue
                edge = _shared_edge(ring, mol, placed)
                if edge is not None:
                    a, b = edge
                    walk = _ring_walk(ring, mol, a, b)[2:]
                    if walk:
                        _grow_ring_arc(coords, a, b, walk, bond_length, placed)
                        placed.update(walk)
                else:
                    anchor = min(a for a in ring if a in placed)
                    new_atoms = [a for a in _cycle_order(ring, mol) if a not in placed]
                    _place_spoked(coords, mol, anchor, new_atoms, bond_length, placed)
                    placed.update(new_atoms)
                pending.remove(ring)
                progress = True
        for ring in pending:  # odd fusions: spoke around an anchor
            anchor = next((a for a in ring if a in placed), system[0])
            new_atoms = [a for a in ring if a not in placed]
            _place_spoked(coords, mol, anchor, new_atoms, bond_length, placed)
            placed.update(new_atoms)

    # -- acyclic atoms: BFS chain growth -------------------------------- #
    if not placed:
        coords[0] = (0.0, 0.0)
        placed.add(0)
    queue = deque(sorted(placed))
    while queue:
        node = queue.popleft()
        for nbr in adj[node]:
            if nbr in placed:
                continue
            direction = _chain_direction(coords, node, placed, adj)
            coords[nbr] = coords[node] + direction * bond_length
            placed.add(nbr)
            queue.append(nbr)

    # -- disconnected components: stack them --------------------------- #
    components = _connected_components(mol)
    if len(components) > 1:
        offset_y = 0.0
        for component in components:
            ys = coords[list(component), 1]
            span = float(ys.max() - ys.min()) if len(component) > 1 else 0.0
            coords[list(component)] -= coords[list(component)].mean(axis=0)
            coords[list(component), 1] += offset_y + span / 2
            offset_y += span + 2.0 * bond_length
    return coords


def _ring_walk(
    ring: frozenset[int], mol: Molecule, a: int, b: int
) -> list[int]:
    """Cycle order from ``a`` to ``b`` along the ring's own edge."""
    ordered = _cycle_order(ring, mol)
    idx_a = ordered.index(a)
    if ordered[(idx_a + 1) % len(ordered)] == b:
        return ordered[idx_a:] + ordered[:idx_a]
    reversed_order = list(reversed(ordered))
    idx_a = reversed_order.index(a)
    return reversed_order[idx_a:] + reversed_order[:idx_a]


def _shared_edge(
    ring: frozenset[int], mol: Molecule, placed: set[int]
) -> tuple[int, int] | None:
    """A ring edge whose both endpoints are already placed."""
    ordered = _cycle_order(ring, mol)
    for a, b in zip(ordered, ordered[1:] + ordered[:1]):
        if a in placed and b in placed:
            return a, b
    return None


def _place_polygon(coords: np.ndarray, order: list[int], length: float) -> None:
    """Regular polygon, first vertex pointing up."""
    n = len(order)
    radius = length / (2.0 * math.sin(math.pi / n))
    for k, atom in enumerate(order):
        angle = -math.pi / 2 + 2 * math.pi * k / n
        coords[atom] = (radius * math.cos(angle), radius * math.sin(angle))


def _grow_ring_arc(
    coords: np.ndarray,
    a: int,
    b: int,
    walk: list[int],
    length: float,
    placed: set[int],
) -> None:
    """Grow a fused ring's new atoms off the shared edge ``a-b``."""
    n = len(walk) + 2  # full ring size
    exterior = 2 * math.pi / n
    vec = coords[b] - coords[a]
    base = math.atan2(float(vec[1]), float(vec[0]))
    centroid = _system_centroid(coords, placed)
    midpoint = (coords[a] + coords[b]) / 2.0
    away = midpoint - centroid
    chosen = 1.0
    for sign in (1.0, -1.0):
        probe = base + sign * exterior
        step = np.array([math.cos(probe), math.sin(probe)])
        if not np.any(away) or float(np.dot(step, away)) > 0:
            chosen = sign
            break
    direction = base + chosen * exterior
    position = coords[b].copy()
    for atom in walk:
        position = position + length * np.array(
            [math.cos(direction), math.sin(direction)]
        )
        coords[atom] = position
        direction += chosen * exterior


def _system_centroid(coords: np.ndarray, placed: set[int]) -> np.ndarray:
    """Mean position of the placed atoms (origin when none)."""
    if not placed:
        return np.zeros(2)
    return coords[sorted(placed)].mean(axis=0)


def _place_spoked(
    coords: np.ndarray,
    mol: Molecule,
    anchor: int,
    new_atoms: list[int],
    length: float,
    placed: set[int],
) -> None:
    """Atoms around ``anchor`` on a circle, opposite occupied angles."""
    used = [
        math.atan2(
            float(coords[other][1] - coords[anchor][1]),
            float(coords[other][0] - coords[anchor][0]),
        )
        for other in mol.adjacency()[anchor]
        if other in placed
    ]
    step = 2 * math.pi / (len(new_atoms) + max(len(used), 1))
    angle = (used[0] + math.pi) if used else 0.0
    for k, atom in enumerate(new_atoms):
        theta = angle + k * step
        coords[atom] = coords[anchor] + length * np.array(
            [math.cos(theta), math.sin(theta)]
        )


def _chain_direction(
    coords: np.ndarray, node: int, placed: set[int], adj: list[list[int]]
) -> np.ndarray:
    """The least-colliding unit direction for a new chain atom."""
    parent = next((other for other in adj[node] if other in placed), None)
    incoming = (
        coords[node] - coords[parent]
        if parent is not None
        else np.array([1.0, 0.0])
    )
    if not np.any(incoming):
        incoming = np.array([1.0, 0.0])
    base = math.atan2(float(incoming[1]), float(incoming[0]))
    best_dir = np.array([math.cos(base), math.sin(base)])
    best_score = -1.0
    for delta in (
        math.pi,
        math.pi * 5 / 6,
        math.pi * 7 / 6,
        math.pi * 2 / 3,
        math.pi * 4 / 3,
        math.pi / 2,
        math.pi * 3 / 2,
        math.pi / 3,
        math.pi * 5 / 3,
        math.pi / 6,
        math.pi * 11 / 6,
    ):
        theta = base + delta
        direction = np.array([math.cos(theta), math.sin(theta)])
        probe = coords[node] + direction
        score = min(
            (
                float(np.linalg.norm(probe - coords[other]))
                for other in placed
                if other != node
            ),
            default=10.0,
        )
        if score > best_score + 1e-9:
            best_score = score
            best_dir = direction
    return best_dir


# --------------------------------------------------------------------- #
# MOL / SDF writing                                                      #
# --------------------------------------------------------------------- #


def mol_block(
    mol: Molecule,
    coords: np.ndarray | None = None,
    *,
    name: str = "",
    program_line: str = "  PharmaML molgraph (2D depiction)",
) -> str:
    """A V2000 MOL block for the graph — purely, no engine required.

    Aromatic bonds are written as type 4; formal charges land in
    ``M  CHG`` records; isotopes in ``M  ISO``.  ``coords`` defaults to
    :func:`generate_2d_coordinates` (z = 0) — the pure-Python 2D twin
    of ``Chem.MolToMolBlock``, which this toolkit previously could
    only reach through the optional RDKit dependency.
    """
    if coords is None:
        coords = generate_2d_coordinates(mol)
    coords = np.asarray(coords, dtype=float).reshape(-1, 2)
    if len(coords) != len(mol.atoms):
        raise DataValidationError(
            f"coords has {len(coords)} rows for {len(mol.atoms)} atoms"
        )
    lines = [
        (name or mol.title or mol.source)[:80] or "molecule",
        program_line,
        "",
        f"{len(mol.atoms):3d}{len(mol.bonds):3d}  0  0  0  0  0  0  0  0999 V2000",
    ]
    for atom, (x, y) in zip(mol.atoms, coords):
        lines.append(
            f"{x:10.4f}{y:10.4f}{0.0:10.4f} {atom.symbol:<3s}"
            "0  0  0  0  0  0  0  0  0  0  0  0"
        )
    for bond in mol.bonds:
        kind = 4 if bond.is_aromatic else bond.order
        lines.append(f"{bond.begin + 1:3d}{bond.end + 1:3d}{kind:3d}  0  0  0")
    charged = [(atom.index, atom.charge) for atom in mol.atoms if atom.charge]
    if charged:
        entries = " ".join(f"{i + 1:3d} {c:3d}" for i, c in charged)
        lines.append(f"M  CHG{len(charged):3d} {entries}")
    isotopic = [(atom.index, atom.isotope) for atom in mol.atoms if atom.isotope]
    if isotopic:
        entries = " ".join(f"{i + 1:3d} {iso:3d}" for i, iso in isotopic)
        lines.append(f"M  ISO{len(isotopic):3d} {entries}")
    lines.append("M  END")
    return "\n".join(lines) + "\n"


def sdf_text(
    molecules: Iterable[Molecule | str],
    names: Iterable[str] | None = None,
    properties: Iterable[dict[str, str]] | None = None,
) -> str:
    """A whole SDF text from molecules (2D coordinates, V2000 blocks).

    The pure-Python sibling of ``converters.table_to_sdf`` — no ETKDG,
    no UFF, no RDKit: structures ship as 2D depictions with their
    properties as SD data fields, honestly labelled as such.
    """
    mols = [
        item if isinstance(item, Molecule) else parse_smiles(item)
        for item in molecules
    ]
    names_list = list(names) if names is not None else None
    props_list = list(properties) if properties is not None else None
    blocks: list[str] = []
    for idx, mol in enumerate(mols):
        title = names_list[idx] if names_list and idx < len(names_list) else ""
        block = mol_block(mol, name=title)
        if props_list and idx < len(props_list) and props_list[idx]:
            fields = "".join(
                f">  <{key}>\n{value}\n\n"
                for key, value in props_list[idx].items()
            )
            block = block.replace("M  END\n", f"M  END\n{fields}")
        blocks.append(block)
    return "".join(f"{block}$$$$\n" for block in blocks)


# --------------------------------------------------------------------- #
# The combined profile                                                   #
# --------------------------------------------------------------------- #


def molecule_profile(smiles: str) -> dict[str, float | int | str]:
    """One SMILES -> the full graph-core profile (API + GUI surface).

    Every value comes from the pure-Python core: formula, average
    molecular weight, Ertl TPSA, Lipinski's HBD/HBA, rotatable bonds,
    rings, heavy atoms, the sp3 fraction, the aromatic-atom count and
    the radius-2 fingerprint popcount.  Values that would need RDKit's
    private data tables (logP, QED) are simply absent — not faked.
    """
    mol = parse_smiles(smiles)
    profile = lipinski_profile(mol)
    fingerprint = morgan_fingerprint(mol, radius=2, n_bits=2048)
    aromatic = sum(1 for atom in mol.atoms if atom.is_aromatic)
    return {
        "smiles": mol.source,
        "formula": molecular_formula(mol),
        "molecular_weight": round(average_molecular_weight(mol), 2),
        "tpsa": tpsa(mol),
        "hbd": profile["hbd"],
        "hba": profile["hba"],
        "rotatable_bonds": profile["rotatable_bonds"],
        "rings": profile["rings"],
        "heavy_atoms": profile["heavy_atoms"],
        "fraction_csp3": profile["fraction_csp3"],
        "aromatic_atoms": aromatic,
        "fingerprint_bits": int(fingerprint.sum()),
        "stereo_notes": len(mol.stereo_notes),
    }

"""Pure-Python molecular graph core — the RDKit concept, absorbed natively.

The instruction: *"Check the contents and files in this GitHub link
completely and one by one and add the missing items to playground.py:
github.com/rdkit/rdkit."*  The repository was cloned and reviewed file
by file — the C++ engine (``Code/GraphMol``: SmilesParse, MolGraph,
Substruct, Depictor, Descriptors) and the Python ``Chem`` layer built on
it (``Descriptors``, ``Lipinski``, ``Crippen``, ``MolSurf``,
``GraphDescriptors``, ``MACCSkeys``, ``Fingerprints``, ``Draw``,
``Scaffolds``, ``MolStandardize``, ``AllChem``).

What RDKit *is* is a cheminformatics engine: a SMILES parser feeding a
molecular graph, descriptor math over that graph, and depiction/3D
machinery around it.  The toolkit already speaks to the real engine
where it is installed (:mod:`pharmaml.chem.descriptors` and
:mod:`pharmaml.chem.features` raise a helpful ``DependencyError``
without it).  What was missing — and what this module adds — is the
*core as pure Python*: a SMILES parser, the graph, aromaticity
perception, and the descriptor families whose published algorithms are
transcribable without the C++ engine:

* **SMILES in, molecular graph out** (:func:`parse_smiles`) — the
  Daylight/OpenSMILES subset chemists actually write: the organic
  subset (``B C N O P S F Cl Br I``), aromatic lowercase atoms,
  branches, ring-closure digits (``%nn`` included), bond symbols
  ``- = # :``, dot-disconnected components, bracket atoms with
  isotope/H-count/charge (``[13C]``, ``[nH]``, ``[NH4+]``, ``[O-]``),
  stereo markers accepted-and-noted (``@``/``@@``, ``/``/``\\`` are
  recorded, never interpreted — the honest limitation, stated below).
* **Daylight-style aromaticity perception** — kekulé input (the
  ``CC1=CC=...`` form) is perceived into aromatic rings before any
  descriptor runs: 5/6-rings whose every atom is sp2-capable and whose
  pi-electron count is 6 (ring doubles contribute one electron each,
  exocyclic doubles zero, lone-pair N/O/S two) are marked aromatic,
  and a small Kekulé matching decides which degree-2 ring nitrogen
  carries the pyrrole hydrogen.  Verified against RDKit's own
  ``first_200.tpsa.csv`` test data (the 200 NCI molecules with their
  published TPSA values) — see :func:`tpsa`.
* **The Ertl topological polar surface area, transcribed exactly**
  (:func:`tpsa`) — the contribution table and its two fallback
  formulas copied from ``Code/GraphMol/Descriptors/MolSurf.cpp`` (the
  ``nSing/nDoub/nTrip/nArom`` per-atom bond census, the 3-ring flag,
  N and O classes, ``include_sandp`` for P/S).  Aspirin gives 63.6,
  caffeine 58.44 — the published RDKit values, because the algorithm
  *is* the published one.
* **Lipinski's own definitions** (:func:`lipinski_profile`) — HBA as
  the N+O count and HBD as the total H on N/O, exactly as RDKit's
  ``calcLipinskiHBA``/``calcLipinskiHBD`` implement Lipinski's rule
  (the stricter SMARTS variants ``NumHAcceptors``/``NumHDonors`` stay
  with the real engine — stated in the docstring).  Rotatable bonds
  follow the default (non-strict) RDKit definition — single, non-ring,
  both endpoints of degree >= 2 — with the strict definition's amide,
  CF3/CCl3/CBr3, t-butyl and methyl exclusions available via
  ``strict=True`` (transcribed from the ``Lipinski.cpp`` SMARTS).
* **Ring perception as a minimum cycle basis** (:func:`find_rings`) —
  the graph-theoretic SSSR: the shortest cycle through each bond,
  reduced to an independent basis over GF(2).  The ring count equals
  the cyclomatic number, as RDKit's ``NumRings`` does.
* **A Morgan-style circular fingerprint** (:func:`morgan_fingerprint`)
  — the ECFP recipe (iterative environment refinement over
  identifiers, collected for radii 0..R, folded to bits).  The hash is
  this library's (stable sha1 of canonical environment strings), so
  **bit indices are not comparable with RDKit's Morgan output** — the
  environments, popcounts and similarity behaviour are.
* **Substructure search** (:func:`substructure_matches`) — query
  SMILES as the query dialect (element, aromaticity, bracket H-count
  and charge as exact constraints), matched by backtracking graph
  monomorphism with bond-order/aromaticity agreement.  Full SMARTS
  (recursive queries, wildcards, logic) stays with RDKit.
* **A canonical SMILES writer** (:func:`canonical_smiles`) — Morgan
  invariants refined to ranks, deterministic traversal, ring-closure
  digits reassigned.  Deterministic and round-trip stable; not
  guaranteed byte-identical to RDKit's canonical form.
* **Depiction coordinates and a V2000 MOL writer**
  (:func:`generate_2d_coordinates`, :func:`mol_block`,
  :func:`sdf_text`) — ring templates placed as regular polygons with
  chains grown at standard bond angles with collision-avoiding
  direction search (the *concept* of ``rdDepictor``/``rdkit.Chem.Draw``,
  not its coordinate refinement), and the classic V2000 block written
  purely so a structure can be handed to any viewer without RDKit.

What deliberately stays external, honestly: ETKDG conformers and
force fields (``AllChem``/``ForceField`` — 3D embedding here is the
viewer module's distance-geometry *lite*, clearly labelled), full
SMARTS, stereochemistry interpretation, reaction handling, the
descriptor families whose data tables are not
publishable-from-source here (Crippen logP, QED weights), and
byte-compatible Morgan bits.  When ``rdkit`` is installed the engine
modules above remain the production path; this module is the
dependency-free core that works everywhere.

Examples
--------
>>> from pharmaml.chem.molgraph import (
...     parse_smiles, molecular_formula, average_molecular_weight, tpsa,
...     lipinski_profile)

Aspirin, parsed and profiled without RDKit:

>>> mol = parse_smiles("CC(=O)Oc1ccccc1C(=O)O")
>>> molecular_formula(mol)
'C9H8O4'
>>> round(average_molecular_weight(mol), 2)
180.16
>>> round(tpsa(mol), 2)          # Ertl's table, transcribed from MolSurf.cpp
63.6
>>> profile = lipinski_profile(mol)
>>> (profile["hbd"], profile["hba"], profile["rotatable_bonds"], profile["rings"])
(1, 4, 3, 1)

Caffeine's published TPSA (58.44) reproduces, kekulé or aromatic:

>>> round(tpsa(parse_smiles("Cn1c(=O)c2c(ncn2C)n(C)c1=O")), 2)
58.44
>>> round(tpsa(parse_smiles("CN1C=NC2=C1C(=O)N(C)C(=O)N2C")), 2)
58.44

Implicit hydrogens follow the valence model (perceived pyrrole too):

>>> from pharmaml.chem.molgraph import implicit_hydrogens
>>> implicit_hydrogens(parse_smiles("c1ccccc1"))
[1, 1, 1, 1, 1, 1]
>>> implicit_hydrogens(parse_smiles("c1ccnc1"))       # perceived pyrrole N-H
[1, 1, 1, 1, 1]
>>> implicit_hydrogens(parse_smiles("[NH4+]"))
[4]
>>> implicit_hydrogens(parse_smiles("C"))
[4]

Failures are accounted, not swallowed (position-carrying errors):

>>> parse_smiles("C1CC")
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: unclosed ring bond 1 (opened at position 0)
>>> parse_smiles("CC(C)(C)(C)C")
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: atom 1 (C, position 1) exceeds its allowed valence 4: bond order sum 5

The fingerprint is deterministic and radius-aware:

>>> from pharmaml.chem.molgraph import morgan_fingerprint
>>> fp = morgan_fingerprint(parse_smiles("CCO"), radius=2, n_bits=1024)
>>> fp.shape, fp.dtype.name, int(fp.sum())
((1024,), 'uint8', 9)
>>> int(morgan_fingerprint(parse_smiles("CCO"), radius=0, n_bits=1024).sum())
3

Substructure search speaks query-SMILES (bracket H counts are exact):

>>> from pharmaml.chem.molgraph import substructure_matches
>>> mol = parse_smiles("CC(=O)Oc1ccccc1C(=O)O")
>>> len(substructure_matches(mol, "c1ccccc1"))    # the phenyl ring, 12 mappings
12
>>> substructure_matches(mol, "C=O")              # two carbonyls
[(1, 2), (10, 11)]
>>> substructure_matches(mol, "[nH]")             # no aromatic N-H in aspirin
[]

Canonical SMILES is deterministic under atom renumbering:

>>> from pharmaml.chem.molgraph import canonical_smiles
>>> canonical_smiles(parse_smiles("OCC"))
'CCO'
>>> canonical_smiles(parse_smiles("C(C)O"))
'CCO'

Coordinates and a MOL block come out without any engine:

>>> from pharmaml.chem.molgraph import generate_2d_coordinates, mol_block
>>> coords = generate_2d_coordinates(parse_smiles("c1ccccc1"))
>>> round(float(np.linalg.norm(coords[0] - coords[1])), 2)   # regular polygon side
1.0
>>> block = mol_block(parse_smiles("CCO"))
>>> block.splitlines()[3]
'  3  2  0  0  0  0  0  0  0  0999 V2000'
>>> block.splitlines()[4].split()[3]     # first atom is C at the origin side
'C'

(The r472 split: the core half -- the element data, the graph classes,
the SMILES parser, the ring perception -- now lives in
:mod:`pharmaml.chem._molgraph_core`, the descriptors half -- formulae
through fingerprints, the substructure queries, canonical SMILES,
the 2D coordinates, the mol block -- in
:mod:`pharmaml.chem._molgraph_descriptors`; this hub re-exports both
so the public surface above is unchanged, the r469 tuner / r470 xai /
r471 explain precedent.)
"""

from __future__ import annotations

import numpy as np  # noqa: F401 -- the docstring's own doctests reference np bare (the resource_bounds class)

from pharmaml.chem._molgraph_core import (  # noqa: F401 -- _valence_for privately probed (ml/mpnn); the rest ride __all__
    ELEMENTS,
    ElementInfo,
    MolAtom,
    MolBond,
    Molecule,
    _valence_for,
    find_rings,
    implicit_hydrogens,
    parse_smiles,
    total_hydrogens,
)
from pharmaml.chem._molgraph_descriptors import (  # every name rides __all__ -- no F401 fires
    average_molecular_weight,
    canonical_smiles,
    fraction_csp3,
    generate_2d_coordinates,
    has_substructure,
    lipinski_profile,
    mol_block,
    molecular_formula,
    molecule_profile,
    morgan_environments,
    morgan_fingerprint,
    rotatable_bonds,
    sdf_text,
    substructure_matches,
    tpsa,
)

__all__ = [
    "ELEMENTS",
    "ElementInfo",
    "MolAtom",
    "MolBond",
    "Molecule",
    "average_molecular_weight",
    "canonical_smiles",
    "find_rings",
    "fraction_csp3",
    "generate_2d_coordinates",
    "has_substructure",
    "implicit_hydrogens",
    "lipinski_profile",
    "mol_block",
    "molecular_formula",
    "molecule_profile",
    "morgan_environments",
    "morgan_fingerprint",
    "parse_smiles",
    "rotatable_bonds",
    "sdf_text",
    "substructure_matches",
    "total_hydrogens",
    "tpsa",
]

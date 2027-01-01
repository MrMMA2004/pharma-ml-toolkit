"""The chem.features vocabulary (the r468 split).

The canonical family order, the column-prefix map, every family's bit
width and the rank-method/task whitelists moved VERBATIM from
:mod:`pharmaml.chem.features` when it split along its compute/selection
seam (the r465 catalog / r467 cli_commands precedent).  Pure literals:
importable from both ``features`` (the compute hub, which re-exports the
public names for its unchanged ``__all__``) and ``feature_select`` (the
selection family) without any import cycle.
"""
#: The twenty-one feature families, in canonical output order. The
#: historical twenty-family default is retained; Mordred 3D is opt-in.
FEATURE_FAMILIES: tuple[str, ...] = (
    "descriptors",
    "atompair_count",
    "ecfp",
    "ecfp3",
    "avalon_count",
    "rdkit_fingerprint",
    "morgan_full",
    "morgan_scaffold",
    "maccs",
    "fcfp",
    "fcfp_count",
    "topological",
    "topological_count",
    "rdkit_count",
    "pattern",
    "layered",
    "estate",
    "erg",
    "shape_3d",
    "mordred_3d",
    "rism",
)

#: Default feature selection preserves the historical optional-dependency
#: contract. Mordred 3D is opt-in, even though it is a first-class family.
DEFAULT_FEATURE_FAMILIES: tuple[str, ...] = tuple(
    family for family in FEATURE_FAMILIES if family != "mordred_3d"
)

#: Column-name prefix of every family (unique, no prefix is a prefix of
#: another, so ``family_of_column`` is an exact inverse).
FAMILY_PREFIXES: dict[str, str] = {
    "descriptors": "desc_",
    "atompair_count": "apc_bit_",
    "ecfp": "ecfp_bit_",
    "ecfp3": "ecfp3_bit_",
    "avalon_count": "avalon_count_",
    "rdkit_fingerprint": "rdkit_bit_",
    "morgan_full": "morgan_full_bit_",
    "morgan_scaffold": "morgan_scaffold_bit_",
    "maccs": "maccs_bit_",
    "fcfp": "fcfp_bit_",
    "fcfp_count": "fcfp_count_",
    "topological": "topo_bit_",
    "topological_count": "topo_count_",
    "rdkit_count": "rdkit_count_",
    "pattern": "pattern_bit_",
    "layered": "layered_bit_",
    "estate": "estate_bit_",
    "erg": "erg_",
    "shape_3d": "d3d_",
    "mordred_3d": "mordred3d_",
    "rism": "rism_",
}

#: Fold length of the sparse atom-pair count fingerprint.
ATOMPAIR_BITS = 2048
#: Bit length of the ECFP (Morgan, radius 2) binary fingerprint.
ECFP_BITS = 2048
#: Bit length of the radius-3 ECFP fingerprint (``Ml/D2.py``'s own R3
#: twin -- the dual-radius story the upload trained its D2 model on).
ECFP3_BITS = 2048
#: Morgan radius of the :data:`ecfp3` family.
ECFP3_RADIUS = 3
#: Bit length of the Avalon count fingerprint (the rar's 512-bit choice).
AVALON_BITS = 512
#: Bit length of the path-based RDKit fingerprint.
RDKIT_FP_BITS = 2048
#: Bit length of both Morgan bit fingerprints (full molecule and scaffold).
MORGAN_BITS = 2048
#: Morgan fingerprint radius (ECFP-style).
MORGAN_RADIUS = 2

#: Bit length of the MACCS structure-key fingerprint (RDKit's fixed 167
#: SMARTS keys).
MACCS_BITS = 167
#: Bit length of the FCFP (feature-invariant Morgan) fingerprint, both
#: the bit and the count flavour.
FCFP_BITS = 2048
#: Bit length of the topological-torsion fingerprint, both flavours
#: (datamol's 'topological' -- the 4-atom torsion generator).
TOPOLOGICAL_BITS = 2048
#: Bit length of the pattern fingerprint (substructure screening bits).
PATTERN_BITS = 2048
#: Bit length of the layered fingerprint.
LAYERED_BITS = 2048
#: Length of the E-State fingerprint: the 79 atom-type counts of
#: ``Chem.EState.Fingerprinter.FingerprintMol`` (NOT the twin E-State
#: SUMS vector).
ESTATE_BITS = 79
#: Length of the ERG (extended-connectivity reduced graph) fingerprint
#: -- 315 on this RDKit build (2026.09.1), checked per molecule.
ERG_BITS = 315
#: Number of 3D shape descriptor columns (the ``shape_3d`` family; see
#: :data:`pharmaml.chem.descriptors.D3D_COLUMNS`).
D3D_DESCRIPTOR_COUNT = 9

#: Mordred 3D width is package-discovered (no frozen constant): the
#: exact ordered descriptor inventory is supplied by features.py.

#: Number of RISM-KH solvation descriptor columns (see
#: :data:`pharmaml.chem.rism.RISM_DESCRIPTORS`).
RISM_DESCRIPTOR_COUNT = 10

#: Width of every family, keyed by family name.
_FAMILY_BITS: dict[str, int] = {
    "atompair_count": ATOMPAIR_BITS,
    "ecfp": ECFP_BITS,
    "ecfp3": ECFP3_BITS,
    "avalon_count": AVALON_BITS,
    "rdkit_fingerprint": RDKIT_FP_BITS,
    "morgan_full": MORGAN_BITS,
    "morgan_scaffold": MORGAN_BITS,
    "maccs": MACCS_BITS,
    "fcfp": FCFP_BITS,
    "fcfp_count": FCFP_BITS,
    "topological": TOPOLOGICAL_BITS,
    "topological_count": TOPOLOGICAL_BITS,
    "rdkit_count": RDKIT_FP_BITS,
    "pattern": PATTERN_BITS,
    "layered": LAYERED_BITS,
    "estate": ESTATE_BITS,
    "erg": ERG_BITS,
    "shape_3d": D3D_DESCRIPTOR_COUNT,
    "rism": RISM_DESCRIPTOR_COUNT,
}

#: Reference bit lengths recorded by :func:`selection_metadata` (the
#: seventeen fingerprint families; ``descriptors``, ``shape_3d`` and
#: ``rism`` are descriptor families, covered by ``families_computed``
#: instead).
_FINGERPRINT_SIZES: dict[str, int] = {
    "ecfp": ECFP_BITS,
    "ecfp3": ECFP3_BITS,
    "rdkit_fingerprint": RDKIT_FP_BITS,
    "morgan_full": MORGAN_BITS,
    "morgan_scaffold": MORGAN_BITS,
    "avalon_count": AVALON_BITS,
    "atompair_count": ATOMPAIR_BITS,
    "maccs": MACCS_BITS,
    "fcfp": FCFP_BITS,
    "fcfp_count": FCFP_BITS,
    "topological": TOPOLOGICAL_BITS,
    "topological_count": TOPOLOGICAL_BITS,
    "rdkit_count": RDKIT_FP_BITS,
    "pattern": PATTERN_BITS,
    "layered": LAYERED_BITS,
    "estate": ESTATE_BITS,
    "erg": ERG_BITS,
}

#: Column names of the ``shape_3d`` family: the nine
#: :data:`pharmaml.chem.descriptors.D3D_COLUMNS` names, snake_cased and
#: re-prefixed with ``d3d_`` so the frame vocabulary stays one flat
#: prefix namespace (``RadiusOfGyration`` -> ``d3d_radius_of_gyration``).
_D3D_FAMILY_COLUMNS: tuple[str, ...] = (
    "d3d_asphericity",
    "d3d_eccentricity",
    "d3d_pmi1",
    "d3d_pmi2",
    "d3d_pmi3",
    "d3d_radius_of_gyration",
    "d3d_spherocity_index",
    "d3d_npr1",
    "d3d_npr2",
)

_RANK_METHODS: tuple[str, ...] = ("auto", "random_forest", "lightgbm", "variance")
_RANK_TASKS: tuple[str, ...] = ("auto", "classification", "regression")

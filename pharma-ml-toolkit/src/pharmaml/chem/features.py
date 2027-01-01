"""Multi-family molecular feature factory: compute, rank, select.

Upgrades the uploaded ``Descriptor classification.py`` /
``Descriptor regression.py`` scripts into a tested library module.  The
originals computed 7 feature families side by side (~10,800 columns per
molecule), ranked them with a fitted model, then kept the top-K features
through a two-layer selection; this module keeps that pipeline but replaces
the notebook glue with explicit contracts:

* **One vocabulary.**  :data:`FEATURE_FAMILIES` fixes the canonical family
  order and :data:`FAMILY_PREFIXES` the column naming, so a feature frame
  is always ``desc_*`` + ``apc_bit_*`` + ``ecfp_bit_*`` +
  ``ecfp3_bit_*`` + ``avalon_count_*`` + ``rdkit_bit_*`` +
  ``morgan_full_bit_*`` + ``morgan_scaffold_bit_*`` + the ten
  ``fak_ml.ipynb`` fingerprint families (``maccs_bit_*``, ``fcfp_bit_*``,
  ``fcfp_count_*``, ``topo_bit_*``, ``topo_count_*``, ``rdkit_count_*``,
  ``pattern_bit_*``, ``layered_bit_*``, ``estate_bit_*``, ``erg_*``) +
  ``d3d_*`` + the opt-in ``mordred3d_*`` + ``rism_*`` (thirteen 2048-bit
  blocks + 512 + 167 + 79 + 315 + the current RDKit property list + nine
  RDKit shape descriptors + the installed Mordred 3D descriptor inventory
  (213 on Mordred 1.2.0) + ten 3D-RISM-KH solvation descriptors -- more
  than 27,000 columns in total).  The ``ecfp3`` family (radius-3 Morgan, the
  ``Ml/D2.py`` upload's own R3 half of its dual-radius fingerprints)
  and the ten ``fak_ml.ipynb`` families (cell 40's 16 datamol
  fingerprint types minus the six the vocabulary already carried) join
  as first-class citizens; the ``shape_3d`` family (``xxx.ipynb`` cell
  6's 3D block: ETKDGv3 conformers, MMFF94s->UFF fallback, 9
  rdMolDescriptors shape descriptors), the opt-in ``mordred_3d`` family
  (Mordred WHIM/RDF and other 3D-only descriptors), and ``rism`` close
  the frame as three separately named 3D descriptor families.
* **Failure accounting instead of silent drops.**  Molecules that fail to
  parse or compute are dropped from the frame and recorded with their
  original row index in :class:`FeatureReport`; the Murcko-scaffold
  family deliberately keeps zero rows (an acyclic molecule has an *empty*
  scaffold, which is a zero fingerprint, not a failure), and the
  ``shape_3d`` and ``mordred_3d`` families keep NaN rows for molecules
  whose 3D pipeline fails -- each failed family gets an all-NaN block
  and is counted separately in ``family_failures``.
* **Modern RDKit calls.**  The atom-pair count fingerprint comes from
  ``rdFingerprintGenerator`` sparse counts folded modulo 2048 (the
  deprecated ``GetAtomPairFingerprint`` and the rar's datamol dependency
  are both gone); the Murcko scaffold uses
  ``MurckoScaffold.GetScaffoldForMol`` (the rar's ``GetMurckoScaffold``
  no longer exists in RDKit 2026.09); the ten ``fak_ml.ipynb`` families
  reproduce datamol's own ``fp.py`` mapping exactly, with three honest
  build notes: (1) datamol's 'topological' name maps to
  ``GetTopologicalTorsionGenerator`` (the 4-atom torsion fingerprint
  with ``countSimulation=True`` -- NOT the RDKit path fingerprint, a
  first draft here confused the two; the torsion bits are verified
  byte-exact against ``dm.to_fp(fp_type='topological')``);
  (2) datamol's 'rdkit-count' carries ``numBitsPerFeature=1`` while the
  bit flavour 'rdkit' uses 2 -- the count family must halve its naive
  generator counts to match (aspirin: 301 features, not the 602 a
  default generator double-counts); (3) the generator objects expose no
  ``GetCountFingerprintAsBitVect`` on RDKit 2026.09, so the folded count
  vectors arrive as ``GetCountFingerprintAsNumPy``.
* **Strictly optional LightGBM.**  :func:`rank_features` imports lightgbm
  lazily and falls back to random forests when it is not installed, so
  this module's import path needs only rdkit + numpy + pandas
  (scikit-learn is imported inside the ranking functions as well).
* **Two-layer selection with stable ties.**  Layer 1 keeps the columns at
  or above their family's median importance (the rar's per-family
  ``SelectFromModel(threshold='median')``); layer 2 takes the top-K by
  score, ties broken by frame column order for reproducibility.

Examples
--------
>>> from pharmaml.chem.features import (
...     compute_feature_frame, family_of_column, rank_features,
...     select_top_features, selection_metadata)

>>> frame, report = compute_feature_frame(["CCO"], families=("descriptors",))
>>> (frame.shape[0], round(float(frame["desc_amw"].iloc[0]), 2))  # RDKit amw
(1, 46.07)
>>> report.smiles, report.dropped, report.n_valid
(['CCO'], [], 1)

>>> frame, report = compute_feature_frame(["CCO"], families=("ecfp", "avalon_count"))
>>> frame.shape, report.total_columns
((1, 2560), 2560)
>>> (frame.columns[0], frame.columns[2048], frame.columns[-1])
('ecfp_bit_0', 'avalon_count_0', 'avalon_count_511')

>>> frame, report = compute_feature_frame(
...     ["CCO", "not_a_smiles", "CCC"], families=("ecfp",))
>>> list(frame.index), report.smiles      # invalid row dropped + recorded
([0, 2], ['CCO', 'CCC'])
>>> report.dropped
[(1, 'not_a_smiles')]

>>> compute_feature_frame([], families=("ecfp",))
Traceback (most recent call last):
...
ValueError: smiles is empty -- pass at least one SMILES string
>>> compute_feature_frame(["CCO"], families=("ecfp", "typo"))
Traceback (most recent call last):
...
ValueError: unknown feature family 'typo'; valid families are: descriptors, atompair_count, ecfp, ecfp3, avalon_count, rdkit_fingerprint, morgan_full, morgan_scaffold, maccs, fcfp, fcfp_count, topological, topological_count, rdkit_count, pattern, layered, estate, erg, shape_3d, mordred_3d, rism
>>> compute_feature_frame(["CCO"], families=())
Traceback (most recent call last):
...
ValueError: families is empty -- pass at least one family name

>>> (family_of_column("desc_exactmw"), family_of_column("ecfp_bit_17"))
('descriptors', 'ecfp')
>>> family_of_column("ecfp3_bit_2047")
'ecfp3'
>>> family_of_column("maccs_bit_166")
'maccs'
>>> family_of_column("d3d_pmi1")
'shape_3d'
>>> family_of_column("SMILES")
Traceback (most recent call last):
...
ValueError: unknown feature-column prefix in 'SMILES'; columns must start with one of: desc_, apc_bit_, ecfp_bit_, ecfp3_bit_, avalon_count_, rdkit_bit_, morgan_full_bit_, morgan_scaffold_bit_, maccs_bit_, fcfp_bit_, fcfp_count_, topo_bit_, topo_count_, rdkit_count_, pattern_bit_, layered_bit_, estate_bit_, erg_, d3d_, mordred3d_, rism_

>>> frame, report = compute_feature_frame(
...     ["CCO"], families=("maccs", "estate", "erg", "shape_3d"))
>>> report.families                     # the fak_ml widths on this build
{'maccs': 167, 'estate': 79, 'erg': 315, 'shape_3d': 9}
>>> (frame.columns[0], frame.columns[-1])
('maccs_bit_0', 'd3d_npr2')
>>> float(frame["d3d_pmi1"].iloc[0]) > 0.0    # ethanol embeds & optimises
True

>>> frame, report = compute_feature_frame(["CCCCCCCC"], families=("morgan_scaffold",))
>>> (frame.shape, float(frame.iloc[0].sum()), report.n_valid)   # acyclic: kept
((1, 2048), 0.0, 1)

>>> import numpy as np, pandas as pd
>>> variance_frame = pd.DataFrame({
...     "f_informative": [0, 1, 2, 3, 4],
...     "f_noise": [1, -1, 1, -1, 1],
...     "f_constant": [5, 5, 5, 5, 5]})
>>> scores = rank_features(variance_frame)
>>> (scores.index.tolist(), float(scores["f_informative"]), float(scores["f_constant"]))
(['f_informative', 'f_noise', 'f_constant'], 2.5, 0.0)

>>> x = np.arange(20, dtype=float)
>>> model_frame = pd.DataFrame({
...     "f_informative": x,
...     "f_noise": np.tile([1.0, -1.0], 10),
...     "f_constant": np.full(20, 7.0)})
>>> scores = rank_features(model_frame, 3.0 * x, method="random_forest")
>>> (scores.index[0], float(scores["f_constant"]))
('f_informative', 0.0)

>>> selection_frame = pd.DataFrame(np.zeros((3, 6)), columns=[
...     "desc_a", "desc_b", "desc_c", "ecfp_bit_0", "ecfp_bit_1",
...     "morgan_full_bit_0"])
>>> scores = pd.Series({"desc_a": 0.10, "desc_b": 0.50, "desc_c": 0.30,
...                     "ecfp_bit_0": 0.40, "ecfp_bit_1": 0.20,
...                     "morgan_full_bit_0": 0.35})
>>> selection = select_top_features(selection_frame, scores, k=3, method="demo")
>>> selection.selected
['desc_b', 'ecfp_bit_0', 'morgan_full_bit_0']
>>> selection.family_counts
{'descriptors': 1, 'ecfp': 1, 'morgan_full': 1}

>>> frame, report = compute_feature_frame(
...     ["CCO", "not_a_smiles"], families=("ecfp",))
>>> scores = pd.Series(1.0, index=frame.columns)
>>> selection = select_top_features(frame, scores, k=2)
>>> meta = selection_metadata(selection, report, k=2)
>>> sorted(meta)
['descriptor_names', 'dropped', 'families_computed', 'family_counts', 'fingerprint_sizes', 'k_requested', 'method', 'n_molecules', 'selected_features', 'total_features']
>>> (meta["dropped"], meta["n_molecules"], meta["fingerprint_sizes"])
([[1, 'not_a_smiles']], 1, {'ecfp': 2048})

(The r468 split: the module's selection half -- rank/select/metadata/
recalculate/variance + ``FeatureSelection`` + ``family_of_column`` -- now
lives in :mod:`pharmaml.chem.feature_select`, and the vocabulary block in
:mod:`pharmaml.chem._feature_vocab`; this hub re-exports both so the
public surface above is unchanged, the r465 catalog / r467 cli_commands
precedent.)
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, field as dataclass_field
from typing import Any

import numpy as np
import pandas as pd

from pharmaml.chem._feature_vocab import (
    _D3D_FAMILY_COLUMNS,
    _FAMILY_BITS,
    ATOMPAIR_BITS,
    AVALON_BITS,
    DEFAULT_FEATURE_FAMILIES,
    D3D_DESCRIPTOR_COUNT,
    ECFP3_BITS,
    ECFP3_RADIUS,
    ECFP_BITS,
    ERG_BITS,
    ESTATE_BITS,
    FAMILY_PREFIXES,
    FCFP_BITS,
    FEATURE_FAMILIES,
    LAYERED_BITS,
    MACCS_BITS,
    MORGAN_BITS,
    MORGAN_RADIUS,
    PATTERN_BITS,
    RDKIT_FP_BITS,
    RISM_DESCRIPTOR_COUNT,
    TOPOLOGICAL_BITS,
)
from pharmaml.chem.descriptors import require_rdkit
from pharmaml.chem.feature_select import (  # noqa: F401 -- pure re-export (the ml_plots precedent)
    FeatureSelection,
    VarianceFilterResult,
    family_of_column,
    filter_low_variance,
    rank_features,
    recalculate_selected_features,
    select_top_features,
    selection_metadata,
)
from pharmaml.exceptions import JobCancelled
from pharmaml.logger import get_logger

_LOG = get_logger(__name__)


__all__ = [
    "ATOMPAIR_BITS",
    "AVALON_BITS",
    "D3D_DESCRIPTOR_COUNT",
    "DEFAULT_FEATURE_FAMILIES",
    "ECFP3_BITS",
    "ECFP3_RADIUS",
    "ECFP_BITS",
    "ERG_BITS",
    "ESTATE_BITS",
    "FAMILY_PREFIXES",
    "FCFP_BITS",
    "FEATURE_FAMILIES",
    "FeatureConfig",
    "FeatureReport",
    "FeatureSelection",
    "LAYERED_BITS",
    "MACCS_BITS",
    "MORGAN_BITS",
    "MORGAN_RADIUS",
    "PATTERN_BITS",
    "RDKIT_FP_BITS",
    "RISM_DESCRIPTOR_COUNT",
    "TOPOLOGICAL_BITS",
    "VarianceFilterResult",
    "compute_feature_frame",
    "descriptor_catalog",
    "family_estimate",
    "family_of_column",
    "filter_low_variance",
    "mordred_3d_descriptor_names",
    "rank_features",
    "select_top_features",
    "selection_metadata",
]


#: (part8 Phase D) process-wide ``GetAvailableProperties`` cache.
_DESCRIPTOR_NAMES_CACHE: tuple[str, ...] | None = None


@dataclass(frozen=True, slots=True)
class FeatureReport:
    """Audit record for one :func:`compute_feature_frame` run.

    Attributes
    ----------
    smiles:
        SMILES of every molecule that produced a feature row, in row order
        (matches the frame's ``original_index`` order).
    dropped:
        ``(row, smiles)`` pairs for molecules that failed to parse or
        compute, with the ORIGINAL input row index -- align a target
        column against the frame index plus these rows.
    families:
        Mapping family name -> number of columns produced, in canonical
        :data:`FEATURE_FAMILIES` order (only the requested families
        appear).
    family_failures:
        (part27 Phase 9) Mapping family name -> the number of KEPT rows
        whose block for that family is entirely NaN -- the per-family
        honest failure accounting (the ``shape_3d``, ``mordred_3d`` and
        ``rism`` families keep a failed 3D row as all-NaN instead of
        dropping it, and this count makes that visible per family).  Zero for
        every family whose computers either compute finite values or
        raise (a raised molecule is a ``dropped`` row, never a silent
        NaN).
    """

    smiles: list[str]
    dropped: list[tuple[int, str]]
    families: dict[str, int]
    family_failures: dict[str, int] = dataclass_field(default_factory=dict)

    @property
    def total_columns(self) -> int:
        """Total number of feature columns across all computed families."""
        return sum(self.families.values())

    @property
    def n_valid(self) -> int:
        """Number of molecules that produced a feature row."""
        return len(self.smiles)


def _as_smiles_list(smiles: Iterable[str] | pd.Series, arg_name: str) -> list[str]:
    """Materialise a SMILES sequence once; reject a bare string.

    ``compute_feature_frame("CCO")`` would otherwise iterate the string
    character-by-character into three single-atom "molecules" (the same
    trap :mod:`pharmaml.chem.descriptors` guards against).
    """
    if isinstance(smiles, str):
        preview = smiles if len(smiles) <= 40 else smiles[:40] + "..."
        # ValueError (not TypeError) by contract: the API's error currency.
        raise ValueError(  # noqa: TRY004 — the contract pins ValueError
            f"{arg_name} must be a list or pandas.Series of SMILES strings, not a "
            f"single string (got {preview!r}); wrap it in a list to compute "
            "one molecule"
        )
    return list(smiles)


def _descriptor_computer() -> tuple[list[str], Callable[[Any], np.ndarray]]:
    """Descriptor family: every RDKit available property, ``desc_``-prefixed."""
    from rdkit.Chem import rdMolDescriptors

    property_names = list(rdMolDescriptors.Properties.GetAvailableProperties())
    property_getter = rdMolDescriptors.Properties(property_names)

    def descriptor_vector(mol: Any) -> np.ndarray:
        # NaN property values (if RDKit ever emits them) are preserved --
        # filling happens only inside rank_features, by contract.
        return np.asarray(property_getter.ComputeProperties(mol), dtype=float)

    return property_names, descriptor_vector


def _atompair_computer() -> Callable[[Any], np.ndarray]:
    """Atom-pair family: sparse counts folded modulo 2048 (count semantics)."""
    from rdkit.Chem import rdFingerprintGenerator

    atompair_generator = rdFingerprintGenerator.GetAtomPairGenerator()

    def atompair_vector(mol: Any) -> np.ndarray:
        vector = np.zeros(ATOMPAIR_BITS, dtype=float)
        sparse = atompair_generator.GetSparseCountFingerprint(mol)
        for index, count in sparse.GetNonzeroElements().items():
            vector[index % ATOMPAIR_BITS] += count
        return vector

    return atompair_vector


def _avalon_computer() -> Callable[[Any], np.ndarray]:
    """Avalon family: the 512-bit Avalon count fingerprint."""
    from rdkit.Avalon import pyAvalonTools

    def avalon_vector(mol: Any) -> np.ndarray:
        vector = np.zeros(AVALON_BITS, dtype=float)
        counts = pyAvalonTools.GetAvalonCountFP(mol, nBits=AVALON_BITS)
        for index, count in counts.GetNonzeroElements().items():
            vector[index % AVALON_BITS] += count
        return vector

    return avalon_vector


def _onbits_vector(fingerprint: Any, n_bits: int) -> np.ndarray:
    """Dense float vector of an ``ExplicitBitVect`` (1.0 on set positions)."""
    vector = np.zeros(n_bits, dtype=float)
    for index in fingerprint.GetOnBits():
        vector[index] = 1.0
    return vector


def _countfold_vector(fingerprint: Any, n_bits: int) -> np.ndarray:
    """Dense float COUNT vector of a ``UIntSparseIntVect`` folded to ``n_bits``.

    (part8 Phase D) the count flavour of the Morgan families: each
    sparse position contributes its COUNT (not 1.0) at ``index %
    n_bits`` -- the same fold ``GetCountFingerprint``'s ``fpSize``
    performs, spelled explicitly so the width always matches the
    requested ``morgan_bits``.
    """
    vector = np.zeros(n_bits, dtype=float)
    for index, count in fingerprint.GetNonzeroElements().items():
        vector[int(index) % n_bits] += float(count)
    return vector


def _morgan_computer(
    radius: int = MORGAN_RADIUS,
    bits: int = MORGAN_BITS,
    as_counts: bool = False,
    include_chirality: bool = False,
) -> Callable[[Any], np.ndarray]:
    """Morgan family: configurable radius/bits (part8 Phase D).

    Historical defaults reproduce the ``MORGAN_RADIUS``/``MORGAN_BITS``
    bit vector exactly; ``as_counts`` emits unbounded-count semantics
    (``GetMorganCountFingerprint`` folded to ``bits``) for the families
    with a count flavour.  (B-5, part12 Phase 2) ``include_chirality``
    passes ``includeChirality`` through to the RDKit generator — the
    default ``False`` keeps the historical vectors byte-identical.
    """
    from rdkit.Chem import rdMolDescriptors

    if as_counts:
        count_fn = getattr(
            rdMolDescriptors, "GetHashedMorganFingerprint", None
        )
        assert count_fn is not None, (
            "rdkit must provide GetHashedMorganFingerprint for count mode"
        )

        def morgan_count_vector(mol: Any) -> np.ndarray:
            fingerprint = count_fn(
                mol, radius=radius, nBits=bits,
                useChirality=include_chirality,
            )
            return _countfold_vector(fingerprint, bits)

        return morgan_count_vector

    def morgan_vector(mol: Any) -> np.ndarray:
        # The legacy GetMorganFingerprintAsBitVect call is deliberate: it
        # matches pharmaml.chem.descriptors.compute_fingerprints.  Spelled
        # through rdMolDescriptors (the defining module) instead of AllChem's
        # re-export so mypy resolves the attribute the same way.  The
        # binding's own spelling is useChirality (the generator API's is
        # includeChirality -- both mean the same RDKit flag).
        fingerprint = rdMolDescriptors.GetMorganFingerprintAsBitVect(
            mol, radius=radius, nBits=bits,
            useChirality=include_chirality,
        )
        return _onbits_vector(fingerprint, bits)

    return morgan_vector


def _ecfp3_computer(
    radius: int = ECFP3_RADIUS,
    bits: int = ECFP3_BITS,
    as_counts: bool = False,
    include_chirality: bool = False,
) -> Callable[[Any], np.ndarray]:
    """ECFP3 family: configurable radius/bits (part8 Phase D override).

    The upload's dual-radius fingerprints were Morgan radius 2 (4096
    bits) + radius 3 (2048 bits); this family reproduces the R3 half
    at the toolkit's own 2048-bit width, capturing the wider atom
    environments radius 2 cannot see.  Same modern
    ``rdMolDescriptors`` spelling as :func:`_morgan_computer`.
    """
    from rdkit.Chem import rdMolDescriptors

    if as_counts:
        count_fn = getattr(
            rdMolDescriptors, "GetHashedMorganFingerprint", None
        )
        assert count_fn is not None, (
            "rdkit must provide GetHashedMorganFingerprint for count mode"
        )

        def ecfp3_count_vector(mol: Any) -> np.ndarray:
            fingerprint = count_fn(
                mol, radius=radius, nBits=bits,
                useChirality=include_chirality,
            )
            return _countfold_vector(fingerprint, bits)

        return ecfp3_count_vector

    def ecfp3_vector(mol: Any) -> np.ndarray:
        fingerprint = rdMolDescriptors.GetMorganFingerprintAsBitVect(
            mol, radius=radius, nBits=bits,
            useChirality=include_chirality,
        )
        return _onbits_vector(fingerprint, bits)

    return ecfp3_vector


# ---------------------------------------------------------------------
# The ten fak_ml.ipynb families (cell 40's datamol fingerprint types)
# ---------------------------------------------------------------------


def _maccs_computer() -> Callable[[Any], np.ndarray]:
    """MACCS family: the fixed 167 structure-key bits."""
    from rdkit import DataStructs
    from rdkit.Chem import rdMolDescriptors

    def maccs_vector(mol: Any) -> np.ndarray:
        fingerprint = rdMolDescriptors.GetMACCSKeysFingerprint(mol)
        # DataStructs.ConvertToNumpyArray fills an existing 1-D array
        # (the descriptors module's own MACCS path).
        buffer = np.zeros(MACCS_BITS, dtype=np.uint8)
        DataStructs.ConvertToNumpyArray(fingerprint, buffer)
        return buffer.astype(float)

    return maccs_vector


def _fcfp_generator(
    radius: int = MORGAN_RADIUS,
    bits: int = FCFP_BITS,
    include_chirality: bool = False,
) -> Any:
    """The feature-invariant Morgan generator (configurable, part8 Phase D).

    ``GetMorganFeatureAtomInvGen`` swaps the connectivity invariants
    for Gasteiger-Marsili feature labels (donor/acceptor/aromatic/...)
    -- the FCFP/ECFC distinction in the fak_ml notebook's own spelling.
    (B-5, part12 Phase 2) ``include_chirality`` passes through to the
    generator's own parameter (the historical default stays ``False``).
    """
    from rdkit.Chem import rdFingerprintGenerator

    return rdFingerprintGenerator.GetMorganGenerator(
        radius=radius,
        fpSize=bits,
        includeChirality=include_chirality,
        useBondTypes=True,
        atomInvariantsGenerator=rdFingerprintGenerator.GetMorganFeatureAtomInvGen(),
    )


def _fcfp_computer(generator: Any) -> Callable[[Any], np.ndarray]:
    """FCFP family: feature-invariant Morgan bits (the generator's width).

    The width rides the GENERATOR's own configured ``fpSize`` (the
    part8 Phase D ``morgan_bits`` override reaches it through
    :func:`_fcfp_generator`); the historical default generator still
    answers the 2048-bit vector byte for byte.  (r785 fix: the vector
    used to be padded to the hard-coded ``FCFP_BITS`` regardless, so a
    catalog selection with a narrower ``n_bits`` produced a
    width-mismatched frame.)
    """

    def fcfp_vector(mol: Any) -> np.ndarray:
        fingerprint = generator.GetFingerprint(mol)
        return _onbits_vector(fingerprint, fingerprint.GetNumBits())

    return fcfp_vector


def _fcfp_count_computer(generator: Any) -> Callable[[Any], np.ndarray]:
    """FCFP count family: folded feature-invariant Morgan counts (2048).

    ``GetCountFingerprintAsNumPy`` is this build's spelling of the
    folded count vector (the generator object carries no
    ``GetCountFingerprintAsBitVect`` on RDKit 2026.09).
    """

    def fcfp_count_vector(mol: Any) -> np.ndarray:
        return np.asarray(generator.GetCountFingerprintAsNumPy(mol), dtype=float)

    return fcfp_count_vector


def _torsion_generator() -> Any:
    """The topological-torsion generator (datamol's 'topological').

    The fak_ml notebook benchmarks ``dm.to_fp(fp_type='topological')``;
    datamol's own ``fp.py`` maps that name to
    ``rdFingerprintGenerator.GetTopologicalTorsionGenerator`` -- the
    4-atom torsion fingerprint with ``countSimulation=True`` -- NOT the
    RDKit path fingerprint (a first draft here made that mistake; the
    torsion generator reproduces datamol's bits byte-exactly, verified
    on ethanol and aspirin).  Both the ``topological`` and
    ``topological_count`` families ride this generator with datamol's
    exact default arguments.
    """
    from rdkit.Chem import rdFingerprintGenerator

    return rdFingerprintGenerator.GetTopologicalTorsionGenerator(
        includeChirality=False,
        torsionAtomCount=4,
        countSimulation=True,
        countBounds=None,
        fpSize=TOPOLOGICAL_BITS,
        atomInvariantsGenerator=None,
    )


def _rdkit_count_generator() -> Any:
    """The RDKit path generator at ONE bit per feature (datamol's count).

    datamol's ``rdkit-count`` default is ``numBitsPerFeature=1`` (the
    bit flavour 'rdkit' uses 2) -- the count vector therefore counts
    each PATH once instead of double-counting its two set bits, which
    is why a naive ``GetRDKitFPGenerator(fpSize=2048)`` count comes out
    at exactly twice datamol's (aspirin: 602 vs 301 -- probed).  This
    generator reproduces the notebook's numbers exactly.
    """
    from rdkit.Chem import rdFingerprintGenerator

    return rdFingerprintGenerator.GetRDKitFPGenerator(
        fpSize=RDKIT_FP_BITS, numBitsPerFeature=1
    )


def _generator_bit_computer(generator: Any, bits: int) -> Callable[[Any], np.ndarray]:
    """Bit-vector computer over an ``rdFingerprintGenerator`` generator."""

    def bit_vector(mol: Any) -> np.ndarray:
        return _onbits_vector(generator.GetFingerprint(mol), bits)

    return bit_vector


def _generator_count_computer(generator: Any) -> Callable[[Any], np.ndarray]:
    """Count-vector computer over an ``rdFingerprintGenerator`` generator.

    The count flavour shares the honest build note of
    :func:`_fcfp_count_computer` (``GetCountFingerprintAsNumPy``).
    """

    def count_vector(mol: Any) -> np.ndarray:
        return np.asarray(generator.GetCountFingerprintAsNumPy(mol), dtype=float)

    return count_vector


def _pattern_computer() -> Callable[[Any], np.ndarray]:
    """Pattern family: the substructure-screening pattern bits (2048)."""
    from rdkit import Chem

    def pattern_vector(mol: Any) -> np.ndarray:
        fingerprint = Chem.PatternFingerprint(mol, fpSize=PATTERN_BITS)
        return _onbits_vector(fingerprint, PATTERN_BITS)

    return pattern_vector


def _layered_computer() -> Callable[[Any], np.ndarray]:
    """Layered family: the layered (multi-property path) bits (2048)."""
    from rdkit import Chem

    def layered_vector(mol: Any) -> np.ndarray:
        fingerprint = Chem.LayeredFingerprint(mol, fpSize=LAYERED_BITS)
        return _onbits_vector(fingerprint, LAYERED_BITS)

    return layered_vector


def _estate_computer() -> Callable[[Any], np.ndarray]:
    """E-State family: the 79 atom-type COUNTS as float.

    ``Chem.EState.Fingerprinter.FingerprintMol`` returns ``(counts,
    sums)``; this family keeps the COUNTS vector (the honest choice to
    document: the E-State fingerprint IS 79 atom-type counts) and leaves
    the twin E-State SUMS vector unshipped.  Entries are small
    non-negative integers -- 0/1 for most molecules, higher when an
    atom environment repeats -- cast to float like every other family;
    the ``estate_bit_`` prefix follows the notebook's own family name.
    """
    from rdkit.Chem.EState import Fingerprinter

    def estate_vector(mol: Any) -> np.ndarray:
        counts, _sums = Fingerprinter.FingerprintMol(mol)
        return np.asarray(counts, dtype=float)

    return estate_vector


def _erg_computer() -> Callable[[Any], np.ndarray]:
    """ERG family: the reduced-graph fingerprint (315 on this build).

    ``rdReducedGraphs.GetErGFingerprint`` returns a float vector of
    extended-connectivity reduced-graph contributions.  Exotic
    molecules can yield +/-inf; those cells become NaN (preserved per
    the frame contract -- :func:`rank_features` fills with 0) instead
    of poisoning the whole column.
    """
    from rdkit.Chem import rdReducedGraphs

    def erg_vector(mol: Any) -> np.ndarray:
        fingerprint = np.asarray(rdReducedGraphs.GetErGFingerprint(mol), dtype=float)
        if fingerprint.shape != (ERG_BITS,):
            raise ValueError(
                f"ERG fingerprint has length {fingerprint.shape[0]}, expected {ERG_BITS}"
            )
        return np.where(np.isfinite(fingerprint), fingerprint, np.nan)

    return erg_vector


def _shape3d_computer(n_conformers: int = 3) -> Callable[[Any], np.ndarray]:
    """3D shape family: the nine ``d3d_*`` descriptors per molecule.

    The ``shape_3d`` family (``xxx.ipynb`` cell 6's 3D block:
    ETKDGv3 conformers at the fixed seed 42, MMFF94s->UFF fallback, 9
    rdMolDescriptors shape descriptors) rides
    :func:`pharmaml.chem.descriptors._shape_vector`.  A molecule whose
    3D pipeline fails keeps its ROW as an all-NaN vector -- the
    notebook's failed-molecule behaviour -- instead of a drop.
    """
    from pharmaml.chem.descriptors import _shape_computer

    return _shape_computer(n_conformers)


_MORDRED_3D_NAMES_CACHE: tuple[str, ...] | None = None


def mordred_3d_descriptor_names() -> tuple[str, ...]:
    """Return Mordred's exact ordered 3D descriptor inventory.

    This is intentionally separate from the 2D Mordred descriptor set:
    ``Calculator(..., ignore_3D=True)`` remains unchanged. The names
    are discovered from the installed package so estimates and model
    provenance cannot rely on a stale, hard-coded descriptor width.
    """
    global _MORDRED_3D_NAMES_CACHE
    if _MORDRED_3D_NAMES_CACHE is None:
        try:
            # Mordred 1.2.0 still imports distutils on Python 3.12. Importing
            # setuptools first activates its maintained distutils compatibility
            # shim; PyInstaller then collects the same modules into the sidecar.
            import setuptools  # noqa: F401

            from mordred import Calculator, descriptors
        except ImportError as exc:
            from pharmaml.exceptions import DependencyError

            raise DependencyError(
                "Mordred is required for the mordred_3d feature family. "
                "Install it with `pip install 'pharmaml[chem]'` or use the Windows Studio installer."
            ) from exc
        try:
            all_descriptors = Calculator(descriptors, ignore_3D=False).descriptors
            names = tuple(
                str(descriptor)
                for descriptor in all_descriptors
                if bool(getattr(descriptor, "require_3D", False))
            )
        except Exception as exc:
            from pharmaml.exceptions import DependencyError

            raise DependencyError(
                f"Unable to inspect the installed Mordred 3D descriptor inventory: {exc}"
            ) from exc
        if not names or len(names) != len(set(names)):
            from pharmaml.exceptions import DependencyError

            raise DependencyError(
                "The installed Mordred package returned an empty or non-unique "
                "3D descriptor inventory; the mordred_3d family is unavailable."
            )
        _MORDRED_3D_NAMES_CACHE = names
    return _MORDRED_3D_NAMES_CACHE


def _mordred3d_computer(
    n_conformers: int,
) -> tuple[list[str], Callable[[Any], np.ndarray]]:
    """Build a thread-local Mordred 3D calculator with NaN failure semantics.

    Mordred calculators and descriptor instances retain mutable per-call
    caches/context. Each Joblib worker therefore creates its own descriptor
    instances and calculator; sharing only a thread-local Calculator object
    would still race if it reused Descriptor instances from another worker.
    """
    import threading

    from pharmaml.chem.descriptors import _prepare_3d_conformer

    try:
        from mordred import Calculator, descriptors
    except ImportError as exc:
        from pharmaml.exceptions import DependencyError

        raise DependencyError(
            "Mordred is required for the mordred_3d feature family. "
            "Install it with `pip install 'pharmaml[chem]'` or use the Windows Studio installer."
        ) from exc

    names = list(mordred_3d_descriptor_names())
    state = threading.local()

    def calculator_for_thread():
        calculator = getattr(state, "calculator", None)
        if calculator is None:
            # Create Descriptor instances in this thread; never reuse mutable
            # descriptor contexts created by another worker.
            all_descriptors = Calculator(descriptors, ignore_3D=False)
            selected = tuple(
                descriptor
                for descriptor in all_descriptors.descriptors
                if bool(getattr(descriptor, "require_3D", False))
            )
            calculator = Calculator(selected)
            if tuple(str(item) for item in calculator.descriptors) != tuple(names):
                raise RuntimeError(
                    "Mordred 3D descriptor inventory changed during worker setup"
                )
            state.calculator = calculator
        return calculator

    # Resolve package/runtime issues before scheduling worker molecules.
    calculator_for_thread()

    def mordred3d_vector(mol: Any) -> np.ndarray:
        calculator = calculator_for_thread()
        try:
            from rdkit import Chem

            mol_h = Chem.AddHs(Chem.Mol(mol))
            conf_id = _prepare_3d_conformer(mol_h, n_conformers)
            result = calculator(mol_h, id=conf_id)
            values = result.fill_missing().asdict()
            return np.asarray([values[name] for name in names], dtype=float)
        except Exception as exc:  # noqa: BLE001 — molecule-specific RDKit/Mordred failures
            _LOG.debug(
                "Mordred 3D computation failed (%s: %s)", type(exc).__name__, exc
            )
            return np.full(len(names), np.nan, dtype=float)

    return names, mordred3d_vector


def _morgan_scaffold_computer(
    morgan_vector: Callable[[Any], np.ndarray],
) -> Callable[[Any], np.ndarray]:
    """Scaffold family: Morgan bits of the Murcko scaffold (zero row if empty)."""
    from rdkit.Chem.Scaffolds import MurckoScaffold

    def scaffold_vector(mol: Any) -> np.ndarray:
        scaffold = MurckoScaffold.GetScaffoldForMol(mol)
        if scaffold.GetNumAtoms() == 0:
            # Acyclic molecule: the empty scaffold is NOT a failure -- the
            # contract keeps a zero row instead of dropping the molecule.
            return np.zeros(MORGAN_BITS, dtype=float)
        return morgan_vector(scaffold)

    return scaffold_vector



# -- (round 6, §13) resumable-checkpoint helpers --------------------------------
#
# The descriptor batch's "complete state" (§13's requirement before a
# Pause/Resume may exist): the per-row float vectors computed so far, the
# dropped (row, smiles) pairs, and the fingerprints that make a resume
# EXACT rather than assumed -- config (families/n_conformers) and dataset
# (the full input list).  Vectors ride as base64-packed float64 so the
# JSON round-trip is bit-exact (the numpy_neural `_b64_pack` contract).


def _pack_vector(array: np.ndarray) -> dict[str, object]:
    """One float vector -> a JSON-safe bit-exact ``{dtype, shape, data}``."""
    contiguous = np.ascontiguousarray(np.asarray(array, dtype=float))
    return {
        "dtype": str(contiguous.dtype),
        "shape": list(contiguous.shape),
        "data": base64.b64encode(contiguous.tobytes()).decode("ascii"),
    }


def _unpack_vector(payload: object) -> np.ndarray:
    """Rebuild one :func:`_pack_vector` payload into a fresh array."""
    if not isinstance(payload, dict):
        raise TypeError(f"packed vector must be a dict, got {type(payload).__name__}")
    dtype = np.dtype(str(payload["dtype"]))
    shape = tuple(int(dim) for dim in payload["shape"])
    raw = base64.b64decode(str(payload["data"]), validate=True)
    if raw and len(raw) != int(np.prod(shape)) * dtype.itemsize:
        raise ValueError("packed vector payload size mismatch")
    return np.frombuffer(raw, dtype=dtype).reshape(shape).copy()


def _batch_config_fingerprint(
    families: Sequence[str],
    n_conformers: int,
    width: int,
    columns: Sequence[str] = (),
) -> str:
    """SHA-256 over the family/config and exact ordered output-column contract."""
    blob = json.dumps(
        {
            "families": list(families),
            "n_conformers": int(n_conformers),
            "width": int(width),
            "columns": list(columns),
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def _batch_dataset_fingerprint(smiles_list: Sequence[str]) -> str:
    """SHA-256 over the exact input list -- a resume against different
    data is detected, not guessed at (the envelope rule 3, applied
    in-batch for callers with no on-disk input artifacts)."""
    digest = hashlib.sha256()
    for text in smiles_list:
        digest.update(text.encode("utf-8"))
        digest.update(b"\x00")  # delimiter: no concatenation ambiguity
    return digest.hexdigest()


# ---------------------------------------------------------------------
# (part8 Phase D) the structured feature-generation configuration
# ---------------------------------------------------------------------

#: The Morgan-style families a radius/bit-width override applies to.
#: Count-mode applies only to families with a count flavour.
_RADIUS_FAMILIES = ("ecfp", "ecfp3", "morgan_full", "morgan_scaffold", "fcfp")
_COUNT_FAMILIES = ("ecfp", "ecfp3", "morgan_full", "fcfp")


def descriptor_catalog() -> list[str]:
    """The exact ``descriptors``-family property names RDKit offers.

    One stable, importable answer for GUI pickers and config
    persistence: the names behind the ``desc_`` columns
    (:func:`rdMolDescriptors.Properties.GetAvailableProperties` at call
    time, order preserved).  Requires RDKit (the same guard as the
    family itself).
    """
    require_rdkit()

    names, _computer = _descriptor_computer()
    return list(names)


#: The knobs each family's computer actually consumes (part27 Phase 9 --
#: the family-aware control schema). A family absent from this table
#: consumes NONE of the request knobs. ``n_conformers`` bounds the
#: ETKDG embedding of ``shape_3d`` and ``mordred_3d``; ``descriptors`
#: subsets the ``descriptors`` family.
_FAMILY_CONTROLS: dict[str, tuple[str, ...]] = {
    "descriptors": ("descriptors",),
    "ecfp": ("morgan_radius", "morgan_bits", "as_counts", "include_chirality"),
    "ecfp3": ("morgan_radius", "morgan_bits", "as_counts", "include_chirality"),
    "morgan_full": (
        "morgan_radius", "morgan_bits", "as_counts", "include_chirality",
    ),
    "morgan_scaffold": ("morgan_radius", "morgan_bits", "include_chirality"),
    "fcfp": ("morgan_radius", "morgan_bits", "include_chirality"),
    "fcfp_count": ("morgan_radius", "include_chirality"),
    "shape_3d": ("n_conformers",),
    "mordred_3d": ("n_conformers",),
}

#: The two families whose computer embeds 3D geometry per molecule
#: (ETKDGv3 conformers + force-field relax) -- the honest cost class
#: the estimate reports instead of a fabricated wall-clock number.
_EXPENSIVE_FAMILIES: tuple[str, ...] = ("shape_3d", "mordred_3d", "rism")


def family_estimate(config: FeatureConfig, n_rows: int) -> dict[str, Any]:
    """part27 Phase 9 -- the pre-run plan estimate for one config.

    The planned widths come from the ENGINE's own :func:`_family_plan`
    -- the same column-building loop the compute runs -- so the answer
    is exact plan arithmetic, never an independent re-derivation that
    could drift from the real output.  Memory is the output frame's
    own dtype (float64, 8 bytes/cell) times columns times rows; the
    honest transient-copies note rides along (no fabricated
    wall-clock numbers -- the 3D families carry the
    ``expensive_per_molecule`` cost class instead).

    The per-family ``controls`` answer the family-aware schema
    requirement: which request knobs the family's computer actually
    consumes.  A fixed-width family answers an empty list -- it never
    claims the Morgan knobs.

    Examples
    --------
    >>> est = family_estimate(FeatureConfig(families=("ecfp", "maccs")), 100)
    >>> (est["columns"], est["families"]["maccs"]["width"])
    (2215, 167)
    >>> est["families"]["ecfp"]["controls"]
    ['as_counts', 'include_chirality', 'morgan_bits', 'morgan_radius']
    >>> est["families"]["maccs"]["controls"]
    []
    >>> est["families"]["maccs"]["columns_prefix"]
    'maccs_bit_'
    >>> est["estimated_bytes"] == 2215 * 100 * 8
    True
    >>> family_estimate(FeatureConfig(families=("ecfp",)), 0)
    Traceback (most recent call last):
        ...
    ValueError: n_rows must be a positive integer, got 0
    >>> est3d = family_estimate(FeatureConfig(families=("shape_3d", "rism")), 10)
    >>> [est3d["families"][f]["cost"] for f in ("shape_3d", "rism")]
    ['expensive_per_molecule', 'expensive_per_molecule']
    >>> family_estimate(FeatureConfig(families=("ecfp",), morgan_bits=1024), 5)["columns"]
    1024
    """
    if isinstance(n_rows, bool) or not isinstance(n_rows, int) or n_rows <= 0:
        raise ValueError(f"n_rows must be a positive integer, got {n_rows!r}")
    _computers, columns, family_widths = _family_plan(
        list(config.families), int(config.n_conformers), config=config
    )
    families_answer: dict[str, Any] = {}
    for family, width in family_widths.items():
        families_answer[family] = {
            "width": int(width),
            "columns_prefix": FAMILY_PREFIXES[family],
            "controls": sorted(_FAMILY_CONTROLS.get(family, ())),
            "cost": (
                "expensive_per_molecule"
                if family in _EXPENSIVE_FAMILIES
                else "linear"
            ),
        }
    total_columns = len(columns)
    # the plan's own self-consistency: the flat column list and the
    # per-family widths must agree exactly (they are built together).
    assert total_columns == sum(family_widths.values())
    return {
        "families": families_answer,
        "columns": int(total_columns),
        "n_rows": int(n_rows),
        "itemsize_bytes": 8,
        "estimated_bytes": int(total_columns) * int(n_rows) * 8,
        "note": (
            "arithmetic estimate: columns x rows x itemsize (the output "
            "frame's own float64); actual peak memory includes transient "
            "copies during computation. No wall-clock estimate is made -- "
            "shape_3d, mordred_3d and rism carry the expensive_per_molecule "
            "cost class (per-molecule 3D embedding)."
        ),
    }



@dataclass(slots=True, frozen=True)
class FeatureConfig:
    """A typed, validated feature-generation configuration (part8 §7.3).

    The single object that flows ``GUI → validation → backend feature
    generation → worker → DataFrame → feature metadata → export``.
    All fields default to the historical behaviour, so the legacy
    positional ``compute_feature_frame(smiles, families=..., n_jobs=...)``
    calls stay byte-identical (``config=None`` builds the default).

    Parameters
    ----------
    families:
        The feature families to compute (canonical order is applied by
        the backend regardless of request order).
    descriptors:
        Optional subset of the ``descriptors``-family property names
        (see :func:`descriptor_catalog`).  ``None``/empty = all
        properties (the historical behaviour).  Unknown names raise at
        validation time.
    morgan_radius:
        Radius override for the Morgan-style families (``ecfp``,
        ``ecfp3``, ``morgan_full``, ``morgan_scaffold``, ``fcfp``).
        Default 2 = the historical ``MORGAN_RADIUS``.
    morgan_bits:
        Fold length override for the same families.  Must be in
        ``(0, 65536]``; default 2048 = the historical ``MORGAN_BITS``.
    as_counts:
        When ``True`` the Morgan-style families with a count flavour
        (``ecfp``, ``ecfp3``, ``morgan_full``, ``fcfp``) emit COUNT
        vectors instead of binary bits (column names keep their
        ``*_bit_`` prefix -- the family vocabulary is fixed, only the
        values change semantics; this mirrors
        :func:`pharmaml.chem.descriptors.compute_fingerprints`).
    include_chirality:
        (B-5, part12 Phase 2) When ``True`` the Morgan-style families
        that own the parameter (``ecfp``, ``ecfp3``, ``morgan_full``,
        ``morgan_scaffold``, ``fcfp``, ``fcfp_count``) pass
        ``includeChirality`` to the RDKit generator so
        stereochemistry-annotated environments fold into distinct
        bits/columns.  Default ``False`` -- the historical vectors stay
        byte-identical; enabling it CHANGES FEATURE SEMANTICS (a
        data-compat decision the caller owns, recorded in
        ``as_dict()`` like the other fingerprint parameters).  The
        ``fcfp`` pair carries the flag but the feature-invariant
        generator (Gasteiger feature labels replacing the connectivity
        invariants) drops the chiral tag by RDKit's own design -- a
        chirality-sensitive pair stays identical there (verified
        against the direct RDKit call); ``ecfp``/``ecfp3``/
        ``morgan_full`` separate it.
    n_conformers, n_jobs:
        The historical knobs, carried so ONE object describes the whole
        generation run.

    Examples
    --------
    >>> FeatureConfig(families=("ecfp",), morgan_radius=3, morgan_bits=1024)
    FeatureConfig(families=('ecfp',), descriptors=None, morgan_radius=3, morgan_bits=1024, as_counts=False, include_chirality=False, n_conformers=3, n_jobs=1)
    >>> FeatureConfig(families=("fcfp",), include_chirality=True)
    FeatureConfig(families=('fcfp',), descriptors=None, morgan_radius=2, morgan_bits=2048, as_counts=False, include_chirality=True, n_conformers=3, n_jobs=1)
    >>> FeatureConfig(families=("ecfp",), morgan_bits=0)
    Traceback (most recent call last):
        ...
    ValueError: morgan_bits must be an integer in (0, 65536], got 0
    """

    families: tuple[str, ...] = DEFAULT_FEATURE_FAMILIES
    descriptors: tuple[str, ...] | None = None
    morgan_radius: int = MORGAN_RADIUS
    morgan_bits: int = MORGAN_BITS
    as_counts: bool = False
    include_chirality: bool = False
    n_conformers: int = 3
    n_jobs: int = 1

    def __post_init__(self) -> None:
        for name in self.families:
            if name not in FEATURE_FAMILIES:
                raise ValueError(
                    f"unknown feature family {name!r}; valid families are: "
                    + ", ".join(FEATURE_FAMILIES)
                )
        if (
            not isinstance(self.morgan_radius, (int, np.integer))
            or isinstance(self.morgan_radius, bool)
            or int(self.morgan_radius) < 0
        ):
            raise ValueError(
                f"morgan_radius must be an integer >= 0, got {self.morgan_radius!r}"
            )
        if (
            not isinstance(self.morgan_bits, (int, np.integer))
            or isinstance(self.morgan_bits, bool)
            or not 0 < int(self.morgan_bits) <= 65_536
        ):
            raise ValueError(
                f"morgan_bits must be an integer in (0, 65536], got {self.morgan_bits!r}"
            )
        if self.descriptors is not None:
            if not self.descriptors:
                raise ValueError(
                    "descriptors must be None (all properties) or a non-empty "
                    "tuple of property names"
                )
            unknown = [
                name for name in self.descriptors
                if name not in _descriptor_names_cached()
            ]
            if unknown:
                raise ValueError(
                    f"unknown descriptor names: {', '.join(unknown[:5])}"
                    f" (of {len(unknown)}); see descriptor_catalog()"
                )

    def as_dict(self) -> dict[str, Any]:
        """The reproducibility record (JSON-ready)."""
        return {
            "families": list(self.families),
            "descriptors": list(self.descriptors) if self.descriptors is not None else None,
            "morgan_radius": int(self.morgan_radius),
            "morgan_bits": int(self.morgan_bits),
            "as_counts": bool(self.as_counts),
            "include_chirality": bool(self.include_chirality),
            "n_conformers": int(self.n_conformers),
            "n_jobs": int(self.n_jobs),
        }

    @classmethod
    def from_dict(cls, record: dict[str, Any]) -> FeatureConfig:
        """Rebuild from :meth:`as_dict` output (unknown keys ignored)."""
        known = {f: record.get(f) for f in (
            "families", "descriptors", "morgan_radius", "morgan_bits",
            "as_counts", "include_chirality", "n_conformers", "n_jobs",
        ) if f in record}
        if "families" in known and known["families"] is not None:
            known["families"] = tuple(known["families"])
        if "descriptors" in known and known["descriptors"] is not None:
            known["descriptors"] = tuple(known["descriptors"])
        # as_dict() output is __post_init__-validated; the narrow here
        # documents that the dict values are the serialised field types
        return cls(**known)  # type: ignore[arg-type]


def _descriptor_names_cached() -> tuple[str, ...]:
    """``GetAvailableProperties`` once per process (it hits the C++ registry)."""
    global _DESCRIPTOR_NAMES_CACHE
    if _DESCRIPTOR_NAMES_CACHE is None:
        require_rdkit()
        names, _computer = _descriptor_computer()
        _DESCRIPTOR_NAMES_CACHE = tuple(names)
    return _DESCRIPTOR_NAMES_CACHE


def compute_feature_frame(
    smiles: Sequence[str],
    families: Iterable[str] = DEFAULT_FEATURE_FAMILIES,
    n_conformers: int = 3,
    n_jobs: int = 1,
    progress: Callable[..., Any] | None = None,
    *,
    checkpoint_dir: str | os.PathLike[str] | None = None,
    checkpoint_every: int = 1,
    checkpoint_resume: bool = True,
    config: FeatureConfig | None = None,
) -> tuple[pd.DataFrame, FeatureReport]:
    """Compute a multi-family feature matrix for a batch of SMILES.

    Parameters
    ----------
    smiles:
        SMILES strings, one per molecule (a DataFrame column works
        directly).  A bare string is rejected -- wrap it in a list.
    families:
        Iterable of family names (default: the historical set
        :data:`DEFAULT_FEATURE_FAMILIES`; Mordred 3D is opt-in).  Unknown names raise; duplicates are
        ignored.  The output column order is the CANONICAL
        :data:`FEATURE_FAMILIES` order regardless of the request order.
        Ignored when ``config`` is given (the config carries its own).
    n_conformers:
        ETKDG conformer count for the opt-in ``shape_3d`` and
        ``mordred_3d`` families (default 3); every other family ignores it.
        Ignored when ``config`` is given.
    n_jobs:
        Worker count for the per-molecule loop, joblib convention
        (``1`` = serial, ``-1`` = all cores, ``0`` invalid).  Threads,
        not processes: RDKit's fingerprint/descriptor C++ releases the
        GIL, so real parallelism needs no pickling of the per-family
        computers (which are closures and would not survive a process
        boundary).  Order, drops and the report are byte-identical to
        the serial run whatever the worker count.  Ignored when
        ``config`` is given.
    progress:
        (100x-169) Optional ``progress(done, total, note)`` callback,
        fired on the calling thread as molecule batches COMPLETE --
        the GUI's determinate progress bar + ETA convention (the
        docking ``_progress_sink`` twin).  ``None`` keeps the silent
        behaviour byte for byte.  (round 205) The callback's RETURN
        value is the cooperative-stop channel: returning ``False``
        stops the batch at the next batch boundary with
        :class:`~pharmaml.exceptions.JobCancelled`; ``None``/truthy
        returns never cancel (every historical callback is
        unaffected).  The GUI's Stop button and its live memory
        watchdog speak through this channel, so a run-away batch can
        be halted BEFORE the OS would kill the whole window.
    checkpoint_dir:
        (part5-continuation round 6, §13) Optional directory for
        resumable checkpoints: one envelope-carrying checkpoint per
        ``checkpoint_every`` chunk boundaries, carrying every completed
        row's exact float vector, the dropped pairs, and the
        config/dataset fingerprints.  A later call with the same
        ``smiles``/``families``/``n_conformers`` resumes from the newest
        valid checkpoint -- completed molecules are NEVER recomputed and
        the resumed ``frame``/``report`` are bit-identical to an
        uninterrupted run (the registered proof test pins this).  A
        checkpoint from a different config or input list is refused with
        a warning and the batch starts fresh (exact restore or nothing).
        ``None`` (the default) keeps the historical checkpoint-less
        behaviour byte for byte.
    checkpoint_every:
        How many chunk boundaries between checkpoint saves (1 = every
        chunk; the chunk size itself stays the internal 25-molecule
        dispatch unit).  Must be a positive int.
    checkpoint_resume:
        When ``True`` (default) and ``checkpoint_dir`` is given, resume
        from the newest valid checkpoint whose fingerprints match.
        ``False`` still writes checkpoints but always computes from
        scratch -- the fresh-run twin the resume tests compare against.
    config:
        (part8 Phase D) The structured, validated
        :class:`FeatureConfig` -- family list, optional descriptor
        subset, Morgan radius/bit overrides, count mode, ``n_jobs`` and
        ``n_conformers`` in ONE object.  When given it takes precedence
        over the legacy ``families``/``n_conformers``/``n_jobs``
        arguments (backwards compatibility: ``None`` keeps the legacy
        path byte for byte).

    Returns
    -------
    tuple
        ``(frame, report)``.  ``frame`` is a float :class:`pandas.DataFrame`
        with one row per molecule that parsed AND computed cleanly --
        indexed by the original input row position under the index name
        ``"original_index"`` -- and one column per requested feature,
        named with the family prefix (``desc_amw``, ``ecfp_bit_17``,
        ``avalon_count_511``, ...).  NaN values are preserved (no filling
        here; :func:`rank_features` fills with 0).  ``report`` is a
        :class:`FeatureReport` with the kept SMILES, the dropped
        ``(row, smiles)`` pairs and the per-family column counts.  When
        every molecule fails, a 0-row frame (with all columns) plus the
        fully-populated report is returned -- check ``report.n_valid``.
        The ``shape_3d`` family is the one deliberate exception to the
        drop rule: a molecule whose 3D pipeline fails keeps its row with
        NaN ``d3d_*`` cells (the notebook's failed-molecule behaviour).

    Raises
    ------
    ValueError
        If ``smiles`` is a bare string or empty, ``families`` is a bare
        string, ``None`` or empty, or contains a name outside
        :data:`FEATURE_FAMILIES`, or ``n_jobs``/``n_conformers`` is not
        a valid count.
    DependencyError
        If RDKit is not installed (raised by the shared
        :func:`pharmaml.chem.descriptors.require_rdkit` guard).
    JobCancelled
        (round 205) If the ``progress`` callback returns ``False`` at
        a batch boundary -- the cooperative stop; the message names
        how many molecules completed before the stop.

    Examples
    --------
    The ``n_jobs`` count is validated before any chemistry runs:

    >>> compute_feature_frame(["CCO"], families=("ecfp",), n_jobs=0)
    Traceback (most recent call last):
    ...
    ValueError: n_jobs must be a nonzero integer (joblib convention: -1 = all cores), got 0

    (100x-169) the progress callback sees completed-molecule counts,
    monotone from the first chunk to the total:

    >>> seen = []
    >>> _frame, _report = compute_feature_frame(
    ...     ["CCO", "CCC"], families=("ecfp",),
    ...     progress=lambda done, total, note: seen.append((done, total, note)),
    ... )
    >>> seen
    [(2, 2, 'feature factory')]

    (round 205) a callback that returns ``False`` stops the batch at
    the boundary -- the cooperative-stop channel the playground's Stop
    button and memory watchdog speak:

    >>> stopped = []
    >>> try:
    ...     compute_feature_frame(
    ...         ["CCO"] * 60, families=("ecfp",),
    ...         progress=lambda done, total, note: False if done >= 25 else None,
    ...     )
    ... except JobCancelled as exc:
    ...     stopped.append(str(exc))
    >>> stopped
    ['feature batch cancelled after 25/60 molecules -- stopped at a checkpoint by the caller']

    Notes
    -----
    Per-family computation (the RDKit 2026.09 spellings):

    * ``descriptors``: ``rdMolDescriptors.Properties`` over
      ``GetAvailableProperties()`` (43 columns on this build), named
      ``desc_<property>``.
    * ``atompair_count``:
      ``rdFingerprintGenerator.GetAtomPairGenerator().GetSparseCountFingerprint``
      folded by ``index % 2048`` with count semantics (collisions and
      repeated environments SUM; the deprecated ``GetAtomPairFingerprint``
      and the rar's datamol shortcut are both avoided).
    * ``ecfp`` / ``morgan_full``: ``GetMorganFingerprintAsBitVect`` at
      radius 2, 2048 bits.  ``ecfp3``: the same call at radius 3
      (2048 bits) -- ``Ml/D2.py``'s wider-environment twin.
    * ``avalon_count``: ``pyAvalonTools.GetAvalonCountFP(mol, nBits=512)``.
    * ``rdkit_fingerprint``: ``Chem.RDKFingerprint(mol, fpSize=2048)``.
    * ``morgan_scaffold``: Murcko scaffold via
      ``MurckoScaffold.GetScaffoldForMol`` (NOT the rar's
      ``GetMurckoScaffold``, which no longer exists), then Morgan bits;
      an empty (acyclic) scaffold yields a zero row, never a drop.
    * ``maccs``: ``rdMolDescriptors.GetMACCSKeysFingerprint`` -> the
      167 structure-key bits (``maccs_bit_*``).
    * ``fcfp`` / ``fcfp_count``: the feature-invariant Morgan
      generator (``GetMorganGenerator(radius=2, fpSize=2048,
      atomInvariantsGenerator=GetMorganFeatureAtomInvGen())``), bit
      flavour via ``GetFingerprint`` and count flavour via
      ``GetCountFingerprintAsNumPy``.
    * ``topological`` / ``topological_count``: the topological-TORSION
      generator ``GetTopologicalTorsionGenerator(torsionAtomCount=4,
      countSimulation=True, fpSize=2048)`` -- datamol's own mapping for
      its 'topological' fp type (the notebook's benchmark vocabulary),
      verified byte-exact against ``dm.to_fp`` on ethanol and aspirin;
      bit flavour via ``GetFingerprint``, count flavour via
      ``GetCountFingerprintAsNumPy``.
    * ``rdkit_count``: the RDKit path generator at
      ``numBitsPerFeature=1`` (datamol's 'rdkit-count' default -- the
      bit flavour sets TWO bits per path, so a default-generator count
      double-counts; this spelling counts each path once and matches
      ``dm.to_fp(fp_type='rdkit-count')`` exactly).
    * ``pattern``: ``Chem.PatternFingerprint(mol, fpSize=2048)``;
      ``layered``: ``Chem.LayeredFingerprint(mol, fpSize=2048)``.
    * ``estate``: ``Chem.EState.Fingerprinter.FingerprintMol`` -> the
      79 atom-type COUNTS (not the twin SUMS vector) as float.
    * ``erg``: ``rdReducedGraphs.GetErGFingerprint`` -> 315 floats on
      this build (length checked per molecule; non-finite cells for
      exotic molecules become NaN, preserved per the frame contract).
    * ``shape_3d``: the nine 3D shape descriptors of
      :func:`pharmaml.chem.descriptors.compute_3d_descriptors`
      (``xxx.ipynb`` cell 6's 3D block: ETKDGv3 conformers at the fixed
      seed 42, MMFF94s->UFF fallback), named ``d3d_asphericity`` ...
      ``d3d_npr2``; a failed 3D pipeline keeps a NaN row.
    * ``rism``: the ten 3D-RISM-KH-inspired solvation descriptors from
      :mod:`pharmaml.chem.rism` (embedded 3D geometry + Gasteiger
      charges, pairwise tempered-KH surrogate), named
      ``rism_gsolv_kcalmol`` ... ``rism_q_neg_frac``.
    """
    smiles_list = _as_smiles_list(smiles, "smiles")
    # (part8 Phase D) the structured config takes precedence; when absent
    # the legacy arguments build the equivalent default config so both
    # paths share ONE downstream flow.
    if config is not None:
        families = config.families
        n_conformers = config.n_conformers
        n_jobs = config.n_jobs
    # Cheap validation BEFORE any parsing: caller bugs must not wait for a
    # full RDKit pass to surface (the chem/descriptors.py ordering lesson).
    if not smiles_list:
        raise ValueError("smiles is empty -- pass at least one SMILES string")
    if families is None or isinstance(families, str):
        raise ValueError(
            "families must be an iterable of family names (e.g. "
            "families=('descriptors', 'ecfp')), not a single string or None; "
            f"got {families!r}"
        )
    family_list = list(families)
    if not family_list:
        raise ValueError("families is empty -- pass at least one family name")
    unknown = sorted(set(family_list) - set(FEATURE_FAMILIES))
    if unknown:
        raise ValueError(
            f"unknown feature family {unknown[0]!r}; valid families are: "
            + ", ".join(FEATURE_FAMILIES)
        )
    if (
        not isinstance(n_conformers, (int, np.integer))
        or isinstance(n_conformers, bool)
        or int(n_conformers) < 1
    ):
        raise ValueError(f"n_conformers must be an integer >= 1, got {n_conformers!r}")
    if (
        not isinstance(n_jobs, (int, np.integer))
        or isinstance(n_jobs, bool)
        or int(n_jobs) == 0
    ):
        raise ValueError(
            "n_jobs must be a nonzero integer (joblib convention: "
            f"-1 = all cores), got {n_jobs!r}"
        )
    requested_set = set(family_list)
    requested = [family for family in FEATURE_FAMILIES if family in requested_set]

    Chem = require_rdkit()
    computers, columns, family_widths = _family_plan(
        requested,
        int(n_conformers),
        config=config,
    )

    def compute_one(pair: tuple[int, str]) -> tuple[int, str, np.ndarray | None, str]:
        """One molecule -> ``(row, text, vector-or-None, error-or-"")``.

        The try/except mirrors the serial loop's drop rule (a blank
        cell, a hostile SMILES, an RDKit zoo exception: all drops, none
        crashes the batch).  Runs in worker threads when ``n_jobs != 1``
        -- closures stay in-process, and RDKit's C++ releases the GIL.
        """
        row, smi = pair
        text = smi if isinstance(smi, str) else str(smi)
        try:
            # Blank cells parse as valid 0-atom molecules in RDKit; they are
            # failures here (the chem/descriptors.py convention).
            # (P-9) Invalid SMILES make RDKit dump multi-line parse errors
            # to stderr; the caller drops the row and reports it in the UI,
            # so the console trail is noise (and reads as a crash trail in
            # a packaged app).  Silence rdApp around the parse — the same
            # quiet convention as chem/csv_standardize._parse_smiles.
            from rdkit.rdBase import DisableLog, EnableLog

            DisableLog("rdApp.error")
            try:
                mol = (
                    Chem.MolFromSmiles(text)
                    if isinstance(smi, str) and smi.strip()
                    else None
                )
            finally:
                EnableLog("rdApp.error")
            if mol is None:
                raise ValueError("SMILES did not parse to a valid molecule")
            vector = np.concatenate([computers[family](mol) for family in requested])
            return row, text, vector, ""
        except Exception as exc:  # noqa: BLE001 — RDKit raises a zoo per molecule
            return row, text, None, f"{type(exc).__name__}: {exc}"

    pairs = list(enumerate(smiles_list))
    # (100x-169) chunked dispatch: the progress callback (when given)
    # sees COMPLETED molecule counts -- the GUI's determinate bar +
    # ETA -- while order, drops and the report stay byte-identical to
    # the unchunked run (results extend in submission order).  The
    # reporter fires on the CALLING thread, between chunks, so no
    # locking is needed.
    total = len(pairs)
    chunk = max(1, min(25, total))
    results: list[tuple[int, str, np.ndarray | None, str]] = []
    done = 0

    # -- (round 6, §13) the resumable wrapper around the same loop ------
    #
    # When ``checkpoint_dir`` is given the batch becomes a §13 operation:
    # checkpoints carry the complete state (every completed row's exact
    # vector + the dropped pairs + the fingerprints), a resume replays
    # them and skips the completed prefix, and a cooperative stop
    # PRESERVES the partial results on the exception instead of
    # discarding them.  Without ``checkpoint_dir`` none of this code
    # runs -- the loop below is the historical one, byte for byte.
    if checkpoint_dir is not None:
        if (
            not isinstance(checkpoint_every, int)
            or isinstance(checkpoint_every, bool)
            or checkpoint_every < 1
        ):
            raise ValueError(
                f"checkpoint_every must be a positive int, got {checkpoint_every!r}"
            )
        from pharmaml.utils.checkpoint_schema import OperationSpec
        from pharmaml.utils.checkpoints import CheckpointManager, PersistenceError

        try:
            manager = CheckpointManager(
                checkpoint_dir, name="descriptor-batch"
            )
            spec = OperationSpec(
                operation_type="descriptor_batch", operation_id=f"features-{id(smiles_list):x}"
            )
        except PersistenceError as exc:
            _LOG.warning(
                "checkpoint home unusable (%s); computing without checkpoints", exc
            )
            manager = None  # type: ignore[assignment]
            spec = None  # type: ignore[assignment]
        config_fp = _batch_config_fingerprint(
            requested, int(n_conformers), len(columns), columns
        )
        dataset_fp = _batch_dataset_fingerprint(smiles_list)
        if manager is not None and checkpoint_resume:
            try:
                latest = manager.latest()
            except OSError as exc:  # pragma: no cover - scan failure
                latest = None
                _LOG.warning("checkpoint scan failed (%s); starting fresh", exc)
            if latest is not None and latest.resumable:
                state = latest.state
                if (
                    state.get("config_fp") != config_fp
                    or state.get("dataset_fp") != dataset_fp
                ):
                    _LOG.warning(
                        "descriptor-batch checkpoint at step %d is for a different "
                        "config/dataset; starting fresh (exact restore or nothing)",
                        latest.step,
                    )
                else:
                    try:
                        results = [
                            (
                                int(entry["row"]),
                                str(entry["text"]),
                                None if entry.get("vector") is None
                                else _unpack_vector(entry["vector"]),
                                str(entry.get("error", "")),
                            )
                            for entry in state["rows"]
                        ]
                        done = int(latest.step)
                        _LOG.info(
                            "descriptor batch resumed from checkpoint step %d (%d/%d "
                            "molecules already computed)",
                            done,
                            done,
                            total,
                        )
                    except (KeyError, TypeError, ValueError) as exc:
                        _LOG.warning(
                            "checkpoint payload unreadable (%s); starting fresh", exc
                        )
                        results = []
                        done = 0

        boundaries_since_save = 0
        for start in range(done, total, chunk):
            batch = pairs[start : start + chunk]
            if int(n_jobs) != 1 and len(batch) > 1:
                from joblib import Parallel, delayed  # sklearn's own dependency

                results.extend(
                    Parallel(n_jobs=int(n_jobs), prefer="threads")(
                        delayed(compute_one)(pair) for pair in batch
                    )
                )
            else:
                results.extend(compute_one(pair) for pair in batch)
            done += len(batch)
            boundaries_since_save += 1
            if (
                manager is not None
                and spec is not None
                and (start + chunk >= total or boundaries_since_save >= checkpoint_every)
            ):
                boundaries_since_save = 0
                try:
                    manager.save(
                        step=done,
                        total=total,
                        state={
                            "config_fp": config_fp,
                            "dataset_fp": dataset_fp,
                            "rows": [
                                {
                                    "row": row,
                                    "text": text,
                                    "vector": None if vector is None else _pack_vector(vector),
                                    "error": error,
                                }
                                for row, text, vector, error in results
                            ],
                        },
                        note=f"descriptor batch {done}/{total} molecules",
                        operation=spec,
                    )
                except (PersistenceError, OSError, TypeError, ValueError) as exc:
                    _LOG.warning(
                        "checkpoint write failed at %d/%d (%s); continuing without it",
                        done,
                        total,
                        exc,
                    )
            # (round 205) the cooperative stop -- now §13-complete: the
            # partial results ride the exception (the data contract
            # permits it: rows are independent, order is preserved).
            if progress is not None and progress(done, total, "feature factory") is False:
                raise JobCancelled(
                    f"feature batch cancelled after {done}/{total} molecules "
                    "-- stopped at a checkpoint by the caller",
                    partial_results=_partial_frame_and_report(results, columns, family_widths),
                )

        return _finish_batch(results, columns, family_widths)

    for start in range(0, total, chunk):
        batch = pairs[start : start + chunk]
        if int(n_jobs) != 1 and len(batch) > 1:
            from joblib import Parallel, delayed  # sklearn's own dependency

            results.extend(
                Parallel(n_jobs=int(n_jobs), prefer="threads")(
                    delayed(compute_one)(pair) for pair in batch
                )
            )
        else:
            results.extend(compute_one(pair) for pair in batch)
        done += len(batch)
        # (round 205) inside the guard: the cooperative stop -- the
        # caller's reporter answered False -- the GUI's Stop button or
        # its memory watchdog.  Halt at this batch boundary with the
        # named error so the poller can tell a stop apart from a
        # failure (the window survives either way; the half-computed
        # batch is discarded).
        if progress is not None and progress(done, total, "feature factory") is False:
            raise JobCancelled(
                f"feature batch cancelled after {done}/{total} molecules "
                "-- stopped at a checkpoint by the caller"
            )

    return _finish_batch(results, columns, family_widths)


def _partial_frame_and_report(
    results: Sequence[tuple[int, str, np.ndarray | None, str]],
    columns: list[str],
    family_widths: dict[str, int],
) -> tuple[pd.DataFrame, FeatureReport]:
    """(round 6, §13) The preserved partial ``(frame, report)`` on cancel."""
    return _finish_batch(list(results), columns, family_widths)


def _finish_batch(
    results: Sequence[tuple[int, str, np.ndarray | None, str]],
    columns: list[str],
    family_widths: dict[str, int],
) -> tuple[pd.DataFrame, FeatureReport]:
    """Assemble the final ``(frame, report)`` from completed row results.

    Shared by the plain loop, the resumable loop and the cancel path so
    all three produce byte-identical output for the same rows (the
    §13 exact-restore contract: one assembly, no divergent twins).
    """
    rows: list[np.ndarray] = []
    valid_smiles: list[str] = []
    valid_positions: list[int] = []
    dropped: list[tuple[int, str]] = []
    for row, text, vector, error in results:
        if error:
            _LOG.warning(
                "Dropping molecule at row %d (%r): feature computation failed "
                "(%s)",
                row,
                text,
                error,
            )
            dropped.append((row, text))
        else:
            rows.append(vector)  # type: ignore[arg-type]
            valid_smiles.append(text)
            valid_positions.append(row)

    if rows:
        matrix = np.vstack(rows)
    else:
        matrix = np.zeros((0, len(columns)), dtype=float)
    frame = pd.DataFrame(matrix, columns=columns, dtype=float)
    frame.index = pd.Index(valid_positions, name="original_index")
    # (part27 Phase 9) the per-family honest failure accounting: a
    # KEPT row whose block for one family is entirely NaN is that
    # family's per-molecule computation failure (the shape_3d/rism
    # contract keeps the row as NaN instead of dropping it).  The
    # blocks are the canonical-order slices of the family_widths walk,
    # so the offsets are the same arithmetic the columns were built by.
    family_failures: dict[str, int] = {}
    if matrix.shape[0]:
        offset = 0
        for family, width in family_widths.items():
            block = matrix[:, offset : offset + width]
            family_failures[family] = int(
                np.count_nonzero(np.all(np.isnan(block), axis=1))
            )
            offset += width
    else:
        family_failures = {family: 0 for family in family_widths}
    report = FeatureReport(
        smiles=valid_smiles,
        dropped=dropped,
        families=family_widths,
        family_failures=family_failures,
    )
    _LOG.info(
        "Computed %d feature columns for %d molecules (%d dropped)",
        frame.shape[1],
        len(valid_smiles),
        len(dropped),
    )
    return frame, report


def _family_plan(
    requested: list[str],
    n_conformers: int = 3,
    *,
    config: FeatureConfig | None = None,
) -> tuple[dict[str, Callable[[Any], np.ndarray]], list[str], dict[str, int]]:
    """Build per-family computers, column names and widths for the request.

    (part8 Phase D) When ``config`` carries overrides the plan honours
    them: a descriptor SUBSET (fewer ``desc_*`` columns), Morgan
    radius/bit-width overrides for the five Morgan-style families, and
    count mode for the families with a count flavour.  ``None`` keeps
    the historical behaviour byte for byte.
    """
    computers: dict[str, Callable[[Any], np.ndarray]] = {}
    property_names: list[str] = []
    if "descriptors" in requested:
        property_names, computers["descriptors"] = _descriptor_computer()
        if config is not None and config.descriptors is not None:
            # the SUBSET contract: keep the catalog's own order (stable
            # columns), restrict both the computer and the names
            keep = [n for n in property_names if n in set(config.descriptors)]
            missing = set(config.descriptors) - set(keep)
            if missing:
                raise ValueError(
                    "descriptor subset names not in the RDKit catalog: "
                    + ", ".join(sorted(missing)[:5])
                )
            from rdkit.Chem import rdMolDescriptors

            subset_getter = rdMolDescriptors.Properties(keep)

            def subset_vector(mol: Any) -> np.ndarray:
                return np.asarray(
                    subset_getter.ComputeProperties(mol), dtype=float
                )

            computers["descriptors"] = subset_vector
            property_names = keep
    if "atompair_count" in requested:
        computers["atompair_count"] = _atompair_computer()
    if "avalon_count" in requested:
        computers["avalon_count"] = _avalon_computer()
    if "ecfp" in requested or "morgan_full" in requested or "morgan_scaffold" in requested:
        # (part8 Phase D) overrides apply ONLY when a config carries them;
        # no config keeps every family's own historical defaults.
        if config is not None:
            morgan_vector = _morgan_computer(
                radius=int(config.morgan_radius), bits=int(config.morgan_bits),
                as_counts=bool(config.as_counts) and "ecfp" in requested,
                include_chirality=bool(config.include_chirality),
            )
        else:
            morgan_vector = _morgan_computer()
        if "ecfp" in requested:
            computers["ecfp"] = morgan_vector
        if "morgan_full" in requested:
            computers["morgan_full"] = morgan_vector
        if "morgan_scaffold" in requested:
            computers["morgan_scaffold"] = _morgan_scaffold_computer(morgan_vector)
    if "ecfp3" in requested:
        if config is not None:
            computers["ecfp3"] = _ecfp3_computer(
                radius=int(config.morgan_radius), bits=int(config.morgan_bits),
                as_counts=bool(config.as_counts),
                include_chirality=bool(config.include_chirality),
            )
        else:
            computers["ecfp3"] = _ecfp3_computer()
    if "maccs" in requested:
        computers["maccs"] = _maccs_computer()
    if "fcfp" in requested or "fcfp_count" in requested:
        if config is not None:
            fcfp_generator = _fcfp_generator(
                radius=int(config.morgan_radius), bits=int(config.morgan_bits),
                include_chirality=bool(config.include_chirality),
            )
        else:
            fcfp_generator = _fcfp_generator()
        if "fcfp" in requested:
            computers["fcfp"] = _fcfp_computer(fcfp_generator)
        if "fcfp_count" in requested:
            computers["fcfp_count"] = _fcfp_count_computer(fcfp_generator)
    if "topological" in requested or "topological_count" in requested:
        torsion_generator = _torsion_generator()
        if "topological" in requested:
            computers["topological"] = _generator_bit_computer(
                torsion_generator, TOPOLOGICAL_BITS
            )
        if "topological_count" in requested:
            computers["topological_count"] = _generator_count_computer(
                torsion_generator
            )
    if "rdkit_count" in requested:
        computers["rdkit_count"] = _generator_count_computer(
            _rdkit_count_generator()
        )
    if "pattern" in requested:
        computers["pattern"] = _pattern_computer()
    if "layered" in requested:
        computers["layered"] = _layered_computer()
    if "estate" in requested:
        computers["estate"] = _estate_computer()
    if "erg" in requested:
        computers["erg"] = _erg_computer()
    if "shape_3d" in requested:
        computers["shape_3d"] = _shape3d_computer(n_conformers)
    mordred3d_names: list[str] = []
    if "mordred_3d" in requested:
        mordred3d_names, computers["mordred_3d"] = _mordred3d_computer(n_conformers)

    if "rdkit_fingerprint" in requested:
        from rdkit import Chem

        def rdkit_vector(mol: Any) -> np.ndarray:
            bits = Chem.RDKFingerprint(mol, fpSize=RDKIT_FP_BITS)
            return _onbits_vector(bits, RDKIT_FP_BITS)

        computers["rdkit_fingerprint"] = rdkit_vector

    if "rism" in requested:
        # 3D-RISM-KH solvation descriptors: the pairwise surrogate from
        # pharmaml.chem.rism (embedding + Gasteiger charges inside).
        from pharmaml.chem.rism import _rism_computer

        computers["rism"] = _rism_computer()

    columns: list[str] = []
    family_widths: dict[str, int] = {}
    for family in requested:
        if family == "descriptors":
            width = len(property_names)
            columns.extend(f"desc_{name}" for name in property_names)
        elif family == "rism":
            # Import stays local so a missing/unimportable rism module
            # surfaces only when the family is requested.
            from pharmaml.chem.rism import _rism_family_columns

            names = _rism_family_columns()
            width = len(names)
            columns.extend(names)
        elif family == "shape_3d":
            names = list(_D3D_FAMILY_COLUMNS)
            width = len(names)
            columns.extend(names)
        elif family == "mordred_3d":
            width = len(mordred3d_names)
            columns.extend(f"mordred3d_{name}" for name in mordred3d_names)
        elif config is not None and family in _RADIUS_FAMILIES:
            # (part8 Phase D) the overridden width drives the column
            # count; count mode keeps the SAME names (the vocabulary is
            # fixed, only the values change semantics)
            width = int(config.morgan_bits)
            prefix = FAMILY_PREFIXES[family]
            columns.extend(f"{prefix}{index}" for index in range(width))
        else:
            width = _FAMILY_BITS[family]
            prefix = FAMILY_PREFIXES[family]
            columns.extend(f"{prefix}{index}" for index in range(width))
        family_widths[family] = width
    return computers, columns, family_widths

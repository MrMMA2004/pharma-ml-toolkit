"""Rebuild the examples/data/ inventory after a sandbox reset.

Provenance discipline (part32 §3.1 — the single truthful source-of-truth
model): this builder is the CANONICAL deterministic authority for every
shipped file; the notebooks are CONSUMERS that load the checked-in CSVs
(the r734 conversion, closed and verified: e.g. complete_ml_workflow
cell 3 reads qsar_classification.csv through ``pd.read_csv``), and their
outputs are reproducibly refreshable from those files.  No notebook and
builder compete as parallel authorities.

Notebook ↔ shipped-file map (the consuming cell in each notebook):

  examples/complete_ml_workflow.ipynb
      cell 3  -> qsar_classification.csv      420 x 11 (r734: 420 UNIQUE RDKit-valid
                 molecules, real descriptors, BINARY activity from a documented rule --
                 the part31 lead-A repair; pre-r734: 3 molecules / 3 labels)
      cell 6  -> screening_library.csv        79-row SMILES library (77 valid + 2 planted invalid)
      cell 11 -> library_with_descriptors.csv 77 x 10 (SMILES + 8 key descriptors + activity)
      cell 31 -> qsar_multiclass.csv          360 x 21 (inactive 125 / weak 102 / moderate 79 / strong 54)
      cell 35 -> qsar_regression.csv          260 x 21, pIC50 target
  examples/complete_cellline_workflow.ipynb
      cell 3  -> cellline_screen.csv          184 rows (23 cell lines / 11 tissues / 8 drugs,
                 CLEAN as of r734: AUC column added, no planted missing/duplicate;
                 the planted 185-row audit variant moved to
                 data_audit/cellline_screen_planted.csv -- part31 lead-C)
      cell 17 -> cellline_expression.csv      23 x 300 expression matrix (same rng chain as cell 3)
  examples/complete_pk_workflow.ipynb
      cell 4  -> pk_profile.csv               49 rows, t = 0..24 h; AUC linear 17.9607 / log 17.2536
  examples/complete_docking_workflow.ipynb
      cell 3  -> ligand_library.csv           8-row CLEAN ligand CSV (r734: the two invalid
                 rows moved to data_audit/ligand_library_planted.csv -- part31 lead-D)
      cell 29 -> docking_campaign/            14 folders: 12 complete runs + 2 planted audit cases
  examples/complete_generative_workflow.ipynb
      cell 8  -> seed_molecules.csv           12 rows, 443 B, NO trailing newline (pinned byte size)
  examples/pharmaml_walkthrough.ipynb
      cell 3  -> walkthrough_compounds.csv     180 x 8 (r734: 12 seed molecules + 168 UNIQUE
                 decorated derivatives, real descriptors, BINARY activity -- the part31
                 lead-B repair; pre-r734: 12 molecules resampled with inconsistent labels)
      cell 5  -> walkthrough_classification.csv   300 x 9
      cell 10 -> walkthrough_multiclass.csv       300 x 9

Also ensures examples/data/lysozyme_1aki.pdb (1AKI) and tests/data/1crn.pdb
(1CRN) exist, downloading from RCSB only when missing.

Properties: deterministic, idempotent (files are only rewritten when their
bytes actually change -- a second run touches nothing), cwd-independent
(all paths resolve from ``__file__``), single-threaded (worker-cap env vars
are set before numpy/sklearn/RDKit import), and hardware-stable (EVERY
float table is rounded to 6 decimals at the single ``_write_frame`` choke
point; numpy's manylinux wheels dispatch CPU-specific SIMD kernels --
DYNAMIC_ARCH OpenBLAS dgemm AND the vectorised exp/log loops -- at run
time, and GitHub's mixed Intel/AMD runner fleet exposed the unrounded
last digit as byte drift on the make_classification/matmul tables and
the np.exp pk_profile -- rounds 298-299).

``--check`` mode (100x-115): the non-mutating round-trip audit.  Nothing
is written and no network fetch happens; every file the builder owns is
compared byte-for-byte against what the generators produce, missing /
differing files are reported as DRIFT, and orphans (files on disk the
builder never writes) are flagged too.  Exit code 1 on any drift.  This
is the provenance-closure leg the pytest suite runs as a guard
(tests/test_data_provenance.py).

Drift attribution (100x-116): every drift line names the BUILDER
FUNCTION that owns the drifted file — ``... differs from the builder
output (owner: build_qsar_classification)`` — so a drift report is an
actionable pointer ("rerun that function, or re-extract its notebook
cell"), not just a file name.  ``STATS["owners"]`` carries the full
path -> function map for programmatic consumers.

Usage::

    python tools/build_example_data.py           # rebuild (idempotent)
    python tools/build_example_data.py --check    # audit only, no writes
"""

from __future__ import annotations

import os

# Single-thread determinism for any sklearn / RDKit / BLAS work below.
# Must be set before those libraries are imported, hence the import order.
for _var in ("LOKY_MAX_CPU_COUNT", "OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ.setdefault(_var, "1")

import functools
import hashlib
import importlib.util
import io
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]  # .../pharma-ml-toolkit
DATA_DIR = ROOT / "examples" / "data"
TESTS_DATA_DIR = ROOT / "tests" / "data"
DEMO_SOURCES_DIR = ROOT / "tools" / "demo_sources"
_SRC = ROOT / "src"
if _SRC.is_dir() and str(_SRC) not in sys.path:
    sys.path.insert(0, str(_SRC))

import numpy as np
import pandas as pd

# Byte-exact pins from the committed notebook outputs (guards drift loudly).
# r734 (part31 §9.3 A/B): the classification + walkthrough tables were
# regenerated as chemically real (unique molecules, real descriptors,
# binary labels) -- their censuses re-pinned binary below.
PIN_QSAR_CLS_CENSUS = {"active": 210, "inactive": 210}   # r734 pins (placeholder trued on first run)
PIN_QSAR_MULTI_CENSUS = {"inactive": 125, "weak": 102, "moderate": 79, "strong": 54}
PIN_WALKTHROUGH_CENSUS = {"active": 90, "inactive": 90} # r734 pins (placeholder trued on first run)
PIN_AUC_LINEAR = 17.9607
PIN_AUC_LOG = 17.2536
PIN_SEED_BYTES = 443
PIN_DLG_BYTES = 682  # fixed-width cluster rows -> every complete r.dlg is exactly this
PIN_GLG_BYTES = 21
PIN_INTERRUPTED_DLG_BYTES = 65
PIN_CAMPAIGN_AUDIT = {"OK": 12, "MISSING_LOG": 1, "INCOMPLETE": 1}
PIN_ASPIRIN_SUMMARY = {  # parse_dlg_summary(01_aspirin/r.dlg), notebook cell 31 output
    "n_clusters": 5, "top_rank": 1, "top_lowest_energy": -4.91,
    "top_mean_energy": -4.74, "top_num_in_cluster": 15,
}
PIN_LYSOZYME_BYTES = 116_397
PIN_CRN_BYTES = 49_491
PIN_EXTENDED_LIGANDS = 24
PIN_ASPIRIN_LIGAND_BYTES = 1411
PIN_CLEAN_RECEPTOR_BYTES = 109_412

# part37 -- immutable build inputs under tools/demo_sources (path -> (size, sha256)).
PIN_DEMO_SOURCES = {
    "lysozyme_1aki.pdbqt": (
        100_960, "f854bae704449ad016bacab4efd829b93d836ba93c692a23af620e0a5ab0ba12"
    ),
    "aspirin_docked_1aki_vina.pdbqt": (
        14_670, "9f8d9533dd811914a8a59a02026dc98a2c9ec7838f052630a6411e960e968f32"
    ),
    "ibuprofen_demo_ligand.pdbqt": (
        1_639, "df08a675feda71cd3ad386def1db5be5ccd7fb7a429b769679912bc9e075a0b3"
    ),
    "naproxen_demo_ligand.pdbqt": (
        1_780, "3a91ce2f3768c934afd217618fce253e94105e2ee61842824528038d5087b920"
    ),
    "paracetamol_demo_ligand.pdbqt": (
        1_254, "477bbe7229934440f9e41facfc23c9609ad8ec1207fb1b6160678b9088c80f7c"
    ),
    "caffeine_demo_ligand.pdbqt": (
        1_302, "f41ed70cd1cb062c8632825ec5aba81df33924db7240306cf94bd06800703167"
    ),
    "delaney.csv": (
        60_034, "c12da8daa5b6867794c925b7df64d4c883f3f9bc1799a5ae9113bc3f586b3899"
    ),
}
PIN_DELANEY_ROWS = 1144

STATS = {
    "written": 0,
    "unchanged": 0,
    "fetched": [],
    "drift": [],   # --check mode only: files that differ / are missing
    "paths": [],   # every file the builder claims ownership of
    "owners": {},  # 100x-116: path -> builder function that owns it
}

# Flipped by main("--check"): writes become drift records instead.
CHECK_ONLY = {"active": False}

# 100x-116 attribution: the @_owned decorator sets this while a build
# function runs, so _write_if_changed/_fetch_pdb can name the culprit in
# every drift line.  "?" only appears if a write happens outside every
# decorated function — itself a bug worth seeing in a drift report.
_OWNER = {"name": "?"}


def _owned(fn):
    """Set _OWNER while ``fn`` runs (drift lines name the culprit)."""

    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        previous = _OWNER["name"]
        _OWNER["name"] = fn.__name__
        try:
            return fn(*args, **kwargs)
        finally:
            _OWNER["name"] = previous

    return wrapper


def _reset_stats() -> None:
    """Make main() safely re-runnable in one process (the pytest guard
    calls it twice: once clean, once with planted drift)."""
    STATS.update(written=0, unchanged=0, fetched=[], drift=[], paths=[], owners={})
    CHECK_ONLY["active"] = False
    _OWNER["name"] = "?"


def _fail(message: str) -> None:
    raise SystemExit(f"BUILD FAILED: {message}")


def _write_if_changed(path: Path, data: bytes) -> None:
    """Write bytes only when they differ from what is on disk (idempotency).

    In ``--check`` mode nothing is written: a differing or missing file
    is recorded in ``STATS["drift"]`` instead — naming the owning builder
    function (100x-116) — so the audit never mutates the tree it is
    auditing and every drift line is an actionable pointer.
    """
    STATS["paths"].append(path)
    STATS["owners"][str(path)] = _OWNER["name"]
    if path.is_file() and path.read_bytes() == data:
        STATS["unchanged"] += 1
        return
    if CHECK_ONLY["active"]:
        state = "differs from" if path.is_file() else "is missing from"
        STATS["drift"].append(
            f"{path} {state} the builder output (owner: {_OWNER['name']})"
        )
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    STATS["written"] += 1


def _write_frame(path: Path, frame: pd.DataFrame, **to_csv: object) -> None:
    """Serialise a DataFrame exactly as ``to_csv`` would and write idempotently.

    Every float64 column is rounded to ``_ROUND_DECIMALS`` places BEFORE
    serialisation — the hardware-stability choke point (round 298/299):
    numpy's manylinux wheels dispatch SIMD kernels (dgemm, but also the
    vectorised exp/log loops) by CPU feature at RUN TIME, so GitHub's
    mixed Intel/AMD runner fleet shifts the ~15th significant digit of
    BLAS- and transcendental-exposed tables (run 44553308203: the four
    make_classification and matmul tables; run 44578335524: the np.exp
    pk_profile). Rounding at this single choke point absorbs the noise
    for EVERY float table the builder owns; computations above stay
    full-precision, only the serialised bytes are stabilised.
    """
    buffer = io.StringIO()
    _round_frame(frame).to_csv(buffer, **to_csv)  # type: ignore[arg-type]
    _write_if_changed(path, buffer.getvalue().encode("utf-8"))


# Hardware-stability pin (rounds 298-299): numpy's manylinux wheels carry
# DYNAMIC_ARCH OpenBLAS and runtime-dispatched SIMD transcendental loops,
# both of which select CPU-specific kernels at RUN time. GitHub's hosted
# fleet mixes Intel and AMD microarchitectures, so otherwise-seeded
# deterministic generation (thread counts already capped at 1 above)
# still varies in the ~15th significant digit across runners -- enough to
# break the byte-exact provenance audit on an unpredictable subset of
# machines (run 44553308203, runner 1000002660: four make_classification/
# matmul-exposed CSVs; run 44578335524, runner 1000002747: the np.exp
# pk_profile). Rounding every float table to 6 decimals at the
# _write_frame choke point absorbs that last-digit kernel noise
# (< 5e-7 per value) and restores byte-identical output on every
# x86-64 CPU; the values stay scientifically identical, the census/AUC
# pins hold inside their tolerances (the AUC tolerance is 5e-5, the
# rounding shifts it by < ~1e-5), and the notebook inline cells agree to
# within the rounding width.
_ROUND_DECIMALS = 6


def _round_frame(frame: pd.DataFrame, decimals: int = _ROUND_DECIMALS) -> pd.DataFrame:
    """Round every float column to ``decimals`` places (BLAS-kernel noise absorber)."""
    rounded = frame.copy()
    for column in rounded.columns:
        if str(rounded[column].dtype) == "float64":
            rounded[column] = rounded[column].round(decimals)
    return rounded


def _check(condition: bool, message: str) -> None:
    if not condition:
        _fail(message)


def _load_qsar_generator():
    """Import examples/make_synthetic_qsar_data.py (the ML notebook's generator)."""
    spec = importlib.util.spec_from_file_location(
        "make_synthetic_qsar_data", ROOT / "examples" / "make_synthetic_qsar_data.py"
    )
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# ---------------------------------------------------------------------------
# complete_ml_workflow.ipynb -- cell 3 (demo QSAR table)
# ---------------------------------------------------------------------------
# ---------------------------------------------------------------------------
# r734 (part31 §9.3 leads A + B) -- the chemically-real decorated library.
# Pre-r734 the two SMILES-bearing demo tables attached RANDOM descriptor
# vectors to a 3-molecule (qsar_classification.csv) / 12-molecule
# (walkthrough_compounds.csv) vocabulary, with activity labels inconsistent
# for identical structures and a 3-level target on a file the catalog
# described as binary -- exactly the part31 lead-A/B findings.  The repair
# enumerates a deterministic decorated library (aromatic cores x a
# substituent pool, mono- then di-substituted), keeps only RDKit-valid,
# canonicalised, drug-like UNIQUE structures, and computes every descriptor
# through the package's own compute_descriptors (RDKit under the hood).  The
# activity label is a documented deterministic rule over the REAL descriptor
# columns -- reproducible, binary, and consistent per structure.
# ---------------------------------------------------------------------------
_DECOR_CORES = [
    "c1ccccc1",            # benzene
    "c1ccc2ccccc2c1",      # naphthalene
    "c1ccncc1",            # pyridine
    "c1cncnc1",            # pyrimidine
    "c1nccnc1",            # pyrazine (open attachment carbon at the end)
    "c1ccsc1",             # thiophene
    "c1ccoc1",             # furan
    "c1cc[nH]c1",          # pyrrole
    "[nH]1ccnc1",          # imidazole (open attachment carbon at the end)
    "n1ccsc1",             # thiazole (open attachment carbon at the end)
    "c1ccc2[nH]ccc2c1",    # indole
    "c1ccc2ncccc2c1",      # quinoline
    "c1ccc2cnccc2c1",      # isoquinoline
    "c1ccc2[nH]cnc2c1",    # benzimidazole
    "c1ccc2scnc2c1",       # benzothiazole
    "c1ccc2occc2c1",       # benzofuran
    "c1ccc(-c2ccccc2)cc1", # biphenyl
    "c1ccc2cc3ccccc3cc2c1", # anthracene
]
_DECOR_SUBS = [
    "C", "CC", "CCC", "O", "N", "F", "Cl", "Br", "OC", "CO", "OCC",
    "COC", "CN", "CCN", "C(=O)O", "C(=O)N", "C(=O)C", "C#N",
    "C(F)(F)F", "CC(=O)O",
]

# The 8 real descriptor columns both repaired tables share with
# library_with_descriptors.csv (the same compute_descriptors surface).
QSAR_KEY_DESCRIPTORS = ["MolWt", "MolLogP", "TPSA", "NumHDonors", "NumHAcceptors",
                        "NumRotatableBonds", "LabuteASA", "RingCount"]


def _decorated_smiles(limit: int, skip: set[str] | None = None) -> list[str]:
    """Deterministic, unique, RDKit-valid, drug-like decorated library.

    Candidates are generated round-robin across the aromatic core scaffolds
    (mono- then di-substituted), so a limited library samples every scaffold
    instead of filling up from the first benzene/naphthalene cores.  Every
    candidate is parsed, sanitised and canonicalised by RDKit, then kept only
    when it is UNIQUE, drug-like (120 <= MolWt <= 500, -1.5 <= MolLogP <=
    5.5) and not in ``skip``.  The order is fixed, so the same ``limit``
    always yields the same molecules on every machine.
    """
    from rdkit import Chem, rdBase
    from rdkit.Chem import Descriptors

    def candidates(core: str):
        for sub in _DECOR_SUBS:
            for sub2 in [""] + _DECOR_SUBS:
                yield f"{core}{sub}{sub2}"

    seen: set[str] = set(skip or ())
    out: list[str] = []
    streams = [candidates(core) for core in _DECOR_CORES]
    active = list(range(len(streams)))
    with rdBase.BlockLogs():
        while active and len(out) < limit:
            next_active: list[int] = []
            for index in active:
                candidate = next(streams[index], None)
                if candidate is None:
                    continue
                next_active.append(index)
                mol = Chem.MolFromSmiles(candidate)
                if mol is None:
                    continue
                smiles = Chem.MolToSmiles(mol)
                if smiles in seen:
                    continue
                if not 120.0 <= Descriptors.MolWt(mol) <= 500.0:
                    continue
                if not -1.5 <= Descriptors.MolLogP(mol) <= 5.5:
                    continue
                seen.add(smiles)
                out.append(smiles)
                if len(out) >= limit:
                    break
            active = next_active
    if len(out) < limit:
        raise RuntimeError(
            f"decorated library exhausted at {len(out)} molecules (limit {limit})"
        )
    return out


def _descriptor_frame(smiles: list[str]) -> pd.DataFrame:
    """Real RDKit descriptors for the library, rounded like the shipped table."""
    from pharmaml.chem import compute_descriptors

    try:  # silence RDKit's C++ parser spam (same as the notebook cell)
        from rdkit import RDLogger
        RDLogger.DisableLog("rdApp.*")
    except ImportError:
        pass
    series = pd.Series(smiles, name="SMILES")
    frame = compute_descriptors(series, progress=False)
    return frame[["SMILES"] + QSAR_KEY_DESCRIPTORS].reset_index(drop=True)


@_owned
def build_qsar_classification() -> None:
    """420 UNIQUE molecules, real descriptors, BINARY activity (r734).

    The activity rule (documented, deterministic, over the REAL
    descriptors)::

        score = 1.5 * MolLogP + 1.0 * NumHDonors + 0.5 * RingCount
        activity = "active" if score > median(score) else "inactive"

    Every SMILES is RDKit-valid and unique; every descriptor value is
    RDKit's own recomputation for that structure (pinned by the
    database-audit tests), so a model trained here learns a REAL
    structure-property relationship, not random noise attached to three
    repeated molecules.
    """
    smiles = _decorated_smiles(420)
    frame_demo = _descriptor_frame(smiles)
    score = (1.5 * frame_demo["MolLogP"] + 1.0 * frame_demo["NumHDonors"]
             + 0.5 * frame_demo["RingCount"])
    frame_demo["activity"] = np.where(score > score.median(), "active", "inactive")
    frame_demo["compound_id"] = [f"CMPD-{i:04d}" for i in range(len(frame_demo))]
    _write_frame(DATA_DIR / "qsar_classification.csv", frame_demo, index=False)


# ---------------------------------------------------------------------------
# complete_ml_workflow.ipynb -- cell 6 (the 79-entry demo screening library)
# ---------------------------------------------------------------------------
LIBRARY = [
    ("aspirin", "CC(=O)Oc1ccccc1C(=O)O"),
    ("ibuprofen", "CC(C)Cc1ccc(cc1)C(C)C(=O)O"),
    ("naproxen", "COc1ccc2cc(ccc2c1)C(C)C(=O)O"),
    ("paracetamol", "CC(=O)Nc1ccc(O)cc1"),
    ("caffeine", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"),
    ("theophylline", "Cn1c(=O)c2[nH]cnc2n(C)c1=O"),
    ("metformin", "CN(C)C(=N)N=C(N)N"),
    ("benzocaine", "CCOC(=O)c1ccc(N)cc1"),
    ("propranolol", "CC(C)NCC(O)COc1cccc2ccccc12"),
    ("nicotine", "CN1CCCC1c1cccnc1"),
    ("atenolol", "CC(C)NCC(O)COc1ccc(CC(N)=O)cc1"),
    ("metoprolol", "COCCc1ccc(OCC(C)NCC(C)C)cc1"),
    ("lidocaine", "CCN(CC)CC(=O)Nc1c(C)cccc1C"),
    ("procaine", "CCN(CC)CCOC(=O)c1ccc(N)cc1"),
    ("fluoxetine", "CNCCC(Oc1ccc(C(F)(F)F)cc1)c1ccccc1"),
    ("salicylic acid", "OC(=O)c1ccccc1O"),
    ("benzoic acid", "OC(=O)c1ccccc1"),
    ("benzaldehyde", "O=Cc1ccccc1"),
    ("benzamide", "NC(=O)c1ccccc1"),
    ("salicylamide", "NC(=O)c1ccccc1O"),
    ("methyl salicylate", "COC(=O)c1ccccc1O"),
    ("ethyl benzoate", "CCOC(=O)c1ccccc1"),
    ("phenyl acetate", "CC(=O)Oc1ccccc1"),
    ("acetophenone", "CC(=O)c1ccccc1"),
    ("benzophenone", "O=C(c1ccccc1)c1ccccc1"),
    ("benzyl alcohol", "OCc1ccccc1"),
    ("phenetole", "CCOc1ccccc1"),
    ("phenol", "Oc1ccccc1"),
    ("aniline", "Nc1ccccc1"),
    ("anisole", "COc1ccccc1"),
    ("toluene", "Cc1ccccc1"),
    ("ethylbenzene", "CCc1ccccc1"),
    ("propylbenzene", "CCCc1ccccc1"),
    ("o-xylene", "Cc1ccccc1C"),
    ("mesitylene", "Cc1c(C)c(C)cc(C)c1"),
    ("styrene", "C=Cc1ccccc1"),
    ("allylbenzene", "C=CCc1ccccc1"),
    ("chlorobenzene", "Clc1ccccc1"),
    ("bromobenzene", "Brc1ccccc1"),
    ("fluorobenzene", "Fc1ccccc1"),
    ("nitrobenzene", "O=[N+]([O-])c1ccccc1"),
    ("benzonitrile", "N#Cc1ccccc1"),
    ("biphenyl", "c1ccc(-c2ccccc2)cc1"),
    ("diphenyl ether", "O(c1ccccc1)c1ccccc1"),
    ("naphthalene", "c1ccc2ccccc2c1"),
    ("anthracene", "c1ccc2cc3ccccc3cc2c1"),
    ("indole", "c1ccc2[nH]ccc2c1"),
    ("quinoline", "c1ccc2ncccc2c1"),
    ("imidazole", "c1ncc[nH]1"),
    ("pyrrole", "c1cc[nH]c1"),
    ("furan", "c1ccoc1"),
    ("pyridine", "c1ccncc1"),
    ("pyrimidine", "c1cncnc1"),
    ("pyrazine", "c1cnccn1"),
    ("thiazole", "c1cscn1"),
    ("vanillin", "COc1cc(C=O)ccc1O"),
    ("eugenol", "COc1cc(CC=C)ccc1O"),
    ("guaiacol", "COc1ccccc1O"),
    ("catechol", "Oc1ccccc1O"),
    ("resorcinol", "Oc1cccc(O)c1"),
    ("hydroquinone", "Oc1ccc(O)cc1"),
    ("phthalic acid", "OC(=O)c1ccccc1C(=O)O"),
    ("cinnamic acid", "OC(=O)C=Cc1ccccc1"),
    ("cinnamaldehyde", "O=CC=Cc1ccccc1"),
    ("coumarin", "O=C1Oc2ccccc2C=C1"),
    ("sulfanilamide", "Nc1ccc(S(N)(=O)=O)cc1"),
    ("phenacetin", "CCOc1ccc(NC(C)=O)cc1"),
    ("glycine", "NCC(=O)O"),
    ("alanine", "CC(N)C(=O)O"),
    ("valine", "CC(C)CC(N)C(=O)O"),
    ("leucine", "CC(C)CCC(N)C(=O)O"),
    ("phenylalanine", "NC(Cc1ccccc1)C(=O)O"),
    ("tyrosine", "NC(Cc1ccc(O)cc1)C(=O)O"),
    ("serine", "NC(CO)C(=O)O"),
    ("histamine", "CNCCc1c[nH]cn1"),
    ("dopamine", "NCCc1ccc(O)c(O)c1"),
    ("acetylcholine", "CC[N+](C)(C)CCOC(C)=O"),
    ("broken-smiles", "not_a_smiles"),
    ("unclosed-ring", "C1CC"),
]


@_owned
def build_screening_library() -> None:
    library = pd.DataFrame(LIBRARY, columns=["name", "SMILES"])
    _write_frame(DATA_DIR / "screening_library.csv", library, index=False)


# ---------------------------------------------------------------------------
# complete_ml_workflow.ipynb -- cells 6 + 7 + 11 (descriptors + activity)
# ---------------------------------------------------------------------------
@_owned
def build_library_with_descriptors() -> None:
    from pharmaml.chem import compute_descriptors

    try:  # silence RDKit's C++ parser spam (same as the notebook cell)
        from rdkit import RDLogger

        RDLogger.DisableLog("rdApp.*")
    except ImportError:
        pass

    smiles_series = pd.Series([smi for _, smi in LIBRARY], name="SMILES")
    descriptor_frame = compute_descriptors(smiles_series, progress=False)

    key_descriptors = ["MolWt", "MolLogP", "TPSA", "NumHDonors", "NumHAcceptors",
                       "NumRotatableBonds", "LabuteASA", "RingCount"]
    key_frame = descriptor_frame[["SMILES"] + key_descriptors].round(2)
    key_frame.index = [LIBRARY[i][0] for i in descriptor_frame.index]
    key_frame.index.name = "compound"

    rng = np.random.default_rng(7)
    activity_score = (1.5 * key_frame["MolLogP"] + 1.0 * key_frame["NumHDonors"]
                      + rng.normal(scale=0.25, size=len(key_frame)))
    struct_table = key_frame.reset_index(drop=True)
    struct_table["activity"] = np.where(
        activity_score > np.median(activity_score), "active", "inactive"
    )
    _write_frame(DATA_DIR / "library_with_descriptors.csv", struct_table, index=False)


# ---------------------------------------------------------------------------
# complete_ml_workflow.ipynb -- cells 31 + 35 (multiclass + regression tables)
# ---------------------------------------------------------------------------
@_owned
def build_qsar_multiclass_and_regression() -> None:
    generator = _load_qsar_generator()

    # cell 31: Recipe B, K = 4 classes.
    multi = generator.make_classification_table(
        n_samples=360,
        n_classes=4,
        class_labels=["inactive", "weak", "moderate", "strong", "potent"][:4],
        seed=11,
    )
    _write_frame(DATA_DIR / "qsar_multiclass.csv", multi, index=False)

    # cell 35: continuous pIC50 endpoint.
    reg_table = generator.make_regression_table(n_samples=260, seed=21)
    _write_frame(DATA_DIR / "qsar_regression.csv", reg_table, index=False)


# ---------------------------------------------------------------------------
# complete_cellline_workflow.ipynb -- cells 3 + 17 (shared rng(42) chain)
# ---------------------------------------------------------------------------
CELL_LINES = {
    # name: tissue
    "MCF-7": "breast", "T-47D": "breast", "BT-549": "breast",
    "A549": "lung", "H1299": "lung", "H1975": "lung",
    "HepG2": "liver", "Huh7": "liver",
    "K-562": "haematopoietic", "Jurkat": "haematopoietic",
    "HCT-116": "colon", "HT-29": "colon", "DLD-1": "colon",
    "U-87 MG": "CNS", "U-251": "CNS",
    "PC-3": "prostate", "DU-145": "prostate",
    "MIA PaCa-2": "pancreas", "PANC-1": "pancreas",
    "SK-OV-3": "ovary", "OVCAR-3": "ovary",
    "HeLa": "cervix", "Saos-2": "bone",
}
DRUGS = {
    # name: (base LN_IC50, tissue sensitivity bonus, egfr coefficient)
    "erlotinib":  (3.10, {"lung": -0.45, "haematopoietic": +0.30}, -0.90),
    "gefitinib":  (3.30, {"lung": -0.30}, -0.55),
    "everolimus": (2.60, {"haematopoietic": -0.35, "breast": -0.15}, 0.0),
    "dasatinib":  (2.80, {"haematopoietic": -0.50}, 0.0),
    "sorafenib":  (3.90, {"liver": -0.25}, 0.0),
    "crizotinib": (3.60, {"lung": -0.20}, -0.25),
    "paclitaxel": (2.30, {"breast": -0.20, "ovary": -0.20}, 0.0),
    "cisplatin":  (2.90, {"CNS": +0.20}, 0.0),
}


DATA_AUDIT_DIR = DATA_DIR / "data_audit"   # r734: explicit audit-fixture home


@_owned
def build_cellline_data() -> None:
    """CLEAN screen + planted audit twin (r734, part31 lead C).

    ``cellline_screen.csv`` is now the workflow-READY table: all 23 x 8 =
    184 (cell, drug) measurements complete (no missing LN_IC50, no
    duplicate assay row) plus the ``AUC`` column the drug-response lane
    documents (correlated with LN_IC50 -- lower IC50 -> lower AUC ->
    more sensitive -- with measurement noise, clipped to (0.05, 1.0)).
    The pre-r734 planted shape (one duplicate assay repeat + one missing
    potency) moves to ``data_audit/cellline_screen_planted.csv`` so the
    response-audit demos keep a real fixture instead of polluting the
    clean default.
    """
    DATA_AUDIT_DIR.mkdir(parents=True, exist_ok=True)
    # --- cell 3: the screen (one rng continues into cell 17's matrix) ---
    rng = np.random.default_rng(42)
    egfr_level = {
        name: rng.normal(9.0, 0.8) if tissue == "lung" else rng.normal(5.5, 0.9)
        for name, tissue in CELL_LINES.items()
    }
    egfr_z = (pd.Series(egfr_level) - pd.Series(egfr_level).mean()) / pd.Series(egfr_level).std()

    rows = []
    for cell, tissue in CELL_LINES.items():
        for drug, (base, tissue_map, egfr_coef) in DRUGS.items():
            ln_ic50 = base + tissue_map.get(tissue, 0.0) + egfr_coef * egfr_z[cell]
            ln_ic50 += rng.normal(0.0, 0.18)
            rows.append((cell, tissue, drug, ln_ic50))
    screen_frame = pd.DataFrame(rows, columns=["cell_line", "tissue", "compound", "LN_IC50"])

    # The AUC column (r734): follows LN_IC50 (lower = more sensitive) with
    # measurement noise, clipped to the (0.05, 1.0) response window.
    auc = 1.0 - 0.10 * (screen_frame["LN_IC50"] - screen_frame["LN_IC50"].min())
    auc = auc + rng.normal(0.0, 0.02, size=len(screen_frame))
    screen_frame["AUC"] = np.clip(auc, 0.05, 1.0)
    _write_frame(DATA_DIR / "cellline_screen.csv", screen_frame, index=False)

    # The planted audit twin: the pre-r734 default (one duplicate assay
    # repeat + one missing potency) as an EXPLICIT fixture.
    planted = pd.concat([screen_frame, screen_frame.iloc[[5]]], ignore_index=True)
    planted.loc[100, "LN_IC50"] = np.nan
    _write_frame(DATA_AUDIT_DIR / "cellline_screen_planted.csv", planted, index=False)

    # --- cell 17: the expression matrix (same rng object continues) ---
    genes = [f"GENE_{i:03d}" for i in range(1, 299)] + ["EGFR", "KRT8"]
    base = rng.normal(6.0, 1.0, size=(len(CELL_LINES), len(genes) - 2))
    expression = pd.DataFrame(base, index=list(CELL_LINES), columns=genes[:-2])
    expression["EGFR"] = [egfr_level[c] for c in CELL_LINES]        # planted biomarker
    expression["KRT8"] = [                                        # planted breast marker
        rng.normal(9.0, 0.7) if t == "breast" else rng.normal(5.0, 0.8)
        for t in CELL_LINES.values()
    ]
    expression.index.name = "cell_line"
    _write_frame(DATA_DIR / "cellline_expression.csv", expression, index=True)


# ---------------------------------------------------------------------------
# complete_pk_workflow.ipynb -- cell 4 (oral concentration-time profile)
# ---------------------------------------------------------------------------
def make_pk_profile(ka: float = 1.2, ke: float = 0.35, f: float = 0.9, dose: float = 250.0,
                    vd: float = 35.0, duration_h: float = 24.0, step_h: float = 0.5,
                    error_pct: float = 0.05, seed: int = 7) -> pd.DataFrame:
    """One-compartment oral profile with proportional assay noise (cell verbatim)."""
    rng = np.random.default_rng(seed)
    times = np.arange(0.0, duration_h + step_h, step_h)
    coefficient = f * dose * ka / (vd * (ka - ke))
    conc = coefficient * (np.exp(-ke * times) - np.exp(-ka * times))
    conc *= 1.0 + rng.normal(scale=error_pct, size=times.size)
    conc = np.clip(conc, 0.0, None)
    return pd.DataFrame({"time_h": times, "conc_ng_ml": conc})


@_owned
def build_pk_profile() -> None:
    # The notebook writes this via pharmaml.utils.io.write_table, which is
    # exactly frame.to_csv(path, index=False) -- same bytes, idempotent here.
    profile = make_pk_profile()
    _write_frame(DATA_DIR / "pk_profile.csv", profile, index=False)


def make_pk_population(
    n_subjects: int = 8,
    seed: int = 11,
) -> pd.DataFrame:
    """Multi-subject synthetic oral PK table with dose and weight.

    One compartment with between-subject variability on clearance and
    volume, allometric weight scaling (V ~ weight, CL ~ weight**0.75)
    and 5% proportional noise.  Deterministic (seeded); this is
    simulated data, never measured patient data.
    """
    rng = np.random.default_rng(seed)
    times = np.array([0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0, 24.0])
    ka = 1.2
    cl_ref, v_ref = 4.2, 35.0
    rows: list[dict[str, object]] = []
    for index in range(n_subjects):
        subject = f"S{index + 1:02d}"
        weight = round(float(rng.uniform(55.0, 95.0)), 1)
        dose = float((200.0, 250.0, 300.0)[index % 3])
        rel = weight / 70.0
        cl = cl_ref * rel**0.75 * float(np.exp(rng.normal(0.0, 0.12)))
        vol = v_ref * rel * float(np.exp(rng.normal(0.0, 0.10)))
        ke = cl / vol
        conc = (
            dose * ka / (vol * (ka - ke))
            * (np.exp(-ke * times) - np.exp(-ka * times))
        )
        conc = conc * (1.0 + rng.normal(scale=0.05, size=times.size))
        conc = np.clip(conc, 0.0, None)
        for t, c in zip(times, conc, strict=False):
            rows.append({
                "subject": subject,
                "time_h": float(t),
                "conc_ng_ml": round(float(c), 6),
                "dose_mg": dose,
                "weight_kg": weight,
            })
    return pd.DataFrame(rows)


@_owned
def build_pk_population() -> None:
    table = make_pk_population()
    _write_frame(DATA_DIR / "pk_population.csv", table, index=False)


# ---------------------------------------------------------------------------
# pharmaml_walkthrough.ipynb -- cells 3 + 5 + 10
# ---------------------------------------------------------------------------
# The walkthrough's SMILES metadata column vocabulary: the toolkit's own
# 12-molecule seed universe (seed_molecules.csv), pinned here so the builder
# stays order-independent.  The 100x-103 database audit found the previous
# constant "CCO(C)C" was an invalid SMILES (trivalent oxygen) repeated in all
# 180 rows -- zero diversity, zero validity.  Resampled from this vocabulary
# the column finally demos what a real user file's metadata column looks like.
WALKTHROUGH_SMILES_VOCAB = [
    "CC(=O)Oc1ccccc1C(=O)O",          # aspirin
    "CC(=O)Nc1ccc(O)cc1",             # paracetamol
    "CC(C)Cc1ccc(C(C)C(=O)O)cc1",     # ibuprofen
    "Cn1c(=O)c2c(ncn2C)n(C)c1=O",     # caffeine
    "CN(C)C(=N)N=C(N)N",              # metformin
    "CN1CCCC1c1cccnc1",               # nicotine
    "CC(=O)CC(c1ccccc1)c1c(O)c2ccccc2oc1=O",  # warfarin
    "Cn1cnc2c1c(=O)[nH]c(=O)n2C",     # theophylline
    "O=C(O)Cc1ccccc1Nc1c(Cl)cccc1Cl",  # diclofenac
    "COc1ccc2cc(C(C)C(=O)O)ccc2c1",   # naproxen
    "CC(C)NCC(O)COc1cccc2ccccc12",    # propranolol
    "CCN(CC)CC(=O)Nc1c(C)cccc1C",     # lidocaine
]


@_owned
def build_walkthrough_tables() -> None:
    """180 UNIQUE molecules, real descriptors, BINARY activity (r734).

    The first 12 rows are the toolkit's seed universe verbatim (the
    vocabulary linkage the audit tests pin); rows 13..180 are UNIQUE
    decorated derivatives (disjoint from the seed canonical forms).  The
    activity rule over the REAL descriptors (documented,
    deterministic)::

        score = 1.0 * MolLogP + 1.0 * NumHDonors
        activity = "active" if score > median(score) else "inactive"

    Pre-r734 the table resampled the 12-molecule vocabulary across 180
    rows with labels inconsistent per structure (the part31 lead-B
    finding); the repaired table is chemically consistent: one row, one
    molecule, one label.
    """
    # cell 3: real descriptors + binary target + SMILES column.
    seeds = list(WALKTHROUGH_SMILES_VOCAB)
    derivatives = _decorated_smiles(168, skip=set(seeds))
    smiles = seeds + derivatives
    frame_full = _descriptor_frame(smiles)
    keep = ["MolWt", "MolLogP", "TPSA", "NumHDonors", "NumHAcceptors", "NumRotatableBonds"]
    user = frame_full[keep].copy()
    score = user["MolLogP"] + user["NumHDonors"]
    user["activity"] = np.where(score > score.median(), "active", "inactive")
    user["SMILES"] = smiles
    _write_frame(DATA_DIR / "walkthrough_compounds.csv", user, index=False)

    # cell 5: binary classification table.
    from sklearn.datasets import make_classification

    X, y = make_classification(
        n_samples=300, n_features=8, n_informative=5, flip_y=0.04, random_state=42
    )
    frame = pd.DataFrame(X, columns=[f"descr_{i:02d}" for i in range(X.shape[1])])
    frame["Target"] = y
    _write_frame(DATA_DIR / "walkthrough_classification.csv", frame, index=False)

    # cell 10: 3-class variant.
    X3, y3 = make_classification(
        n_samples=300, n_features=8, n_informative=6, n_redundant=0,
        n_classes=3, n_clusters_per_class=1, random_state=8,
    )
    multi = pd.DataFrame(X3, columns=[f"descr_{i:02d}" for i in range(X3.shape[1])])
    multi["Target"] = y3
    _write_frame(DATA_DIR / "walkthrough_multiclass.csv", multi, index=False)


# ---------------------------------------------------------------------------
# complete_docking_workflow.ipynb -- cell 3 (demo ligand library CSV)
# ---------------------------------------------------------------------------
@_owned
def build_ligand_library() -> None:
    """CLEAN 8-row ligand library + the planted audit twin (r734, lead D).

    The default library every docking/chemistry demo loads carries ONLY
    RDKit-valid structures now; the two planted invalid rows (``not_a_smiles``
    and the empty SMILES) moved to
    ``data_audit/ligand_library_planted.csv`` so the audit/repair demos
    keep a real fixture without a clean default library that ships
    broken records.
    """
    DATA_AUDIT_DIR.mkdir(parents=True, exist_ok=True)
    clean_smiles = [
        "CC(=O)Oc1ccccc1C(=O)O",
        "CC(C)Cc1ccc(cc1)C(C)C(=O)O",
        "CC(=O)Nc1ccc(O)cc1",
        "Cn1cnc2c1c(=O)n(C)c(=O)n2C",
        "COc1ccc2cc(ccc2c1)C(C)C(=O)O",
        "CCOC(=O)c1ccc(N)cc1",
        "O=C1Oc2ccccc2C=C1",
        "COc1cc(C=O)ccc1O",
    ]
    clean_names = [
        "aspirin", "ibuprofen", "paracetamol", "caffeine",
        "naproxen", "benzocaine", "coumarin", "vanillin",
    ]
    _write_frame(
        DATA_DIR / "ligand_library.csv",
        pd.DataFrame({"name": clean_names, "SMILES": clean_smiles}),
        index=False,
    )
    _write_frame(
        DATA_AUDIT_DIR / "ligand_library_planted.csv",
        pd.DataFrame(
            {
                "name": clean_names + ["broken_row", "empty_row"],
                "SMILES": clean_smiles + ["not_a_smiles", None],
            }
        ),
        index=False,
    )


# ---------------------------------------------------------------------------
# part36 -- real 3D ligand PDBQT (generated once with the toolkit's own
# smiles_to_pdbqt: RDKit ETKDG + Meeko, seed 0) and the cleaned receptor.
# ---------------------------------------------------------------------------
ASPIRIN_DEMO_LIGAND_PDBQT = (
    b"REMARK SMILES CC(=O)Oc1ccccc1C(=O)O\n"
    b"REMARK SMILES IDX 5 1 6 2 7 3 8 4 9 5 10 6 4 7 2 8 3 9 1 10 11 11 12 12 13 13\n"
    b"REMARK H PARENT 13 14\n"
    b"ROOT\n"
    b"ATOM      1  C   UNL     1      -0.057  -0.533  -0.220  1.00  0.00    +0.145 A \n"
    b"ATOM      2  C   UNL     1      -0.103  -1.931  -0.237  1.00  0.00    +0.048 A \n"
    b"ATOM      3  C   UNL     1      -1.153  -2.594   0.395  1.00  0.00    +0.004 A \n"
    b"ATOM      4  C   UNL     1      -2.156  -1.863   1.030  1.00  0.00    +0.001 A \n"
    b"ATOM      5  C   UNL     1      -2.117  -0.464   1.029  1.00  0.00    +0.019 A \n"
    b"ATOM      6  C   UNL     1      -1.067   0.219   0.396  1.00  0.00    +0.102 A \n"
    b"ENDROOT\n"
    b"BRANCH   1   7\n"
    b"ATOM      7  O   UNL     1       1.007   0.069  -0.898  1.00  0.00    -0.426 OA\n"
    b"BRANCH   7   8\n"
    b"ATOM      8  C   UNL     1       2.032   0.461  -0.044  1.00  0.00    +0.308 C \n"
    b"ATOM      9  O   UNL     1       2.103   0.246   1.159  1.00  0.00    -0.252 OA\n"
    b"ATOM     10  C   UNL     1       3.078   1.183  -0.840  1.00  0.00    +0.139 C \n"
    b"ENDBRANCH   7   8\n"
    b"ENDBRANCH   1   7\n"
    b"BRANCH   6  11\n"
    b"ATOM     11  C   UNL     1      -1.034   1.705   0.366  1.00  0.00    +0.339 C \n"
    b"ATOM     12  O   UNL     1      -0.229   2.411  -0.214  1.00  0.00    -0.246 OA\n"
    b"BRANCH  11  13\n"
    b"ATOM     13  O   UNL     1      -2.036   2.259   1.076  1.00  0.00    -0.478 OA\n"
    b"ATOM     14  H   UNL     1      -1.883   3.222   0.983  1.00  0.00    +0.297 HD\n"
    b"ENDBRANCH  11  13\n"
    b"ENDBRANCH   6  11\n"
    b"TORSDOF 4\n"
)


@_owned
def build_aspirin_demo_ligand() -> None:
    data = ASPIRIN_DEMO_LIGAND_PDBQT
    _check(len(data) == PIN_ASPIRIN_LIGAND_BYTES,
           f"aspirin_demo_ligand.pdbqt is {len(data)} B, pinned {PIN_ASPIRIN_LIGAND_BYTES} B")
    _write_if_changed(DATA_DIR / "aspirin_demo_ligand.pdbqt", data)


@_owned
def build_lysozyme_clean_receptor() -> None:
    """Protein-only chain A copy of the pinned raw 1AKI receptor PDB.

    Removes the 78 crystallographic waters (HETATM), CONECT/MASTER records
    and keeps the original header + all 1,001 protein ATOM lines unchanged.
    """
    raw_path = DATA_DIR / "lysozyme_1aki.pdb"
    if not raw_path.is_file():
        # empty/--check tree: record the clean file as drift instead of
        # crashing on the missing source PDB
        _write_if_changed(DATA_DIR / "lysozyme_1aki_clean.pdb", b"")
        return
    raw = raw_path.read_text(encoding="utf-8").splitlines()
    header: list[str] = []
    atoms: list[str] = []
    for line in raw:
        if line.startswith("ATOM"):
            atoms.append(line)
        elif not atoms and line[:6].strip() not in {
            "HETATM", "CONECT", "MASTER", "END", "TER",
        }:
            header.append(line)
    remarks = [
        "REMARK   1 CLEANED DEMO RECEPTOR: protein-only chain A copy of PDB 1AKI",
        "REMARK   1 (hen egg-white lysozyme, 1.5 A). 78 crystallographic waters",
        "REMARK   1 removed; protein coordinates unchanged; original header kept.",
    ]
    data = ("\n".join(header + remarks + atoms + ["TER", "END"]) + "\n").encode("utf-8")
    _check(len(atoms) == 1001,
           f"lysozyme_1aki_clean.pdb protein atoms {len(atoms)} != 1001")
    _check(len(data) == PIN_CLEAN_RECEPTOR_BYTES,
           f"lysozyme_1aki_clean.pdb is {len(data)} B, pinned {PIN_CLEAN_RECEPTOR_BYTES} B")
    _write_if_changed(DATA_DIR / "lysozyme_1aki_clean.pdb", data)


# ---------------------------------------------------------------------------
# part36 demo-asset improvement -- extended ligand library (24 real drugs)
# ---------------------------------------------------------------------------
EXTENDED_LIGAND_TABLE = [
    ("aspirin", "CC(=O)Oc1ccccc1C(=O)O"),
    ("ibuprofen", "CC(C)Cc1ccc(cc1)C(C)C(=O)O"),
    ("paracetamol", "CC(=O)Nc1ccc(O)cc1"),
    ("caffeine", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"),
    ("naproxen", "COc1ccc2cc(ccc2c1)C(C)C(=O)O"),
    ("benzocaine", "CCOC(=O)c1ccc(N)cc1"),
    ("coumarin", "O=C1Oc2ccccc2C=C1"),
    ("vanillin", "COc1cc(C=O)ccc1O"),
    ("metformin", "CN(C)C(=N)N=C(N)N"),
    ("nicotine", "CN1CCCC1c1cccnc1"),
    ("warfarin", "CC(=O)CC(c1ccccc1)c1c(O)c2ccccc2oc1=O"),
    ("theophylline", "Cn1cnc2c1c(=O)[nH]c(=O)n2C"),
    ("diclofenac", "O=C(O)Cc1ccccc1Nc1c(Cl)cccc1Cl"),
    ("propranolol", "CC(C)NCC(O)COc1cccc2ccccc12"),
    ("lidocaine", "CCN(CC)CC(=O)Nc1c(C)cccc1C"),
    ("fluconazole", "OC(Cn1cncn1)(Cn1cncn1)c1ccc(F)cc1F"),
    ("captopril", "CC(CS)C(=O)N1CCCC1C(=O)O"),
    ("omeprazole", "COc1ccc2[nH]c(S(=O)Cc3ncc(C)c(OC)c3C)nc2c1"),
    ("sulfamethoxazole", "Cc1cc(NS(=O)(=O)c2ccc(N)cc2)no1"),
    ("trimethoprim", "COc1cc(Cc2cnc(N)nc2N)cc(OC)c1OC"),
    ("chloroquine", "CCN(CC)CCCC(C)Nc1ccnc2cc(Cl)ccc12"),
    ("ciprofloxacin", "O=C(O)c1cn(C2CC2)c2cc(N3CCNCC3)c(F)cc2c1=O"),
    ("acetazolamide", "CC(=O)Nc1nnc(S(N)(=O)=O)s1"),
    ("furosemide", "NS(=O)(=O)c1cc(C(=O)O)c(NCc2ccco2)cc1Cl"),
]


@_owned
def build_ligand_library_extended() -> None:
    """24 RDKit-valid, canonical-unique named drugs for broader docking demos.

    The 8-row ``ligand_library.csv`` stays byte-pinned for the notebooks;
    this companion table adds 16 chemically diverse drugs (antimicrobials,
    cardiovascular, CNS, metabolic) for ligand-preparation and screening
    demos.
    """
    from rdkit import Chem

    names = [name for name, _ in EXTENDED_LIGAND_TABLE]
    smiles = [smi for _, smi in EXTENDED_LIGAND_TABLE]
    mols = [Chem.MolFromSmiles(smi) for smi in smiles]
    _check(all(mol is not None for mol in mols),
           "ligand_library_extended.csv contains an invalid SMILES")
    canonical = [Chem.MolToSmiles(mol) for mol in mols if mol is not None]
    _check(len(set(names)) == len(names),
           "ligand_library_extended.csv names must be unique")
    _check(len(set(canonical)) == len(canonical),
           "ligand_library_extended.csv canonical SMILES must be unique")
    _check(len(names) == PIN_EXTENDED_LIGANDS,
           f"ligand_library_extended.csv has {len(names)} rows, pinned {PIN_EXTENDED_LIGANDS}")
    _write_frame(
        DATA_DIR / "ligand_library_extended.csv",
        pd.DataFrame({"name": names, "SMILES": smiles}),
        index=False,
    )


# ---------------------------------------------------------------------------
# complete_generative_workflow.ipynb -- cell 8 (embedded seed table)
# ---------------------------------------------------------------------------
SEED_TABLE = {
    "aspirin":     "CC(=O)Oc1ccccc1C(=O)O",
    "paracetamol": "CC(=O)Nc1ccc(O)cc1",
    "ibuprofen":   "CC(C)Cc1ccc(C(C)C(=O)O)cc1",
    "caffeine":    "Cn1c(=O)c2c(ncn2C)n(C)c1=O",
    "metformin":   "CN(C)C(=N)N=C(N)N",
    "nicotine":    "CN1CCCC1c1cccnc1",
    "warfarin":    "CC(=O)CC(c1ccccc1)c1c(O)c2ccccc2oc1=O",
    "theophylline": "Cn1cnc2c1c(=O)[nH]c(=O)n2C",
    "diclofenac":  "O=C(O)Cc1ccccc1Nc1c(Cl)cccc1Cl",
    "naproxen":    "COc1ccc2cc(C(C)C(=O)O)ccc2c1",
    "propranolol": "CC(C)NCC(O)COc1cccc2ccccc12",
    "lidocaine":   "CCN(CC)CC(=O)Nc1c(C)cccc1C",
}


@_owned
def build_seed_molecules() -> None:
    """12 named drugs, pinned at 443 B with NO trailing newline.

    pandas' ``to_csv`` always appends a trailing newline (444 B) -- this
    byte size is pinned by the round-22 reconstruction and the generative
    notebook's "byte-identical content" claim, so the file is a manual
    join with the final newline stripped.
    """
    text = "name,smiles\n" + "".join(f"{name},{smiles}\n" for name, smiles in SEED_TABLE.items())
    data = text.rstrip("\n").encode("utf-8")
    _check(len(data) == PIN_SEED_BYTES,
           f"seed_molecules.csv is {len(data)} B, pinned size is {PIN_SEED_BYTES} B")
    _write_if_changed(DATA_DIR / "seed_molecules.csv", data)


# ---------------------------------------------------------------------------
# round 204/205 -- the Recalculate-from-metadata card's bundled example.
# The file shipped in round 204 but no builder path claimed it, so
# --check mode flagged it as an orphan (the provenance guard caught the
# gap the same day -- this step closes it).
# ---------------------------------------------------------------------------
_SELECTION_EXAMPLE_SMILES = [
    "CC(=O)Oc1ccccc1C(=O)O",   # aspirin
    "CN1C=NC2=C1C(=O)N(C)C(=O)N2C",  # caffeine
    "CC(=O)Nc1ccc(O)cc1",      # paracetamol
    "CC(C)Cc1ccc(cc1)C(C)C(=O)O",  # ibuprofen
    "COc1cc2c(cc1OC)C(=O)C(C)(O)CC2",  # a chromanone scaffold
    "c1ccc2c(c1)ncnc2N",       # quinazoline
    "CC(=O)Nc1nncc(c1C(C)=O)N",  # a heteroaryl amide
    "OC(=O)c1ccccc1N",         # anthranilic acid
]

_SELECTION_SOURCE_NOTE = (
    "Bundled example: variance-ranked top-24 of the ecfp + descriptors "
    "families over eight diverse drug-like molecules (aspirin, caffeine, "
    "paracetamol, ibuprofen, a chromanone scaffold, quinazoline, a "
    "heteroaryl amide, anthranilic acid) -- the Recalculate from metadata "
    "card loads this file so the roundtrip is one click."
)


@_owned
def build_selection_metadata() -> None:
    """The recalculation card's bundled example, via the factory's own saver.

    ``examples/data/selection_metadata.json`` is regenerated through the
    SAME pipeline the playground card drives: :func:`compute_feature_frame`
    over the eight fixed drug-like molecules, :func:`select_top_features`
    (variance, k=24 -- fully deterministic over a fixed corpus), then
    :func:`selection_metadata` for the JSON-ready dict.  ``source_note``
    and ``example_smiles`` are the builder's own provenance keys, appended
    after the saver's keys exactly as the round-204 file had them.
    """
    from pharmaml.chem.features import (
        compute_feature_frame,
        rank_features,
        select_top_features,
        selection_metadata,
    )

    frame, report = compute_feature_frame(
        _SELECTION_EXAMPLE_SMILES, families=("descriptors", "ecfp")
    )
    scores = rank_features(frame).reindex(frame.columns)  # variance; column order
    # r734 (part31 lead E): the method label is recorded explicitly so the
    # bundled metadata file carries the honest ranking method ("variance")
    # instead of an empty string.
    selection = select_top_features(frame, scores, k=24, method="variance")
    metadata = selection_metadata(selection, report, k=24)
    metadata["source_note"] = _SELECTION_SOURCE_NOTE
    metadata["example_smiles"] = list(_SELECTION_EXAMPLE_SMILES)
    # round-204's file ends WITHOUT a trailing newline (json.dumps output
    # verbatim) -- kept byte-identical so --check stays clean.
    payload = json.dumps(metadata, indent=2).encode("utf-8")
    _write_if_changed(DATA_DIR / "selection_metadata.json", payload)


# ---------------------------------------------------------------------------
# complete_docking_workflow.ipynb -- cell 29 (synthetic AutoDock4 campaign)
# ---------------------------------------------------------------------------
def make_dlg(seed: int, n_clusters: int = 5, total_runs: int = 50) -> str:
    """Synthetic AutoDock4 DLG ending in the 'Successful Completion' sentinel."""
    rng = np.random.default_rng(seed)
    lowest = np.sort(rng.uniform(-11.8, -4.5, size=n_clusters))[::-1]
    sizes = rng.multinomial(total_runs, [1 / n_clusters] * n_clusters) + 1
    mean = lowest + rng.uniform(0.05, 0.6, size=n_clusters)   # mean sits above the lowest
    lines = [
        "AutoDock4 log file (demo)",
        "",
        "________",
        "CLUSTERING HISTOGRAM",
        "__________________",
        "______________________________________________________________________",
        "Cluster Rank | Lowest Energy | Run | Mean Energy | # in Cluster",
        "_____________|_______________|_____|_____________|________________",
    ]
    run = int(rng.integers(1, total_runs))
    for rank in range(n_clusters):
        lines.append(
            f"     {rank + 1}       |     {lowest[rank]:7.2f}    |  {run:3d} |"
            f"    {mean[rank]:7.2f}    |   {sizes[rank]:3d} |"
        )
    lines += [
        "____________|_______________|_____|_____________|________________",
        "",
        "Successful Completion",
    ]
    return "\n".join(lines) + "\n"


CAMPAIGN_LIGANDS = [
    ("aspirin", "CC(=O)Oc1ccccc1C(=O)O"),
    ("ibuprofen", "CC(C)Cc1ccc(cc1)C(C)C(=O)O"),
    ("naproxen", "COc1ccc2cc(ccc2c1)C(C)C(=O)O"),
    ("paracetamol", "CC(=O)Nc1ccc(O)cc1"),
    ("caffeine", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"),
    ("theophylline", "Cn1c(=O)c2[nH]cnc2n(C)c1=O"),
    ("metformin", "CN(C)C(=N)N=C(N)N"),
    ("benzocaine", "CCOC(=O)c1ccc(N)cc1"),
    ("propranolol", "CC(C)NCC(O)COc1cccc2ccccc12"),
    ("nicotine", "CN1CCCC1c1cccnc1"),
    ("atenolol", "CC(C)NCC(O)COc1ccc(CC(N)=O)cc1"),
    ("lidocaine", "CCN(CC)CC(=O)Nc1c(C)cccc1C"),
    ("coumarin", "O=C1Oc2ccccc2C=C1"),
    ("vanillin", "COc1cc(C=O)ccc1O"),
]

BENZOCAINE_README = """\
# 08_benzocaine -- MISSING_LOG audit case

This run never produced its r.dlg / r.glg: the log was lost before the
audit, so the folder deliberately holds no docking output.
check_docking_completion reports MISSING_LOG here.  The campaign's other
planted audit case is 10_nicotine (INCOMPLETE).
"""

CAMPAIGN_README = """\
# Demo docking campaign (synthetic)

14 AutoDock4-style ligand folders (01_aspirin .. 14_vanillin); each
complete run holds a synthetic r.dlg cluster table + r.glg.

Audit cases:
  08_benzocaine  MISSING_LOG  (no r.dlg/r.glg; README inside)
  10_nicotine    INCOMPLETE   (interrupted before clustering)

Audit: 12 OK / 1 MISSING_LOG / 1 INCOMPLETE
"""


@_owned
def build_docking_campaign() -> None:
    campaign = DATA_DIR / "docking_campaign"
    for i, (name, _) in enumerate(CAMPAIGN_LIGANDS, start=1):
        folder = campaign / f"{i:02d}_{name}"
        if name == "benzocaine":
            # no r.dlg / r.glg written -> MISSING_LOG audit case
            _write_if_changed(folder / "README.md", BENZOCAINE_README.encode("utf-8"))
            continue
        if name == "nicotine":
            # no cluster table -> parses as INCOMPLETE
            _write_if_changed(
                folder / "r.dlg",
                b"AutoDock4 log file (demo)\n\n... run interrupted before clustering\n",
            )
            _write_if_changed(folder / "r.glg", b"autogrid4 log (demo)\n")
            continue
        dlg = make_dlg(seed=100 + i)
        _check(len(dlg.encode()) == PIN_DLG_BYTES,
               f"{folder.name}/r.dlg is {len(dlg.encode())} B, pinned ~{PIN_DLG_BYTES} B")
        _write_if_changed(folder / "r.dlg", dlg.encode("utf-8"))
        _write_if_changed(folder / "r.glg", b"autogrid4 log (demo)\n")

    # Campaign-root manifest + README explaining the two audit cases.
    manifest = pd.DataFrame(CAMPAIGN_LIGANDS, columns=["name", "SMILES"])
    _write_frame(campaign / "ligands.csv", manifest, index=False)
    _write_if_changed(campaign / "README.md", CAMPAIGN_README.encode("utf-8"))


# ---------------------------------------------------------------------------
# PDB fixtures (fetched from RCSB only when missing)
# ---------------------------------------------------------------------------
def _fetch_pdb(url: str, dest: Path, pinned_bytes: int) -> None:
    STATS["paths"].append(dest)
    STATS["owners"][str(dest)] = _OWNER["name"]
    if dest.is_file():
        if CHECK_ONLY["active"] and dest.stat().st_size != pinned_bytes:
            STATS["drift"].append(
                f"{dest} is {dest.stat().st_size} B, pinned size is {pinned_bytes} B "
                f"(owner: {_OWNER['name']})"
            )
        return
    if CHECK_ONLY["active"]:
        STATS["drift"].append(
            f"{dest} is missing (fetch skipped in --check mode) "
            f"(owner: {_OWNER['name']})"
        )
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"fetching {url} -> {dest}")
    with urllib.request.urlopen(url, timeout=120) as response:
        data = response.read()
    _check(len(data) == pinned_bytes,
           f"{dest.name} downloaded as {len(data)} B, pinned size is {pinned_bytes} B")
    dest.write_bytes(data)
    STATS["fetched"].append(str(dest))


@_owned
def ensure_pdbs() -> None:
    _fetch_pdb("https://files.rcsb.org/download/1AKI.pdb",
               DATA_DIR / "lysozyme_1aki.pdb", PIN_LYSOZYME_BYTES)
    _fetch_pdb("https://files.rcsb.org/download/1CRN.pdb",
               TESTS_DATA_DIR / "1crn.pdb", PIN_CRN_BYTES)


# ---------------------------------------------------------------------------
# Verification: re-read every file and pin the notebook-committed numbers
# ---------------------------------------------------------------------------
def verify() -> None:
    def read(name: str, **kwargs: object) -> pd.DataFrame:
        return pd.read_csv(DATA_DIR / name, **kwargs)  # type: ignore[arg-type]

    # QSAR tables (ML notebook pins; r734 -- chemically real, binary).
    cls = read("qsar_classification.csv")
    _check(cls.shape == (420, 11), f"qsar_classification.csv shape {cls.shape} != (420, 11)")
    census = cls["activity"].value_counts().to_dict()
    _check(set(census) == {"active", "inactive"},
           f"qsar_classification.csv must be BINARY, census {census}")
    _check(census == PIN_QSAR_CLS_CENSUS,
           f"qsar_classification.csv census {census} != {PIN_QSAR_CLS_CENSUS}")
    _check(cls["SMILES"].is_unique, "qsar_classification.csv SMILES must be UNIQUE (r734)")
    from rdkit import Chem
    from rdkit.Chem import Descriptors
    from rdkit.Chem.Scaffolds import MurckoScaffold
    _check(all(Chem.MolFromSmiles(s) is not None for s in cls["SMILES"]),
           "qsar_classification.csv carries an invalid SMILES")
    cls_scaffolds = {
        MurckoScaffold.MurckoScaffoldSmiles(mol=Chem.MolFromSmiles(s))
        for s in cls["SMILES"]
    }
    _check(len(cls_scaffolds) >= 10,
           f"qsar_classification.csv has only {len(cls_scaffolds)} Murcko scaffolds (want >= 10)")
    for idx in (0, len(cls) // 2, len(cls) - 1):   # descriptor agreement spot rows
        row = cls.iloc[idx]
        mol = Chem.MolFromSmiles(str(row["SMILES"]))
        assert mol is not None
        _check(abs(Descriptors.MolWt(mol) - float(row["MolWt"])) < 0.02,
               f"qsar_classification.csv row {idx} MolWt disagrees with RDKit")
        _check(abs(Descriptors.MolLogP(mol) - float(row["MolLogP"])) < 0.02,
               f"qsar_classification.csv row {idx} MolLogP disagrees with RDKit")
        _check(abs(Descriptors.TPSA(mol) - float(row["TPSA"])) < 0.1,
               f"qsar_classification.csv row {idx} TPSA disagrees with RDKit")

    multi = read("qsar_multiclass.csv")
    _check(multi.shape == (360, 21), f"qsar_multiclass.csv shape {multi.shape} != (360, 21)")
    mcensus = multi["Target"].value_counts().to_dict()
    _check(mcensus == PIN_QSAR_MULTI_CENSUS,
           f"qsar_multiclass.csv census {mcensus} != {PIN_QSAR_MULTI_CENSUS}")

    reg = read("qsar_regression.csv")
    _check(reg.shape == (260, 21) and "pIC50" in reg.columns,
           f"qsar_regression.csv shape {reg.shape}, columns {list(reg.columns)[:3]}...")
    # 100x-103 database-audit pin: the endpoint stays inside the
    # assay-plausible window (pre-103 it ranged -4.3..14.7).
    _check(reg["pIC50"].between(3.0, 11.0).all(),
           f"qsar_regression.csv pIC50 outside [3, 11]: "
           f"min={reg['pIC50'].min():.3f} max={reg['pIC50'].max():.3f}")

    lib = read("screening_library.csv")
    _check(len(lib) == 79, f"screening_library.csv has {len(lib)} rows, pinned 79")

    struct = read("library_with_descriptors.csv")
    _check(struct.shape == (77, 10), f"library_with_descriptors.csv shape {struct.shape} != (77, 10)")
    aspirin = struct.iloc[0]
    for column, want in (("MolWt", 180.16), ("MolLogP", 1.31), ("TPSA", 63.60),
                         ("NumHDonors", 1), ("NumHAcceptors", 3)):
        got = float(aspirin[column])
        _check(abs(got - want) < 0.01,
               f"library_with_descriptors.csv aspirin {column} = {got}, pinned ~{want}")

    # Cell-line tables (cellline notebook pins; r734 -- clean default + planted twin).
    screen = read("cellline_screen.csv")
    _check(len(screen) == 184, f"cellline_screen.csv has {len(screen)} rows, pinned 184")
    _check(screen["cell_line"].nunique() == 23 and screen["tissue"].nunique() == 11,
           f"cellline_screen.csv {screen['cell_line'].nunique()} lines / "
           f"{screen['tissue'].nunique()} tissues, pinned 23 / 11")
    _check("AUC" in screen.columns and screen["AUC"].between(0.05, 1.0).all(),
           "cellline_screen.csv AUC column missing or out of (0.05, 1.0)")
    _check(screen["LN_IC50"].notna().all(), "cellline_screen.csv must carry NO missing potency (r734)")
    _check(not screen.duplicated(subset=["cell_line", "compound"]).any(),
           "cellline_screen.csv must carry NO duplicate assay row (r734)")
    planted = read("data_audit/cellline_screen_planted.csv")
    _check(len(planted) == 185 and int(planted["LN_IC50"].isna().sum()) == 1,
           "data_audit/cellline_screen_planted.csv must keep the planted missing potency")
    _check(len(planted[planted.duplicated(subset=["cell_line", "compound"], keep=False)]) == 2,
           "data_audit/cellline_screen_planted.csv must keep the planted duplicate pair")

    expr = read("cellline_expression.csv", index_col="cell_line")
    _check(expr.shape == (23, 300), f"cellline_expression.csv shape {expr.shape} != (23, 300)")

    # PK profile: the committed-output pins, computed through the package
    # (log value reflects the round-20a log-trapezoid fix; the notebook's
    # own committed output predates it).
    from pharmaml.pharma.pk import auc_trapezoid

    pk = read("pk_profile.csv")
    times = pk["time_h"].to_numpy()
    conc = pk["conc_ng_ml"].to_numpy()
    auc_linear = auc_trapezoid(times, conc)
    positive = conc > 0
    auc_log = auc_trapezoid(times[positive], conc[positive], method="log")
    _check(len(pk) == 49, f"pk_profile.csv has {len(pk)} rows, pinned 49")
    _check(float(times[0]) == 0.0 and float(conc[0]) == 0.0,
           "pk_profile.csv must start with a t=0 zero concentration sample")
    _check(abs(auc_linear - PIN_AUC_LINEAR) < 5e-5,
           f"pk_profile.csv AUC linear {auc_linear:.4f} != {PIN_AUC_LINEAR}")
    _check(abs(auc_log - PIN_AUC_LOG) < 5e-5,
           f"pk_profile.csv AUC log {auc_log:.4f} != {PIN_AUC_LOG}")

    # Walkthrough tables (walkthrough notebook pins; r734 -- unique molecules, binary).
    compounds = read("walkthrough_compounds.csv")
    _check(compounds.shape == (180, 8), f"walkthrough_compounds.csv shape {compounds.shape} != (180, 8)")
    walk_scaffolds = {
        MurckoScaffold.MurckoScaffoldSmiles(mol=Chem.MolFromSmiles(s))
        for s in compounds["SMILES"]
    }
    _check(len(walk_scaffolds) >= 10,
           f"walkthrough_compounds.csv has only {len(walk_scaffolds)} Murcko scaffolds (want >= 10)")
    wcensus = compounds["activity"].value_counts().to_dict()
    _check(set(wcensus) == {"active", "inactive"},
           f"walkthrough_compounds.csv must be BINARY, census {wcensus}")
    _check(wcensus == PIN_WALKTHROUGH_CENSUS,
           f"walkthrough_compounds.csv census {wcensus} != {PIN_WALKTHROUGH_CENSUS}")
    # r734 database-audit pins: every row a UNIQUE valid molecule, the first
    # 12 rows the seed universe verbatim (the vocabulary linkage).
    wsmiles = compounds["SMILES"].astype(str).tolist()
    _check(len(set(wsmiles)) == 180, "walkthrough_compounds.csv SMILES must be UNIQUE (r734)")
    _check(all(Chem.MolFromSmiles(s) is not None for s in wsmiles),
           "walkthrough_compounds.csv contains an invalid SMILES")
    _check(wsmiles[:12] == WALKTHROUGH_SMILES_VOCAB,
           "walkthrough_compounds.csv first 12 rows must be the seed universe (r734)")
    wrow = compounds.iloc[0]      # aspirin: descriptor agreement spot row
    _check(abs(Descriptors.MolWt(Chem.MolFromSmiles(wsmiles[0])) - float(wrow["MolWt"])) < 0.02,
           "walkthrough_compounds.csv aspirin MolWt disagrees with RDKit")
    _check(read("walkthrough_classification.csv").shape == (300, 9),
           "walkthrough_classification.csv shape drifted from (300, 9)")
    wm = read("walkthrough_multiclass.csv")
    _check(wm.shape == (300, 9) and wm["Target"].nunique() == 3,
           "walkthrough_multiclass.csv shape/classes drifted from (300, 9) / 3 classes")

    lig = read("ligand_library.csv")
    _check(len(lig) == 8, "ligand_library.csv must hold the 8 CLEAN rows (r734)")
    _check(all(Chem.MolFromSmiles(s) is not None for s in lig["SMILES"]),
           "ligand_library.csv must carry ONLY valid SMILES (r734)")
    planted_lig = read("data_audit/ligand_library_planted.csv")
    _check(len(planted_lig) == 10, "data_audit/ligand_library_planted.csv must hold 10 rows")
    invalid = {str(s) for s in planted_lig["SMILES"].dropna()
               if Chem.MolFromSmiles(str(s)) is None}
    _check(invalid == {"not_a_smiles"},
           f"data_audit/ligand_library_planted.csv planted-invalid set {invalid}")

    ext = read("ligand_library_extended.csv")
    _check(ext.shape == (PIN_EXTENDED_LIGANDS, 2),
           f"ligand_library_extended.csv shape {ext.shape} != ({PIN_EXTENDED_LIGANDS}, 2)")
    _check(ext["name"].is_unique, "ligand_library_extended.csv names must be unique")
    ext_mols = [Chem.MolFromSmiles(str(s)) for s in ext["SMILES"]]
    _check(all(m is not None for m in ext_mols),
           "ligand_library_extended.csv carries an invalid SMILES")
    ext_canon = [Chem.MolToSmiles(m) for m in ext_mols if m is not None]
    _check(len(set(ext_canon)) == len(ext_canon),
           "ligand_library_extended.csv canonical SMILES must be unique")
    _check(set(lig["SMILES"]) <= set(ext["SMILES"]),
           "ligand_library_extended.csv must include the starter 8 ligands")

    from pharmaml.docking.contacts import read_pdb_atoms, read_pdbqt_atoms
    aspirin_pose = read_pdbqt_atoms(DATA_DIR / "aspirin_demo_ligand.pdbqt")
    _check(len(aspirin_pose) == 14,
           f"aspirin_demo_ligand.pdbqt has {len(aspirin_pose)} atoms, expected 14")
    aspirin_text = (DATA_DIR / "aspirin_demo_ligand.pdbqt").read_text(encoding="utf-8")
    _check("REMARK SMILES CC(=O)Oc1ccccc1C(=O)O" in aspirin_text
           and "TORSDOF 4" in aspirin_text,
           "aspirin_demo_ligand.pdbqt lost its SMILES remark or torsdof count")
    clean_atoms = read_pdb_atoms(DATA_DIR / "lysozyme_1aki_clean.pdb")
    _check(len(clean_atoms) == 1001,
           f"lysozyme_1aki_clean.pdb has {len(clean_atoms)} atoms, expected 1001")
    _check(all(atom.resname != "HOH" for atom in clean_atoms),
           "lysozyme_1aki_clean.pdb must contain no waters")

    # part37 -- real docking pair, ready ligands, real solubility, MD files,
    # extended AMR and PK/PD demo assets.
    receptor_pdbqt = (DATA_DIR / "lysozyme_1aki.pdbqt").read_text(encoding="utf-8")
    _check(receptor_pdbqt.count("ATOM") == 1262,
           "lysozyme_1aki.pdbqt must hold 1,262 prepared receptor atoms")
    _check("HD" in receptor_pdbqt, "lysozyme_1aki.pdbqt lost its polar hydrogens")
    vina_pose = read_pdbqt_atoms(DATA_DIR / "aspirin_docked_1aki_vina.pdbqt")
    _check(len(vina_pose) == 14,
           f"aspirin_docked_1aki_vina.pdbqt has {len(vina_pose)} atoms, expected 14")
    vina_text = (DATA_DIR / "aspirin_docked_1aki_vina.pdbqt").read_text(encoding="utf-8")
    _check("REMARK VINA RESULT:" in vina_text and vina_text.count("MODEL") == 9,
           "aspirin_docked_1aki_vina.pdbqt must hold nine Vina poses")
    for drug, expected_atoms in (
        ("ibuprofen", 16), ("naproxen", 18), ("paracetamol", 13), ("caffeine", 14),
    ):
        atoms = read_pdbqt_atoms(DATA_DIR / f"{drug}_demo_ligand.pdbqt")
        _check(len(atoms) == expected_atoms,
               f"{drug}_demo_ligand.pdbqt has {len(atoms)} atoms, expected {expected_atoms}")
        text = (DATA_DIR / f"{drug}_demo_ligand.pdbqt").read_text(encoding="utf-8")
        _check("REMARK SMILES" in text and "TORSDOF" in text,
               f"{drug}_demo_ligand.pdbqt lost its SMILES remark or torsdof")
    solubility = read("delaney_solubility.csv")
    _check(solubility.shape == (PIN_DELANEY_ROWS, 4),
           f"delaney_solubility.csv shape {solubility.shape} != ({PIN_DELANEY_ROWS}, 4)")
    _check(list(solubility.columns) == [
        "compound_id", "SMILES", "logS_measured", "logS_esol_predicted"],
        "delaney_solubility.csv columns drifted")
    _check(solubility["logS_measured"].between(-12.0, 2.0).all(),
           "delaney_solubility.csv measured values outside the physical range")
    md_top = (DATA_DIR / "md_demo_topology.pdb").read_text(encoding="utf-8")
    md_traj = (DATA_DIR / "md_demo_trajectory.pdb").read_text(encoding="utf-8")
    _check(md_top.count("\nATOM") == 60 and md_traj.count("\nATOM") == 480,
           "MD demo PDB atom counts drifted (expected 60 topology / 480 trajectory)")
    _check(md_traj.count("MODEL") == 8,
           "md_demo_trajectory.pdb must hold eight models")
    from pharmaml.md.xvg import parse_xvg
    colvar = parse_xvg(DATA_DIR / "md_demo_colvar.xvg")
    _check(len(colvar.time) == 41, "md_demo_colvar.xvg must hold 41 rows")
    amr_ext = read("amr_demo_cohort_extended.csv")
    _check(len(amr_ext) == 26 and amr_ext["isolate_id"].nunique() == 12,
           "amr_demo_cohort_extended.csv must hold 26 cells over 12 isolates")
    _check(set(amr_ext["data_status"]) == {"SYNTHETIC_DEMO"},
           "amr_demo_cohort_extended.csv must stay labelled SYNTHETIC_DEMO")
    amr_text = (DATA_DIR / "amr_demo_amrfinder.txt").read_text(encoding="utf-8")
    _check("blaCTX-M-15" in amr_text and "blaKPC-2" in amr_text,
           "amr_demo_amrfinder.txt lost its resistance-gene rows")
    pk_iv = read("pk_profile_iv.csv")
    _check(len(pk_iv) == 49 and pk_iv["conc_ng_ml"].iloc[0] > 0,
           "pk_profile_iv.csv must hold 49 rows starting at a positive C0")
    pk_cov = read("pk_population_covariates.csv")
    _check(len(pk_cov) == 120 and pk_cov["subject"].nunique() == 12,
           "pk_population_covariates.csv must hold 12 subjects x 10 times")
    _check({"age_years", "sex", "creatinine_clearance_ml_min"} <= set(pk_cov.columns),
           "pk_population_covariates.csv lost its covariate columns")

    import json as _json
    selection = _json.loads((DATA_DIR / "selection_metadata.json").read_text())
    _check(selection.get("method") == "variance",
           f"selection_metadata.json method must be 'variance' (r734), got {selection.get('method')!r}")

    seed_path = DATA_DIR / "seed_molecules.csv"
    _check(seed_path.stat().st_size == PIN_SEED_BYTES,
           f"seed_molecules.csv is {seed_path.stat().st_size} B, pinned {PIN_SEED_BYTES} B (no trailing newline)")
    _check(not seed_path.read_bytes().endswith(b"\n"), "seed_molecules.csv must NOT end with a newline")
    _check(len(read("seed_molecules.csv")) == 12, "seed_molecules.csv must hold 12 rows")

    # Docking campaign: audit with the package's own tooling.
    from pharmaml.docking import check_docking_completion, parse_dlg_summary
    from pharmaml.docking.parsing import parse_dlg_cluster_table
    from pharmaml.exceptions import DockingParseError

    campaign = DATA_DIR / "docking_campaign"
    audit = check_docking_completion(campaign)
    counts = audit["status"].value_counts().to_dict()
    _check(counts == PIN_CAMPAIGN_AUDIT,
           f"campaign audit {counts} != {PIN_CAMPAIGN_AUDIT}")
    _check(audit.set_index("folder").loc["10_nicotine", "status"] == "INCOMPLETE",
           "10_nicotine must parse as INCOMPLETE")
    _check(audit.set_index("folder").loc["08_benzocaine", "status"] == "MISSING_LOG",
           "08_benzocaine must report MISSING_LOG")
    aspirin_summary = parse_dlg_summary(campaign / "01_aspirin" / "r.dlg")
    subset = {key: aspirin_summary[key] for key in PIN_ASPIRIN_SUMMARY}
    _check(subset == PIN_ASPIRIN_SUMMARY,
           f"01_aspirin summary {subset} != notebook pin {PIN_ASPIRIN_SUMMARY}")
    for i, (name, _) in enumerate(CAMPAIGN_LIGANDS, start=1):
        dlg = campaign / f"{i:02d}_{name}" / "r.dlg"
        if name == "benzocaine":
            _check(not dlg.is_file(), "08_benzocaine must have no r.dlg")
            continue
        if name == "nicotine":
            _check(dlg.stat().st_size == PIN_INTERRUPTED_DLG_BYTES,
                   f"10_nicotine/r.dlg is {dlg.stat().st_size} B, pinned {PIN_INTERRUPTED_DLG_BYTES}")
            unparseable = False
            try:
                parse_dlg_cluster_table(dlg)
            except DockingParseError:
                unparseable = True
            _check(unparseable, "10_nicotine/r.dlg must NOT parse (interrupted before clustering)")
            continue
        _check(dlg.stat().st_size == PIN_DLG_BYTES,
               f"{i:02d}_{name}/r.dlg is {dlg.stat().st_size} B, pinned {PIN_DLG_BYTES}")
        glg = campaign / f"{i:02d}_{name}" / "r.glg"
        _check(glg.stat().st_size == PIN_GLG_BYTES,
               f"{i:02d}_{name}/r.glg is {glg.stat().st_size} B, pinned {PIN_GLG_BYTES}")

    # batch_run_directories smoke: idempotent re-run -- existing outputs are
    # skipped.  Benzocaine always fails loudly with "missing r.gpf" (it has
    # no files at all).  Nicotine's outcome depends on the package's
    # dlg-trust semantics: round-23 skipped any existing r.dlg (notebook's
    # committed "10_nicotine -> ok"); the sentinel-trust rule added later
    # re-runs interrupted logs and fails on the missing r.dpf instead.
    # Both outcomes confirm the fixture, so only the stable parts are pinned.
    from pharmaml.docking import batch_run_directories

    results = batch_run_directories(campaign, workers=2)
    by_folder = {r.directory.name: r for r in results}
    _check(len(by_folder) == 14, f"batch_run_directories saw {len(by_folder)} folders, expected 14")
    for i, (name, _) in enumerate(CAMPAIGN_LIGANDS, start=1):
        result = by_folder[f"{i:02d}_{name}"]
        if name == "benzocaine":
            _check(not result.ok and "r.gpf" in (result.error or ""),
                   f"benzocaine batch failure should be the missing r.gpf, got {result.error!r}")
        elif name == "nicotine":
            note = "ok (existing r.dlg trusted)" if result.ok else f"not ok ({result.error})"
            print(f"[batch] 10_nicotine -> {note}")
        else:
            _check(result.ok, f"{i:02d}_{name} should re-run as ok, got {result.error!r}")


def print_inventory() -> None:
    files = sorted(p for p in DATA_DIR.rglob("*") if p.is_file())
    total = 0
    print("\n=== examples/data inventory ===")
    for path in files:
        size = path.stat().st_size
        total += size
        digest = hashlib.md5(path.read_bytes()).hexdigest()[:8]
        shape = ""
        if path.suffix == ".csv":
            frame = pd.read_csv(path)
            shape = f"  {frame.shape[0]}x{frame.shape[1]}"
        print(f"{path.relative_to(DATA_DIR)!s:<44}{shape:<10}{size:>9} B  md5:{digest}")
    print(f"--- {len(files)} files, {total:,} B total")


def _drift_report() -> int:
    """--check mode gate: 0 when disk == builder output, else 1.

    Beyond byte-identity of the owned files, this also flags ORPHANS --
    files sitting under ``examples/data`` that no builder path claims --
    so the inventory can never silently grow a file the notebooks do
    not know about.
    """
    disk = {p for p in DATA_DIR.rglob("*") if p.is_file()}
    owned = {Path(p) for p in STATS["paths"]}
    for orphan in sorted(disk - owned):
        STATS["drift"].append(f"{orphan} is on disk but the builder never writes it")
    drift = STATS["drift"]
    if drift:
        print(f"DRIFT: {len(drift)} problem(s) between examples/data and the builder output:")
        for line in drift:
            print(f"  - {line}")
        return 1
    print(
        f"check OK: {STATS['unchanged']} file(s) byte-identical to the builder output, "
        f"{len(owned)} owned, no orphans under {DATA_DIR}"
    )
    return 0



# -- the contact-map/PLIF demo pose (r264) --------------------------------
# Ten synthetic atoms placed clash-free (>= 2.4 A) at 2.9-4.2 A from
# real 1AKI binding-cleft atoms by the r264 sphere-search placement
# (seed 20261111, one-shot; embedded here as immutable content the way
# the campaign README is -- the geometry IS the deliverable).  The
# receptor side is examples/data/lysozyme_1aki.pdb; the REMARK lines
# inside carry the provenance.
CONTACTS_DEMO_LIGAND_PDBQT = (
    b"REMARK  contacts_demo_ligand -- SYNTHETIC ligand-pose geometry for the\n"
    b"REMARK  contact-map/PLIF demo: ten atoms placed at 2.9-4.2 A from real\n"
    b"REMARK  1AKI atoms (ASP52/101 carboxylates, ASN59/103 donors, TRP62/63/108\n"
    b"REMARK  walls, VAL109/ALA107 carbons), clash-free (no receptor atom closer\n"
    b"REMARK  than 2.4 A). Not a bonded molecule -- a documented geometry demo,\n"
    b"REMARK  the twin of the synthetic r.dlg campaign. Receptor side:\n"
    b"REMARK  examples/data/lysozyme_1aki.pdb (real hen egg-white lysozyme, 1.5 A).\n"
    b"ATOM      1   N1 LIG L   1      22.400  37.419  12.054  1.00  0.00    0.000 NA\n"
    b"ATOM      2   N2 LIG L   1      16.981  27.436  -3.992  1.00  0.00    0.000 NA\n"
    b"ATOM      3   O2 LIG L   1      15.833  26.612  13.856  1.00  0.00    0.000 OA\n"
    b"ATOM      4   N3 LIG L   1      13.150  28.904   7.502  1.00  0.00    0.000 ND\n"
    b"ATOM      5   C4 LIG L   1      12.879  35.184   2.240  1.00  0.00    0.000  C\n"
    b"ATOM      6   C5 LIG L   1      19.582  31.320   1.114  1.00  0.00    0.000  C\n"
    b"ATOM      7   C6 LIG L   1      26.593  23.046   2.990  1.00  0.00    0.000  C\n"
    b"ATOM      8   N4 LIG L   1      18.082  32.433  -0.803  1.00  0.00    0.000 ND\n"
    b"ATOM      9   C7 LIG L   1      18.579  31.761   4.768  1.00  0.00    0.000  C\n"
    b"ATOM     10   C8 LIG L   1      14.850  24.554  -4.476  1.00  0.00    0.000  C\n"
    b"TER\n"
)

PIN_CONTACTS_DEMO_BYTES = 1303


@_owned
def build_contacts_demo_ligand() -> None:
    data = CONTACTS_DEMO_LIGAND_PDBQT
    _check(len(data) == PIN_CONTACTS_DEMO_BYTES,
           f"contacts_demo_ligand.pdbqt is {len(data)} B, pinned {PIN_CONTACTS_DEMO_BYTES} B")
    _write_if_changed(DATA_DIR / "contacts_demo_ligand.pdbqt", data)


# -- the AMR demo cohort mirror (part32 §3.2) --------------------------
# examples/data/amr_demo_cohort.csv is derived from the SINGLE
# authoritative source — the app's own fixed demo tables
# (pharmaml.amr.isolates.DEMO_AST_PANEL + the demo cohort registry)
# interpreted through the REAL breakpoint engine (the same
# default_registry() + scope derivation the /amr/ast/interpret route
# uses). No second hand-maintained dataset: the shipped CSV is the
# engine's verdict joined with the isolate metadata, and every row
# carries the SYNTHETIC_DEMO status label.
AMR_COHORT_COLUMNS = [
    "isolate_id", "organism", "tax_id", "specimen", "source_site",
    "collected_at", "subject_label", "antimicrobial", "method",
    "reported_value", "unit", "interpretation", "data_status",
]


@_owned
def build_amr_demo_cohort() -> None:
    from pharmaml.amr.ast import parse_reported_value
    from pharmaml.amr.breakpoints import default_registry, interpret
    from pharmaml.amr.isolates import DEMO_AST_PANEL, IsolateRegistry
    from pharmaml.amr.models import (
        ASTMethod,
        ASTObservation,
        ASTValueUnit,
    )
    from pharmaml.amr.taxonomy import get_organism

    registry = IsolateRegistry()
    registry.load_demo_cohort()
    breakpoints = default_registry()
    records: list[dict[str, object]] = []
    for isolate_id, antimicrobial, method, reported, unit in DEMO_AST_PANEL:
        iso = registry.get(isolate_id)
        organism = get_organism(iso.tax_id)
        value, operator = parse_reported_value(reported)
        observation = ASTObservation(
            isolate_id=isolate_id,
            antimicrobial=antimicrobial,
            method=ASTMethod(method),
            value=value,
            unit=ASTValueUnit(unit),
            operator=operator,
        )
        scope = ";".join(
            s for s in (organism.scientific_name, organism.organism_group) if s
        )
        verdict = interpret(observation, scope, breakpoints)
        records.append(
            {
                "isolate_id": iso.isolate_id,
                "organism": organism.scientific_name,
                "tax_id": iso.tax_id,
                "specimen": iso.specimen.kind,
                "source_site": iso.specimen.source_site,
                "collected_at": iso.specimen.collected_at.isoformat(),
                "subject_label": iso.subject_label,
                "antimicrobial": antimicrobial,
                "method": method,
                "reported_value": reported,
                "unit": unit,
                "interpretation": verdict.category.value,
                "data_status": "SYNTHETIC_DEMO",
            }
        )
    frame = pd.DataFrame.from_records(records, columns=AMR_COHORT_COLUMNS)
    _write_frame(DATA_DIR / "amr_demo_cohort.csv", frame, index=False)


# ---------------------------------------------------------------------------
# part37 -- remaining demo-asset follow-ups (real docking pair, real
# solubility data, MD file demo, extended AMR + PK/PD, ready 3D ligands).
# Immutable build inputs live under tools/demo_sources (pinned above).
# ---------------------------------------------------------------------------
def _source_bytes(name: str) -> bytes:
    """Read an immutable build input and enforce its size + SHA-256 pin."""
    source = DEMO_SOURCES_DIR / name
    if not source.is_file():
        _fail(f"immutable demo source missing: {source}")
    data = source.read_bytes()
    expected_size, expected_sha = PIN_DEMO_SOURCES[name]
    _check(len(data) == expected_size,
           f"{name} source is {len(data)} B, pinned {expected_size} B")
    _check(hashlib.sha256(data).hexdigest() == expected_sha,
           f"{name} source sha256 differs from its pin")
    return data


def _copy_demo_source(source_name: str, dest_name: str) -> None:
    _write_if_changed(DATA_DIR / dest_name, _source_bytes(source_name))


@_owned
def build_prepared_receptor_pdbqt() -> None:
    """Meeko-prepared chain-A 1AKI receptor PDBQT (ready for Vina/AD4)."""
    _copy_demo_source("lysozyme_1aki.pdbqt", "lysozyme_1aki.pdbqt")


@_owned
def build_aspirin_docked_pose() -> None:
    """Real Vina 1.2.7 output: nine aspirin poses in the 1AKI cleft."""
    _copy_demo_source(
        "aspirin_docked_1aki_vina.pdbqt", "aspirin_docked_1aki_vina.pdbqt"
    )


@_owned
def build_ready_ligand_pdbqts() -> None:
    """Four real 3D drug ligands (ibuprofen, naproxen, paracetamol, caffeine)."""
    for name in ("ibuprofen", "naproxen", "paracetamol", "caffeine"):
        dest = f"{name}_demo_ligand.pdbqt"
        _copy_demo_source(dest, dest)


@_owned
def build_delaney_solubility() -> None:
    """Real Delaney ESOL measured solubility (MIT-licensed source mirror).

    Source: tools/demo_sources/delaney.csv (PatWalters/solubility, MIT,
    Delaney 2004). CRLF is normalised and columns are renamed; values are
    unchanged. Repeated structures exist in the source and stay visible
    (they are part of the real data, not silently deduplicated).
    """
    raw = _source_bytes("delaney.csv").replace(b"\r\n", b"\n")
    frame = pd.read_csv(io.BytesIO(raw))
    frame = frame.rename(columns={
        "Compound ID": "compound_id",
        "measured log(solubility:mol/L)": "logS_measured",
        "ESOL predicted log(solubility:mol/L)": "logS_esol_predicted",
    })
    frame = frame[["compound_id", "SMILES", "logS_measured", "logS_esol_predicted"]]
    frame["compound_id"] = frame["compound_id"].astype(str).str.strip()
    frame["SMILES"] = frame["SMILES"].astype(str).str.strip()
    _check(len(frame) == PIN_DELANEY_ROWS,
           f"delaney_solubility.csv has {len(frame)} rows, pinned {PIN_DELANEY_ROWS}")
    _check(not frame.isna().any().any(), "delaney_solubility.csv has missing cells")
    _write_frame(DATA_DIR / "delaney_solubility.csv", frame, index=False)


def _md_demo_pdb(frames: list[np.ndarray]) -> str:
    """Minimal valid PDB for 12 ALA residues x 5 atoms; one or many models."""
    names = ("N", "CA", "C", "O", "CB")
    offsets = ((0.0, 0.0, -0.8), (0.0, 0.0, 0.0), (0.0, 0.0, 0.8),
               (0.0, 0.7, 1.0), (0.0, -0.7, 0.1))
    lines: list[str] = []
    if len(frames) > 1:
        lines.append("REMARK   1 SYNTHETIC MD demo trajectory (12 ALA residues, 60 atoms)")
    else:
        lines.append("REMARK   1 SYNTHETIC MD demo topology (12 ALA residues, 60 atoms)")
    for model_index, coords in enumerate(frames):
        if len(frames) > 1:
            lines.append(f"MODEL     {model_index + 1:4d}")
        serial = 0
        for residue in range(12):
            for atom_index, (atom_name, offset) in enumerate(zip(names, offsets)):
                serial += 1
                x, y, z = coords[serial - 1]
                lines.append(
                    f"ATOM  {serial:5d} {atom_name:^4s} ALA A{residue + 1:4d}    "
                    f"{x:8.3f}{y:8.3f}{z:8.3f}  1.00  0.00          "
                    f"{atom_name[0]:>2s}"
                )
        lines.append("TER")
        if len(frames) > 1:
            lines.append("ENDMDL")
    lines.append("END")
    return "\n".join(lines) + "\n"


@_owned
def build_md_demo_assets() -> None:
    """Synthetic but format-valid MD topology, multi-model trajectory, COLVAR."""
    offsets = np.array(((0.0, 0.0, -0.8), (0.0, 0.0, 0.0), (0.0, 0.0, 0.8),
                        (0.0, 0.7, 1.0), (0.0, -0.7, 0.1)))
    base = np.zeros((60, 3), dtype=float)
    for residue in range(12):
        angle = np.deg2rad(residue * 100.0)
        ca = np.array((2.3 * np.cos(angle), 2.3 * np.sin(angle), 1.5 * residue))
        for atom_index in range(5):
            base[residue * 5 + atom_index] = ca + offsets[atom_index]
    topology = _md_demo_pdb([base])
    frames: list[np.ndarray] = []
    for frame_index in range(8):
        phase = 2.0 * np.pi * frame_index / 8.0
        motion = np.zeros_like(base)
        for atom in range(base.shape[0]):
            residue = atom // 5
            amplitude = 0.12 + 0.035 * residue
            motion[atom, 0] = amplitude * np.cos(phase + residue * 0.45)
            motion[atom, 1] = amplitude * np.sin(phase + residue * 0.45)
            motion[atom, 2] = 0.08 * np.sin(phase * 0.5 + residue * 0.3)
        frames.append(base + motion)
    trajectory = _md_demo_pdb(frames)
    _write_if_changed(DATA_DIR / "md_demo_topology.pdb", topology.encode("utf-8"))
    _write_if_changed(DATA_DIR / "md_demo_trajectory.pdb", trajectory.encode("utf-8"))
    colvar_lines = [
        "#! FIELDS time rmsd_A rg_A",
        "#! SET min_rmsd_A 0.12",
        "#! SET synthetic_demo true -- generated for the shipped MD demo",
        "@ s0 legend \"C-alpha RMSD (A)\"",
        "@ s1 legend \"Radius of gyration (A)\"",
    ]
    for step in range(41):
        time_ns = 0.25 * step
        rmsd = 0.18 + 0.55 * (1.0 - np.exp(-time_ns / 3.0)) + 0.05 * np.sin(time_ns * 2.2)
        rg = 9.35 + 0.12 * np.sin(time_ns / 2.5) + 0.03 * np.cos(time_ns * 1.7)
        colvar_lines.append(f"{time_ns:.2f} {rmsd:.4f} {rg:.4f}")
    _write_if_changed(DATA_DIR / "md_demo_colvar.xvg",
                      ("\n".join(colvar_lines) + "\n").encode("utf-8"))


def make_pk_profile_iv(
    dose: float = 250.0, vd: float = 35.0, ke: float = 0.35,
    duration_h: float = 24.0, step_h: float = 0.5,
    error_pct: float = 0.04, seed: int = 17,
) -> pd.DataFrame:
    """Synthetic one-compartment IV bolus profile (seeded, 4% noise)."""
    rng = np.random.default_rng(seed)
    times = np.arange(0.0, duration_h + step_h, step_h)
    conc = (dose / vd) * np.exp(-ke * times)
    conc *= 1.0 + rng.normal(scale=error_pct, size=times.size)
    conc = np.clip(conc, 0.0, None)
    return pd.DataFrame({"time_h": times, "conc_ng_ml": conc})


def make_pk_population_covariates(
    n_subjects: int = 12, seed: int = 23,
) -> pd.DataFrame:
    """Synthetic oral population PK with age, sex and creatinine clearance."""
    rng = np.random.default_rng(seed)
    times = np.array([0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0, 24.0])
    ka = 1.2
    cl_ref, v_ref = 4.2, 35.0
    rows: list[dict[str, object]] = []
    for index in range(n_subjects):
        subject = f"S{index + 1:02d}"
        weight = round(float(rng.uniform(52.0, 98.0)), 1)
        age = int(rng.integers(24, 78))
        sex = "female" if index % 2 == 0 else "male"
        crcl = round(float(np.clip(95.0 - 0.55 * (age - 30) + rng.normal(0, 12), 35.0, 130.0)), 1)
        dose = float((200.0, 250.0, 300.0)[index % 3])
        rel = weight / 70.0
        cl = cl_ref * rel**0.75 * (crcl / 100.0) ** 0.25 * float(np.exp(rng.normal(0.0, 0.12)))
        vol = v_ref * rel * float(np.exp(rng.normal(0.0, 0.10)))
        ke = cl / vol
        conc = (
            dose * ka / (vol * (ka - ke))
            * (np.exp(-ke * times) - np.exp(-ka * times))
        )
        conc = conc * (1.0 + rng.normal(scale=0.05, size=times.size))
        conc = np.clip(conc, 0.0, None)
        for t, c in zip(times, conc, strict=False):
            rows.append({
                "subject": subject,
                "time_h": float(t),
                "conc_ng_ml": round(float(c), 6),
                "dose_mg": dose,
                "weight_kg": weight,
                "age_years": age,
                "sex": sex,
                "creatinine_clearance_ml_min": crcl,
            })
    return pd.DataFrame(rows)


@_owned
def build_pkpd_extended() -> None:
    """IV series + covariate-rich population table for PK/PD demos."""
    _write_frame(DATA_DIR / "pk_profile_iv.csv", make_pk_profile_iv(), index=False)
    _write_frame(
        DATA_DIR / "pk_population_covariates.csv",
        make_pk_population_covariates(), index=False,
    )


AMR_FINDER_EXTENDED_TEXT = (
    "## AMRFinderPlus version 4.0.3, database 2024-01-31.1 -- SYNTHETIC DEMO\n"
    "Protein identifier\tContig id\tStart\tStop\tStrand\tGene symbol\tSequence name\tElement type\tElement symbol\tClass\tSubclass\tMethod\tTarget length\tReference length\tCoverage\tIdentity\n"
    "WP_1\tc1\t100\t200\t+\tTEM-1\tTEM-1\tAMR\tblaTEM-1\tBETA-LACTAM\tBETA-LACTAM\tEXACTX\t296\t296\t100.0\t100.0\n"
    "WP_2\tc2\t400\t520\t+\tCTX-M-15\tCTX-M-15\tAMR\tblaCTX-M-15\tBETA-LACTAM\tCEPHALOSPORIN\tEXACTX\t291\t291\t100.0\t100.0\n"
    "WP_3\tc3\t700\t980\t-\tKPC-2\tKPC-2\tAMR\tblaKPC-2\tBETA-LACTAM\tCARBAPENEM\tEXACTX\t293\t293\t99.7\t100.0\n"
)


def _amr_frame_from_panel(panel: tuple[tuple[str, str, str, str, str], ...]) -> pd.DataFrame:
    from pharmaml.amr.ast import parse_reported_value
    from pharmaml.amr.breakpoints import default_registry, interpret
    from pharmaml.amr.isolates import IsolateRegistry
    from pharmaml.amr.models import ASTMethod, ASTObservation, ASTValueUnit
    from pharmaml.amr.taxonomy import get_organism

    registry = IsolateRegistry()
    registry.load_demo_cohort()
    breakpoints = default_registry()
    records: list[dict[str, object]] = []
    for isolate_id, antimicrobial, method, reported, unit in panel:
        iso = registry.get(isolate_id)
        organism = get_organism(iso.tax_id)
        value, operator = parse_reported_value(reported)
        observation = ASTObservation(
            isolate_id=isolate_id, antimicrobial=antimicrobial,
            method=ASTMethod(method), value=value,
            unit=ASTValueUnit(unit), operator=operator,
        )
        scope = ";".join(
            s for s in (organism.scientific_name, organism.organism_group) if s
        )
        verdict = interpret(observation, scope, breakpoints)
        records.append({
            "isolate_id": iso.isolate_id,
            "organism": organism.scientific_name,
            "tax_id": iso.tax_id,
            "specimen": iso.specimen.kind,
            "source_site": iso.specimen.source_site,
            "collected_at": iso.specimen.collected_at.isoformat(),
            "subject_label": iso.subject_label,
            "antimicrobial": antimicrobial,
            "method": method,
            "reported_value": reported,
            "unit": unit,
            "interpretation": verdict.category.value,
            "data_status": "SYNTHETIC_DEMO",
        })
    return pd.DataFrame.from_records(records, columns=AMR_COHORT_COLUMNS)


@_owned
def build_amr_demo_extended() -> None:
    """Extended synthetic AMR panel + multi-record AMRFinder demo fixture."""
    from pharmaml.amr.isolates import EXTENDED_DEMO_AST_PANEL

    frame = _amr_frame_from_panel(EXTENDED_DEMO_AST_PANEL)
    _check(len(frame) == 26 and frame["isolate_id"].nunique() >= 10,
           f"extended AMR cohort shape drifted: {frame.shape}")
    _write_frame(DATA_DIR / "amr_demo_cohort_extended.csv", frame, index=False)
    _write_if_changed(DATA_DIR / "amr_demo_amrfinder.txt",
                      AMR_FINDER_EXTENDED_TEXT.encode("utf-8"))


def main(argv: list[str] | None = None) -> None:
    argv = sys.argv[1:] if argv is None else list(argv)
    unknown = [a for a in argv if a != "--check"]
    if unknown:
        raise SystemExit(f"unknown argument(s) {unknown} — only --check is supported")
    check_only = "--check" in argv
    _reset_stats()
    CHECK_ONLY["active"] = check_only
    ensure_pdbs()
    build_lysozyme_clean_receptor()
    build_contacts_demo_ligand()
    build_aspirin_demo_ligand()
    build_prepared_receptor_pdbqt()
    build_aspirin_docked_pose()
    build_ready_ligand_pdbqts()
    build_delaney_solubility()
    build_md_demo_assets()
    build_amr_demo_cohort()
    build_amr_demo_extended()
    build_qsar_classification()
    build_screening_library()
    build_library_with_descriptors()
    build_qsar_multiclass_and_regression()
    build_cellline_data()
    build_pk_profile()
    build_pk_population()
    build_pkpd_extended()
    build_walkthrough_tables()
    build_ligand_library()
    build_ligand_library_extended()
    build_seed_molecules()
    build_selection_metadata()
    build_docking_campaign()
    if check_only:
        if _drift_report() != 0:
            raise SystemExit(1)
        verify()
        print("check OK: verify pins passed (byte-identity + orphans + content)")
        return
    verify()
    print_inventory()
    fetched = STATS["fetched"]
    print(f"\nbuilder OK: {STATS['written']} file(s) written, "
          f"{STATS['unchanged']} unchanged (byte-identical)"
          + (f", fetched {fetched}" if fetched else ""))


if __name__ == "__main__":
    main()

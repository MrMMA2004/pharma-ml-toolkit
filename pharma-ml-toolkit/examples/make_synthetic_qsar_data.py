"""Generate synthetic QSAR datasets for demos and smoke tests.

The original scripts required real datasets (``1000selected_features_
classification.csv``, ``BBB.xlsx``) that cannot ship with a toolkit.
This generator produces realistic stand-ins: informative + noise
features, class imbalance, and a pIC50-like continuous endpoint.

It also builds the shipped molecular demo tables
(``make_molecular_activity_table``): a deterministic, chemically diverse
set of valid molecules (scaffold + substituent enumeration), RDKit
descriptors computed DIRECTLY from each structure, and a clearly labelled
SYNTHETIC activity rule based on a linear physicochemical score. The rule
is a reproducible demo label -- it is not an experimental assay result.

Usage::

    python examples/make_synthetic_qsar_data.py --out data --n 400
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd


def make_classification_table(
    n_samples: int = 400,
    n_informative: int = 8,
    n_noise: int = 12,
    seed: int = 42,
    n_classes: int = 2,
    class_labels: list[str] | None = None,
) -> pd.DataFrame:
    """Synthetic descriptor table with a ``Target`` column of 2+ classes.

    ``n_classes=2`` (default) reproduces the original binary table
    exactly; ``n_classes=3`` or more produces a multiclass target so the
    full pipeline (comparison, tuning, metrics, stratified splits) can
    be exercised on multi-label endpoints.

    class_labels:
        Optional string names mapped onto the integer classes (e.g.
        ``['low', 'medium', 'high']``); must match ``n_classes``.
    """
    from sklearn.datasets import make_classification

    if n_classes < 2:
        raise ValueError(f"n_classes must be >= 2, got {n_classes}")
    if class_labels is not None and len(class_labels) != n_classes:
        raise ValueError(
            f"class_labels has {len(class_labels)} entries but n_classes={n_classes}"
        )

    if n_classes == 2:
        # Keep the historical binary generation untouched.
        X, y = make_classification(
            n_samples=n_samples,
            n_features=n_informative + n_noise,
            n_informative=n_informative,
            n_redundant=0,
            weights=[0.55, 0.45],
            random_state=seed,
        )
    else:
        # Slightly imbalanced multiclass weights (e.g. 40/35/25 for 3).
        raw = np.linspace(1.4, 0.6, n_classes)
        weights = list(raw / raw.sum())
        X, y = make_classification(
            n_samples=n_samples,
            n_features=n_informative + n_noise,
            n_informative=max(n_informative, n_classes),
            n_redundant=0,
            n_classes=n_classes,
            n_clusters_per_class=1,
            weights=weights,
            random_state=seed,
        )

    feature_names = [f"descr_{i:03d}" for i in range(X.shape[1])]
    frame = pd.DataFrame(X, columns=feature_names)
    if class_labels is not None:
        frame["Target"] = [class_labels[int(label)] for label in y]
    else:
        frame["Target"] = y
    return frame


_SCAFFOLD_TEMPLATES: tuple[str, ...] = (
    "c1ccc({a})cc1", "c1ccc({a})nc1", "c1ccc({a})c(C)c1",
    "c1ccc({a})c(F)c1", "c1ccc({a})c(Cl)c1", "c1ccc({a})c(OC)c1",
    "c1ccc({a})c(N)c1", "c1ccc({a})c(O)c1", "c1ccc2cc({a})ccc2c1",
    "c1ccc2c({a})cccc2c1", "c1ccc2[nH]c({a})cc2c1",
    "c1ccc2oc({a})cc2c1", "c1ccc2sc({a})cc2c1", "c1ccc2ncc({a})cc2c1",
    "c1cc({a})oc1", "c1cc({a})sc1", "c1cncc({a})c1", "c1ncc({a})cn1",
    "C1CCC({a})CC1", "C1CCN({a})CC1", "C1CCOC({a})C1", "C1CCS({a})C1",
    "O=C1CC({a})CN1", "c1ccc({a})cc1O", "c1ccc({a})cc1N",
    "c1ccc({a})cc1C(=O)O", "c1ccc({a})cc1S(=O)(=O)N",
)
_SUBSTITUENTS: tuple[str, ...] = (
    "F", "Cl", "Br", "I", "C", "CC", "CCC", "CCCC", "C(C)C",
    "C(C)(C)C", "O", "OC", "OCC", "OCCC", "C(=O)O", "C(=O)N",
    "C(=O)NC", "C(=O)N(C)C", "C(=O)OC", "C(=O)OCC", "N", "NC",
    "N(C)C", "NC(=O)C", "N(C)C(=O)C", "C#N", "C(F)(F)F",
    "OC(F)(F)F", "S(=O)(=O)N", "S(=O)(=O)NC", "S(=O)(=O)N(C)C",
    "[N+](=O)[O-]", "CO", "CCO", "COC", "CCOC", "OCCN", "NCCN",
    "N1CCOCC1", "N1CCCC1", "N1CCCCC1", "c1ccccc1", "c1ccncc1",
    "c1ccoc1", "c1ccsc1", "C(=O)c1ccccc1", "Oc1ccccc1", "Cc1ccccc1",
    "C(C)=O", "C(=O)OC(C)C", "NC(=O)CC", "OCC(O)CO", "C(O)CN",
    "C(N)=N", "CN(C)C", "S(C)(=O)=O",
)

#: Descriptors used by the shipped molecular demo tables.
MOLECULAR_DESCRIPTOR_NAMES: tuple[str, ...] = (
    "MolWt", "MolLogP", "TPSA", "NumHDonors", "NumHAcceptors",
    "NumRotatableBonds", "LabuteASA", "RingCount",
)


def molecule_library(limit: int | None = None) -> list[str]:
    """Deterministic, chemically diverse library of valid RDKit molecules.

    Built by substituting fixed scaffolds; every SMILES is RDKit-valid,
    canonicalised, deduplicated, and restricted to a drug-like size window
    (60-700 Da). No network access and no random state: the same list is
    produced on every run and RDKit version.
    """
    from rdkit import Chem, RDLogger
    from rdkit.Chem import Descriptors

    RDLogger.DisableLog("rdApp.*")
    seen: set[str] = set()
    out: list[str] = []
    for template in _SCAFFOLD_TEMPLATES:
        for sub in _SUBSTITUENTS:
            mol = Chem.MolFromSmiles(template.format(a=sub))
            if mol is None:
                continue
            canonical = Chem.MolToSmiles(mol)
            if canonical in seen:
                continue
            weight = Descriptors.MolWt(mol)
            if not (60.0 <= weight <= 700.0):
                continue
            seen.add(canonical)
            out.append(canonical)
            if limit is not None and len(out) >= limit:
                return out
    return out


def make_molecular_activity_table(
    n_samples: int = 420,
    seed: int = 11,
    n_descriptors: int = 8,
    n_active: int = 118,
    n_weak: int = 155,
    label_prefix: str = "descr",
    include_compound_id: bool = True,
) -> pd.DataFrame:
    """Synthetic molecular activity table with real RDKit descriptors.

    Each row is a unique valid molecule from :func:`molecule_library`;
    the descriptor columns are computed from that structure with RDKit.
    The three-level ``activity`` label is a reproducible SYNTHETIC rule:
    molecules are ranked by a linear physicochemical score
    (``0.02*MolWt + 0.4*MolLogP - 0.01*TPSA + 0.1*RingCount
    - 0.1*NumHDonors + 0.05*NumRotatableBonds``, computed from the
    six-decimal rounded descriptors), then the top ``n_active`` rows are
    ``active``, the next ``n_weak`` are ``weak``, and the rest are
    ``inactive``. This is a demo label, not a measured assay endpoint.
    """
    from rdkit import Chem
    from rdkit.Chem import Descriptors

    pool = molecule_library()
    if len(pool) < n_samples:
        raise ValueError(f"molecule library has {len(pool)} entries, need {n_samples}")
    rng = np.random.default_rng(seed)
    indices = rng.choice(len(pool), size=n_samples, replace=False)
    smiles = [pool[int(i)] for i in indices]
    names = MOLECULAR_DESCRIPTOR_NAMES[:n_descriptors]
    rows: list[dict[str, float]] = []
    for smi in smiles:
        mol = Chem.MolFromSmiles(smi)
        if mol is None:  # pragma: no cover - library is validated at build
            raise ValueError(f"invalid SMILES in molecule library: {smi}")
        rows.append({
            name: round(float(getattr(Descriptors, name)(mol)), 6)
            for name in names
        })
    frame = pd.DataFrame(rows)
    ring_count = frame["RingCount"] if "RingCount" in frame.columns else 0.0
    score = (
        0.02 * frame["MolWt"]
        + 0.4 * frame["MolLogP"]
        - 0.01 * frame["TPSA"]
        + 0.1 * ring_count
        - 0.1 * frame["NumHDonors"]
        + 0.05 * frame["NumRotatableBonds"]
    )
    order = np.argsort(-score.to_numpy(), kind="stable")
    labels = np.full(n_samples, "inactive", dtype=object)
    labels[order[:n_active]] = "active"
    labels[order[n_active:n_active + n_weak]] = "weak"
    width = 2 if n_descriptors > 6 else 1
    frame.columns = [f"{label_prefix}_{i:0{width}d}" for i in range(n_descriptors)]
    frame["activity"] = labels
    frame["SMILES"] = smiles
    if include_compound_id:
        frame["compound_id"] = [f"CMPD-{i:04d}" for i in range(n_samples)]
    return frame


def make_regression_table(
    n_samples: int = 400,
    n_informative: int = 8,
    n_noise: int = 12,
    seed: int = 42,
) -> pd.DataFrame:
    """Synthetic descriptor table with a continuous ``pIC50`` target.

    The endpoint is clipped to the assay-plausible pIC50 window
    ``[3, 11]`` (IC50 between 1 mM and 10 pM).  A real screening plate
    cannot resolve potency beyond its concentration limits: measurements
    past the bounds are reported as "> max" / "< min" concentration and
    encoded at the boundary, so synthetic data that respects the assay
    does the same.  (Pre-1.2.46 the raw linear score shipped un-clipped
    -- pIC50 from -4.3 to 14.7, i.e. IC50 of ~21 molar to ~20
    femtomolar, both chemically impossible.)
    """
    rng = np.random.default_rng(seed)
    informative = rng.normal(size=(n_samples, n_informative))
    noise = rng.normal(scale=2.0, size=(n_samples, n_noise))
    true_weight = rng.normal(scale=1.5, size=n_informative)
    pic50 = 6.0 + informative @ true_weight + rng.normal(scale=0.5, size=n_samples)
    pic50 = np.clip(pic50, 3.0, 11.0)

    data = np.hstack([informative, noise])
    columns = [f"descr_{i:03d}" for i in range(data.shape[1])]
    frame = pd.DataFrame(data, columns=columns)
    frame["pIC50"] = pic50
    return frame


def make_pk_profile(ka: float = 1.2, ke: float = 0.35, f: float = 0.9,
                    dose: float = 250.0, vd: float = 35.0,
                    duration_h: float = 24.0, step_h: float = 0.5,
                    error_pct: float = 0.05, seed: int = 7) -> pd.DataFrame:
    """Synthetic oral concentration-time profile with assay noise."""
    rng = np.random.default_rng(seed)
    times = np.arange(0.0, duration_h + step_h, step_h)
    coefficient = f * dose * ka / (vd * (ka - ke))
    conc = coefficient * (np.exp(-ke * times) - np.exp(-ka * times))
    conc *= 1.0 + rng.normal(scale=error_pct, size=times.size)
    conc = np.clip(conc, 0.0, None)
    return pd.DataFrame({"time_h": times, "conc_ng_ml": conc})


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", default="data", help="output directory")
    parser.add_argument("--n", type=int, default=400, help="samples per table")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--classes", type=int, default=2, metavar="K",
        help="number of classes for the classification table (>= 2)",
    )
    args = parser.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    cls_table = make_classification_table(args.n, seed=args.seed, n_classes=args.classes)
    cls_table.to_csv(out_dir / "synthetic_classification.csv", index=False)

    reg_table = make_regression_table(args.n, seed=args.seed)
    reg_table.to_csv(out_dir / "synthetic_regression.csv", index=False)

    pk_table = make_pk_profile()
    pk_table.to_csv(out_dir / "synthetic_pk_profile.csv", index=False)

    print(f"Wrote {len(cls_table)} classification rows ({args.classes} classes), "
          f"{len(reg_table)} regression rows and a {len(pk_table)}-point PK profile "
          f"to '{out_dir}'.")


if __name__ == "__main__":
    main()

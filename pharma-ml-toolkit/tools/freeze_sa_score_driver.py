"""The frozen SA-score probe driver (part25 Phase 4).

Frozen by ``tools/freeze_sa_score_probe.py`` into a PyInstaller onedir
bundle and run from INSIDE that bundle with cwd=/ and a clean
environment: it scores the reference molecules plus an invalid SMILES
through the REAL resolver (``rdkit.__file__``-relative, never a
hardcoded bundle path) and prints one ``SA-PROBE {json}`` line the
builder parses.  The probe proves the installed-app property this
sandbox CAN prove: the official ``fpscores.pkl.gz`` rode the bundle,
was found from the frozen ``rdkit`` package directory, passed its
SHA-256 pin before the unpickle, and reproduces the source-tree
values.
"""

from __future__ import annotations

import json
import sys

from pharmaml.chem.sa_score_data import rdkit_package_dir
from pharmaml.chem.sa_scoring import fpscores_provenance, sa_scores

REFERENCE = (
    ("aspirin", "CC(=O)Oc1ccccc1C(=O)O"),
    ("ethanol", "CCO"),
    ("caffeine", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"),
)
INVALID = "not-a-smiles"


def main() -> int:
    batch = sa_scores([smiles for _, smiles in REFERENCE] + [INVALID])
    located = (fpscores_provenance()["located"]) or {}
    payload = {
        "frozen": bool(getattr(sys, "frozen", False)),
        "meipass": getattr(sys, "_MEIPASS", None),
        "rdkit_dir": str(rdkit_package_dir()),
        "scores": {name: batch.results[i].score for i, (name, _) in enumerate(REFERENCE)},
        "n_scored": batch.n_scored,
        "n_invalid": batch.n_invalid,
        "invalid_score": batch.results[len(REFERENCE)].score,
        "located": located,
    }
    print("SA-PROBE " + json.dumps(payload))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

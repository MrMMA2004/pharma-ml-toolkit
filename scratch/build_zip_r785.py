#!/usr/bin/env python3
"""r785 — the v1.2.315 ship (the fifteen-branch absorption release: the
archive rebuilt from the fully merged tree at 1.2.315; the release lane
builds its own archive off the tag — this zip carries the source archive
the landing page and the offline homes serve).

Composition basis: the r774 recipe verbatim (the r758 basis — the toolkit's
tracked scratch ships, download/ and dist-archive/ stay excluded), the five
homes + the offsite vault receive byte-identical copies with testzip +
sha-256 verification, and the token-shaped leak scan gates the ship.
"""
from __future__ import annotations

import hashlib
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

REPO = Path("/home/z/my-project")
TOOLKIT = REPO / "pharma-ml-toolkit"
VERSION = (TOOLKIT / "VERSION").read_text().strip()
NAME = f"pharma-ml-toolkit-v{VERSION}.zip"

HOMES = [
    REPO / "download",
    TOOLKIT / "dist-archive",
    TOOLKIT / "download",
    REPO / "upload",
    REPO / "dist-archive",
]
OFFSITE = Path.home() / "pharma-ml-toolkit-zips"

EXCLUDES = [
    ".pytest_cache/*", "*/.pytest_cache/*", "__pycache__/*", "*/__pycache__/*",
    ".hypothesis", ".hypothesis/*", "*/.hypothesis/*",
    "*.pyc", "catboost_info/*", "*/catboost_info/*",
    "*.log", "*/*.log",
    "artifacts/*", "examples/artifacts/*", "frontend/dist/*",
    "build/theme-shots/*",
    "node_modules/*", "*/node_modules/*",
    "*.egg-info", "*.egg-info/*", "*/src/*.egg-info/*",
    "*.zip",
    ".venv/*", "*/.venv/*", "venv/*", "*/venv/*", "env/*", "*/env/*",
    ".git/*", "*/.git/*",
    ".ruff_cache/*", "*/.ruff_cache/*", ".mypy_cache/*", "*/.mypy_cache/*",
    ".tox/*", "*/.tox/*", ".idea/*", "*/.idea/*", ".vscode/*", "*/.vscode/*",
    "download/*", "*/download/*",
    "dist-archive/*", "*/dist-archive/*",
]

# the r785 proof set — this round's shipped surface (the fifteen branches)
R780_PROOFS = [
    "frontend/src/features/datasets/ConnectorsPanel.tsx",
    "frontend/src/features/datasets/SimilarityMatrixPanel.tsx",
    "frontend/src/features/datasets/StructureConverterPanel.tsx",
    "src/pharmaml/connectors.py",
    "src/pharmaml/api/routes/connectors.py",
    "src/pharmaml/ml/compute_devices.py",
    "src/pharmaml/chem/similarity.py",
    "src/pharmaml/api/routes/multiresponse.py",
    "src/pharmaml/docking/scoring.py",
    "tests/test_campaign.py",
    "tests/test_pose_rmsd.py",
    "tests/test_frontend_multiresponse.py",
    "docs/QA/R440_PLAYGROUND_STUDIO_PARITY_MATRIX.json",
    "docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json",
    "docs/QA/REMAINING_GAPS.md",
    "docs/RELEASE_READINESS.md",
    "VERSION",
    "CHANGELOG.md",
    "contracts/openapi.json",
    "src/pharmaml/api/routes/ml.py",
    "src/pharmaml/ml/provenance.py",
    "src/pharmaml/api/routes/docking.py",
    "src/pharmaml/ml/cv_provenance.py",
    "src/pharmaml/ml/nested_classification.py",
    "tools/connection_audit.py",
    "frontend/src/types/api.d.ts",
    "frontend/src/features/ml/FeatureSelectionLane.tsx",
    "frontend/src/features/md/GromacsStudyImportPanel.tsx",
    "docs/FEATURES.md",
    "docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md",
    "tests/test_connection_audit.py",
    "tests/test_frontend_services.py",
    "tests/api/test_biology_cellline.py",
    "tests/api/test_advanced_validation.py",
    "tests/api/test_docking_pkpd_md_viz_ad.py",
    "tests/test_frontend_pkpd_bridge.py",
    "tests/test_architecture_boundaries_r441.py",
    "tests/test_frontend_i18n.py",
]


def main() -> int:
    target = HOMES[0] / NAME
    for home in HOMES:
        copy = home / NAME
        if copy.exists():
            old = copy.read_bytes()
            print(
                f"superseding (the prior ship): "
                f"{hashlib.sha256(old).hexdigest()[:16]} / {len(old)} B "
                f"in {home}"
            )
            copy.unlink()
    print(f"building {NAME} (the r781b same-version re-ship) ...")
    proc = subprocess.run(
        ["zip", "-r", "-q", str(target), ".", "-x", *EXCLUDES],
        cwd=TOOLKIT,
    )
    if proc.returncode != 0:
        print("zip failed", proc.returncode)
        return proc.returncode
    data = target.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    with zipfile.ZipFile(target) as zf:
        names = zf.namelist()
        files = [n for n in names if not n.endswith("/")]
        bad = zf.testzip()
    print(f"entries={len(names)} files={len(files)} bytes={len(data)}")
    print(f"testzip first-bad-entry={bad!r}")
    print(f"sha-256={digest}")
    missing = [p for p in R780_PROOFS if p not in names]
    print(f"proof files missing: {len(missing)}")
    for name in missing:
        print("  MISSING:", name)
    # byte-identical copies into every home + the offsite
    for home in HOMES[1:] + [OFFSITE]:
        home.mkdir(parents=True, exist_ok=True)
        copy = home / NAME
        if copy.exists():
            copy.unlink()
        shutil.copyfile(target, copy)
        with zipfile.ZipFile(copy) as zf:
            assert zf.testzip() is None, f"testzip failed in {copy}"
        assert hashlib.sha256(copy.read_bytes()).hexdigest() == digest
        print(f"home (byte-identical, testzip OK): {copy}")
    # the composition guard -- scratch ships (the r758 basis); the zip
    # homes and the caches never do
    forbidden = ("download/", "dist-archive/")
    violations = sorted(
        n for n in names if n.split("/")[0] + "/" in forbidden
    )
    print(f"composition violations: {len(violations)}")
    for name in violations[:10]:
        print("  VIOLATION:", name)
    # the leak scan -- token-shaped values + absolute home prefixes
    token_shapes = {
        "github_pat_": re.compile(r"github_pat_[A-Za-z0-9_]{8,}"),
        "ghp_": re.compile(r"ghp_[A-Za-z0-9]{8,}"),
        "AKIA": re.compile(r"AKIA[0-9A-Z]{8,}"),
    }
    leaks = []
    with zipfile.ZipFile(target) as zf:
        for name in files:
            if name.endswith(
                (".png", ".jpg", ".zip", ".db", ".pcap", ".parquet")
            ):
                continue
            try:
                text = zf.read(name).decode("utf-8", errors="ignore")
            except Exception:
                continue
            if "/home/z/" in text:
                leaks.append((name, "/home/z/"))
            for label, rx in token_shapes.items():
                if rx.search(text):
                    leaks.append((name, label))
    print(f"real token-shaped leaks: {len(leaks)}")
    for name, needle in leaks[:10]:
        print("  LEAK:", name, needle)
    if leaks or violations or bad is not None or missing:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

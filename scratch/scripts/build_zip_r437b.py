#!/usr/bin/env python
"""round-437b -- the v1.2.296 RE-SHIP at the fix-up terminal (the r307
same-version rule: the tree changed after the first ship -- the RUF022
sorts + the IsolateView mock completion + the README version carriers +
the zip-pair swap in git), the proofs extended with the R18 batch,
the v1.2.295 predecessor sweep (homes + offsite) + the testzip
integrity check per home.
"""
from __future__ import annotations

import hashlib
import subprocess
import sys
import zipfile
from pathlib import Path

REPO = Path("/home/z/my-project")
TOOLKIT = REPO / "pharma-ml-toolkit"
VERSION = (TOOLKIT / "VERSION").read_text().strip()
NAME = f"pharma-ml-toolkit-v{VERSION}.zip"
PREDECESSOR = "pharma-ml-toolkit-v1.2.295.zip"
OFFSITE = Path.home() / "pharma-ml-toolkit-zips"

EXCLUDES = [
    ".pytest_cache/*", "*/.pytest_cache/*", "__pycache__/*", "*/__pycache__/*",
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
    "scratch/*", "*/scratch/*",
    "download/*", "*/download/*",
    "dist-archive/*", "*/dist-archive/*",
]

HOMES = [
    REPO / "download",
    TOOLKIT / "dist-archive",
    TOOLKIT / "download",
    REPO / "upload",
    REPO / "dist-archive",
]

R437_PROOFS = [
    # the R22 batch
    "src/pharmaml/viz/amr_plots.py",
    "src/pharmaml/api/routes/amr.py",
    "frontend/src/features/bacteriology/BacteriologyPage.tsx",
    "frontend/src/services/amr/client.ts",
    "frontend/src/features/bacteriology/__tests__/BacteriologyPage.figures.test.tsx",
    "tests/test_amr_plots.py",
    "tests/api/test_amr_figures.py",
    "docs/QA/PUBLICATION_CHART_GALLERY_MATRIX_R437.md",
    "docs/QA/ROUND430_R01_R23_TRACEABILITY.md",
    # the release carriers + docs
    "VERSION",
    "CHANGELOG.md",
    "docs/RELEASE_READINESS.md",
    "docs/FEATURES.md",
    "contracts/openapi.json",
    # the R18 staged pen-test batch (the absorbed crashed-session work)
    "tools/zap_stage_config.py",
    "tools/zap_gate.py",
    "packaging/security/zap-stages.json",
    "packaging/security/zap-automation.yaml",
    "docs/QA/R437_PEN_TEST_CANCELLATION_FORENSICS.md",
    "docs/QA/PENETRATION_TEST_PLAN.md",
    "tests/api/test_penetration_security.py",
    # the fix-up carriers
    "src/pharmaml/viz/__init__.py",
]


def main() -> int:
    target = HOMES[0] / NAME
    if target.exists():
        target.unlink()
    print(f"building {NAME} (the r437 R22 + v1.2.296 release ship) ...")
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
    missing = [p for p in R437_PROOFS if p not in names]
    print(f"proof files missing: {len(missing)}")
    for name in missing:
        print("  MISSING:", name)
    # byte-identical copies into every home + the offsite
    for home in HOMES[1:] + [OFFSITE]:
        home.mkdir(parents=True, exist_ok=True)
        copy = home / NAME
        copy.write_bytes(data)
        with zipfile.ZipFile(copy) as zf:
            assert zf.testzip() is None, f"testzip failed in {copy}"
        assert hashlib.sha256(copy.read_bytes()).hexdigest() == digest
        print(f"home (byte-identical, testzip OK): {copy}")
    # the composition guard
    forbidden = ("scratch/", "download/", "dist-archive/")
    violations = sorted(
        n for n in names if n.split("/")[0] in forbidden
    )
    print(f"composition violations: {len(violations)}")
    for name in violations[:10]:
        print("  VIOLATION:", name)
    # the leak scan
    leaks = []
    with zipfile.ZipFile(target) as zf:
        for name in files:
            if name.endswith((".png", ".jpg", ".zip", ".db", ".pcap", ".parquet")):
                continue
            try:
                text = zf.read(name).decode("utf-8", errors="ignore")
            except Exception:
                continue
            for needle in ("/home/z/", "github_pat_", "ghp_", "AKIA"):
                if needle in text:
                    leaks.append((name, needle))
    print(f"real leaks: {len(leaks)}")
    for name, needle in leaks[:10]:
        print("  LEAK:", name, needle)
    # the predecessor sweep (the homes + the offsite -- the offsite
    # mirrors the current release only, the r436 observed state)
    swept = 0
    offsite_old = OFFSITE / PREDECESSOR
    if offsite_old.exists():
        offsite_old.unlink()
        swept += 1
        print(f"swept predecessor: {offsite_old}")
    for home in HOMES:
        old = home / PREDECESSOR
        if old.exists():
            old.unlink()
            swept += 1
            print(f"swept predecessor: {old}")
    print(f"predecessor swept from {swept} home(s)")
    if leaks or violations or bad is not None or missing:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

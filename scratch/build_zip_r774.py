#!/usr/bin/env python3
"""round 772 — the v1.2.312 RELEASE ship (the seat-absorption + windows-release round).

The owner's directive CHANGED this round: "Absorb other branches into the
main branch then delete other branches. Improve project. Take it as far as
it can possibly go. Release new exe and msi files. Answer in English. Push."
— the no-new-exe/msi constraint is lifted: the two seat branches (part35
Phase 6 + audit/backend-windows-gui-parity) are absorbed again as TRUE
merges (waves 3+4, 31 seat commits), the interrupted session's validated
capability-polish tail committed, the web lane repaired against the
node-tree reaper (the reaper-proof out-of-tree store, scratch/web_deps_repair.sh),
the version carriers bumped to 1.2.312, and the tag v1.2.312 pushed so
.github/workflows/windows-release.yml builds the NSIS EXE + WiX MSI on the
hosted Windows runner and attaches them to the GitHub release.

Composition basis: the r758 recipe (the r709 recipe MINUS the scratch
exclusion) — the toolkit's tracked scratch ships in the archive (the
gate-receipt evidence class), download/ and dist-archive/ stay excluded,
the five homes + the offsite vault receive byte-identical copies with
testzip + sha-256 verification, and the token-shaped leak scan gates the
ship (never a real value -- only the shapes).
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

# the r774 proof set — this increment's own shipped surface
R774_PROOFS = [
    "VERSION",
    "CHANGELOG.md",
    "contracts/openapi.json",
    "src/pharmaml/ml/dataset_card.py",
    "src/pharmaml/workflow/engine.py",
    "src/pharmaml/studio/capability_registry.py",
    "src/pharmaml/runtime/jobs.py",
    "tools/connection_audit.py",
    "frontend/src/features/modelEvaluation/ConformalEvaluationLane.tsx",
    "frontend/src/features/modelEvaluation/ModelOutputSensitivityLane.tsx",
    "frontend/src/features/datasets/MultitaskPanel.tsx",
    "frontend/src/types/api.d.ts",
    "tests/api/test_card_export_api.py",
    "tests/api/test_ml_feature_permutation.py",
    "tests/test_dataset_card.py",
    "tests/test_capability_registry.py",
    "tests/test_connection_audit.py",
    "tests/test_architecture_boundaries_r441.py",
    "tests/test_compute_scheduler.py",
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
    print(f"building {NAME} (the r774 release ship) ...")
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
    missing = [p for p in R774_PROOFS if p not in names]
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

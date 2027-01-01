#!/usr/bin/env python
"""round-709 — the v1.2.296 SAME-VERSION RE-SHIP at the part28 audit terminal.

The part28 window (the independent audit / defect / design / skills / scratch
firing): the tree changed materially (the logistic penalty restore, the
RegressorChain kwarg fix, the trigger-contract guard, the four part28 QA/design
audit documents, the axis-title chart contract, the carriers re-trued) so the
zip re-ships per the standing tree-changed ship policy. NO release —
v1.2.296 stands.

The owner's authorized ship ("release new exe and msi files"): the zip homes
re-trued from the r704-close tree (the r307 same-version rule — the homes
stood honestly stale at the r623 archive 33bfeea1/33,733,156 B since no ship
was authorized), the tracked-ghost PAT literal swept from scratch/mp_text.txt
(byte-level, never printed), and the Windows release lane re-tagged at this
terminal for the new EXE/MSI build. Version stays 1.2.296 — no bump.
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

# the r709 proof set — the release/packaging/parallelism lanes this ship rides on
R709_PROOFS = [
    "VERSION",
    "CHANGELOG.md",
    "docs/RELEASE_READINESS.md",
    "docs/FEATURES.md",
    "contracts/openapi.json",
    "tests/test_frontend_services.py",
    "packaging/windows/installer-requirements.txt",
    "packaging/windows/packaging_validation.py",
    "src-tauri/tauri.conf.json",
    "frontend/package.json",
    "tests/api/test_ml_parallelism_safety.py",
    "tests/test_ml_parallelism_reproduction.py",
    "docs/QA/UNINSTALLER_DATA_POLICY.md",
    "packaging/windows/nsis/uninstaller-hooks.nsh",
    "tools/validate_uninstaller_hooks.py",
    # the part28 audit window's own proof set — the F-356-02 phantom-disproof
    # guard, the two shipped regression fixes, and the five audit documents
    "tests/test_ci_trigger_contract.py",
    "src/pharmaml/ml/models.py",
    "src/pharmaml/ml/multiresponse.py",
    "docs/QA/INDEPENDENT_REPOSITORY_AUDIT.md",
    "docs/QA/DEFECT_AND_GAP_REGISTER.md",
    "docs/QA/PROJECT_SKILLS_CATALOG.md",
    "docs/QA/SCRATCH_CLEANUP_AUDIT.md",
    "docs/design/DESIGN_SYSTEM_PART2_AUDIT.md",
    "frontend/src/components/charts/PlotlyFigure.tsx",
    "frontend/src/components/charts/__tests__/PlotlyFigure.test.tsx",
]


def main() -> int:
    target = HOMES[0] / NAME
    # the honestly-stale predecessor: the r623 archive this re-ship replaces
    if target.exists():
        old = target.read_bytes()
        print(f"predecessor (the r705 archive): {hashlib.sha256(old).hexdigest()[:16]} / {len(old)} B")
        target.unlink()
    print(f"building {NAME} (the r709 same-version re-ship) ...")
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
    missing = [p for p in R709_PROOFS if p not in names]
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
    # the leak scan — token-SHAPED values only (the needle STRINGS
    # themselves live quoted in the guard tooling + the remediation docs
    # since the exposure round; those mentions are the defense, not a
    # leak — only an actual value-shaped run fails the ship)
    import re as _re
    token_shapes = {
        "github_pat_": _re.compile(r"github_pat_[A-Za-z0-9_]{8,}"),
        "ghp_": _re.compile(r"ghp_[A-Za-z0-9]{8,}"),
        "AKIA": _re.compile(r"AKIA[0-9A-Z]{8,}"),
    }
    leaks = []
    with zipfile.ZipFile(target) as zf:
        for name in files:
            if name.endswith((".png", ".jpg", ".zip", ".db", ".pcap", ".parquet")):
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
    # the stale stray sweep inside the toolkit tree (untracked junk)
    for stray in ("pharma-ml-toolkit-v1.2.209.zip", "pharma-ml-toolkit-v1.2.210.zip"):
        p = TOOLKIT / stray
        if p.exists():
            p.unlink()
            print(f"stale stray swept: {p}")
    if leaks or violations or bad is not None or missing:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

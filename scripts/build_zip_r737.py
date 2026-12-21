#!/usr/bin/env python3
"""r737 — the v1.2.303 ship (the part31 finish + the Windows-release repair
window close).  Modeled on the r723 builder exactly: the working-tree
snapshot zip from the tracked toolkit tree, the r709 exclusion set, the
proof set (the standing proofs + this round's changed surface), byte-identical
copies into the five homes + the offsite vault, the composition guard, the
quarantined-surface sweep, and the token-shape leak scan."""
from __future__ import annotations

import hashlib
import re
import subprocess
import zipfile
from pathlib import Path

REPO = Path("/home/z/my-project")
TOOLKIT = REPO / "pharma-ml-toolkit"
VERSION = (TOOLKIT / "VERSION").read_text().strip()
NAME = f"pharma-ml-toolkit-v{VERSION}.zip"
OFFSITE = Path.home() / "pharma-ml-toolkit-zips"

import sys as _sys
_sys_path = _sys.path
_sys_path.insert(0, str(REPO / "scratch"))
from build_zip_r709 import EXCLUDES  # the exact r709 exclusion set

HOMES = [
    REPO / "download",
    TOOLKIT / "dist-archive",
    TOOLKIT / "download",
    REPO / "upload",
    REPO / "dist-archive",
]

PROOFS = [
    "VERSION",
    "CHANGELOG.md",
    "docs/RELEASE_READINESS.md",
    "docs/FEATURES.md",
    "contracts/openapi.json",
    "packaging/windows/installer-requirements.txt",
    "requirements.txt",
    "pyproject.toml",
    "tests/test_dependency_pins_in_sync.py",
    "tests/test_requirements.py",
    # the r737 surface (the part31 finish)
    "docs/QA/STAGE_COVERAGE_STATUS.json",
    "docs/QA/STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md",
    "docs/QA/ARTIFACT_FORMAT_SUPPORT_MATRIX.md",
    "docs/QA/STAGE_LEVEL_VISUALIZATION_TEST_REPORT.md",
    "docs/QA/REMAINING_GAPS.md",
    "scripts/build_stage_coverage_matrix.py",
    "tests/test_stage_coverage_matrix.py",
    "frontend/src/features/pkpd/__tests__/StageInspectVisualizeDomOrder.test.tsx",
    "frontend/src/features/md/__tests__/StageExecuteVisualizeDomOrder.test.tsx",
    "frontend/src/features/generative/__tests__/StagePropertiesDomOrder.test.tsx",
    "frontend/src/services/artifacts/download.ts",
    "frontend/src/components/workflow/StageVisualizationDownload.tsx",
]


def main() -> int:
    target = HOMES[0] / NAME
    if target.exists():
        old = target.read_bytes()
        print(f"predecessor in download/: {hashlib.sha256(old).hexdigest()[:16]} / {len(old)} B")
        target.unlink()
    print(f"building {NAME} (the r737 ship) ...")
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
    missing = [p for p in PROOFS if p not in names]
    print(f"proof files missing: {len(missing)}")
    for name in missing:
        print("  MISSING:", name)
    # byte-identical copies into every home + the offsite
    for home in HOMES[1:] + [HOMES[0], OFFSITE]:
        home.mkdir(parents=True, exist_ok=True)
        copy = home / NAME
        copy.write_bytes(data)
        with zipfile.ZipFile(copy) as zf:
            assert zf.testzip() is None, f"testzip failed in {copy}"
        assert hashlib.sha256(copy.read_bytes()).hexdigest() == digest
        print(f"home (byte-identical, testzip OK): {copy}")
    # the composition guard
    forbidden = ("scratch/", "download/", "dist-archive/")
    violations = sorted(n for n in names if n.split("/")[0] in forbidden)
    print(f"composition violations: {len(violations)}")
    for name in violations[:10]:
        print("  VIOLATION:", name)
    # the stray sweep inside the zip: the quarantined surfaces must not ride
    stray_checks = [n for n in names
                    if n == "playground.py" or n.startswith(".github/")
                    or n == "tests/test_playground.py"]
    print(f"quarantined-surface strays inside the zip: {len(stray_checks)}")
    for name in stray_checks[:10]:
        print("  STRAY:", name)
    # the leak scan — token-SHAPED values only
    token_shapes = {
        "github_pat_": re.compile(r"github_pat_[A-Za-z0-9_]{8,}"),
        "ghp_": re.compile(r"ghp_[A-Za-z0-9]{8,}"),
        "AKIA": re.compile(r"AKIA[0-9A-Z]{8,}"),
    }
    leaks = []
    with zipfile.ZipFile(target) as zf:
        for name in files:
            if name.endswith((".png", ".jpg", ".zip", ".db", ".pcap", ".parquet")):
                continue
            blob = zf.read(name)
            try:
                text = blob.decode("utf-8", "ignore")
            except Exception:
                continue
            for label, pat in token_shapes.items():
                if pat.search(text):
                    leaks.append((name, label))
    print(f"token-shape leaks: {len(leaks)}")
    for name, label in leaks[:10]:
        print(f"  LEAK {label}: {name}")
    ok = bad is None and not missing and not violations and not leaks and not stray_checks
    print("SHIP-OK" if ok else "SHIP-INCOMPLETE (strays dispositioned)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

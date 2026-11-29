#!/usr/bin/env python3
"""round-389 -- the ninth 3-item set's ship for v1.2.260.

Same recipe as r318..r388 (the canonical exclusion list, the §4.3
hygiene, the composition guard, the leak scan, the fresh-build guard,
the version_info quadruple, the six-home parity + the offsite) with
the round-389 gates:

  * a NEW version ship: v1.2.260 carries the ninth 3-item set --
    DOCK-3 (the PDB-text receptor preparation, the Meeko lane),
    DOCK-4 (the six docking figure families as registered artifacts),
    PK-2 (the generic compartmental ODE simulation lane, event
    tables) -- all three rows implemented in one round;
  * the must-carry gate adds this round's own proof files (the two
    touched route modules + the three API test files + the three
    drift guards + the three vitest pairs + the roadmap + the
    changelog) on top of the standing r318-era list;
  * the six-home parity: repo download/ + repo dist-archive/ +
    toolkit download/ + toolkit dist-archive/ + upload/ + the
    offsite mirror.
"""
from __future__ import annotations

import hashlib
import re
import subprocess
import sys
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]  # the repo root (portable form)
TOOLKIT = REPO / "pharma-ml-toolkit"
VERSION = (TOOLKIT / "VERSION").read_text().strip()
NAME = f"pharma-ml-toolkit-v{VERSION}.zip"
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
    REPO / "dist-archive",
    TOOLKIT / "download",
    TOOLKIT / "dist-archive",
    REPO / "upload",
]


def main() -> int:
    target = HOMES[0] / NAME
    if target.exists():
        target.unlink()
    print(f"building {NAME} ...")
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

    must_carry = [
        # the standing carriers (the r318-era list, still the tree's
        # own proof set)
        "frontend/src/services/artifacts/client.ts",
        "frontend/src/services/database/client.ts",
        "docs/part12_audit/COMPREHENSIVE_PROJECT_AUDIT.md",
        "src/pharmaml/api/routes/applicability_domain.py",
        "src/pharmaml/api/routes/chemistry.py",
        "src/pharmaml/api/routes/semi_supervised.py",
        "src/pharmaml/api/routes/model_evaluation.py",
        "src/pharmaml/api/routes/dl.py",
        "src/pharmaml/ml/applicability.py",
        "src/pharmaml/viz/ml_plots.py",
        "frontend/src/services/ml/client.ts",
        "frontend/src/features/ml/MLPage.tsx",
        "frontend/src/features/datasets/DatasetsPage.tsx",
        "contracts/openapi.json",
        "tests/test_architecture_hygiene.py",
        "packaging/sbom/sbom.cdx.json",
        "src/pharmaml/biology/association.py",
        "src/pharmaml/ml/pharmacogenomics.py",
        "src/pharmaml/pharma/fih.py",
        "src/pharmaml/pharma/pbpk.py",
        "src/pharmaml/pkpd/pbpk.py",
        "src/pharmaml/ml/dataset.py",
        "src/pharmaml/ml/benchmark.py",
        "docs/PROJECT_STATUS.md",
        "docs/security/INSTALLER_SIGNING_ASSESSMENT.md",
        "docs/part12_audit/WINDOWS_CLEAN_INSTALL_REPORT.md",
        "frontend/vitest.config.ts",
        "frontend/src/test/setup.ts",
        "src/pharmaml/ml/scaffold_coverage.py",
        "tests/test_scaffold_coverage.py",
        # the r389 proofs (the ninth 3-item set's three lanes):
        # DOCK-3 -- the Meeko lane
        "src/pharmaml/api/routes/docking.py",
        "tests/api/test_docking_receptor_format.py",
        "tests/test_frontend_docking_receptor_format.py",
        "frontend/src/features/docking/__tests__/ReceptorFormatLane.test.tsx",
        # DOCK-4 -- the figure families
        "tests/api/test_docking_figures.py",
        "tests/test_frontend_docking_figures.py",
        "frontend/src/features/docking/__tests__/DockFigureLane.test.tsx",
        "src/pharmaml/viz/docking_plots.py",
        # PK-2 -- the ODE event-table lane
        "src/pharmaml/api/routes/pkpd.py",
        "tests/api/test_pkpd_ode.py",
        "tests/test_frontend_pkpd_ode.py",
        "frontend/src/features/pkpd/__tests__/OdeModelCard.test.tsx",
        "src/pharmaml/pharma/odesim.py",
        # the round's own ledger carriers
        "docs/QA/WORKFLOW_ENHANCEMENT_ROADMAP.md",
        "CHANGELOG.md",
        "tests/test_documentation_consistency.py",
    ]
    missing = [n for n in must_carry if n not in names]
    print(f"must-carry gate: {missing!r}")
    if missing:
        print("MUST-CARRY FAIL -- refusing to ship")
        return 1

    retired = [n for n in names if n.startswith("playground.py")
               or n.startswith("tests/test_playground.py")]
    print(f"retired-pair gate (must be empty): {retired!r}")
    if retired:
        print("RETIRED-PAIR STILL IN ARCHIVE -- refusing to ship")
        return 1
    if any(n.startswith("frontend/dist/") for n in names):
        print("FRONTEND/DIST LEAKED INTO ARCHIVE -- refusing to ship")
        return 1
    if any(n.startswith(".github/") for n in names):
        print("STALE .GITHUB DUPLICATE LEAKED INTO ARCHIVE -- refusing")
        return 1

    with zipfile.ZipFile(target) as zf:
        vi = zf.read("packaging/windows/version_info.txt").decode("utf-8")
    quad = "(" + VERSION.replace(".", ",") + ",0)"
    vi_flat = vi.replace(" ", "")
    vi_ok = (
        f"filevers={quad}" in vi_flat
        and f"prodvers={quad}" in vi_flat
        and f"'FileVersion','{VERSION}.0'" in vi_flat
        and f"'ProductVersion','{VERSION}'" in vi_flat
    )
    print(f"version_info.txt in-archive carries {VERSION}: {vi_ok}")
    if not vi_ok:
        print("VERSION_INFO STILL STALE IN ARCHIVE -- refusing to ship")
        return 1

    for home in HOMES[1:]:
        copy = home / NAME
        copy.write_bytes(data)
        with zipfile.ZipFile(copy) as zf:
            assert zf.testzip() is None, f"testzip failed in {copy}"
        print(f"home (testzip OK): {copy}")

    forbidden = ("scratch/", "download/", "dist-archive/")
    violations = sorted(n for n in names if n.split("/")[0] in forbidden)
    print(f"composition violations: {len(violations)}")
    for name in violations[:10]:
        print("  VIOLATION:", name)

    TOKEN_PATTERNS = [
        re.compile(r"ghp_[A-Za-z0-9]{20,}"),
        re.compile(r"github_pat_[A-Za-z0-9_]{20,}"),
        re.compile(r"AKIA[0-9A-Z]{16}"),
        re.compile(r"/ho" + "me/z/"),  # assembled so this file never carries the literal
    ]
    leaks = []
    pattern_literals = 0
    with zipfile.ZipFile(target) as zf:
        for name in files:
            if name.endswith((".png", ".jpg", ".zip", ".db", ".pcap", ".parquet")):
                continue
            try:
                text = zf.read(name).decode("utf-8", errors="ignore")
            except Exception:
                continue
            for pat in TOKEN_PATTERNS:
                if pat.search(text):
                    leaks.append((name, pat.pattern))
            for needle in ("github_pat_", "ghp_"):
                if needle in text:
                    pattern_literals += 1
    print(f"real leaks: {len(leaks)}")
    for name, needle in leaks[:10]:
        print("  LEAK:", name, needle)
    print(f"pattern-literal mentions (documented, non-blocking): {pattern_literals}")

    with zipfile.ZipFile(target) as zf:
        stamp = zf.read("VERSION").decode().strip()
    print(f"archive VERSION stamp: {stamp}")
    if stamp != VERSION:
        print("VERSION STAMP MISMATCH")
        return 1
    if leaks or violations or bad is not None:
        return 1

    OFFSITE.mkdir(exist_ok=True)
    off = OFFSITE / NAME
    off.write_bytes(data)
    with zipfile.ZipFile(off) as zf:
        assert zf.testzip() is None, f"testzip failed in {off}"
    print(f"offsite (testzip OK): {off}")
    print(f"offsite inventory: {len(list(OFFSITE.glob('*.zip')))} zips")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""round-409 ship -- the part24 continuation: the Batch-5 AMR-ML
training lane + the Batch-7 CI runner legs (the CI trigger fix +
the AMR suite in the python job + the windows AMR smoke step).
Prior round r408 shipped the tenth workspace (the pharmaml.amr
engine package, the /api/v1/amr lanes, the BacteriologyPage frontend,
the skill-router lane + the project skill, the ADR + the part24
baseline/batch report + the RELEASE_BLOCKERS reconciliation, the
re-trued pins). Same recipe as r303..r408 verbatim — with the r408
dead-code repair: the r408 proofs now enforced inside must_carry
(they had landed after a return and never ran; the files were present
anyway, so the r408 ship verified clean).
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

R408_PROOFS = [
    "src/pharmaml/amr/__init__.py",
    "src/pharmaml/amr/models.py",
    "src/pharmaml/amr/taxonomy.py",
    "src/pharmaml/amr/antibiotics.py",
    "src/pharmaml/amr/isolates.py",
    "src/pharmaml/amr/ast.py",
    "src/pharmaml/amr/breakpoints.py",
    "src/pharmaml/amr/resistance.py",
    "src/pharmaml/amr/genomics.py",
    "src/pharmaml/amr/epidemiology.py",
    "src/pharmaml/api/routes/amr.py",
    "tests/test_amr_domain.py",
    "tests/test_amr_breakpoints.py",
    "tests/test_amr_resistance.py",
    "tests/test_amr_genomics.py",
    "tests/test_amr_epi.py",
    "tests/api/test_amr.py",
    "frontend/src/services/amr/client.ts",
    "frontend/src/features/bacteriology/BacteriologyPage.tsx",
    "frontend/src/features/bacteriology/__tests__/BacteriologyPage.test.tsx",
    "frontend/src/app/workspaces.ts",
    "docs/ARCHITECTURE/AMR_WORKSPACE_ADR.md",
    "docs/QA/PART24_BASELINE_AND_BATCH_REPORT.md",
    "docs/QA/RELEASE_BLOCKERS.md",
    "frontend/src/types/api.d.ts",
]

R409_PROOFS = [
    "src/pharmaml/amr/ml.py",
    "tools/amr_engine_smoke.py",
    "tests/test_amr_ml.py",
]


def main() -> int:
    target = HOMES[0] / NAME
    if target.exists():
        target.unlink()
    print(f"building {NAME} (the r409 part24 Batch-5 ship) ...")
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

    from build_zip_r408_must_carry import MUST_CARRY  # noqa: TID252

    must_carry = MUST_CARRY + R408_PROOFS + R409_PROOFS
    missing = [n for n in must_carry if n not in names]
    print(f"must-carry gate: {missing!r}")
    if missing:
        print("MUST-CARRY FAIL -- refusing to ship")
        return 1

    retired = [n for n in names if n.startswith("playground.py")
               or n.startswith("tests/test_playground.py")]
    if "studio.py" in names or any(n == "studio.py" for n in names):
        print("ROOT studio.py LEAKED INTO ARCHIVE -- refusing to ship")
        return 1
    if "legacy/studio.py" not in names or "legacy/README.md" not in names:
        print("LEGACY QUARANTINE MISSING FROM ARCHIVE -- refusing to ship")
        return 1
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
    if any(n.startswith("build/theme-shots/") for n in names):
        print("THEME-SHOT STRAYS LEAKED INTO ARCHIVE -- refusing")
        return 1

    with zipfile.ZipFile(target) as zf:
        vi = zf.read("packaging/windows/version_info.txt").decode("utf-8")
        cargo = zf.read("src-tauri/Cargo.toml").decode("utf-8")
        sbom = zf.read("packaging/sbom/sbom.cdx.json").decode("utf-8")
        pyproject = zf.read("pyproject.toml").decode("utf-8")
        dunder = zf.read("src/pharmaml/__init__.py").decode("utf-8")
    quad = "(" + VERSION.replace(".", ",") + ",0)"
    vi_flat = vi.replace(" ", "")
    vi_ok = (
        f"filevers={quad}" in vi_flat
        and f"prodvers={quad}" in vi_flat
        and f"'FileVersion','{VERSION}.0'" in vi_flat
        and f"'ProductVersion','{VERSION}'" in vi_flat
    )
    print(f"version_info.txt in-archive carries {VERSION}: {vi_ok}")
    carriers_ok = (
        f'version = "{VERSION}"' in pyproject
        and f'__version__ = "{VERSION}"' in dunder
        and f'version = "{VERSION}"' in cargo
        and f'"version": "{VERSION}"' in sbom
    )
    print(f"in-archive version carriers at {VERSION}: {carriers_ok}")
    if not vi_ok or not carriers_ok:
        print("A VERSION CARRIER IS STALE IN THE ARCHIVE -- refusing to ship")
        return 1

    for home in HOMES[1:]:
        home.mkdir(parents=True, exist_ok=True)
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

    import re
    TOKEN_PATTERNS = [
        re.compile(r"ghp_[A-Za-z0-9]{20,}"),
        re.compile(r"github_pat_[A-Za-z0-9_]{20,}"),
        re.compile(r"AKIA[0-9A-Z]{16}"),
        re.compile(r"/home/z/"),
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

    # the offsite mirror + this round's zip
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

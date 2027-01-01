#!/usr/bin/env python3
"""r730 — the v1.2.298 RELEASE SHIP (the part30 Phase-3 close).

The toolkit tree re-zipped per the r724/r726/r729 shape: build from the
v1.2.298 tagged tree, verify (testzip + sha-256 + proof files +
composition guard + leak scan), byte-identical copies into every home +
the offsite. Version 1.2.298 — the RELEASE cut, the tag rides GitHub
Actions for the installers.
"""
from __future__ import annotations

import hashlib
import re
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

# the r729 proof set — the standing carriers + the addenda riders
R730_PROOFS = [
    "VERSION",
    "CHANGELOG.md",
    "docs/RELEASE_READINESS.md",
    "docs/audits/WEB_CONSOLE_ACTION_TRACES_r728.md",
    "docs/audits/REPO_BASELINE_R726.md",
    "docs/audits/GUI_PARITY_SOURCE_AUDIT_2026-12-19.md",
    "docs/audits/gui_parity_revalidation_r726.json",
    "contracts/openapi.json",
    "src/pharmaml/__init__.py",
    "src/pharmaml/ml/_estimator_compat.py",
    "src/pharmaml/runtime/stores.py",
    "src/pharmaml/api/routes/ml.py",
    "tests/test_web_parity.py",
    "tests/api/test_ml_predict_capability_contract.py",
]


def main() -> int:
    target = HOMES[0] / NAME
    if target.exists():
        old = target.read_bytes()
        print(f"predecessor: {hashlib.sha256(old).hexdigest()[:16]} / {len(old)} B")
        target.unlink()
    print(f"building {NAME} (the r730 release ship) ...")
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
    missing = [p for p in R730_PROOFS if p not in names]
    print(f"proof files missing: {len(missing)}")
    for name in missing:
        print("  MISSING:", name)
    if missing:
        return 1
    for home in HOMES[1:] + [OFFSITE]:
        home.mkdir(parents=True, exist_ok=True)
        copy = home / NAME
        copy.write_bytes(data)
        with zipfile.ZipFile(copy) as zf:
            assert zf.testzip() is None, f"testzip failed in {copy}"
        assert hashlib.sha256(copy.read_bytes()).hexdigest() == digest
        print(f"home (byte-identical, testzip OK): {copy}")
    forbidden = ("scratch/", "download/", "dist-archive/")
    violations = sorted(
        n for n in names if n.split("/")[0] in forbidden
    )
    print(f"composition violations: {len(violations)}")
    for name in violations[:10]:
        print("  VIOLATION:", name)
    token_shapes = {
        "github_pat_": re.compile(r"github_pat_[A-Za-z0-9_]{8,}"),
        "ghp_": re.compile(r"ghp_[A-Za-z0-9]{8,}"),
        "AKIA": re.compile(r"AKIA[0-9A-Z]{8,}"),
    }
    leaks = []
    with zipfile.ZipFile(target) as zf:
        for name in names:
            if name.endswith("/"):
                continue
            try:
                text = zf.read(name).decode("utf-8", "replace")
            except Exception:
                continue
            for prefix, pat in token_shapes.items():
                if pat.search(text):
                    leaks.append((name, prefix))
    print(f"leak-scan hits: {len(leaks)}")
    for name, prefix in leaks[:10]:
        print("  LEAK:", name, prefix)
    ok = (bad is None and not missing and not violations and not leaks)
    print("VERDICT:", "OK" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

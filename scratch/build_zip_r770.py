#!/usr/bin/env python3
"""round 770 — the v1.2.309 SAME-VERSION RE-SHIP (the audit-branch absorption round).

The owner's "Improve project. Take it as far as it can possibly go (don't
release new exe and msi files) / Answer in English / Push" directive stands.
The tree changed materially this round — the audit/backend-gui-installability
branch absorbed as the TRUE merge 5cabeafc (8 files / +611/-23), the two
real repairs (the docking.py line-initial "# type:" comment that broke
ast.parse(type_comments=True) in the absorbed audit tool, and the
r769-inherited stale i18n chip-span pin trued to the twin's getAllByText
form), and the pins re-trued measurement-last — so the r307 rule fires
again: the same-version re-ship, NO tag, NO release, NO Windows dispatch.

Composition basis: the r758 recipe (the r709 recipe MINUS the scratch
exclusion) — the toolkit's tracked scratch ships in the archive (the
gate-receipt evidence class), download/ and dist-archive/ stay
excluded, the five homes + the offsite vault receive byte-identical
copies with testzip + sha-256 verification, and the token-shaped leak
scan gates the ship (never a real value -- only the shapes).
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

# the r769 proof set — this increment's own shipped surface
R770_PROOFS = [
    "VERSION",
    "CHANGELOG.md",
    "contracts/openapi.json",
    "packaging/windows/backend_entry.py",
    "packaging/windows/backend_inventory.py",
    "packaging/windows/pharmaml_backend.spec",
    "src/pharmaml/api/routes/chemistry.py",
    "src/pharmaml/api/routes/ml.py",
    "src/pharmaml/api/routes/docking.py",
    "src/pharmaml/runtime/stores.py",
    "tools/backend_gui_installability_audit.py",
    "tests/test_backend_gui_installability.py",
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
    print(f"building {NAME} (the r770 same-version re-ship) ...")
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
    missing = [p for p in R770_PROOFS if p not in names]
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

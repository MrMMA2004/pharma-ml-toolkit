#!/usr/bin/env python3
"""r737 ship, take 2 — the tracked-files producer semantics (matching
tools/build_source_archive.py: ALL tracked files minus download/,
dist-archive/, dist/), written into the versioned zip and shipped
byte-identical across the five homes + the offsite vault."""
from __future__ import annotations

import hashlib
import subprocess
import zipfile
from pathlib import Path

REPO = Path("/home/z/my-project")
TOOLKIT = REPO / "pharma-ml-toolkit"
VERSION = (TOOLKIT / "VERSION").read_text().strip()
NAME = f"pharma-ml-toolkit-v{VERSION}.zip"
OFFSITE = Path.home() / "pharma-ml-toolkit-zips"
HOMES = [REPO / "download", TOOLKIT / "dist-archive", TOOLKIT / "download",
         REPO / "upload", REPO / "dist-archive"]
SKIP = ("download/", "dist-archive/", "dist/")
PROOFS = [
    "VERSION", "CHANGELOG.md",
    "docs/QA/STAGE_COVERAGE_STATUS.json",
    "docs/QA/STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md",
    "docs/QA/ARTIFACT_FORMAT_SUPPORT_MATRIX.md",
    "docs/QA/STAGE_LEVEL_VISUALIZATION_TEST_REPORT.md",
    "docs/QA/REMAINING_GAPS.md",
    "scripts/build_stage_coverage_matrix.py",
    "tests/test_stage_coverage_matrix.py",
    "scratch/audit288/SUMMARY.md",
]


def main() -> int:
    res = subprocess.run(["git", "ls-files", "-z"], cwd=TOOLKIT,
                         capture_output=True, check=True)
    names = [n.decode("utf-8") for n in res.stdout.split(b"\0")
             if n and not n.decode("utf-8").startswith(SKIP)]
    target = HOMES[0] / NAME
    if target.exists():
        target.unlink()
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as zf:
        for n in names:
            zf.write(TOOLKIT / n, n)
    data = target.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    with zipfile.ZipFile(target) as zf:
        cnt = len([x for x in zf.namelist() if not x.endswith("/")])
        bad = zf.testzip()
        inside = set(zf.namelist())
    print(f"tracked={len(names)} files-in-zip={cnt} bytes={len(data)} bad={bad!r}")
    print(f"sha-256={digest}")
    missing = [p for p in PROOFS if p not in inside]
    print("proof missing:", len(missing), missing[:4])
    for home in HOMES[1:] + [HOMES[0], OFFSITE]:
        home.mkdir(parents=True, exist_ok=True)
        copy = home / NAME
        copy.write_bytes(data)
        assert hashlib.sha256(copy.read_bytes()).hexdigest() == digest
    print("six copies byte-identical OK")
    return 0 if (bad is None and not missing) else 1


if __name__ == "__main__":
    raise SystemExit(main())

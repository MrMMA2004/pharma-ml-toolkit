#!/usr/bin/env python3
"""r480 census walk over the TRACKED tree (git ls-files) — the honest
pin semantics (the r477-r479 pins measured the tracked tree / the
escape mirror; the in-tree walk picks up the tolerated-untracked
quarantine pair (playground.py + test_playground.py, 46,341 lines)
and the old untracked zips, which are NOT part of the pins)."""

from __future__ import annotations

import subprocess
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
DATA_EXTS = {".csv", ".pdb", ".dlg", ".glg", ".gpf", ".dpf"}
VIEWABLE_EXTS = {".py", ".toml", ".txt", ".md", ".yml", ".yaml", ".cfg", ".ini", ".ipynb", ".json"}
VIEWABLE_BASENAMES = {"Dockerfile", ".dockerignore", ".gitignore"}
EXCLUDED_REL_DIRS = {"artifacts", "examples/artifacts", "frontend/dist", "build/theme-shots"}


def main() -> int:
    out = subprocess.run(
        ["git", "ls-files"], cwd=TOOLKIT, capture_output=True, text=True, check=True
    ).stdout
    files = 0
    total_lines = 0
    for rel in out.splitlines():
        if not rel:
            continue
        top = rel.split("/", 1)[0]
        if rel in EXCLUDED_REL_DIRS or top in EXCLUDED_REL_DIRS:
            continue
        p = TOOLKIT / rel
        if not p.is_file():
            continue
        files += 1
        ext = p.suffix.lower()
        if ext in DATA_EXTS:
            continue
        if ext in VIEWABLE_EXTS or p.name in VIEWABLE_BASENAMES:
            try:
                total_lines += p.read_text(encoding="utf-8").count("\n")
            except Exception:
                pass
    print(f"files={files} totalLines={total_lines}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

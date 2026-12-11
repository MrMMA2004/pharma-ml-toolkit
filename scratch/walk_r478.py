#!/usr/bin/env python3
"""Round 399: a Python replica of the web walk (src/lib/toolkit-fs.ts
buildTree) used to measure SHIPPED_FILE_COUNT / SHIPPED_SOURCE_LINES when
the root node_modules reaper keeps killing the dev server mid-walk.

Rules mirrored exactly from toolkit-fs.ts + data-file.ts:
- EXCLUDED_DIRS by basename: .pytest_cache __pycache__ node_modules
  catboost_info .venv venv env .git .ruff_cache .mypy_cache .tox .idea
  .vscode .cache
- EXCLUDED_REL_DIRS anchored at the toolkit root: artifacts,
  examples/artifacts, frontend/dist, build/theme-shots
- any dir whose basename ends with .egg-info
- every real file counts (files + totalBytes)
- line count ONLY for viewable non-data files:
  data exts (.csv .pdb .dlg .glg .gpf .dpf) never counted;
  viewable = ext in {.py .toml .txt .md .yml .yaml .cfg .ini .ipynb .json}
  or basename in {Dockerfile .dockerignore .gitignore};
  lines = content.split("\n").length on a strict utf-8 read (read failure
  -> not counted), empty file -> 0.
"""
from __future__ import annotations

import sys
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")

EXCLUDED_DIRS = {
    ".pytest_cache", "__pycache__", "node_modules", "catboost_info",
    ".hypothesis",  # (r465) the hypothesis example DB — test-run state
    ".venv", "venv", "env", ".git", ".ruff_cache", ".mypy_cache",
    ".tox", ".idea", ".vscode", ".cache",
}
EXCLUDED_REL_DIRS = {"artifacts", "examples/artifacts", "frontend/dist", "build/theme-shots"}
DATA_EXTS = {".csv", ".pdb", ".dlg", ".glg", ".gpf", ".dpf"}
VIEWABLE_EXTS = {".py", ".toml", ".txt", ".md", ".yml", ".yaml", ".cfg", ".ini", ".ipynb", ".json"}
VIEWABLE_BASENAMES = {"Dockerfile", ".dockerignore", ".gitignore"}


def main() -> int:
    files = 0
    dirs = 0
    total_lines = 0
    total_bytes = 0
    uncounted = 0
    for path in sorted(TOOLKIT.rglob("*")):
        rel = path.relative_to(TOOLKIT).as_posix()
        if path.is_dir():
            parts = rel.split("/")
            if (
                path.name in EXCLUDED_DIRS
                or path.name.endswith(".egg-info")
                or rel in EXCLUDED_REL_DIRS
                # a pruned ancestor's descendants never rglob anyway
                or any("/".join(parts[: i + 1]) in EXCLUDED_REL_DIRS for i in range(len(parts)))
                or any(p in EXCLUDED_DIRS or p.endswith(".egg-info") for p in parts)
            ):
                continue
            dirs += 1
            continue
        if not path.is_file():
            continue
        parts = rel.split("/")
        if (
            any(p in EXCLUDED_DIRS or p.endswith(".egg-info") for p in parts[:-1])
            or any("/".join(parts[: i + 1]) in EXCLUDED_REL_DIRS for i in range(len(parts) - 1))
        ):
            continue
        files += 1
        total_bytes += path.stat().st_size
        ext = path.suffix.lower()
        base = path.name
        if ext in DATA_EXTS:
            continue
        if ext in VIEWABLE_EXTS or base in VIEWABLE_BASENAMES:
            try:
                content = path.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                uncounted += 1
                continue
            total_lines += len(content.split("\n")) if content else 0
        else:
            uncounted += 1
    print(f"files={files} dirs={dirs} totalLines={total_lines} totalBytes={total_bytes} uncounted={uncounted}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

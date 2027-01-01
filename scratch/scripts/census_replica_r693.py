#!/usr/bin/env python3
"""r693 offline census replica — the exact /api/toolkit/tree?fresh=1 walk
semantics replicated in Python, rebuilt against the CURRENT
src/lib/toolkit-fs.ts exclusion sets (the r371 replica's own lesson: a
stale replica misses later exclusions like the r465 `.hypothesis`).

Semantics mirrored from src/lib/toolkit-fs.ts (verified this round):
  * EXCLUDED_DIRS (any depth, now including .hypothesis) + the
    `.egg-info` suffix + EXCLUDED_REL_DIRS (toolkit-root-anchored:
    artifacts, examples/artifacts, frontend/dist, build/theme-shots);
  * every regular (non-symlink) file counts: files += 1, bytes += size;
  * lines counted ONLY for viewable files (extension in the allowed set
    or the allowed basenames), EXCEPT tree-data nodes (.csv/.pdb/.dlg/
    .glg/.gpf/.dpf) which are never line-counted;
  * countLines: content.split("\n").length — N newlines + 1 if
    non-empty, 0 for empty (decoded with errors="replace").
"""
from __future__ import annotations

import os
import sys

TOOLKIT = "/home/z/my-project/pharma-ml-toolkit"

EXCLUDED_DIRS = {
    ".pytest_cache", "__pycache__", "node_modules", "catboost_info",
    ".venv", "venv", "env", ".git", ".ruff_cache", ".mypy_cache",
    ".tox", ".idea", ".vscode", ".cache", ".hypothesis",
}
EXCLUDED_REL_DIRS = {
    "artifacts", "examples/artifacts", "frontend/dist", "build/theme-shots",
}
ALLOWED_EXTENSIONS = {
    ".py", ".toml", ".txt", ".md", ".yml", ".yaml", ".cfg", ".ini",
    ".ipynb", ".json",
}
ALLOWED_BASENAMES = {"Dockerfile", ".dockerignore", ".gitignore"}
TREE_DATA_EXTENSIONS = {".csv", ".pdb", ".dlg", ".glg", ".gpf", ".dpf"}


def count_lines(raw: bytes) -> int:
    text = raw.decode("utf-8", errors="replace")
    if len(text) == 0:
        return 0
    return len(text.split("\n"))


def walk(root: str, rel_dir: str, acc: dict) -> None:
    for name in sorted(os.listdir(root)):
        rel = f"{rel_dir}/{name}" if rel_dir else name
        abs_path = os.path.join(root, name)
        if os.path.islink(abs_path):
            continue  # symlinks never count (Dirent.isFile() is false)
        if os.path.isdir(abs_path):
            if (name in EXCLUDED_DIRS or name.endswith(".egg-info")
                    or rel in EXCLUDED_REL_DIRS):
                continue
            acc["dirs"] += 1
            walk(abs_path, rel, acc)
        elif os.path.isfile(abs_path):
            acc["files"] += 1
            acc["bytes"] += os.stat(abs_path).st_size
            base, ext = os.path.basename(rel), os.path.splitext(name)[1].lower()
            if ext in TREE_DATA_EXTENSIONS:
                continue  # tree-data nodes are never line-counted
            if base in ALLOWED_BASENAMES or ext in ALLOWED_EXTENSIONS:
                try:
                    acc["lines"] += count_lines(open(abs_path, "rb").read())
                except OSError:
                    pass


def main() -> int:
    acc = {"files": 0, "dirs": 0, "lines": 0, "bytes": 0}
    walk(TOOLKIT, "", acc)
    print(
        f"files={acc['files']} dirs={acc['dirs']} "
        f"lines={acc['lines']} bytes={acc['bytes']}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

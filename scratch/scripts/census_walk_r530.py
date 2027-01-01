#!/usr/bin/env python3
"""R497-R500 firing census walk (the r493 mirror copy) - the local mirror of the dev-server fresh API walk.

The node_modules-reaper struck at full force this window (both node_trees
reaped every ~1-2 minutes, the dev server knocked out mid-walk twice), so
the measurement runs the API's OWN walk semantics (src/lib/toolkit-fs.ts
buildTree) as a local, dependency-free mirror: the same root, the same
EXCLUDED_DIRS basename set, the same EXCLUDED_REL_DIRS relative set, the
same .egg-info rule, the same data-node/viewable split (data files are
NEVER line-counted), the same JS split('\\n').length line semantics."""
from __future__ import annotations

import sys
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")

EXCLUDED_DIRS = {
    ".pytest_cache", "__pycache__", "node_modules", "catboost_info",
    ".venv", "venv", "env", ".git", ".ruff_cache", ".mypy_cache",
    ".tox", ".idea", ".vscode", ".cache", ".hypothesis",
}
EXCLUDED_REL_DIRS = {"artifacts", "examples/artifacts", "frontend/dist", "build/theme-shots"}
ALLOWED_EXTENSIONS = {".py", ".toml", ".txt", ".md", ".yml", ".yaml", ".cfg", ".ini", ".ipynb", ".json"}
ALLOWED_BASENAMES = {"Dockerfile", ".dockerignore", ".gitignore"}
TREE_DATA_EXTENSIONS = {".csv", ".pdb", ".dlg", ".glg", ".gpf", ".dpf"}


def ext_of(rel: str) -> str:
    base = rel.rsplit("/", 1)[-1]
    dot = base.rfind(".")
    if dot <= 0:
        return ""
    return base[dot:].lower()


def is_viewable(rel: str) -> bool:
    if rel.rsplit("/", 1)[-1] in ALLOWED_BASENAMES:
        return True
    return ext_of(rel) in ALLOWED_EXTENSIONS


def is_data_node(rel: str) -> bool:
    return ext_of(rel) in TREE_DATA_EXTENSIONS


def js_lines(content: str) -> int:
    # JS: content.length === 0 -> 0; else content.split("\n").length
    if len(content) == 0:
        return 0
    return content.count("\n") + 1


def walk(directory: Path, rel_dir: str, acc: dict) -> None:
    for entry in sorted(directory.iterdir(), key=lambda p: (p.is_dir() is False, p.name)):
        rel = f"{rel_dir}/{entry.name}" if rel_dir else entry.name
        if entry.is_symlink():
            continue
        if entry.is_dir():
            if (entry.name in EXCLUDED_DIRS
                    or entry.name.endswith(".egg-info")
                    or rel in EXCLUDED_REL_DIRS):
                continue
            acc["dirs"] += 1
            walk(entry, rel, acc)
        elif entry.is_file():
            acc["files"] += 1
            acc["bytes"] += entry.stat().st_size
            if is_data_node(rel):
                continue
            if is_viewable(rel):
                try:
                    # Node's fs.readFile(utf8) NEVER throws on invalid bytes
                    # (it replaces them with U+FFFD) — the mirror must match,
                    # or the API would line-count files strict decode skips.
                    content = entry.read_text(encoding="utf-8", errors="replace")
                    acc["lines"] += js_lines(content)
                except OSError:
                    pass


def main() -> int:
    acc = {"files": 0, "dirs": 0, "lines": 0, "bytes": 0}
    walk(TOOLKIT, "", acc)
    print(f"files {acc['files']} totalLines {acc['lines']} "
          f"dirs {acc['dirs']} bytes {acc['bytes']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

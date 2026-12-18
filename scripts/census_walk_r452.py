#!/usr/bin/env python3
"""R452 census walk — exact replica of the web walk (src/lib/toolkit-fs.ts
buildTree) measuring SHIPPED_FILE_COUNT / SHIPPED_SOURCE_LINES.
Rules mirrored from scratch/scripts/walk_replica_r399.py (the r399 codification):
lines = content.split("\n").length on a strict utf-8 read (read failure ->
not counted), empty file -> 0.
"""
from __future__ import annotations

from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")

EXCLUDED_DIRS = {
    ".pytest_cache", "__pycache__", "node_modules", "catboost_info",
    ".venv", "venv", "env", ".git", ".ruff_cache", ".mypy_cache",
    ".tox", ".idea", ".vscode", ".cache",
    # (r465) hypothesis's example database — test-run state (the same
    # class as .pytest_cache), mirrored from src/lib/toolkit-fs.ts.
    ".hypothesis",
}
EXCLUDED_REL_DIRS = {"artifacts", "examples/artifacts", "frontend/dist", "build/theme-shots"}
DATA_EXTS = {".csv", ".pdb", ".dlg", ".glg", ".gpf", ".dpf"}
VIEWABLE_EXTS = {".py", ".toml", ".txt", ".md", ".yml", ".yaml", ".cfg", ".ini", ".ipynb", ".json"}
VIEWABLE_BASENAMES = {"Dockerfile", ".dockerignore", ".gitignore"}


def excluded(rel: str, parts: tuple[str, ...]) -> bool:
    for part in parts[len(TOOLKIT.parts):-1]:
        if part in EXCLUDED_DIRS or part.endswith(".egg-info"):
            return True
    for rd in EXCLUDED_REL_DIRS:
        if rel == rd or rel.startswith(rd + "/"):
            return True
    return False


n_files = 0
n_lines = 0
for p in TOOLKIT.rglob("*"):
    if p.is_dir():
        continue
    rel = p.relative_to(TOOLKIT).as_posix()
    if excluded(rel, p.parts):
        continue
    n_files += 1
    if p.suffix.lower() in DATA_EXTS:
        continue
    if p.suffix.lower() in VIEWABLE_EXTS or p.name in VIEWABLE_BASENAMES:
        try:
            content = p.read_text(encoding="utf-8")
        except Exception:
            continue
        if content == "":
            continue
        n_lines += len(content.split("\n"))

print(f"files={n_files} lines={n_lines}")

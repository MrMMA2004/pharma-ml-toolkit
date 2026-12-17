#!/usr/bin/env python3
"""Compare the on-disk census walk against a git-tracked-only recount.
Rules copied from scratch/census_replica_r693.py exactly."""
from __future__ import annotations
import os
import subprocess
import sys

TOOLKIT = "/home/z/my-project/pharma-ml-toolkit"

EXCLUDED_DIRS = {
    ".pytest_cache", "__pycache__", "node_modules", "catboost_info",
    "artifacts", ".venv", "venv", "env", ".git", ".ruff_cache",
    ".mypy_cache", ".hypothesis",
}
EXCLUDED_REL_DIRS = {"artifacts", "examples/artifacts", "frontend/dist",
                     "build/theme-shots"}
ALLOWED_EXTENSIONS = {".py", ".toml", ".txt", ".md", ".yml", ".yaml",
                      ".cfg", ".ini", ".ipynb", ".json"}
ALLOWED_BASENAMES = {"Dockerfile", ".dockerignore", ".gitignore"}
DATA_EXT = {".csv", ".pdb", ".dlg", ".glg", ".gpf", ".dpf"}


def walk_disk():
    files = lines = 0
    per_file_lines = {}
    for root, dirs, names in os.walk(TOOLKIT):
        rel = os.path.relpath(root, TOOLKIT)
        rel_norm = "" if rel == "." else rel
        dirs[:] = [d for d in dirs if d not in EXCLUDED_DIRS]
        for d in list(dirs):
            rd = os.path.normpath(os.path.join(rel_norm, d)) if rel_norm else d
            if rd in EXCLUDED_REL_DIRS:
                dirs.remove(d)
        for n in names:
            p = os.path.join(root, n)
            if os.path.islink(p):
                continue
            files += 1
            ext = os.path.splitext(n)[1].lower()
            if (ext in ALLOWED_EXTENSIONS or n in ALLOWED_BASENAMES) and ext not in DATA_EXT:
                try:
                    with open(p, "rb") as fh:
                        content = fh.read().decode("utf-8", errors="replace")
                    ln = content.split("\n").length if False else (content.count("\n") + (1 if content else 0))
                except OSError:
                    ln = 0
                lines += ln
                per_file_lines[os.path.relpath(p, TOOLKIT)] = ln
    return files, lines, per_file_lines


def walk_tracked():
    out = subprocess.run(["git", "ls-files", "-z"], cwd=TOOLKIT,
                         capture_output=True, text=True, check=True).stdout
    names = [n for n in out.split("\0") if n]
    files = lines = 0
    per_file_lines = {}
    for rel in names:
        p = os.path.join(TOOLKIT, rel)
        parts = rel.split("/")
        if any(seg in EXCLUDED_DIRS for seg in parts[:-1]):
            continue
        rd = "/".join(parts[:-1])
        if rd in EXCLUDED_REL_DIRS:
            continue
        if os.path.islink(p) or not os.path.isfile(p):
            continue
        files += 1
        base = parts[-1]
        ext = os.path.splitext(base)[1].lower()
        if (ext in ALLOWED_EXTENSIONS or base in ALLOWED_BASENAMES) and ext not in DATA_EXT:
            try:
                with open(p, "rb") as fh:
                    content = fh.read().decode("utf-8", errors="replace")
                ln = content.count("\n") + (1 if content else 0)
            except OSError:
                ln = 0
            lines += ln
            per_file_lines[rel] = ln
    return files, lines, per_file_lines


def main():
    df, dl, dmap = walk_disk()
    tf, tl, tmap = walk_tracked()
    print(f"disk    files={df} lines={dl}")
    print(f"tracked files={tf} lines={tl}")
    only_disk = set(dmap) - set(tmap)
    print(f"counted-on-disk-but-not-tracked: {len(only_disk)}")
    extra = sum(dmap[f] for f in only_disk)
    print(f"their viewable lines: {extra}")
    for f in sorted(only_disk)[:20]:
        print(f"  +{dmap[f]:5d}  {f}")
    # tracked files whose content differs from... (not needed)
    changed = {f for f in set(dmap) & set(tmap) if dmap[f] != tmap[f]}
    print(f"line-count-differs tracked-vs-disk: {len(changed)}")
    for f in sorted(changed)[:20]:
        print(f"  disk {dmap[f]:5d} vs git {tmap[f]:5d}  {f}")


if __name__ == "__main__":
    main()

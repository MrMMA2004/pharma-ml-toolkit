#!/usr/bin/env python3
"""Strip unresolved merge-conflict markers from GitHub workflow files.

r782 sentry: main's ``ci.yml`` shipped through the r781 absorb wave
carrying a nested three-way marker block (``<<<<<<<`` / ``=======`` /
``>>>>>>>``) inside the ``studio-tauri-windows`` job, so every CI
trigger after that push died at YAML parse -- the whole gate went dark
silently. This healer is the standing repair lane:

* It only touches files that actually contain a ``<<<<<<<`` line
  (a file without one is passed through untouched, so legal ``=======``
  content inside ``run: |`` blocks can never be misstripped).
* In a conflicted file it drops every marker-shaped line and keeps
  every content line (the union of both sides).
* It re-parses the healed text as YAML and REFUSES to write when the
  result does not parse, so a bad heal can never replace a broken-but-
  recoverable file with an unrecoverable one.
* Exit status: 0 when nothing needed healing or every heal verified,
  1 when a heal was refused or an I/O error occurred.

Run from the repository root (the sentry workflow does exactly that):

    python3 scripts/heal_workflow_markers.py
"""
from __future__ import annotations

import sys
from pathlib import Path

import yaml

WORKFLOW_DIR = Path(".github/workflows")

MARKER_START = "<<<<<<<"
MARKER_MID = "======="
MARKER_END = ">>>>>>>"


def is_marker_line(line: str) -> bool:
    """True for conflict-marker-shaped lines only.

    A bare seven-character ``=======`` separator is treated as a marker
    only because this predicate is applied to files that already carry a
    ``<<<<<<<`` line (see :func:`heal_text`), which no intact workflow
    file legitimately contains.
    """
    stripped = line.strip()
    if stripped == MARKER_MID:
        return True
    if stripped.startswith(MARKER_START) and len(stripped) > 7:
        return True
    if stripped.startswith(MARKER_END) and len(stripped) > 7:
        return True
    return False


def heal_text(text: str) -> tuple[str, int]:
    """Return the healed text and how many marker lines were removed."""
    lines = text.splitlines(keepends=True)
    if MARKER_START not in text:
        return text, 0
    if not any(is_marker_line(line) for line in lines):
        return text, 0
    kept: list[str] = []
    removed = 0
    for line in lines:
        if is_marker_line(line):
            removed += 1
            continue
        kept.append(line)
    return "".join(kept), removed


def heal_workflows(directory: Path = WORKFLOW_DIR) -> int:
    """Heal every workflow file under ``directory``.

    Returns the number of files changed on disk (0 when nothing needed
    healing, -1 when a heal was refused because the stripped text
    would not parse).
    """
    changed = 0
    for path in sorted(directory.glob("*.yml")):
        original = path.read_text(encoding="utf-8")
        healed, removed = heal_text(original)
        if removed == 0:
            continue
        try:
            yaml.safe_load(healed)
        except yaml.YAMLError as exc:
            detail = str(exc).splitlines()[0] if str(exc) else "unknown"
            print(
                f"::error::{path.name} would not parse after healing "
                f"({detail}); refusing to write an unrecoverable file"
            )
            return -1
        path.write_text(healed, encoding="utf-8")
        print(f"healed {path.name}: removed {removed} conflict-marker lines")
        changed += 1
    return changed


def main(argv: list[str] | None = None) -> int:
    _ = argv  # no options today; the signature keeps the CLI stable
    if not WORKFLOW_DIR.is_dir():
        print("::error::.github/workflows not found; run from the repository root")
        return 1
    changed = heal_workflows()
    if changed < 0:
        return 1
    if changed == 0:
        print("no workflow file carries conflict markers")
    else:
        print(f"{changed} workflow file(s) healed")
    return 0


if __name__ == "__main__":
    sys.exit(main())

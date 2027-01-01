#!/usr/bin/env python3
"""r532-561 batch applier: apply the parallel agents' staging fragments.

Each staging dir scratch/staging_r5XX/ holds:
  en_branch.txt  — the exact text block for en.ts (JSDoc + the branch)
  fa_branch.txt  — the exact text block for fa.ts (JSDoc + the branch)
  guards.py      — the three guard functions (+ their lane path
                   constant) to append to tests/test_frontend_i18n.py

Insertion anchors (both unique, verified): en.ts's `} as const;`
line; fa.ts's final `};` line. The guards append at the file end.
Idempotent: a staging dir whose branch marker already sits in en.ts
is skipped (a re-run after a partial apply cannot duplicate).
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
EN = ROOT / "frontend/src/services/i18n/en.ts"
FA = ROOT / "frontend/src/services/i18n/fa.ts"
GUARDS = ROOT / "tests/test_frontend_i18n.py"


def branch_name(block: str) -> str | None:
    m = re.search(r"^  ([a-zA-Z0-9]+): \{", block, re.MULTILINE)
    return m.group(1) if m else None


def insert_en(block: str) -> None:
    src = EN.read_text()
    assert src.count("} as const;") == 1, "en.ts anchor lost"
    idx = src.index("} as const;")
    line_start = src.rfind("\n", 0, idx) + 1
    src = src[:line_start] + "\n" + block.rstrip() + "\n" + src[line_start:]
    EN.write_text(src)


def insert_fa(block: str) -> None:
    lines = FA.read_text().splitlines(keepends=True)
    last = None
    for i, ln in enumerate(lines):
        if ln.rstrip() == "};":
            last = i
    assert last is not None, "fa.ts anchor lost"
    lines.insert(last, "\n" + block.rstrip() + "\n")
    FA.write_text("".join(lines))


def append_guards(text: str) -> None:
    cur = GUARDS.read_text()
    if not cur.endswith("\n"):
        cur += "\n"
    GUARDS.write_text(cur + "\n" + text.rstrip() + "\n")


def main() -> int:
    dirs = sys.argv[1:]
    if not dirs:
        print("usage: apply_staging.py <staging_dir> [...]")
        return 2
    for d in dirs:
        sd = Path(d)
        en_block = (sd / "en_branch.txt").read_text()
        name = branch_name(en_block)
        assert name, f"{sd}: en_branch.txt carries no branch"
        already = f"  {name}: {{" in EN.read_text()
        if already:
            print(f"SKIP {sd.name}: {name} already in en.ts")
            continue
        insert_en(en_block)
        insert_fa((sd / "fa_branch.txt").read_text())
        append_guards((sd / "guards.py").read_text())
        print(f"APPLIED {sd.name}: branch {name}")
    print("staging applied")
    return 0


if __name__ == "__main__":
    sys.exit(main())

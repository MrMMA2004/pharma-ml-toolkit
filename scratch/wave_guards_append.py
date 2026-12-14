#!/usr/bin/env python3
"""wave guards append — splice the 27 staged guards.py blocks (r562-r588)
into pharma-ml-toolkit/tests/test_frontend_i18n.py: every test function
must be new (a duplicate name is FATAL); constant definitions that
already exist (the target's or an earlier block's) are de-duplicated
(the F811 class lesson from the r532-561 close)."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project")
TARGET = ROOT / "pharma-ml-toolkit/tests/test_frontend_i18n.py"
STAGE = ROOT / "scratch"

LANES = [f"wave1_r{n}" for n in range(562, 577)] + [f"wave2_r{n}" for n in range(577, 583)] + [f"wave3_r{n}" for n in range(583, 589)]

CONST_RE = re.compile(r"^([A-Z_][A-Z0-9_]*) = ")
DEF_RE = re.compile(r"^def (test_\w+)\(")


def statement_extent(lines: list[str], start: int) -> int:
    """Lines of the constant statement starting at lines[start] (handles
    parenthesized multi-line continuations)."""
    if lines[start].rstrip().endswith("(") or "(" in lines[start]:
        depth = 0
        j = start
        while j < len(lines):
            depth += lines[j].count("(") - lines[j].count(")")
            if depth <= 0 and j > start:
                return j - start + 1
            if depth == 0 and j == start and "(" not in lines[start]:
                return 1
            j += 1
        return j - start
    return 1


def main() -> int:
    target = TARGET.read_text()
    target_lines = target.splitlines()
    defined_consts: set[str] = set()
    defined_funcs: set[str] = set()
    for line in target_lines:
        m = CONST_RE.match(line)
        if m:
            defined_consts.add(m.group(1))
        m2 = DEF_RE.match(line)
        if m2:
            defined_funcs.add(m2.group(1))
    print(f"target: {len(target_lines)} lines, {len(defined_funcs)} test funcs, {len(defined_consts)} consts")

    out_parts: list[str] = []
    appended_funcs = 0
    skipped_consts = 0
    for lane in LANES:
        gp = STAGE / lane / "guards.py"
        if not gp.exists():
            print(f"  {lane}: no guards.py (verification-only round)")
            continue
        lines = gp.read_text().splitlines()
        i = 0
        kept: list[str] = []
        while i < len(lines):
            line = lines[i]
            cm = CONST_RE.match(line)
            if cm:
                name = cm.group(1)
                if name in defined_consts:
                    ext = statement_extent(lines, i)
                    i += ext
                    skipped_consts += 1
                    continue
                defined_consts.add(name)
                ext = statement_extent(lines, i)
                kept.extend(lines[i : i + ext])
                i += ext
                continue
            dm = DEF_RE.match(line)
            if dm:
                name = dm.group(1)
                if name in defined_funcs:
                    raise SystemExit(f"FATAL: duplicate test function {name} from {lane}")
                defined_funcs.add(name)
                appended_funcs += 1
            kept.append(line)
            i += 1
        out_parts.append(f"\n\n# {'-' * 71}\n# {lane} — the staged guards (appended by the recovery re-application)\n# {'-' * 71}\n\n" + "\n".join(kept).rstrip("\n"))
        print(f"  {lane}: appended")

    if not out_parts:
        raise SystemExit("nothing to append")
    new_text = target.rstrip("\n") + "\n" + "".join(out_parts) + "\n"
    TARGET.write_text(new_text)
    print(f"appended {appended_funcs} test functions, skipped {skipped_consts} duplicate constants")
    # ast parse check
    import ast
    ast.parse(new_text)
    print("ast parse OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

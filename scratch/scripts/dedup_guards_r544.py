#!/usr/bin/env python3
"""De-duplicate the shadowed first-wave guard triples (the r493
duplicate-addenda precedent, the F811 redefinition class): for every
duplicated test name, keep the LAST (live) definition and remove the
earlier dead ones. The live copy is what pytest actually collects."""
from __future__ import annotations

import re
from pathlib import Path

P = Path("/home/z/my-project/pharma-ml-toolkit/tests/test_frontend_i18n.py")
src = P.read_text(encoding="utf-8")
lines = src.splitlines(keepends=True)

def_re = re.compile(r"^def (test_[a-zA-Z0-9_]+)\(")
# map: name -> [line indices of defs]
defs: dict[str, list[int]] = {}
for i, line in enumerate(lines):
    m = def_re.match(line)
    if m:
        defs.setdefault(m.group(1), []).append(i)

dupes = {n: idx for n, idx in defs.items() if len(idx) > 1}
print(f"duplicated names: {len(dupes)}")
drop: set[int] = set()
for name, idxs in sorted(dupes.items()):
    for dead in idxs[:-1]:  # keep the last (live) def
        start = dead
        # find the next top-level def AFTER this one
        nxt = None
        for i in range(dead + 1, len(lines)):
            if def_re.match(lines[i]):
                nxt = i
                break
        end = nxt if nxt is not None else len(lines)
        # trim trailing blank lines from the removal range so the next
        # def keeps its own separation
        while end - 1 > start and lines[end - 1].strip() == "":
            end -= 1
        drop.update(range(start, end))
        print(f"  dropping {name} def@{start + 1}..{end} ({end - start} lines)")

kept = [l for i, l in enumerate(lines) if i not in drop]
# normalize: no more than two consecutive blank lines at the seams
out: list[str] = []
blank = 0
for l in kept:
    if l.strip() == "":
        blank += 1
        if blank > 2:
            continue
    else:
        blank = 0
    out.append(l)
P.write_text("".join(out), encoding="utf-8")
print(f"removed {len(drop)} lines; file now {len(out)} lines")

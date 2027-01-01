#!/usr/bin/env python3
"""R451 pin convergence (measurement-last): the addenda landed +22 counted
lines, so the terminal census = 703,371 + 22 = 703,393. Correct the PIN-claim
digits in all three carriers (the decode-narrative figures stay as stated):
CHANGELOG pin sentence, RELEASE_READINESS pin sentence + web-pin quad, and
the SHIPPED_SOURCE_LINES value + comment in toolkit-stats.ts. Digit-only
edits — the walk must stay at 703,393 after this script (verified by the
caller)."""
import fileinput
from pathlib import Path

ROOT = Path("/home/z/my-project")
FINAL = "703,393"
FINAL_RAW = "703393"
OLD = "703,371"
OLD_RAW = "703371"

# CHANGELOG: only the pin sentences (the decode narrative keeps 703,371).
cl_path = ROOT / "pharma-ml-toolkit/CHANGELOG.md"
cl = cl_path.read_text()
pairs_cl = [
    ("the pins re-trued MEASUREMENT-LAST at the terminal (2,299 files / 703,371 lines — the ",
     f"the pins re-trued MEASUREMENT-LAST at the terminal (2,299 files / {FINAL} lines — the terminal including this addendum's own 22 counted lines; the "),
    ("the web pins trued in lockstep (10,134 / 2,299 / 703,371 / ",
     f"the web pins trued in lockstep (10,134 / 2,299 / {FINAL} / "),
]
for old, new in pairs_cl:
    assert cl.count(old) == 1, f"CHANGELOG anchor not unique: {old[:50]!r} x{cl.count(old)}"
    cl = cl.replace(old, new)
cl_path.write_text(cl)
print("CHANGELOG: pin digits ->", FINAL)

# RELEASE_READINESS: the two pin claims in the r451 block.
rd_path = ROOT / "pharma-ml-toolkit/docs/RELEASE_READINESS.md"
rd = rd_path.read_text()
pairs_rd = [
    ("re-trued MEASUREMENT-LAST (**2,299 files / 703,371 lines**), the",
     f"re-trued MEASUREMENT-LAST (**2,299 files / {FINAL} lines** — the terminal "
     "including this addendum's own 22 counted lines), the"),
    ("web pins trued in lockstep (10,134 / 2,299 / 703,371 / 1,173).",
     f"web pins trued in lockstep (10,134 / 2,299 / {FINAL} / 1,173)."),
]
for old, new in pairs_rd:
    assert rd.count(old) == 1, f"READINESS anchor not unique: {old[:50]!r} x{rd.count(old)}"
    rd = rd.replace(old, new)
rd_path.write_text(rd)
print("READINESS: pin digits ->", FINAL)

# toolkit-stats.ts: the value + the r451 comment head digits.
st_path = ROOT / "src/lib/toolkit-stats.ts"
st = st_path.read_text()
old_head = ("export const SHIPPED_SOURCE_LINES = 703371;  /* r451 re-true "
            "(measurement-last at the terminal): 703,371 counted ")
new_head = (f"export const SHIPPED_SOURCE_LINES = {FINAL_RAW};  /* r451 re-true "
            f"(measurement-last at the terminal): {FINAL} counted ")
assert st.count(old_head) == 1, "STATS r451 head not unique"
st = st.replace(old_head, new_head)
old_tail = ('"derived from a pre-addenda diff snapshot (+14); the file count held "\n'
            '            "exact 2,299 */  ')
new_tail = ('"derived from a pre-addenda diff snapshot (+14); the walk re-measured "\n'
            '            "WITH this addendum\'s own 22 counted lines lands 703,393 — the pin "\n'
            '            "carries the terminal truth */  ')
assert st.count(old_tail) == 1, "STATS r451 tail not unique"
st = st.replace(old_tail, new_tail)
st_path.write_text(st)
print("STATS: value ->", FINAL_RAW)

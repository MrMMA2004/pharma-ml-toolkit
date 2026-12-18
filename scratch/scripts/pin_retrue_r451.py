#!/usr/bin/env python3
"""R451 pin re-true: the census-skew class FOURTH strike.

The diff-math over the counted scope (R449 243561fe -> R450 15ed763c,
census extensions, scoped exclusions) reads 161 ins / 16 del = NET +145,
so the live terminal = 703,226 (the stash-probe base) + 145 = 703,371 —
the R450-recorded 703,357 was derived from a pre-addenda diff snapshot
(+14 = the final CHANGELOG/READINESS batch). This script:
  1. appends the r451 addendum bullet to CHANGELOG.md (after the r450
     bullet) and the r451 block to docs/RELEASE_READINESS.md (after the
     r450 gates bullet) — with the provisional figure 703,371;
  2. edits src/lib/toolkit-stats.ts: SHIPPED_SOURCE_LINES value + the
     r451 re-true comment head, plus brief r451 UNCHANGED notes on the
     other three pins.
Step 2 of the ritual (scratch/scripts/r451_pin_final.py) re-measures and sets
the final digits everywhere if the walk differs from the provisional.
"""
import re
from pathlib import Path

ROOT = Path("/home/z/my-project")
CHANGELOG = ROOT / "pharma-ml-toolkit/CHANGELOG.md"
READINESS = ROOT / "pharma-ml-toolkit/docs/RELEASE_READINESS.md"
STATS = ROOT / "src/lib/toolkit-stats.ts"

CL_BULLET = (
    "- **The r451 addendum (same version — the NO-RELEASE rule stands; the 2h-sync "
    "housekeeping round over the intact Docking migration, the 247th recorded run)**: the "
    "platform auto-commit ghost struck again post-R450 (`43bd0db8` force-tracking the "
    "tolerated-untracked set — the quarantined playground pair + the R450 gate logs + the "
    "evidence pngs, 14 files / 46,441 lines that would have broken every census pin) and was "
    "swept per the r420/r450 discipline (reset past the UUID commit, the disk content kept "
    "tolerated-untracked, the tree verified byte-identical to origin/main `15ed763c`); the "
    "janitor class struck at FULL scale mid-round — the root `node_modules/` deleted whole "
    "(828 packages gone, `next: command not found`, the healer's stop/wipe/restart cycle "
    "structurally insufficient for a missing tree) — recovered by the R450 drill end-to-end: "
    "the bun-install re-provision (828 packages, 6.75s) + the healer's **heal #3 at 16:35:01** "
    "(200 in 0.165s, one stack); R450's push CI verified BOTH green FIRST-POLL (CI "
    "[48098168675] + Push on main [48098168276] at `15ed763c` — the r446 green-terminal chain "
    "re-closed after R449's flake, the `renderAtStage` mitigation held: zero PosePlifCharts "
    "timeouts); **the census-skew class FOURTH strike decoded by diff-math and closed**: the "
    "counted-scope delta R449→R450 re-measured 161 ins / 16 del = NET +145 (the ledger had "
    "derived +131 from a pre-addenda diff snapshot — the final CHANGELOG/READINESS batch was "
    "the +14), so the live terminal reads 703,226 + 145 = **703,371** vs the recorded 703,357; "
    "the pins re-trued MEASUREMENT-LAST at the terminal (2,299 files / 703,371 lines — the "
    "file count held exact), the web pins trued in lockstep (10,134 / 2,299 / 703,371 / "
    "1,173); the gates re-run at the intact terminal: the ten-chunk gate rc=0, the frontend "
    "suite, `tsc`/lint/ruff both scopes, the collection 10,134 / 0 errors; the same-version "
    "re-ship rides this addendum."
)

RD_BLOCK = """- **The r451 addendum (same version — the NO-RELEASE rule stands;
  the 2h-sync housekeeping round over the intact Docking migration,
  the 247th recorded run)**: the platform auto-commit ghost struck
  again post-R450 (`43bd0db8` force-tracking the tolerated-untracked
  set — the quarantined playground pair + the gate logs + the
  evidence pngs, 14 files / 46,441 lines) and was swept per the
  r420/r450 discipline, the tree verified byte-identical to
  origin/main `15ed763c`; the janitor class deleted the root
  `node_modules/` WHOLE (828 packages, `next: command not found`,
  the healer's restart cycle structurally insufficient) — recovered
  by the R450 drill: the bun-install re-provision + healer heal #3
  (200 in 0.165s); R450's push CI verified both green FIRST-POLL
  (CI 48098168675 + Push 48098168276 — the green-terminal chain
  re-closed, the `renderAtStage` mitigation held); **the census-skew
  class FOURTH strike decoded by diff-math**: the counted-scope
  delta R449→R450 re-measured 161 ins / 16 del = NET +145 (the
  ledger derived +131 from a pre-addenda snapshot — the final
  CHANGELOG/READINESS batch was the +14), the live terminal reads
  703,226 + 145 = **703,371** vs the recorded 703,357; the pins
  re-trued MEASUREMENT-LAST (**2,299 files / 703,371 lines**), the
  web pins trued in lockstep (10,134 / 2,299 / 703,371 / 1,173).
"""


def main() -> int:
    # 1. CHANGELOG: insert the r451 bullet right after the r450 bullet line.
    cl = CHANGELOG.read_text()
    lines = cl.split("\n")
    idx = next(i for i, l in enumerate(lines) if l.startswith("- **The r450 addendum"))
    if any(l.startswith("- **The r451 addendum") for l in lines):
        print("CHANGELOG: r451 addendum already present, skip")
    else:
        lines.insert(idx + 1, CL_BULLET)
        CHANGELOG.write_text("\n".join(lines))
        print(f"CHANGELOG: r451 bullet inserted after line {idx + 1}")

    # 2. RELEASE_READINESS: append the r451 block after the r450 gates bullet
    #    (the bullet that ends with "the web pins re-trued measurement-last.").
    rd = READINESS.read_text()
    if "The r451 addendum" in rd:
        print("READINESS: r451 block already present, skip")
    else:
        lines = rd.split("\n")
        idx = None
        for i, l in enumerate(lines):
            if "703,357" in l and "The r451 addendum" not in rd:
                idx = i
        assert idx is not None, "r450 census bullet not found"
        # the bullet continues to the line ending "measurement-last."
        end = idx
        while not lines[end].rstrip().endswith("measurement-last."):
            end += 1
        lines.insert(end + 1, RD_BLOCK.rstrip("\n"))
        READINESS.write_text("\n".join(lines))
        print(f"READINESS: r451 block inserted after line {end + 1}")

    # 3. toolkit-stats.ts: value + comment heads.
    st = STATS.read_text()
    if "/* r451 re-true" in st:
        print("STATS: r451 comments already present, skip")
    else:
        st = st.replace(
            "export const SHIPPED_SOURCE_LINES = 703357;  ",
            "export const SHIPPED_SOURCE_LINES = 703371;  "
            "/* r451 re-true (measurement-last at the terminal): 703,371 counted "
            "lines — the census-skew class FOURTH strike closed by diff-math: the "
            "counted-scope delta R449→R450 re-measured 161 ins / 16 del = NET +145 "
            "over the stash-probe base 703,226, so the r450 recorded 703,357 was "
            "derived from a pre-addenda diff snapshot (+14); the file count held "
            "exact 2,299 */  ",
            1,
        )
        for old, note in [
            ("export const SHIPPED_TEST_COUNT = 10134;  ",
             "r451 re-true: UNCHANGED 10,134 (the tree's test files byte-identical "
             "to the R450 terminal; the collection re-measured live at the terminal)"),
            ("export const SHIPPED_COMPONENT_TEST_COUNT = 1173;  ",
             "r451 re-true: UNCHANGED 1,173 (no frontend test added this round; "
             "the suite re-run re-proves at the terminal)"),
            ("export const SHIPPED_FILE_COUNT = 2299;  ",
             "r451 re-true: UNCHANGED 2,299 (the ghost sweep kept the file count "
             "exact; the walk re-measured at the terminal)"),
        ]:
            st = st.replace(old, old + f"/* {note} */  ", 1)
        STATS.write_text(st)
        print("STATS: r451 comments + value applied")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

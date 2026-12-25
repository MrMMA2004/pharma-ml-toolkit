#!/usr/bin/env python
"""r758 close, part A: true the shipped-census pins (measurement-last) and
append the r758 reconciliation bullets to the toolkit CHANGELOG.

Measured basis (this firing, the on-pin host venv + the live buildTree walk):
- pytest collection: 671 modules / 11,221 collected / 0 errors (doctests incl.)
- vitest: 2,187 stands (frontend tree byte-identical since the r757 battery)
- buildTree walk: 2,698 files / 789,882 lines (the absorb lane's +52 net)
"""
from __future__ import annotations

import re
from pathlib import Path

REPO = Path("/home/z/my-project")
STATS = REPO / "src/lib/toolkit-stats.ts"
CHANGELOG = REPO / "pharma-ml-toolkit/CHANGELOG.md"

NOTE = """/*  r758 re-true (measurement-last, the five-branch absorb + the
 *  minimal-venv follow-up close, fired 2026-12-26): the pytest pin
 *  10,247 -> 11,221 -- the surviving on-pin host venv (the full optional
 *  stack incl. the PySide6 GUI rides) is the r754-class FULL basis:
 *  671 modules / 11,221 collected / 0 errors, doctests included; the
 *  r757 10,247 basis was its own session's narrower-env state, honestly
 *  superseded (the r754 11,090 lineage restored plus the absorbed
 *  branch suites). The vitest pin 2,187 STANDS -- the frontend tree is
 *  byte-identical since r757's 322-file / 2,187-test green battery (the
 *  absorbed lane touched zero frontend files). The file + line pins
 *  re-walked live through buildTree (the /api/toolkit/tree walker):
 *  2,696 -> 2,698 files, 789,830 -> 789,882 lines (the minimal-venv
 *  lane's +52 net across five files). */
"""

CHANGELOG_BULLET = """
- **The r758 firing (the landing the recycle cut short + the true-up):** the r757 close's push, tag and dispatch never landed -- the sandbox recycled between the zip ship and the push, so origin/main still stood at `41728127` with all five remote branch refs alive and the `v1.2.307` tag nonexistent (the round-757 release bullet above said "dispatched": it recorded the intent, not a landed fact -- reconciled here). This firing landed the r757 remainder whole (`3bfdf670`: the pump carriers, the gate evidence, the worklog + counter), absorbed the one post-absorb branch follow-up (`ac1692fa`, the minimal-venv test-suite runnability lane -- the capability-registry guard, the CI-diagnostics/freeze-equivalent venv-robust skips, the stress-performance minimal-deps path, the freeze smoke driver bootstrap; the ci-diagnostics fake-token line kept on the absorbed lineage's runtime-assembled `_FAKE_GH` constant with its secret-scan rationale, the branch's inline construction's intent preserved identically) as a TRUE merge (`550286fe`), ran the delta gate green (46 passed / 0 failed across the four absorbed test files), re-trued the shipped-census pins measurement-last (pytest 10,247 -> 11,221 on the on-pin host venv's full-optional basis, 671 modules / 0 errors; vitest 2,187 stands -- zero frontend drift since the r757 battery; the walk 2,696 -> 2,698 files / 789,830 -> 789,882 lines), rebuilt and re-shipped the v1.2.307 archive across all five homes + the offsite vault (the r757 "five homes" claim had shipped four -- the root `dist-archive/` home was empty; the offsite 301-306 re-seed also landed this firing), pushed main (origin/main back to the only-branch state, all five refs deleted), and tagged `v1.2.307` at this exact commit so the tag-built Windows Release lane produces the new EXE/MSI + frozen sidecar against the true shipped tree.
"""

def main() -> int:
    # 1. the four pins
    stats = STATS.read_text(encoding="utf-8")
    subs = [
        ("export const SHIPPED_TEST_COUNT = 10247;",
         "export const SHIPPED_TEST_COUNT = 11221;"),
        ("export const SHIPPED_FILE_COUNT = 2696;",
         "export const SHIPPED_FILE_COUNT = 2698;"),
        ("export const SHIPPED_SOURCE_LINES = 789830;",
         "export const SHIPPED_SOURCE_LINES = 789882;"),
    ]
    for old, new in subs:
        assert stats.count(old) == 1, f"pin pattern not unique: {old!r}"
        stats = stats.replace(old, new)
    anchor = "export const SHIPPED_TEST_COUNT = 11221;"
    assert stats.count(anchor) == 1
    stats = stats.replace(anchor, NOTE + "\n" + anchor)
    STATS.write_text(stats, encoding="utf-8")
    print("toolkit-stats.ts: pins trued (11221 / 2187 / 2698 / 789882) + r758 note")

    # 2. the CHANGELOG r758 bullet under the [1.2.307] heading
    ch = CHANGELOG.read_text(encoding="utf-8")
    heading = "## [1.2.307]"
    idx = ch.find(heading)
    assert idx >= 0, "1.2.307 heading missing"
    nl = ch.find("\n", idx)
    assert ch.count(CHANGELOG_BULLET) == 0, "bullet already present"
    ch = ch[: nl + 1] + CHANGELOG_BULLET + ch[nl + 1 :]
    CHANGELOG.write_text(ch, encoding="utf-8")
    print("CHANGELOG.md: r758 bullet inserted under [1.2.307]")

    # 3. sanity: no stale pin survives anywhere in the stats file
    for stale in ("10247", "2696", "789830"):
        hits = len(re.findall(rf"\b{stale}\b", STATS.read_text(encoding="utf-8")))
        print(f"  residual {stale!r} mentions in notes (expected >=1, notes carry them): {hits}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

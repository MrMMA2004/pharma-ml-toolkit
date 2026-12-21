#!/usr/bin/env python3
"""r737 - true the four census pins in src/lib/toolkit-stats.ts (measurement-last).
Each re-true prepends its dated comment; the previous comments stay in place."""
from pathlib import Path

F = Path("/home/z/my-project/src/lib/toolkit-stats.ts")
t = F.read_text()

R737 = {
    "SHIPPED_TEST_COUNT": (
        "10974", "10978",
        "the collection census 10,978 / 0 errors live (+4 = the part31 "
        "stage-coverage matrix guard suite tests/test_stage_coverage_matrix.py, "
        "collected 4 — the tests/ leg measured 10,007 over 400 files and the "
        "src doctest leg 971 over 242 files, the workflow/ + root-init modules "
        "contributing 0, re-proven by the rc=5 zero-collection run); the vitest "
        "battery 305 files / 2,104 tests across two shards (1040 + 1064)",
    ),
    "SHIPPED_COMPONENT_TEST_COUNT": (
        "2097", "2104",
        "the vitest battery measured 2,104 (1040 shard 1 + 1064 shard 2) over "
        "305 files — +5 tests / +3 files vs the r736 pin = the three new "
        "stage DOM-order suites (pkpd inspect+visualize, md execute+curves, "
        "generative properties)",
    ),
    "SHIPPED_FILE_COUNT": (
        "2600", "2608",
        "the census walk live: 2,608 files (+9 = the three new stage DOM-order "
        "suites + the coverage-matrix builder + its guard test + the four "
        "docs/QA matrix deliverables; -1 = the retired v1.2.298 zip the "
        "three-window discipline swept from the toolkit dist-archive)",
    ),
    "SHIPPED_SOURCE_LINES": (
        "756684", "763228",
        "the census walk live: 763,228 lines (+6,544 = the new suites, the "
        "builder, the guard, and the four matrix deliverables)",
    ),
}

for name, (old, new, why) in R737.items():
    old_decl = f"export const {name} = {old};"
    if old_decl not in t:
        raise SystemExit(f"PIN MISS: {old_decl}")
    comment = f"/* r737 re-true (the part31 finish + the release window, measurement-last on the staged v1.2.303 tree): {why} */ "
    t = t.replace(old_decl, f"export const {name} = {new};  {comment}", 1)
    print(f"trued {name}: {old} -> {new}")

F.write_text(t)
print("toolkit-stats.ts written")

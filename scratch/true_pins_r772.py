#!/usr/bin/env python3
"""r772 - true the four census pins in src/lib/toolkit-stats.ts (measurement-last).
Each re-true prepends its dated comment; the previous comments stay in place.

Receipts (all live this round):
  - tests leg: 10,463 collected over 447 test files (scratch/census_collect_r772.py,
    the honest gate-leg partition, collection errors abort)
  - doctest leg: 976 collected over 246 files (pytest --collect-only -q
    --doctest-modules src/) -> SHIPPED_TEST_COUNT = 11,439
  - the full vitest battery: 348 files / 2,268 tests green in one run,
    exit 0 (scratch/r772_vitest.txt) -> SHIPPED_COMPONENT_TEST_COUNT = 2,268
  - the buildTree walk (scratch/probes/tree_stats_r765.ts):
    files=2782 dirs=230 lines=804487 -> FILE_COUNT = 2,782,
    SOURCE_LINES = 804,487
"""
from pathlib import Path

F = Path("/home/z/my-project/src/lib/toolkit-stats.ts")
t = F.read_text()

R772 = {
    "SHIPPED_TEST_COUNT": (
        "11415", "11439",
        "r772 re-true (the two-seat re-absorption union -- part35 Phase 6 wave 3 "
        "+ audit wave 4, measurement-last: the census 10,463 pytest tests over "
        "447 test files (the honest gate-leg partition, 0 collection errors) + "
        "976 doctests over 246 src files = 11,439 -- the +24 over the r771 "
        "11,415 = the seat additions (the loopback-bind-refusal and "
        "queued-cancellation/shutdown regression suites, the "
        "collect_submodules spec-ordering pins, the capability-detail "
        "validation rows))",
    ),
    "SHIPPED_COMPONENT_TEST_COUNT": (
        "2266", "2268",
        "r772 re-measured (the full vitest battery's own receipt: 348 files / "
        "2,268 tests green in one run, exit 0 -- the +2 over the r770-wave pin "
        "2,266 = the audit seat's frontend additions riding the wave-4 merge)",
    ),
    "SHIPPED_FILE_COUNT": (
        "2772", "2782",
        "r772 re-true (the direct buildTree walk on the two-seat union: "
        "files=2782 dirs=230 -- the +10 over the r771 2,772 = the seat files "
        "(the two regression suites, the two installed-GUI evidence scripts, "
        "the semantic-review protocol + its ledger, and the wave's audit/doc "
        "additions))",
    ),
    "SHIPPED_SOURCE_LINES": (
        "800259", "804487",
        "r772 re-true (the direct buildTree walk on the two-seat union, "
        "measurement-last: 804,487 lines / 2,782 files / 275.5 MB -- the "
        "+4,228 over the r771 800,259 = the absorbed seat bodies whole)",
    ),
}

for name, (old, new, comment) in R772.items():
    needle = f"export const {name} = {old};  /*"
    assert needle in t, f"pin {name} not in the expected r771 shape"
    t = t.replace(
        needle,
        f"export const {name} = {new};  /* {comment} */ /*",
        1,
    )
    print(f"{name}: {old} -> {new}")

F.write_text(t, encoding="utf-8")
print("toolkit-stats.ts trued for r772")

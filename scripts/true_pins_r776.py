#!/usr/bin/env python3
"""r776 - true the four census pins in src/lib/toolkit-stats.ts (measurement-last).
Each re-true prepends its dated comment; the previous comments stay in place.

Receipts (all live this round):
  - tests leg: 10,691 collected over 470 test files (pytest tests --collect-only,
    0 collection errors) + 978 doctests over 248 src files
    -> SHIPPED_TEST_COUNT = 11,669
  - the full vitest battery: 358 files / 2,334 tests green in one run,
    exit 0 (scratch/logs/r776_vitest_full.txt) -> SHIPPED_COMPONENT_TEST_COUNT = 2,334
  - the buildTree walk (scratch/probes/tree_stats_r765.ts):
    files=2842 dirs=235 lines=825769 -> FILE_COUNT = 2,842,
    SOURCE_LINES = 825,769
"""
from pathlib import Path

F = Path("/home/z/my-project/src/lib/toolkit-stats.ts")
t = F.read_text()

R776 = {
    "SHIPPED_TEST_COUNT": (
        "11627", "11669",
        "r776 re-true (the six-item round + the dl-sync absorption union, "
        "measurement-last: the collection census 10,691 pytest tests over 470 "
        "test files + 978 doctests over 248 src files = 11,669, 0 collection "
        "errors -- the +42 over the r775 11,627 = the six-item suites (the "
        "card-PDF api tests, the replay/analyze panel tests, the pipeline "
        "signing-lane guards, the audit census pin moves) plus the merged "
        "tree's re-measure)",
    ),
    "SHIPPED_COMPONENT_TEST_COUNT": (
        "2298", "2334",
        "r776 re-measured (the full vitest battery's own receipt: 358 files / "
        "2,334 tests green in one run, exit 0 -- the +36 over the r775 2,298 = "
        "the six-item component tests (the analyze lane, the replay action, "
        "the PDF format selector) plus the dl-sync body's frontend suites)",
    ),
    "SHIPPED_FILE_COUNT": (
        "2824", "2842",
        "r776 re-true (the live buildTree walk on the six-item + dl-sync union "
        "tree: files=2842 dirs=235 -- the +18 over the r775 2,824 = the six "
        "items' new modules (card_pdf.py, the api/types regen, the probes) "
        "plus the dl-sync body's files)",
    ),
    "SHIPPED_SOURCE_LINES": (
        "818975", "825769",
        "r776 re-true (the live buildTree walk: 825,769 lines -- the +6,794 "
        "over the r775 818,975 = the six-item bodies (card_pdf.py, the "
        "MultitaskPanel analyze lane, the replay action, the signing lane "
        "workflows) plus the dl-sync Integrated-Gradients/fold-isolated-CV "
        "body)",
    ),
}

for name, (old, new, comment) in R776.items():
    needle = f"{name} = {old};"
    assert needle in t, f"{needle} not found"
    t = t.replace(needle, f"{name} = {new};  /* {comment} */", 1)

F.write_text(t)
print("four pins trued")

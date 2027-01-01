#!/usr/bin/env python3
"""r531 truing pass 2: the three deeper stale pins the first makeup run
surfaced (pytest stops at the first failure per test -- these live past
the pins already trued in pass 1). Exact-once replacements, abort before
write on any mismatch."""
from __future__ import annotations

from pathlib import Path

T = Path("/home/z/my-project/pharma-ml-toolkit/tests")

EDITS: list[tuple[str, str, str]] = [
    (
        "test_frontend_ml_ad_lanes.py",
        '''    assert "Run the distance-only AD" in src, (
        "the kNN sub-lane lost its run button"
    )''',
        '''    assert "adStrings.knnButton" in src, (
        "the kNN sub-lane lost its run button lookup"
    )''',
    ),
    (
        "test_frontend_ml_drift.py",
        '''    # the honest empty answer, never a fabricated verdict
    assert "never a verdict" in src''',
        '''    # the honest empty answer, never a fabricated verdict
    assert "adStrings.driftEmptyNote" in src
    # (r501-530 lanes, the r498 truing class: the empty note's literal
    # moved to the ``mlApplicabilityDomain`` branch -- the lookup pin,
    # intent unchanged)''',
    ),
    (
        "test_frontend_model_evaluation.py",
        '''        # the empirical line renders "never the guarantee" on both lanes
        "empirical coverage (never the guarantee)",''',
        '''        # the empirical line renders "never the guarantee" on both lanes
        # (r501-530 lanes, the r498 truing class: the empirical templates
        # moved to the ``mlExplainability`` branch -- the lookup pins)
        "xaiStrings.empiricalCoverageTemplate",
        "xaiStrings.clsEmpiricalTemplate",''',
    ),
]


def main() -> int:
    for fname, old, new in EDITS:
        path = T / fname
        src = path.read_text(encoding="utf-8")
        n = src.count(old)
        if n != 1:
            print(f"ABORT: {fname} carries {n} occurrences of:\n{old[:120]}")
            return 1
    for fname, old, new in EDITS:
        path = T / fname
        src = path.read_text(encoding="utf-8")
        path.write_text(src.replace(old, new, 1), encoding="utf-8")
        print(f"trued: {fname}")
    print(f"OK: {len(EDITS)} deeper pins trued")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""r531 truing pass 4: the boxBridgeButton pin (the last layer of
test_page_carries_both_sub_lane_cards). Exact-once, abort on mismatch."""
from __future__ import annotations

from pathlib import Path

PATH = Path(
    "/home/z/my-project/pharma-ml-toolkit/tests/test_frontend_ml_ad_lanes.py"
)

OLD = '''    assert "Assemble rows from dataset" in src, (
        "the box bridge lost its assemble button"
    )'''
NEW = '''    assert "adStrings.boxBridgeButton" in src, (
        "the box bridge lost its assemble button lookup"
    )
    # (r501-530 lanes, the r498 truing class: the bridge button's literal
    # moved to the ``mlApplicabilityDomain`` branch -- the lookup pin,
    # intent unchanged)'''


def main() -> int:
    src = PATH.read_text(encoding="utf-8")
    n = src.count(OLD)
    if n != 1:
        print(f"ABORT: {n} occurrences")
        return 1
    PATH.write_text(src.replace(OLD, NEW, 1), encoding="utf-8")
    print("trued: boxBridgeButton pin")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""r531 truing pass 3: the last ad_lanes stale pin surfaced by the
second makeup run (boxButton). Exact-once, abort on mismatch."""
from __future__ import annotations

from pathlib import Path

T = Path("/home/z/my-project/pharma-ml-toolkit/tests")
PATH = T / "test_frontend_ml_ad_lanes.py"

OLD = '''    assert "Check the domain box" in src, (
        "the box sub-lane lost its check button"
    )'''
NEW = '''    assert "adStrings.boxButton" in src, (
        "the box sub-lane lost its check button lookup"
    )'''


def main() -> int:
    src = PATH.read_text(encoding="utf-8")
    n = src.count(OLD)
    if n != 1:
        print(f"ABORT: {n} occurrences")
        return 1
    PATH.write_text(src.replace(OLD, NEW, 1), encoding="utf-8")
    print("trued: test_frontend_ml_ad_lanes.py (boxButton)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

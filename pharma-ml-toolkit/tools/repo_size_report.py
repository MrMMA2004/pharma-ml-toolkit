#!/usr/bin/env python3
"""Report what makes this repository big, so the clone cost stays visible.

The release archives under ``download/`` are tracked in Git, so every
clone pays for them and so does every history rebuild.  This tool prints
the packed size, the tracked bytes of the largest files, and the
``download/`` total.  It changes nothing; it only reports.

Usage, from the repository root or the toolkit directory::

    python pharma-ml-toolkit/tools/repo_size_report.py
    python pharma-ml-toolkit/tools/repo_size_report.py --top 20 --fail-over-mib 300
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def git(*args: str) -> str:
    result = subprocess.run(
        ["git", *args], cwd=ROOT, capture_output=True, text=True, check=False
    )
    return result.stdout if result.returncode == 0 else ""


def tracked_sizes() -> list[tuple[int, str]]:
    """Tracked file sizes from the index, largest first."""
    rows: list[tuple[int, str]] = []
    for line in git("ls-files", "-z").split("\0"):
        if not line:
            continue
        path = ROOT / line
        try:
            rows.append((path.stat().st_size, line))
        except OSError:
            continue
    rows.sort(reverse=True)
    return rows


def pack_size_mib() -> float:
    for line in git("count-objects", "-vH").splitlines():
        if line.startswith("size-pack:"):
            value, unit = line.split(":", 1)[1].strip().split()
            mib = float(value) * {"KiB": 1 / 1024, "MiB": 1, "GiB": 1024}.get(unit, 1)
            return mib
    return 0.0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--top", type=int, default=10, help="how many files to list")
    parser.add_argument(
        "--fail-over-mib",
        type=float,
        default=None,
        help="exit 1 when the tracked bytes of the top files exceed this many MiB",
    )
    args = parser.parse_args(argv)

    rows = tracked_sizes()
    total = sum(size for size, _ in rows)
    print(f"packed history: {pack_size_mib():.0f} MiB")
    print(f"tracked files:  {len(rows)} ({total / 1024 / 1024:.1f} MiB at HEAD)")

    archives = [(size, name) for size, name in rows if name.startswith("download/")]
    if archives:
        print(f"download/:      {len(archives)} files, "
              f"{sum(s for s, _ in archives) / 1024 / 1024:.1f} MiB")
        print("  these are tracked release archives; GitHub Releases does not need them in Git")

    print(f"\nlargest {min(args.top, len(rows))} tracked files:")
    for size, name in rows[: args.top]:
        print(f"  {size / 1024 / 1024:8.2f} MiB  {name}")

    if args.fail_over_mib is not None:
        head_mib = total / 1024 / 1024
        if head_mib > args.fail_over_mib:
            print(f"\ntracked bytes at HEAD ({head_mib:.0f} MiB) exceed the "
                  f"{args.fail_over_mib:.0f} MiB budget")
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Compare two Studio captures and report how much of the page changed.

A fresh capture is only useful as evidence when you can see what moved. This script compares an older capture with a newer one, writes a diff image that
marks the changed pixels in red on black, and fails when the changed share is
above a limit you set::

    python scripts/compare_studio_captures.py \\
        old/r460-introduction-desktop.png new/r461-introduction-desktop.png \\
        --max-change 0.25 --diff-out /tmp/introduction-diff.png

The changed share is the number of changed pixels divided by the number of
pixels. A pixel counts as changed when one colour channel differs by more than
`--pixel-tolerance` levels, which keeps small anti-aliasing noise out of the
count.

Needs Pillow. The script says so when Pillow is missing; it does not guess.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path


def difference_channels(difference, chops):
    """Return one band holding the largest channel difference per pixel."""
    bands = difference.split()
    largest = bands[0]
    for band in bands[1:]:
        largest = chops.lighter(largest, band)
    return largest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("before", help="the older capture")
    parser.add_argument("after", help="the newer capture")
    parser.add_argument("--max-change", type=float, default=0.25)
    parser.add_argument(
        "--pixel-tolerance",
        type=int,
        default=8,
        help="colour levels that must differ before a pixel counts as changed (0-255)",
    )
    parser.add_argument("--diff-out", help="write a diff image here (changed pixels in red)")
    args = parser.parse_args(argv)
    if not 0 <= args.pixel_tolerance <= 255:
        parser.error("--pixel-tolerance must be between 0 and 255")

    try:
        from PIL import Image, ImageChops
    except ImportError:
        print(
            "compare failed: Pillow is not installed; run "
            "`python -m pip install -c requirements.txt Pillow==11.3.0`",
            file=sys.stderr,
        )
        return 2

    before_path, after_path = Path(args.before), Path(args.after)
    for path in (before_path, after_path):
        if not path.is_file():
            print(f"compare failed: capture does not exist: {path}", file=sys.stderr)
            return 1

    with Image.open(before_path) as before_image, Image.open(after_path) as after_image:
        before = before_image.convert("RGB")
        after = after_image.convert("RGB")
        if before.size != after.size:
            print(
                "compare failed: the captures have different sizes "
                f"({before.size} vs {after.size}); a layout change, not a pixel change",
                file=sys.stderr,
            )
            return 1
        # One value per pixel: the largest channel difference.
        largest = difference_channels(ImageChops.difference(before, after), ImageChops)
        # A histogram counts the changed pixels in one pass, and stays correct
        # when Pillow changes its pixel accessor.
        changed = sum(largest.histogram()[args.pixel_tolerance + 1 :])
        total = before.size[0] * before.size[1]
        share = changed / total

        if args.diff_out:
            # Red where the page changed, black where it did not.
            marker = largest.point(lambda value: 255 if value > args.pixel_tolerance else 0)
            black = Image.new("L", before.size, 0)
            Image.merge("RGB", (marker, black, black)).save(Path(args.diff_out))
            print(f"wrote the diff image to {args.diff_out}")

    print(
        f"{before_path.name} -> {after_path.name}: {changed} of {total} pixels changed "
        f"({share:.2%}; limit {args.max_change:.2%}, tolerance {args.pixel_tolerance})"
    )
    if share > args.max_change:
        print(
            "compare failed: the changed share is above the limit; "
            "look at the diff image before you replace the page capture",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Move a Studio capture pair onto the landing page, as one round.

The CI capture lane writes two PNGs into an artifact. This script turns that
artifact into the page's evidence: it copies both files under the round name,
then updates the two places that must move with them — `CAPTURE_ROUND` in
`scripts/check_github_page.py` and the two image paths plus the label in
`README.md`. Run the page check afterwards.

    python scripts/promote_studio_captures.py --round 461 --from /tmp/captures

Rules, because a capture is evidence:

- Both files must be in the source directory, and no more than one file per
  page. A missing capture stops the run.
- A target file that already exists stops the run unless you pass `--force`.
- A round lower than the current one stops the run. The page shows the newest
  capture, so going back would make the page describe an older build.
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
from pathlib import Path

PAGES = ("introduction", "machine-learning")
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def find_capture(source: Path, page: str) -> Path:
    """Return the one file in `source` that captures `page`."""
    matches = sorted(path for path in source.glob(f"*-{page}-desktop.png") if path.is_file())
    if not matches:
        raise ValueError(f"no *-{page}-desktop.png in {source}")
    if len(matches) > 1:
        names = ", ".join(path.name for path in matches)
        raise ValueError(f"more than one capture for {page} in {source}: {names}")
    return matches[0]


def check_png(path: Path) -> None:
    """Refuse a file that is not a PNG, so a broken artifact stops the run."""
    head = path.read_bytes()[:8]
    if head != PNG_SIGNATURE:
        raise ValueError(f"not a PNG: {path}")


def current_round(checker: Path) -> int:
    match = re.search(r"^CAPTURE_ROUND\s*=\s*(\d+)$", checker.read_text(encoding="utf-8"), re.MULTILINE)
    if not match:
        raise ValueError(f"CAPTURE_ROUND not found in {checker}")
    return int(match.group(1))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--round", type=int, required=True, help="the capture round number")
    parser.add_argument("--from", dest="source", required=True, help="directory with the two captures")
    parser.add_argument("--root", default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument("--force", action="store_true", help="replace a file that already exists")
    args = parser.parse_args(argv)

    root = Path(args.root)
    source = Path(args.source)
    checker = root / "scripts/check_github_page.py"
    readme = root / "README.md"
    shot_dir = root / "pharma-ml-toolkit/docs/gui/screenshots"

    try:
        previous = current_round(checker)
        if args.round < previous:
            raise ValueError(
                f"round {args.round} is older than the page's round {previous}; "
                "the page shows the newest capture"
            )
        if args.round == previous and not args.force:
            raise ValueError(
                f"round {args.round} is already on the page; pass --force to replace it"
            )
        if not source.is_dir():
            raise ValueError(f"capture directory does not exist: {source}")

        sources = {page: find_capture(source, page) for page in PAGES}
        for path in sources.values():
            check_png(path)
        targets = {
            page: shot_dir / f"r{args.round}-{page}-desktop.png" for page in PAGES
        }
        for page, target in targets.items():
            source_path = sources[page]
            if target.exists() and not args.force:
                raise ValueError(f"{target} already exists; pass --force to replace it")
            if target.resolve() == source_path.resolve():
                raise ValueError(f"{source_path} is already the round {args.round} capture")

        text = readme.read_text(encoding="utf-8")
        missing = [page for page in PAGES if f"r{previous}-{page}-desktop.png" not in text]
        if missing:
            raise ValueError(
                "README does not point at the current captures: "
                + ", ".join(f"r{previous}-{page}-desktop.png" for page in missing)
            )

        shot_dir.mkdir(parents=True, exist_ok=True)
        for page in PAGES:
            shutil.copyfile(sources[page], targets[page])
            print(f"wrote {targets[page].relative_to(root)} from {sources[page].name}")

        checker.write_text(
            re.sub(
                r"^CAPTURE_ROUND\s*=\s*\d+$",
                f"CAPTURE_ROUND = {args.round}",
                checker.read_text(encoding="utf-8"),
                count=1,
                flags=re.MULTILINE,
            ),
            encoding="utf-8",
        )
        text = text.replace(f"r{previous}-", f"r{args.round}-")
        text = re.sub(
            rf"round {previous} browser capture",
            f"round {args.round} browser capture",
            text,
        )
        readme.write_text(text, encoding="utf-8")
        print(f"updated CAPTURE_ROUND and the page label to round {args.round}")
    except (OSError, ValueError) as exc:
        print(f"promote failed: {exc}", file=sys.stderr)
        return 1

    print("now run: python scripts/check_github_page.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())

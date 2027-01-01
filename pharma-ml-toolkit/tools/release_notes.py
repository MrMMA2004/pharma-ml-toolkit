#!/usr/bin/env python3
"""Render the GitHub release body from the CHANGELOG's version section.

r782 — brainstorm item 7. The release lane currently publishes with
GitHub's ``generate_release_notes: true`` (the PR list). This tool
adds the curated half: the CHANGELOG's own version section — the
record the project actually maintains — rendered as the release body
preamble, with the asset digest table appended from the same
SHA256SUMS list the lane uploads.

The extraction is deliberately strict:
  - the section heading must match ``## [<version>] — <date> — ...``;
  - the section runs until the next ``## [`` heading at column 0;
  - a missing version section is an error, never an empty body.

Usage (the release lane runs this after the CHANGELOG is trued):

    python tools/release_notes.py --version 1.2.314 \\
        --changelog CHANGELOG.md --sums SHA256SUMS.txt --out body.md

With ``--stdout`` the body prints instead of writing the file.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

from update_manifest import parse_sums

HEADING_RE = re.compile(r"^## \[(?P<version>[^\]]+)\](?: — (?P<date>[^—]+))?(?P<rest>.*)$")


def extract_section(changelog_text: str, version: str) -> tuple[str, str]:
    """Return (date, body) for the version's CHANGELOG section."""
    lines = changelog_text.splitlines()
    start = -1
    for index, line in enumerate(lines):
        match = HEADING_RE.match(line)
        if match and match.group("version").strip() == version:
            start = index
            break
    if start < 0:
        raise ValueError(f"CHANGELOG has no section for [{version}]")
    end = len(lines)
    for index in range(start + 1, len(lines)):
        if lines[index].startswith("## ["):
            end = index
            break
    date = ""
    match = HEADING_RE.match(lines[start])
    if match:
        date = (match.group("date") or "").strip().rstrip("—").strip()
    body = "\n".join(lines[start + 1 : end]).strip("\n")
    return date, body


def digest_table(entries: list[dict[str, object]]) -> str:
    """Render the asset digest table for the release body."""
    rows = ["| Artifact | SHA-256 |", "| --- | --- |"]
    for entry in entries:
        name = str(entry["name"])
        digest = str(entry["sha256"])
        short = f"{digest[:16]}…{digest[-8:]}" if len(digest) > 32 else digest
        rows.append(f"| `{name}` | `{short}` |")
    return "\n".join(rows)


def render_body(
    version: str,
    changelog_text: str,
    entries: list[dict[str, object]] | None = None,
    tag_prefix: str = "v",
    repo: str = "MrMMA2004/pharma-ml-toolkit",
) -> str:
    date, body = extract_section(changelog_text, version)
    tag = f"{tag_prefix}{version}"
    header = f"# PharmaML toolkit {tag}"
    if date:
        header += f" — {date}"
    header += "\n"
    compare = f"\n**Full changelog**: https://github.com/{repo}/compare/...{tag}"
    parts = [header, "", body.strip(), compare]
    if entries:
        parts += ["", "## Artifact digests", "", digest_table(entries)]
    parts.append(
        "\nThe installers are unsigned by default; verify the digests above "
        "against `SHA256SUMS.txt` on the release page."
    )
    return "\n".join(parts).rstrip() + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--version", required=True)
    parser.add_argument("--changelog", type=Path, default=Path("CHANGELOG.md"))
    parser.add_argument("--sums", type=Path, default=None,
                        help="optional SHA256SUMS.txt to append the digest table")
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument("--stdout", action="store_true")
    args = parser.parse_args(argv)

    try:
        changelog_text = args.changelog.read_text(encoding="utf-8")
        entries = parse_sums(args.sums) if args.sums else None
        body = render_body(args.version, changelog_text, entries)
    except (ValueError, OSError) as exc:
        print(f"::error::{exc}", file=sys.stderr)
        return 1

    if args.stdout or args.out is None:
        print(body, end="")
    else:
        args.out.write_text(body, encoding="utf-8")
        print(f"wrote {args.out} ({len(body)} chars)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

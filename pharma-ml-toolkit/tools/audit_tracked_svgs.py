#!/usr/bin/env python3
"""part25 Phase 11 item 64 — the tracked-SVG design-token audit.

The master prompt's ask: find the real SVGs tracked in the GitHub
tree, map palette / gradients / shadows / icons / states to the design
tokens, and where no reference exists RECORD THE ABSENCE — never
guess. This tool is that audit, executable:

* it parses the token values LIVE from
  frontend/src/styles/globals.css (the :root and .dark blocks — the
  part23 Stage D set sampled from the authoritative Design System.svg
  canvas), so the guard stays true when tokens change;
* it extracts every hex color from each tracked SVG;
* the DESIGNED surfaces (the brand mark, the favicon, the GitHub
  hero) must carry ONLY token values — any other hex fails the audit;
* the PROGRAM-OUTPUT surface (the RDKit-generated evidence legend) is
  exempt by policy: its colors are the chemistry depiction's own
  palette, and re-mapping an evidence artifact would falsify it;
* gradients are extracted and their stops checked; shadows (filters)
  and icon/state structures are inventoried in the report.

The absence this audit RECORDS (item 64's honesty clause): the
authoritative design reference itself — upload/Design System.svg — is
NOT tracked in the GitHub tree (it lives in the upload/ drop zone
outside the repo). No tracked design-system reference exists; the
tokens' provenance is documented in
docs/QA/PART23_STAGE_D_BASELINE_AND_ACCEPTANCE.md §D.1.1 instead.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
GLOBALS = TOOLKIT / "frontend" / "src" / "styles" / "globals.css"
DOC = TOOLKIT / "docs" / "QA" / "TRACKED_SVG_TOKEN_AUDIT.md"

#: The tracked SVGs and their audit class. A "designed" surface must
#: be token-pure; a "program-output" surface is exempt (its palette is
#: the generating tool's own, and evidence must never be re-colored).
TRACKED_SVGS: dict[str, str] = {
    "frontend/public/brand-mark.svg": "designed",
    "frontend/public/favicon.svg": "designed",
    "docs/assets/github-hero.svg": "designed",
    "download/pg152-morgan-bit-legend.svg": "program-output",
}

HEX = re.compile(r"#[0-9a-fA-F]{6}\b")
HEX_LEN3 = re.compile(r"#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])")


def parse_tokens() -> dict[str, list[str]]:
    """The live token map: lowercase hex -> the qualified token names."""
    text = GLOBALS.read_text(encoding="utf-8")
    tokens: dict[str, list[str]] = {}
    for block in re.findall(r"(:root|\.dark)\s*\{(.*?)\}", text, re.DOTALL):
        scope = block[0]
        for name, value in re.findall(r"([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})", block[1]):
            tokens.setdefault(value.lower(), []).append(f"{scope} {name}")
    if not tokens:
        raise SystemExit("BUILD FAILED: no tokens parsed from globals.css")
    return tokens


def svg_colors(path: Path) -> list[str]:
    text = path.read_text(encoding="utf-8", errors="replace")
    found = [c.lower() for c in HEX.findall(text)]
    found += [c.lower() for c in HEX_LEN3.findall(text)]
    return sorted(set(found))


def svg_facts(path: Path) -> dict[str, int]:
    text = path.read_text(encoding="utf-8", errors="replace")
    return {
        "gradients": len(re.findall(r"<linearGradient\b", text))
        + len(re.findall(r"<radialGradient\b", text)),
        "shadows": len(re.findall(r"<filter\b|drop-shadow", text)),
        "paths": len(re.findall(r"<path\b", text)),
        "circles": len(re.findall(r"<circle\b", text)),
        "texts": len(re.findall(r"<text\b", text)),
    }


def main() -> int:
    tokens = parse_tokens()
    failures: list[str] = []
    report: list[str] = ["# The tracked-SVG token audit (part25 Phase 11 item 64)", ""]

    report.append("## The recorded absence")
    report.append("")
    report.append(
        "The authoritative design reference (upload/Design System.svg, the\n"
        '"Mineral" canvas part23 Stage D sampled every token from) is NOT\n'
        "tracked in the GitHub tree — no tracked design-system reference\n"
        "exists. The tokens' provenance stays documented in\n"
        "docs/QA/PART23_STAGE_D_BASELINE_AND_ACCEPTANCE.md §D.1.1. Nothing\n"
        "here guesses at a reference; the audit maps what IS tracked."
    )
    report.append("")

    for rel, kind in TRACKED_SVGS.items():
        path = TOOLKIT / rel
        if not path.is_file():
            failures.append(f"{rel}: missing from the tree")
            continue
        colors = svg_colors(path)
        facts = svg_facts(path)
        report.append(f"## {rel} ({kind})")
        report.append("")
        report.append(
            f"structure: {facts['gradients']} gradients, {facts['shadows']} "
            f"shadow filters, {facts['paths']} paths, {facts['circles']} "
            f"circles, {facts['texts']} text elements"
        )
        for color in colors:
            if kind == "designed":
                if color in tokens:
                    report.append(f"- `{color}` -> " + " / ".join(tokens[color]) + " (token)")
                else:
                    failures.append(f"{rel}: non-token color {color} on a designed surface")
                    report.append(f"- `{color}` -> **NO TOKEN MAPPING (AUDIT FAILURE)**")
            else:
                report.append(
                    f"- `{color}` -> exempt (program output: the generating "
                    "tool's own palette; evidence is never re-colored)"
                )
        report.append("")

    DOC.write_text("\n".join(report) + "\n", encoding="utf-8")
    if failures:
        for failure in failures:
            print(f"SVG-TOKEN-AUDIT: {failure}")
        print("BUILD FAILED: a designed SVG carries a non-token color")
        return 1
    designed = sum(1 for k in TRACKED_SVGS.values() if k == "designed")
    print(
        f"tracked-SVG token audit OK: {len(TRACKED_SVGS)} files "
        f"({designed} designed token-pure, {len(TRACKED_SVGS) - designed} exempt "
        f"program outputs); the report regenerated at docs/QA/TRACKED_SVG_TOKEN_AUDIT.md"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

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

The r439 extension (part27 REQ-15): when the exact asset IS present
in the upload/ drop zone, the audit verifies it against the tracked
extraction — the pinned byte size, the pinned sha256, every
`canvasTokens.ts` primitive paint-count claim, and the 48-hex
histogram set parity — and records the verified provenance in the
report. A present-but-different asset FAILS the audit: a substitute
must never pass silently (the recurring loss of the drop-zone file is
exactly why the identity is pinned, not assumed).
"""
from __future__ import annotations

import hashlib
import re
import sys
from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
GLOBALS = TOOLKIT / "frontend" / "src" / "styles" / "globals.css"
DOC = TOOLKIT / "docs" / "QA" / "TRACKED_SVG_TOKEN_AUDIT.md"

#: The authoritative canvas asset and the tracked extraction registry.
#: The drop zone lives OUTSIDE the repo, so CI machines see the absence
#: branch below; machines that DO have the asset get the full identity
#: verification (r439 / REQ-15).
CANVAS_SVG = TOOLKIT.parent / "upload" / "Design System.svg"
CANVAS_TOKENS_TS = (
    TOOLKIT / "frontend" / "src" / "services" / "design" / "canvasTokens.ts"
)
#: The r439 provenance pin: the exact asset re-supplied by the owner on
#: 2026-12-07, byte-identical to the part23 §D.1 record (19,899,234 B).
CANVAS_EXPECTED_BYTES = 19_899_234
CANVAS_EXPECTED_SHA256 = (
    "417bd670d3f86ada600a43e7cda97891e31e468da3307372607b714daeeddb4c"
)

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


def verify_canvas_asset() -> tuple[list[str], list[str], str]:
    """The r439 / REQ-15 exact-asset verification.

    Returns ``(section_lines, failures, status)`` with status one of
    ``absent`` / ``verified`` / ``mismatch``. Every hex the tracked
    extraction claims is re-counted as a fill/stroke on the actual
    asset; the painted-hex set must equal the extraction's histogram
    exactly. A present asset that fails ANY check is a mismatch — the
    audit never blesses a substitute.
    """
    if not CANVAS_SVG.is_file():
        return [], [], "absent"
    raw = CANVAS_SVG.read_bytes()
    data = raw.decode("utf-8", "replace")
    sha = hashlib.sha256(raw).hexdigest()
    failures: list[str] = []
    if len(raw) != CANVAS_EXPECTED_BYTES:
        failures.append(
            f"canvas asset: {len(raw):,} B, expected {CANVAS_EXPECTED_BYTES:,} B"
        )
    if sha != CANVAS_EXPECTED_SHA256:
        failures.append(
            f"canvas asset: sha256 {sha}, expected {CANVAS_EXPECTED_SHA256}"
        )
    src = CANVAS_TOKENS_TS.read_text(encoding="utf-8")
    claims = re.findall(
        r'\{ name: "([^"]+)", hex: "(#[0-9A-Fa-f]{6})", canvasCount: (\d+) \}',
        src,
    )
    for name, hexval, count in claims:
        h = hexval[1:]
        painted = len(re.findall(r'fill="#' + h + '"', data, re.IGNORECASE))
        painted += len(re.findall(r'stroke="#' + h + '"', data, re.IGNORECASE))
        if hexval.upper() == "#FFFFFF":  # slate/0 paints via the keyword
            painted += len(re.findall(r'fill="white"', data))
            painted += len(re.findall(r'stroke="white"', data))
        if painted != int(count):
            failures.append(
                f"canvas asset: {name} {hexval} painted {painted}x, "
                f"the extraction claims {count}"
            )
    hist_at = src.find("CANVAS_HISTOGRAM_HEXES")
    hist = {
        m.upper()
        for m in re.findall(
            r'"(#[0-9A-Fa-f]{6})"', src[hist_at : src.find("];", hist_at)]
        )
    }
    hist = {h[1:] for h in hist}
    painted_hexes = {
        m.upper() for m in re.findall(r'(?:fill|stroke)="#([0-9A-Fa-f]{6})"', data)
    }
    if painted_hexes != hist:
        failures.append(
            "canvas asset: the painted-hex set does not equal "
            "CANVAS_HISTOGRAM_HEXES"
        )
    section = [
        "## The exact asset, re-verified (r439 / REQ-15)",
        "",
        ("The owner re-supplied the exact reference "
         "(`upload/Design System.svg`,"),
        (f"{len(raw):,} B) on 2026-12-07. It is byte-identical to the "
         "part23 provenance record"),
        "and now carries a sha256 identity pin:",
        "",
        f"- bytes: `{len(raw):,}` (pinned {CANVAS_EXPECTED_BYTES:,})",
        f"- sha256: `{sha}`",
        (f"- extraction cross-check: {len(claims)} primitive paint-count "
         "claims re-verified against the actual asset (every fill/stroke "
         "histogram count recorded in `canvasTokens.ts`)"),
        ("- histogram parity: the set of hexes actually painted on the "
         "canvas equals `CANVAS_HISTOGRAM_HEXES` exactly"),
        "",
        "The asset remains untracked in the GitHub tree (the recorded",
        "absence above stands); this section pins its identity so any",
        "substitute fails the audit loudly instead of passing silently.",
        "",
    ]
    return section, failures, ("mismatch" if failures else "verified")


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

    canvas_section, canvas_failures, canvas_status = verify_canvas_asset()
    if canvas_status != "absent":
        report.extend(canvas_section)
    failures.extend(canvas_failures)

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
        print("BUILD FAILED: the audit found the failures above")
        return 1
    designed = sum(1 for k in TRACKED_SVGS.values() if k == "designed")
    canvas_note = {
        "absent": "the canvas asset is absent (the recorded absence stands)",
        "verified": "the exact canvas asset verified against the tracked "
        "extraction (sha256 pinned)",
        "mismatch": "the canvas asset DOES NOT match the pinned provenance",
    }[canvas_status]
    print(
        f"tracked-SVG token audit OK: {len(TRACKED_SVGS)} files "
        f"({designed} designed token-pure, {len(TRACKED_SVGS) - designed} exempt "
        f"program outputs); {canvas_note}; the report regenerated at "
        "docs/QA/TRACKED_SVG_TOKEN_AUDIT.md"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

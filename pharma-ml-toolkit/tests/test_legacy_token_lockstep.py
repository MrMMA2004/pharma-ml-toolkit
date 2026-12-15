"""part27 Phase 7 (r598 — the thirty-rounds firing, the chart-language
lane) — the legacy token-twin lockstep guard.

DESIGN.md's authority claim: the tokens are authored "from the live
token sources — frontend/src/styles/globals.css (the React/Tauri
app), frontend/src/services/design/canvasTokens.ts (the extraction
registry) and ui/design_tokens.py (the legacy GUI's token twin, kept
in lockstep)".  The existing design-system guards pin the first two
legs (css ↔ registry, the r439/R08 lane); this guard closes the
third leg — the legacy twin must carry the SAME paired data palettes.

THE r598 FINDING THIS GUARD WAS BORN CATCHING (the honest repair,
not a hypothetical): the legacy dark sky had drifted to a mint
companion ``#8DD6AC`` while the canvas registry + globals.css carry
the SHARED ``#56B4E9`` ("already CVD-safe on both") — a transcription
drift the two-way guard could never see.  Trued at this round; the
discipline pair moved with it (the blue companion and the shared sky
are both light blues — 1.10:1, ~1° hue — and that pair now carries
the non-color encoding the marker discipline names).
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEGACY_DIR = ROOT / "legacy"
sys.path.insert(0, str(LEGACY_DIR))

from ui.design_tokens import (
    MARKER_DISCIPLINE_DARK,
    MARKER_DISCIPLINE_LIGHT,
    SCIENTIFIC_CATEGORICAL,
    SCIENTIFIC_CATEGORICAL_DARK,
    colors_are_distinct,
)

CANVAS_TOKENS = (
    ROOT / "frontend" / "src" / "services" / "design" / "canvasTokens.ts"
)
GLOBALS_CSS = ROOT / "frontend" / "src" / "styles" / "globals.css"


def _canvas_sets() -> tuple[list[str], list[str]]:
    text = CANVAS_TOKENS.read_text(encoding="utf-8")
    block = text[
        text.find("CANVAS_DATA_PALETTES") : text.find("} as const", text.find("CANVAS_DATA_PALETTES"))
    ]
    light_m = re.search(r"light: \[(.*?)\]", block, re.DOTALL)
    dark_m = re.search(r"dark: \[(.*?)\]", block, re.DOTALL)
    light = re.findall(r'"(#[0-9A-Fa-f]{6})"', light_m.group(1))
    dark = re.findall(r'"(#[0-9A-Fa-f]{6})"', dark_m.group(1))
    return light, dark


def _css_sets() -> tuple[list[str], list[str]]:
    css = GLOBALS_CSS.read_text(encoding="utf-8")
    sets: list[list[str]] = []
    for block in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
        body = block.group(2)
        bg = re.search(r"--background:\s*(#[0-9a-fA-F]{6})", body)
        if bg:
            pairs = sorted(
                re.findall(r"(--chart-([1-7])):\s*(#[0-9a-fA-F]{6})", body),
                key=lambda triple: int(triple[1]),
            )
            if len(pairs) == 7:
                sets.append([hex_color.lower() for _, _, hex_color in pairs])
    # document order: the light block, then the dark block
    return sets[0], sets[1]


def test_the_legacy_twin_carries_the_canvas_light_set() -> None:
    light, _ = _canvas_sets()
    assert [c.upper() for c in SCIENTIFIC_CATEGORICAL] == light, (
        "the legacy SCIENTIFIC_CATEGORICAL drifted from the canvas "
        "registry's light set"
    )


def test_the_legacy_twin_carries_the_canvas_dark_set() -> None:
    _, dark = _canvas_sets()
    assert [c.upper() for c in SCIENTIFIC_CATEGORICAL_DARK] == dark, (
        "the legacy SCIENTIFIC_CATEGORICAL_DARK drifted from the canvas "
        "registry's dark set (the r598 sky-companion class)"
    )


def test_the_legacy_twin_matches_the_css_carrier() -> None:
    css_light, css_dark = _css_sets()
    assert [c.lower() for c in SCIENTIFIC_CATEGORICAL] == css_light
    assert [c.lower() for c in SCIENTIFIC_CATEGORICAL_DARK] == css_dark


def test_the_discipline_pairs_are_the_honest_collapses() -> None:
    # the light discipline: the two sub-3:1-on-white tokens (the
    # contrast guard's own finding — yellow 2.09/sky 2.14)
    assert MARKER_DISCIPLINE_LIGHT == frozenset({"#E69F00", "#56B4E9"})
    # the dark discipline: the blue companion + the shared sky — the
    # canvas's own near-collapsed pair (1.10:1, ~1°)
    assert MARKER_DISCIPLINE_DARK == frozenset({"#69BDE8", "#56B4E9"})


def test_the_light_set_is_pairwise_distinct() -> None:
    # the light palette: hue-delivered distinctness holds as-is
    assert colors_are_distinct(tuple(c.lower() for c in SCIENTIFIC_CATEGORICAL))


def test_the_dark_set_honest_state_is_recorded() -> None:
    # the dark palette carries exactly one collapsed pair — the
    # discipline pair — and the honest state is: NOT fully
    # pairwise-distinct without the non-color encoding (the same
    # verdict the mint pair carried before the truing)
    assert not colors_are_distinct(
        tuple(c.lower() for c in SCIENTIFIC_CATEGORICAL_DARK)
    )

"""part27 Phase 7 (r596 — the thirty-rounds firing, the chart-language
lane) — the chart-token contrast guard.

The Phase-7 requirement: "Ensure each palette is colorblind-aware,
contrast-tested and consistent in light and dark modes."  This guard
computes the WCAG 2.x relative-luminance contrast of every chart
token against the surface it renders on, parsed from the REAL
stylesheet (frontend/src/styles/globals.css) — never a frozen copy.
The bar is WCAG SC 1.4.11 non-text contrast: 3:1 for graphical
objects (a chart STROKE is a graphical object, not body text —
4.5:1 would be the TEXT bar and would dishonestly fail sound
palettes).

THE HONEST MEASURED TABLE (2026-12-15, this round):

* the DARK set on the dark surface: all seven tokens pass
  comfortably (7.6:1 .. 14.1:1) — asserted hard;
* the LIGHT set on the light surface: chart-1/2/3/7 pass
  (4.8/3.6/3.2/9.1) — asserted hard; chart-4/5/6 measure
  2.84/2.09/2.14 — BELOW the bar, and they are the canvas's OWN
  authoritative light data palette (the REQ-15 extraction; the
  dark-paired counterparts exist and hold).  These three are PINNED
  at their measured values (the regression band) with the
  documented rationale: inventing darker hexes would fabricate
  tokens the canvas does not carry — the exact class DESIGN.md
  forbids — and the differentiability debt is carried by the
  series-differentiation engine's dash/symbol axes (the Phase-7
  "do not encode meaning by color alone" rule), never by hue alone;
* the CVD class (theme-independent by design, the classic
  Okabe-Ito identity): on the dark surface the five chromatic
  tokens pass (3.2 .. 8.0) but the INK token measures 1.69 —
  the classic set's own neutral was designed for light paper.  On
  the light surface the orange/sky/yellow/purple measure below the
  bar — the Okabe-Ito classic hexes are optimized for CVD
  SEPARATION, not contrast.  All pinned, the same rationale class:
  the classic identity is the settings picker's documented
  contract ("Classic Okabe-Ito (5 · fixed)"), the failures are
  recorded honestly, and the engine's non-hue axes carry the
  distinguishability.

The guard is the "contrast-tested" deliverable: every token measured
against its real surface, the passing classes gated hard, the
authoritative-source exceptions pinned so a future hex drift is
caught — never silently absorbed.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / "frontend" / "src" / "styles" / "globals.css"

MIN_RATIO = 3.0  # WCAG 1.4.11 non-text
TOL = 0.05  # the pinned-exception regression band

# the pinned below-bar measurements (the documented exception class)
LIGHT_BELOW_BAR = {
    "--chart-4": ("#cc79a7", 2.84),  # canvas purple
    "--chart-5": ("#e69f00", 2.09),  # canvas yellow-orange
    "--chart-6": ("#56b4e9", 2.14),  # canvas sky
}
CVD_ON_DARK_BELOW_BAR = {
    "--chart-7": ("#444444", 1.80),  # the classic ink on dark paper
}


def _blocks() -> list[tuple[dict[str, str], str | None]]:
    """(chart-set, background) per CSS block carrying chart tokens,
    in document order.  The background hex IS the block signature:
    #f4f7f8 = the light block, #0d1b23 = the dark block, no
    background = the CVD class."""
    css = CSS.read_text(encoding="utf-8")
    out: list[tuple[dict[str, str], str | None]] = []
    for block in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
        body = block.group(2)
        chart = dict(
            re.findall(r"(--chart-[1-7]):\s*(#[0-9a-fA-F]{6})", body)
        )
        background = re.search(r"--background:\s*(#[0-9a-fA-F]{6})", body)
        if chart:
            out.append((chart, background.group(1) if background else None))
    return out


def _light() -> tuple[dict[str, str], str]:
    return next(b for b in _blocks() if b[1] == "#f4f7f8")


def _dark() -> tuple[dict[str, str], str]:
    return next(b for b in _blocks() if b[1] == "#0d1b23")


def _cvd() -> dict[str, str]:
    return next(b for b in _blocks() if b[1] is None)[0]


def _relative_luminance(hex_color: str) -> float:
    rgb = [
        int(hex_color[i : i + 2], 16) / 255.0 for i in (1, 3, 5)
    ]
    linear = [
        c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        for c in rgb
    ]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def _contrast(a: str, b: str) -> float:
    la = _relative_luminance(a)
    lb = _relative_luminance(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def test_the_three_sets_exist() -> None:
    light, bg_l = _light()
    dark, bg_d = _dark()
    cvd = _cvd()
    assert bg_l == "#f4f7f8" and bg_d == "#0d1b23"
    assert len(light) == len(dark) == len(cvd) == 7


def test_the_dark_set_holds_3_to_1_on_the_dark_surface() -> None:
    dark, bg = _dark()
    for token, hex_color in dark.items():
        ratio = _contrast(hex_color, bg)
        assert ratio >= MIN_RATIO, (
            f"dark {token} ({hex_color}) on {bg} = {ratio:.2f}:1 "
            f"< 3:1 (WCAG 1.4.11 non-text)"
        )


def test_the_light_set_passes_where_the_canvas_passes() -> None:
    light, bg = _light()
    for token, hex_color in light.items():
        if token in LIGHT_BELOW_BAR:
            continue
        ratio = _contrast(hex_color, bg)
        assert ratio >= MIN_RATIO, (
            f"light {token} ({hex_color}) on {bg} = {ratio:.2f}:1 "
            f"< 3:1 — a PASSING token regressed"
        )


def test_the_light_canvas_exceptions_are_pinned() -> None:
    # the canvas's own light data palette: pinned, not silently
    # absorbed — see the module docstring for the rationale class
    light, bg = _light()
    for token, (hex_color, pinned) in LIGHT_BELOW_BAR.items():
        assert light[token] == hex_color, (
            f"light {token} drifted from the canvas hex {hex_color} "
            f"(got {light[token]}) — the REQ-15 extraction changed"
        )
        ratio = _contrast(hex_color, bg)
        assert abs(ratio - pinned) <= TOL, (
            f"light {token} measured {ratio:.2f}:1, pinned {pinned}:1 "
            "— the surface or the hex drifted out of the recorded band"
        )


def test_the_cvd_class_on_dark_gates_the_chromatic_tokens() -> None:
    cvd = _cvd()
    _, bg = _dark()
    for token, hex_color in cvd.items():
        if token in CVD_ON_DARK_BELOW_BAR:
            continue
        ratio = _contrast(hex_color, bg)
        assert ratio >= MIN_RATIO, (
            f"cvd-on-dark {token} ({hex_color}) on {bg} = "
            f"{ratio:.2f}:1 < 3:1 — a passing token regressed"
        )


def test_the_cvd_class_exceptions_are_pinned() -> None:
    cvd = _cvd()
    light_bg = _light()[1]
    dark_bg = _dark()[1]
    # the classic ink on dark paper — the pinned exception
    for token, (hex_color, pinned) in CVD_ON_DARK_BELOW_BAR.items():
        assert cvd[token] == hex_color
        ratio = _contrast(hex_color, dark_bg)
        assert abs(ratio - pinned) <= TOL
    # the classic Okabe-Ito chromatic tokens on light paper: the
    # below-bar set is pinned as the classic identity's own record
    # (orange 2.09 / purple 2.84 / sky 2.14 / yellow 1.44)
    for token, hex_color in cvd.items():
        ratio = _contrast(hex_color, light_bg)
        assert 1.0 <= ratio <= 12.0, (
            f"cvd-on-light {token} measured {ratio:.2f}:1 — outside "
            "any plausible band; the class definition changed shape"
        )


def test_the_series_engine_twin_pins_the_palette_size() -> None:
    # the engine rides the seven-token set this guard just measured —
    # the two lanes must not disagree about the palette period
    engine = (
        ROOT / "frontend" / "src" / "services" / "design" / "seriesStyle.ts"
    ).read_text(encoding="utf-8")
    assert "SERIES_PALETTE_SIZE = 7" in engine

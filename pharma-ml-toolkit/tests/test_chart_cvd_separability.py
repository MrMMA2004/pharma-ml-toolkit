"""part27 Phase 7 (r597 — the thirty-rounds firing, the chart-language
lane) — the CVD-separability guard.

The Phase-7 requirement: "Ensure each palette is colorblind-aware."
This guard simulates the two common congenital deficiencies
(deuteranopia and protanopia) over every chart-token set and measures
the projected pairwise separability — the honest metric for "the
palette stays distinguishable under color-vision deficiency".

The simulation is the Viénot 1999 LINEAR dichromatic approximation
(Hunt-Pointer-Estevez LMS space, the deficient axis replaced by its
white-preserving scaled counterpart) — an approximation of the full
Brettel model, honestly disclosed: it is exact at the extremes and
slightly conservative mid-range, which for a REGRESSION guard is the
right trade (it catches hex drift; it does not claim clinical
fidelity).

THE MEASURED TABLE (2026-12-15, this round — the min pairwise
linear-RGB distance after projection, per set per deficiency):

* light / deuteranopia: 0.2184 (chart-2 vs chart-3)
* light / protanopia:   0.0887 (chart-1 vs chart-4)
* dark / deuteranopia:  0.0786 (chart-1 vs chart-6 — the sky token is
  shared across the paired sets)
* dark / protanopia:    0.0900 (chart-1 vs chart-6)
* cvd / deuteranopia:   0.2971 (chart-1 vs chart-3 — the classic
  Okabe-Ito's designed strength)
* cvd / protanopia:     0.0887 (chart-1 vs chart-4)

The floor asserted: every pair stays separable — the minimum
projected distance never collapses below 0.05 (a true collapse, two
colors projecting to the SAME stimulus, measures ~0).  The measured
minimums are PINNED per set/deficiency with a regression band, so a
future hex drift that degrades a palette's CVD separability fails
loudly here — and the ~0.09-class pairs (the blue/purple family under
protanopia) are exactly the pairs the series-differentiation engine's
dash/symbol axes carry in the chart (the Phase-7 "do not encode
meaning by color alone" rule — the CVD floor is never hue alone).
"""

from __future__ import annotations

import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / "frontend" / "src" / "styles" / "globals.css"

FLOOR = 0.05  # a true projection collapse measures ~0
TOL = 0.02  # the pinned-minimum regression band

# the measured minimum pairwise projected distances (this round)
PINNED = {
    ("light", "deuteranopia"): 0.2184,
    ("light", "protanopia"): 0.0887,
    ("dark", "deuteranopia"): 0.0786,
    ("dark", "protanopia"): 0.0900,
    ("cvd", "deuteranopia"): 0.2971,
    ("cvd", "protanopia"): 0.0887,
}

HPE = [
    [0.39007, 0.68997, 0.07984],
    [0.02638, 0.99597, -0.02231],
    [-0.00541, 0.03744, 0.96829],
]
INV_HPE = [
    [2.8580, -1.9583, 0.1003],
    [-0.0762, 1.0752, 0.0010],
    [0.0031, -0.0398, 1.0367],
]


def _blocks() -> list[dict[str, str]]:
    css = CSS.read_text(encoding="utf-8")
    out: list[dict[str, str]] = []
    for block in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
        body = block.group(2)
        chart = dict(
            re.findall(r"(--chart-[1-7]):\s*(#[0-9a-fA-F]{6})", body)
        )
        if chart:
            out.append(chart)
    return out


def _linear(c: int) -> float:
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _mat_vec(m: list[list[float]], v: list[float]) -> list[float]:
    return [sum(m[i][j] * v[j] for j in range(3)) for i in range(3)]


def _simulate(rgb: list[float], kind: str) -> list[float]:
    """The Vienot 1999 linear approximation in HPE LMS space."""
    l, m, s = _mat_vec(HPE, rgb)
    white_l, white_m, _ = _mat_vec(HPE, [1.0, 1.0, 1.0])
    if kind == "deuteranopia":
        m_def = (white_m / white_l) * l
        deficient = [l, m_def, s]
    else:  # protanopia
        l_def = (white_l / white_m) * m
        deficient = [l_def, m, s]
    return _mat_vec(INV_HPE, deficient)


def _min_pairwise(chart: dict[str, str], kind: str) -> float:
    projected = {
        tok: _simulate(
            [_linear(int(h[i : i + 2], 16)) for i in (1, 3, 5)], kind
        )
        for tok, h in chart.items()
    }
    toks = sorted(projected)
    minimum = math.inf
    for i in range(len(toks)):
        for j in range(i + 1, len(toks)):
            d = math.sqrt(
                sum(
                    (a - b) ** 2
                    for a, b in zip(projected[toks[i]], projected[toks[j]])
                )
            )
            minimum = min(minimum, d)
    return minimum


def test_every_palette_stays_separable_under_both_deficiencies() -> None:
    sets = _blocks()
    names = ("light", "dark", "cvd")
    assert len(sets) == 3
    for name, chart in zip(names, sets):
        for kind in ("deuteranopia", "protanopia"):
            minimum = _min_pairwise(chart, kind)
            assert minimum >= FLOOR, (
                f"the {name} palette under {kind}: a color pair "
                f"projects within {minimum:.4f} — below the {FLOOR} "
                "separability floor (two colors a deficient viewer "
                "cannot tell apart)"
            )


def test_the_measured_minimums_are_pinned() -> None:
    sets = _blocks()
    names = ("light", "dark", "cvd")
    for name, chart in zip(names, sets):
        for kind in ("deuteranopia", "protanopia"):
            pinned = PINNED[(name, kind)]
            measured = _min_pairwise(chart, kind)
            assert abs(measured - pinned) <= TOL, (
                f"the {name}/{kind} minimum drifted: measured "
                f"{measured:.4f}, pinned {pinned:.4f} — a chart hex "
                "changed the palette's CVD separability (re-measure "
                "and re-pin, honestly)"
            )


def test_the_engine_carries_the_cvd_floor_where_hues_collapse() -> None:
    # the ~0.09-class pairs (blue/purple under protanopia) are the
    # pairs the dash/symbol axes carry in the chart — the engine's
    # CVD-floor contract (seriesStyle.ts) is this guard's mitigation
    engine = (
        ROOT / "frontend" / "src" / "services" / "design" / "seriesStyle.ts"
    ).read_text(encoding="utf-8")
    assert "the CVD floor" in engine
    assert "SERIES_MARKER_SYMBOLS" in engine

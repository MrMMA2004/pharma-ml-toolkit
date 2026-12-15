"""part27 Phase 7 (r593 — the thirty-rounds firing, the chart-language
lane) — the series-differentiation engine's cross-language guard.

The Phase-7 residual named it exactly: "Add chart series
differentiation for more than five categories without relying only on
hues."  The engine (frontend/src/services/design/seriesStyle.ts) is
the cross-language carrier: this guard pins the SAME table the vitest
twin asserts, computed independently in Python, so neither side can
drift alone:

* the palette is the paired SEVEN-token set (``--chart-1..7`` on both
  surfaces — the canvas default AND the classic Okabe-Ito CVD class);
  a five-token wrap was the pre-lane defect class;
* the dash ladder is the four rungs (solid/dash/dot/dashdot) engaging
  exactly at the palette period — a hue's second appearance always
  lands on a different rung;
* the marker symbols track the hue index (the CVD redundancy: a
  hue-blind viewer still separates the pair on any marker-bearing
  trace);
* the differentiability contract: every pair in [0, 28) differs on
  at least one axis, and every hue-collapsed pair carries dash or
  symbol — 28 series before any exact repeat.
"""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENGINE = ROOT / "frontend" / "src" / "services" / "design" / "seriesStyle.ts"
TWIN = (
    ROOT / "frontend" / "src" / "services" / "design" / "__tests__"
    / "seriesStyle.test.ts"
)

PALETTE_SIZE = 7
DASH_LADDER = ("solid", "dash", "dot", "dashdot")
MARKER_SYMBOLS = (
    "circle", "square", "diamond", "cross", "triangle-up", "x",
    "triangle-down",
)


def _norm(i: int, n: int) -> int:
    return ((i % n) + n) % n


def color(i: int) -> str:
    return f"var(--chart-{_norm(i, PALETTE_SIZE) + 1})"


def dash(i: int) -> str:
    return DASH_LADDER[_norm(i // PALETTE_SIZE, len(DASH_LADDER))]


def symbol(i: int) -> str:
    return MARKER_SYMBOLS[_norm(i, len(MARKER_SYMBOLS))]


def test_the_engine_and_its_twin_exist() -> None:
    assert ENGINE.is_file(), "the seriesStyle engine is gone"
    assert TWIN.is_file(), "the engine's vitest twin is gone"


def test_the_table_is_pinned_verbatim() -> None:
    src = ENGINE.read_text(encoding="utf-8")
    assert f"SERIES_PALETTE_SIZE = {PALETTE_SIZE}" in src
    for rung in DASH_LADDER:
        assert f'"{rung}"' in src, f"the dash ladder lost {rung}"
    for sym in MARKER_SYMBOLS:
        assert f'"{sym}"' in src, f"the marker set lost {sym}"
    # the wrap must be the total (negative-safe) modulo — the bare
    # `i % n` JS form yields var(--chart-0) at -1
    assert "norm(i," in src or "((i % n) + n) % n" in src


def test_the_differentiability_contract_holds() -> None:
    for a in range(28):
        for b in range(a + 1, 28):
            axes = (
                color(a) != color(b),
                dash(a) != dash(b),
                symbol(a) != symbol(b),
            )
            assert any(axes), (
                f"series {a} and {b} are indistinguishable "
                "(the engine violates the Phase-7 contract)"
            )


def test_the_cvd_floor_holds() -> None:
    for a in range(28):
        for b in range(a + 1, 28):
            if color(a) != color(b):
                continue
            # hue-collapsed pair: dash or symbol must carry it
            assert dash(a) != dash(b) or symbol(a) != symbol(b), (
                f"the hue-collapsed pair ({a}, {b}) carries neither "
                "dash nor symbol — a color-blind viewer cannot "
                "separate them"
            )


def test_the_negative_index_is_total() -> None:
    assert color(-1) == "var(--chart-7)"
    assert dash(-1) == "dashdot"
    assert symbol(-1) == "triangle-down"


def test_the_twin_pins_the_same_contract() -> None:
    twin = TWIN.read_text(encoding="utf-8")
    assert "SERIES_PALETTE_SIZE).toBe(7)" in twin
    assert "every pair in [0, 28) differs" in twin
    assert "the CVD floor" in twin

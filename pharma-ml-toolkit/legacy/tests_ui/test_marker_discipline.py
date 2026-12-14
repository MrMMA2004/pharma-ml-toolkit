"""Marker discipline (Mineral §12, R29-b).

A series whose color cannot carry its identity alone — below 3:1 on
the plot surface (light) or converging with another series (dark's
green/sky mint pair) — must carry a non-color encoding: lines gain
symbols, scatters take a distinct shape per index.  The set of
flagged colors is ui.design_tokens.MARKER_DISCIPLINE_* — the same
data the token tests pin.
"""

from __future__ import annotations

import numpy as np
import pytest
from ui.design_tokens import (
    MARKER_DISCIPLINE_DARK,
    MARKER_DISCIPLINE_LIGHT,
)
from ui.theme_manager import ChartPalette
from ui.widgets.plot_widget import (
    _DISCIPLINE_SYMBOLS,
    PlotPanel,
    _discipline_symbol,
    _needs_marker,
)


def _studio_light() -> ChartPalette:
    # exactly what ThemeManager.apply("studio", "light") emits
    from ui.theme_manager import _palette_for

    return _palette_for("studio", "light")


def _studio_dark() -> ChartPalette:
    from ui.theme_manager import _palette_for

    return _palette_for("studio", "dark")


def test_flagged_colors_are_exactly_the_light_set() -> None:
    palette = _studio_light()
    flagged = {c for c in palette.series if _needs_marker(palette, c)}
    assert flagged == set(MARKER_DISCIPLINE_LIGHT)
    assert "#0072B2" not in flagged      # Blue holds on white
    assert "#E69F00" in flagged          # Yellow does not
    assert "#56B4E9" in flagged          # Sky does not


def test_dark_theme_flags_the_blue_sky_pair() -> None:
    """The blue companion (#69BDE8) and the canvas's SHARED sky
    (#56B4E9) are both light blues (1.10:1, ~1°) — the non-color
    encoding tells that pair apart, exactly as §12 demands.
    (r598: the legacy twin's dark sky trued from the drifted mint
    companion #8DD6AC to the canvas's own shared token; the
    discipline moved with the honest collapsed pair.)"""
    palette = _studio_dark()
    flagged = {c for c in palette.series if _needs_marker(palette, c)}
    assert flagged == set(MARKER_DISCIPLINE_DARK)
    assert "#69BDE8" in flagged and "#56B4E9" in flagged
    assert "#63D3AC" not in flagged      # the green companion holds


def test_foreign_light_palette_has_no_discipline() -> None:
    """qt-material light / native light use their own palettes —
    discipline only guards the studio (design-system) series."""
    from ui.theme_manager import _palette_for

    palette = _palette_for("qt-material", "light_teal.xml")
    for color in palette.series:
        assert not _needs_marker(palette, color)


@pytest.mark.parametrize("theme", ["spectral", "catalyst"])
def test_alternate_directions_carry_the_same_discipline(theme: str) -> None:
    """'One scientific foundation': the §2 alternates share the Mineral
    series + discipline sets (their interface identity changes, the
    data-viz contract does not)."""
    from ui.theme_manager import _palette_for

    light = _palette_for("studio", theme)
    assert light.series == _studio_light().series
    assert not any(_needs_marker(light, c) for c in
                   ("#0072B2", "#D55E00"))   # the holders stay unflagged
    dark = _palette_for("studio", f"{theme}-dark")
    assert dark.series == _studio_dark().series
    assert dark.dark and not light.dark


def test_line_gains_symbol_exactly_when_flagged(studio_app) -> None:
    panel = PlotPanel()
    panel.apply_palette(_studio_light())
    x = np.linspace(0.0, 1.0, 12)

    # index 0 → Mineral Blue (#0072B2): not flagged, no symbol
    panel.line(x, x, label="blue", index=0)
    blue = panel._plot.listDataItems()[-1]
    assert blue.opts.get("symbol") is None

    # index 4 → Mineral Yellow (#E69F00): flagged → first shape
    panel.line(x, x, label="yellow", index=4)
    yellow = panel._plot.listDataItems()[-1]
    assert yellow.opts.get("symbol") == _DISCIPLINE_SYMBOLS[0]
    assert yellow.opts.get("symbolBrush") is not None


def test_dark_line_gains_symbol_only_for_the_blue_sky_pair(studio_app) -> None:
    panel = PlotPanel()
    panel.apply_palette(_studio_dark())
    x = np.linspace(0.0, 1.0, 12)
    for index in range(7):
        panel.line(x, x, label=f"s{index}", index=index)
        item = panel._plot.listDataItems()[-1]
        if index in (0, 5):  # blue companion + the shared sky: flagged (r598)
            assert item.opts.get("symbol") is not None, index
        else:
            assert item.opts.get("symbol") is None, index


def test_scatter_takes_shape_per_flagged_series(studio_app) -> None:
    panel = PlotPanel()
    panel.apply_palette(_studio_light())
    x = np.arange(5, dtype=float)

    panel.scatter(x, x, label="blue", index=0)     # not flagged
    assert panel._plot.listDataItems()[-1].opts["symbol"] == "o"

    panel.scatter(x, x, label="yellow", index=4)   # flagged → shape 1
    item = panel._plot.listDataItems()[-1]
    assert item.opts["symbol"] in _DISCIPLINE_SYMBOLS
    assert item.opts["symbol"] != "o"

    panel.scatter(x, x, label="sky", index=5)      # flagged → shape 2
    other = panel._plot.listDataItems()[-1]
    assert other.opts["symbol"] in _DISCIPLINE_SYMBOLS
    # the counter (not the raw index) keys the cycle: indices 4 and 5
    # are DIFFERENT flagged series, so their shapes must differ
    assert other.opts["symbol"] != item.opts["symbol"]


def test_discipline_counter_resets_on_clear(studio_app) -> None:
    panel = PlotPanel()
    panel.apply_palette(_studio_light())
    x = np.arange(5, dtype=float)
    panel.scatter(x, x, label="yellow", index=4)
    first = panel._plot.listDataItems()[-1].opts["symbol"]
    panel.clear()
    panel.scatter(x, x, label="sky", index=5)
    second = panel._plot.listDataItems()[-1].opts["symbol"]
    # after clear() the shape cycle restarts — same slot, fresh plot
    assert second == first


def test_symbol_cycle_is_stable() -> None:
    assert _discipline_symbol(0) == _discipline_symbol(5)
    assert _discipline_symbol(0) != _discipline_symbol(1)


def test_discipline_symbols_are_pyqtgraph_names() -> None:
    # t triangle, s square, d diamond, p pentagon, x cross
    assert set(_DISCIPLINE_SYMBOLS) == {"t", "s", "d", "p", "x"}

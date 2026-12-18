"""Tests for the scoped paper Matplotlib style (part27 REQ-16)."""

from __future__ import annotations

import matplotlib
import pytest

from pharmaml.viz.paper_style import PAPER_STYLE_PATH, paper_style


def test_style_file_exists_and_declares_paper_defaults():
    assert PAPER_STYLE_PATH.exists()
    text = PAPER_STYLE_PATH.read_text(encoding="utf-8")
    assert "savefig.dpi: 300" in text
    assert "font.size: 9" in text
    assert "axes.spines.top: false" in text


def test_paper_style_context_changes_rcparams_only_inside():
    before = dict(matplotlib.rcParams)
    with paper_style():
        assert matplotlib.rcParams["savefig.dpi"] == 300
        assert matplotlib.rcParams["font.size"] == 9
        assert matplotlib.rcParams["axes.spines.top"] is False
        assert matplotlib.rcParams["pdf.fonttype"] == 42
    after = dict(matplotlib.rcParams)
    # every touched key is restored on exit; no global state leaks
    for key in (
        "savefig.dpi",
        "font.size",
        "axes.spines.top",
        "pdf.fonttype",
        "lines.linewidth",
    ):
        assert after[key] == before[key], key


def test_style_file_loads_through_matplotlib_style_context():
    from matplotlib import style

    original_dpi = matplotlib.rcParams["figure.dpi"]
    original_xtick = matplotlib.rcParams["xtick.labelsize"]
    with style.context(str(PAPER_STYLE_PATH)):
        assert matplotlib.rcParams["figure.dpi"] == 150
        assert matplotlib.rcParams["xtick.labelsize"] == 8
    assert matplotlib.rcParams["figure.dpi"] == original_dpi
    assert matplotlib.rcParams["xtick.labelsize"] == original_xtick


def test_nested_contexts_restore_cleanly():
    original = matplotlib.rcParams["font.size"]
    with paper_style():
        with paper_style():
            assert matplotlib.rcParams["font.size"] == 9
        assert matplotlib.rcParams["font.size"] == 9
    assert matplotlib.rcParams["font.size"] == original

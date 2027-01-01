"""Tests for the line-length caps that bound the parser regexes.

The caps exist so a crafted long line cannot drive polynomial
backtracking in the ODE model and docking log parsers. These tests
pin the caps, so a later edit that removes one fails here.
"""

from __future__ import annotations

import pytest

from pharmaml.docking.parsing import parse_dlg_cluster_table, parse_vina_output
from pharmaml.pharma.odesim import _MAX_MODEL_LINE, ODEModel


class TestODEMModelLineCap:
    def test_an_over_long_line_is_refused(self) -> None:
        source = "d/dt(a) = -k * a; a(0) = 1; k = 0.1\n" + "x" * (_MAX_MODEL_LINE + 1)
        with pytest.raises(ValueError, match="too long"):
            ODEModel(source)

    def test_a_normal_line_still_parses(self) -> None:
        model = ODEModel("d/dt(a) = -k * a; a(0) = 1; k = 0.1")
        assert model.states == ["a"]


class TestDockingLogLineCap:
    def test_an_over_long_vina_line_is_skipped(self) -> None:
        text = (
            "REMARK VINA RESULT:" + " 1" * 5000 + "\n"
            "REMARK VINA RESULT:    -11.5      0.000      0.000\n"
        )
        poses = parse_vina_output(text)
        assert len(poses) == 1
        assert poses[0].affinity == -11.5

    def test_an_over_long_cluster_row_is_skipped(self) -> None:
        text = (
            "CLUSTERING HISTOGRAM\n"
            + "   1 |" + " 1" * 5000 + "\n"
            "   2 |     -10.5 |   2 |     -10.4 |  100 |\n"
        )
        clusters = parse_dlg_cluster_table(text)
        assert len(clusters) == 1
        assert clusters[0].rank == 2

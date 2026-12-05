"""part26 R17 — the poses-vs-control engine contract (§6 semantics).

The API lane (``tests/api/test_docking_figures.py``) covers the
JSON-expressible subset; this file pins the engine's own mathematics:
strict-better counting, the no-pose ligand's exclusion from the
denominator, nan-affinity handling, median/IQR, the two-panel figure
structure and the honest validation errors.
"""

from __future__ import annotations

import math
from typing import ClassVar

import pytest

from pharmaml.docking.parsing import VinaPose
from pharmaml.exceptions import DataValidationError
from pharmaml.viz import close_figure
from pharmaml.viz.docking_plots import (
    plot_pose_scores_vs_control,
    pose_control_statistics,
)


def _pose(mode: int, affinity: float) -> VinaPose:
    return VinaPose(mode=mode, affinity=affinity, rmsd_ub=0.0, rmsd_lb=0.0)


class TestPoseControlStatistics:
    def test_strictly_lower_counts_no_pose_ligands_excluded(self) -> None:
        poses = {
            "lig_a": [_pose(1, -10.3), _pose(2, -9.6)],
            "lig_b": [_pose(1, -9.4), _pose(2, -8.8)],
            "lig_c": [_pose(1, -9.0)],        # equals control: NOT better
            "lig_d": [],                       # no pose at all
        }
        stats = pose_control_statistics(poses, -9.0)
        assert stats.n_ligands == 4
        assert stats.n_valid == 3
        assert stats.n_no_pose == 1
        assert stats.n_better == 2
        assert stats.better_ids == ("lig_a", "lig_b")
        assert stats.no_pose_ids == ("lig_d",)
        assert stats.best_scores == (-10.3, -9.4, -9.0, None)

    def test_nan_affinities_are_invalid_not_zeros(self) -> None:
        poses = {
            "lig_a": [_pose(1, float("nan")), _pose(2, -8.1)],
            "lig_b": [_pose(1, float("nan"))],
        }
        stats = pose_control_statistics(poses, -8.0)
        # lig_a's nan pose never enters; its best is the finite -8.1
        assert stats.n_valid == 1
        assert stats.n_no_pose == 1  # lig_b has no finite pose
        assert stats.n_better == 1   # -8.1 < -8.0 strictly
        assert stats.no_pose_ids == ("lig_b",)

    def test_median_and_iqr_over_best_poses(self) -> None:
        poses = {
            "a": [_pose(1, -7.0)],
            "b": [_pose(1, -8.0)],
            "c": [_pose(1, -9.0)],
            "d": [_pose(1, -10.0)],
        }
        stats = pose_control_statistics(poses, -5.0)
        assert stats.median == -8.5
        assert stats.q1 == pytest.approx(-9.25)
        assert stats.q3 == pytest.approx(-7.75)
        assert stats.n_better == 4

    def test_best_pose_is_the_minimum(self) -> None:
        poses = {"a": [_pose(1, -5.0), _pose(2, -11.0), _pose(3, -7.0)]}
        stats = pose_control_statistics(poses, -6.0)
        assert stats.best_scores == (-11.0,)
        assert stats.n_better == 1

    def test_all_no_pose_is_a_typed_error(self) -> None:
        with pytest.raises(DataValidationError, match="no ligand has a valid"):
            pose_control_statistics({"a": [], "b": []}, -9.0)

    def test_non_finite_control_is_a_typed_error(self) -> None:
        with pytest.raises(DataValidationError, match="finite"):
            pose_control_statistics({"a": [_pose(1, -9.0)]}, float("nan"))

    def test_non_mapping_and_empty_map_are_typed_errors(self) -> None:
        with pytest.raises(DataValidationError, match="mapping"):
            pose_control_statistics([("a", [_pose(1, -9.0)])], -9.0)  # type: ignore[arg-type]
        with pytest.raises(DataValidationError, match="empty"):
            pose_control_statistics({}, -9.0)

    def test_non_pose_sequences_are_typed_errors(self) -> None:
        with pytest.raises(DataValidationError, match="mode.*affinity"):
            pose_control_statistics({"a": [(-9.0, 1)]}, -9.0)  # type: ignore[list-item]
        with pytest.raises(DataValidationError, match="non-empty string"):
            pose_control_statistics({"  ": [_pose(1, -9.0)]}, -9.0)


class TestPlotPoseScoresVsControl:
    POSES: ClassVar[dict[str, list[VinaPose]]] = {
        "lig_a": [_pose(1, -10.3), _pose(2, -9.6), _pose(3, -9.4)],
        "lig_b": [_pose(1, -9.4), _pose(2, -8.8)],
        "lig_c": [_pose(1, -9.0)],
        "lig_d": [],  # the no-pose lane the API cannot express
    }

    def test_two_panels_with_the_contract_labels(self) -> None:
        fig = plot_pose_scores_vs_control(self.POSES, -9.0, control_source="ref")
        assert len(fig.axes) == 2
        panel_a, panel_b = fig.axes
        # scientific wording: predicted score, never measured affinity
        assert panel_a.get_ylabel() == "Vina docking score (kcal/mol)"
        assert panel_b.get_ylabel() == "Vina docking score (kcal/mol)"
        # the headline carries the strict-better fraction
        assert "2/3 better than ref" in panel_b.get_title()
        # the no-pose ligand is reported, not dropped
        assert "lig_d" in panel_a.get_title() or any(
            "no valid pose" in (t.get_text() if hasattr(t, "get_text") else "")
            for t in panel_a.texts
        )
        # ligand order is the stable sorted order on panel A's ticks
        ticks = [t.get_text() for t in panel_a.get_xticklabels()]
        assert ticks == ["lig_a", "lig_b", "lig_c", "lig_d"]
        close_figure(fig)

    def test_control_line_and_best_pose_markers_present(self) -> None:
        fig = plot_pose_scores_vs_control(self.POSES, -9.0)
        panel_a = fig.axes[0]
        # one dashed control line + the four diamond best-pose markers
        dashed = [
            ln for ln in panel_a.get_lines()
            if ln.get_linestyle() == "--"
        ]
        assert dashed, "the dashed control reference line is missing"
        diamonds = [
            coll for coll in panel_a.collections
            if coll.get_offsets() is not None
            and len(coll.get_offsets()) > 0
        ]
        assert diamonds, "the best-pose diamond markers are missing"
        close_figure(fig)

    def test_deterministic_render_same_data_same_offsets(self) -> None:
        fig1 = plot_pose_scores_vs_control(self.POSES, -9.0)
        offsets1 = [tuple(c.get_offsets().ravel().tolist())
                    for c in fig1.axes[0].collections if len(c.get_offsets())]
        fig2 = plot_pose_scores_vs_control(self.POSES, -9.0)
        offsets2 = [tuple(c.get_offsets().ravel().tolist())
                    for c in fig2.axes[0].collections if len(c.get_offsets())]
        assert offsets1 == offsets2, "the pose jitter must be deterministic"
        close_figure(fig1)
        close_figure(fig2)

    def test_no_pose_only_map_is_a_typed_error(self) -> None:
        with pytest.raises(DataValidationError, match="no ligand has a valid"):
            plot_pose_scores_vs_control({"a": []}, -9.0)

    def test_math_not_needed_for_render(self) -> None:
        """The figure never invents values: one ligand, one pose."""
        fig = plot_pose_scores_vs_control({"a": [_pose(1, -7.5)]}, -7.0)
        assert "1/1 better" in fig.axes[1].get_title()
        assert math.isfinite(float(fig.axes[1].get_ylim()[0]))
        close_figure(fig)

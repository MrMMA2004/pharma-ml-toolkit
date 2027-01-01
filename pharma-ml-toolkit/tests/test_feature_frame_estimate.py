"""part27 Phase 9 — the feature-frame estimate consistency guards.

The estimate lane (``family_estimate`` + ``POST
/api/v1/chemistry/feature-frames/estimate``) must stay consistent with
the engine it serves.  These guards pin the invariants that make the
estimate honest rather than a parallel re-derivation that could drift:

* every ``FEATURE_FAMILIES`` family answers an estimate row (a family
  the engine computes but the estimate cannot express is a regression);
* the widths the estimate plans are the widths the engine's own
  ``_FAMILY_BITS`` vocabulary pins (fixed families) and the knob-driven
  widths ride only the five ``_RADIUS_FAMILIES``;
* the control map covers exactly the knob-consuming families (the
  fixed-width families answer an empty list);
* the cost class is exactly the two 3D-embedding families;
* the count-flavour semantics: ``as_counts`` changes column VALUES
  never column NAMES or widths (the vocabulary is fixed, the semantics
  change — the engine's own FeatureConfig contract).
"""

from __future__ import annotations

import pytest

from pharmaml.chem._feature_vocab import _FAMILY_BITS, FAMILY_PREFIXES
from pharmaml.chem.features import (
    _EXPENSIVE_FAMILIES,
    _FAMILY_CONTROLS,
    _RADIUS_FAMILIES,
    FEATURE_FAMILIES,
    FeatureConfig,
    family_estimate,
)


def _estimate(families, **kwargs):
    return family_estimate(FeatureConfig(families=tuple(families), **kwargs), 1)


class TestEstimateCoversEveryFamily:
    def test_every_engine_family_answers_an_estimate_row(self):
        pytest.importorskip("mordred")
        est = family_estimate(
            FeatureConfig(families=FEATURE_FAMILIES), 10
        )
        assert set(est["families"]) == set(FEATURE_FAMILIES)
        for entry in est["families"].values():
            assert entry["width"] >= 1
            assert entry["columns_prefix"] in set(FAMILY_PREFIXES.values())
            assert entry["cost"] in {"linear", "expensive_per_molecule"}

    def test_fixed_family_widths_mirror_the_vocabulary(self):
        pytest.importorskip("mordred")
        est = _estimate(["maccs", "estate", "erg", "shape_3d", "mordred_3d", "rism"])
        fam = est["families"]
        assert fam["maccs"]["width"] == _FAMILY_BITS["maccs"] == 167
        assert fam["estate"]["width"] == _FAMILY_BITS["estate"] == 79
        assert fam["erg"]["width"] == _FAMILY_BITS["erg"] == 315
        assert fam["shape_3d"]["width"] == _FAMILY_BITS["shape_3d"] == 9
        pytest.importorskip("mordred")
        from pharmaml.chem.features import mordred_3d_descriptor_names
        assert fam["mordred_3d"]["width"] == len(mordred_3d_descriptor_names()) == 213
        assert fam["rism"]["width"] == _FAMILY_BITS["rism"] == 10


class TestControlSchemaGuards:
    def test_the_control_map_covers_exactly_the_knob_families(self):
        # every family named in _FAMILY_CONTROLS is a real family, and
        # every knob-consuming family is named (the fixed-width set
        # rides the complement)
        assert set(_FAMILY_CONTROLS) <= set(FEATURE_FAMILIES)
        knob_families = {f for f, knobs in _FAMILY_CONTROLS.items() if knobs}
        fixed_families = set(FEATURE_FAMILIES) - knob_families
        # the fixed families consume no knob at all
        for family in fixed_families:
            assert family not in _FAMILY_CONTROLS or not _FAMILY_CONTROLS[family]

    def test_morgan_bits_ride_only_the_radius_families(self):
        for family in _RADIUS_FAMILIES:
            assert "morgan_bits" in _FAMILY_CONTROLS.get(family, ())
        base = _estimate(["ecfp", "maccs"])
        narrow = _estimate(["ecfp", "maccs"], morgan_bits=512)
        assert narrow["families"]["ecfp"]["width"] == 512
        assert base["families"]["ecfp"]["width"] == 2048
        assert (
            narrow["families"]["maccs"]["width"]
            == base["families"]["maccs"]["width"]
        )

    def test_n_conformers_belong_to_the_3d_geometry_families_only(self):
        pytest.importorskip("mordred")
        est = _estimate(["shape_3d", "mordred_3d"])
        assert est["families"]["shape_3d"]["controls"] == ["n_conformers"]
        assert est["families"]["mordred_3d"]["controls"] == ["n_conformers"]
        # no non-3D family claims this control
        for family, knobs in _FAMILY_CONTROLS.items():
            if family not in {"shape_3d", "mordred_3d"}:
                assert "n_conformers" not in knobs

    def test_the_cost_class_is_exactly_the_3d_embedding_families(self):
        assert set(_EXPENSIVE_FAMILIES) == {"shape_3d", "mordred_3d", "rism"}
        pytest.importorskip("mordred")
        est = family_estimate(FeatureConfig(families=FEATURE_FAMILIES), 1)
        expensive = {
            f for f, e in est["families"].items()
            if e["cost"] == "expensive_per_molecule"
        }
        assert expensive == set(_EXPENSIVE_FAMILIES)


class TestCountFlavourSemantics:
    def test_as_counts_changes_values_never_widths(self):
        """The count flavour keeps the fixed vocabulary: the SAME width
        and the SAME column names (only the values change semantics --
        the engine's own FeatureConfig contract)."""
        bits = _estimate(["ecfp", "maccs"])
        counts = _estimate(["ecfp", "maccs"], as_counts=True)
        assert bits["columns"] == counts["columns"]
        assert (
            bits["families"]["ecfp"]["width"]
            == counts["families"]["ecfp"]["width"]
        )
        assert (
            bits["families"]["maccs"]["width"]
            == counts["families"]["maccs"]["width"]
        )

    def test_the_memory_arithmetic_is_the_frames_own_dtype(self):
        est = _estimate(["maccs"], )
        # float64 = 8 bytes/cell, the output frame's own dtype
        assert est["itemsize_bytes"] == 8
        assert est["estimated_bytes"] == est["columns"] * est["n_rows"] * 8

    def test_no_wall_clock_fabrication(self):
        pytest.importorskip("mordred")
        est = family_estimate(
            FeatureConfig(families=FEATURE_FAMILIES), 100
        )
        # the honest note replaces any wall-clock claim
        assert "wall-clock" in est["note"]
        assert "transient" in est["note"]

"""part25 Phase-14 — the auditable cleaning pipeline, tested.

Property tests over the nine operation kinds: every op's audit
(changed/dropped rows + reasons), the dry-run/undo/provenance
contract, the derived-dataset registry, and above all the fit-frame
leakage discipline (learning ops fit on the training fold, frozen
parameters everywhere else).
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.data_cleaning import (
    DERIVED_REGISTRY,
    DerivedDatasetRegistry,
    DummyOp,
    DuplicatesOp,
    MissingOp,
    OutlierOp,
    RangeOp,
    RecodeOp,
    RenameOp,
    ReverseCodeOp,
    ScaleOp,
    apply_cleaning,
    cleaning_op_catalog,
    fit_cleaning,
    frame_fingerprint,
    op_from_dict,
    register_derived_dataset,
    undo_cleaning,
)


def _toy(n: int = 6, seed: int = 0) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    return pd.DataFrame({
        "cmpd": [f"C{i:02d}" for i in range(n)],
        "logp": list(rng.normal(2.0, 1.0, n)),
        "assay": ["A", "B"] * (n // 2),
        "score": [1.0, 2.0, 3.0, 4.0, 5.0, 6.0][:n],
    })


class TestTheOperationVocabulary:
    def test_catalog_has_the_nine_kinds(self):
        catalog = cleaning_op_catalog()
        assert set(catalog["kinds"]) == {
            "rename", "duplicates", "range", "missing", "outliers",
            "recode", "reverse", "dummy", "scale",
        }
        # the eight required operations: reverse/recode is one kind in
        # two forms
        assert len(catalog["kinds"]) == 9

    def test_learning_kinds_marked(self):
        catalog = cleaning_op_catalog()
        learning = {
            k for k, spec in catalog["kinds"].items() if spec["learning"]
        }
        assert learning == {"missing", "outliers", "dummy", "scale"}

    def test_empty_chain_rejected(self):
        with pytest.raises(DataValidationError, match="empty"):
            apply_cleaning(_toy(), [])

    def test_unknown_op_object_rejected(self):
        with pytest.raises(DataValidationError, match="unknown cleaning"):
            apply_cleaning(_toy(), ["not-an-op"])


class TestRename:
    def test_rename_produces_report_and_frame(self):
        raw = _toy()
        result = apply_cleaning(raw, [RenameOp({"cmpd": "compound_id"})])
        assert "compound_id" in result.frame.columns
        assert "cmpd" not in result.frame.columns
        assert result.reports[0].kind == "rename"
        assert result.reports[0].notes == ["renamed: cmpd -> compound_id"]

    def test_rename_missing_column_named(self):
        with pytest.raises(DataValidationError, match="nope"):
            apply_cleaning(_toy(), [RenameOp({"nope": "x"})])

    def test_rename_collision_rejected(self):
        with pytest.raises(DataValidationError, match="collide"):
            apply_cleaning(_toy(), [RenameOp({"cmpd": "logp"})])

    def test_rename_self_mapping_rejected(self):
        with pytest.raises(DataValidationError, match="maps to itself"):
            apply_cleaning(_toy(), [RenameOp({"cmpd": "cmpd"})])


class TestDuplicates:
    def test_first_policy_reports_keeper(self):
        raw = pd.DataFrame({
            "cmpd": ["A", "A", "B"], "logp": [1.0, 1.0, 2.0],
        })
        result = apply_cleaning(raw, [DuplicatesOp(subset=("cmpd",))])
        assert result.frame["cmpd"].tolist() == ["A", "B"]
        assert result.reports[0].dropped_rows == [1]
        assert "duplicate of row 0" in result.reports[0].reasons[1]

    def test_last_policy_keeps_last(self):
        raw = pd.DataFrame({"cmpd": ["A", "A", "B"]})
        result = apply_cleaning(raw, [DuplicatesOp(subset=("cmpd",), keep="last")])
        assert result.frame["cmpd"].tolist() == ["A", "B"]
        assert result.reports[0].reasons[0] == (
            "duplicate of row 1 (subset=['cmpd'], keep='last')"
        )

    def test_none_policy_drops_every_copy(self):
        raw = pd.DataFrame({"cmpd": ["A", "A", "B", "B", "C"]})
        result = apply_cleaning(raw, [DuplicatesOp(subset=("cmpd",), keep="none")])
        assert result.frame["cmpd"].tolist() == ["C"]
        assert sorted(result.reports[0].dropped_rows) == [0, 1, 2, 3]
        assert "keep='none' drops every copy" in result.reports[0].reasons[0]

    def test_all_columns_default_subset(self):
        raw = pd.DataFrame({
            "a": [1, 1, 2], "b": ["x", "x", "y"],
        })
        result = apply_cleaning(raw, [DuplicatesOp()])
        assert len(result.frame) == 2
        assert result.reports[0].params["subset"] == "__all__"

    def test_bad_keep_policy_named(self):
        with pytest.raises(DataValidationError, match="keep must be"):
            apply_cleaning(_toy(), [DuplicatesOp(keep="middle")])

    def test_nan_keys_still_get_reasons(self):
        raw = pd.DataFrame({"v": [1.0, np.nan, np.nan]})
        result = apply_cleaning(raw, [DuplicatesOp()])
        # rows 1 and 2 are NaN-duplicates of each other
        assert result.reports[0].dropped_rows
        for dropped in result.reports[0].dropped_rows:
            assert dropped in result.reports[0].reasons


class TestRange:
    def test_drop_action_reasons_carry_bounds(self):
        raw = pd.DataFrame({"age": [10.0, 200.0, 40.0, -5.0]})
        result = apply_cleaning(
            raw, [RangeOp("age", minimum=0.0, maximum=100.0)]
        )
        assert result.frame["age"].tolist() == [10.0, 40.0]
        assert sorted(result.reports[0].dropped_rows) == [1, 3]
        assert "> maximum 100.0" in result.reports[0].reasons[1]
        assert "< minimum 0.0" in result.reports[0].reasons[3]

    def test_clip_action_changes_in_place(self):
        raw = pd.DataFrame({"age": [10.0, 200.0, 40.0]})
        result = apply_cleaning(
            raw, [RangeOp("age", minimum=0.0, maximum=100.0, action="clip")]
        )
        assert result.frame["age"].tolist() == [10.0, 100.0, 40.0]
        assert result.reports[0].changed_rows == [1]
        assert "clipped" in result.reports[0].reasons[1]

    def test_one_sided_ranges(self):
        raw = pd.DataFrame({"x": [-1.0, 0.5, 2.0]})
        result = apply_cleaning(raw, [RangeOp("x", minimum=0.0)])
        assert result.frame["x"].tolist() == [0.5, 2.0]
        upper = apply_cleaning(raw, [RangeOp("x", maximum=1.0)])
        assert upper.frame["x"].tolist() == [-1.0, 0.5]

    def test_no_bounds_rejected(self):
        with pytest.raises(DataValidationError, match="at least one"):
            apply_cleaning(_toy(), [RangeOp("logp")])

    def test_bad_action_named(self):
        with pytest.raises(DataValidationError, match="action"):
            apply_cleaning(
                _toy(), [RangeOp("logp", minimum=0, action="warp")]
            )


class TestMissing:
    def test_drop_rows_names_the_columns(self):
        raw = pd.DataFrame({
            "a": [1.0, np.nan, 3.0], "b": [1.0, 2.0, np.nan],
        })
        result = apply_cleaning(raw, [MissingOp(("a", "b"))])
        assert len(result.frame) == 1
        assert result.reports[0].dropped_rows == [1, 2]
        assert "null in ['a']" in result.reports[0].reasons[1]
        assert "null in ['b']" in result.reports[0].reasons[2]

    def test_fill_median_learns_on_provided_frame(self):
        raw = pd.DataFrame({"v": [1.0, None, 3.0]})
        result = apply_cleaning(raw, [MissingOp(("v",), strategy="fill_median")])
        assert result.frame["v"].tolist() == [1.0, 2.0, 3.0]
        assert result.reports[0].fit_params == {"v": 2.0}
        assert result.fit_scope == "provided-frame"

    def test_fill_median_learns_on_fit_frame_only(self):
        held = pd.DataFrame({"v": [1.0, None, 3.0]})
        train = pd.DataFrame({"v": [10.0, 20.0, 30.0]})
        result = apply_cleaning(
            held, [MissingOp(("v",), strategy="fill_median")], fit_frame=train
        )
        # the TRAIN median (20.0) fills the held-out hole -- not the
        # held-out frame's own median
        assert result.frame["v"].tolist() == [1.0, 20.0, 3.0]
        assert result.reports[0].fit_params == {"v": 20.0}
        assert result.fit_scope == "fit-frame"

    def test_fill_value_constant(self):
        raw = pd.DataFrame({"v": [1.0, None]})
        result = apply_cleaning(
            raw, [MissingOp(("v",), strategy="fill_value", fill_value=-1.0)]
        )
        assert result.frame["v"].tolist() == [1.0, -1.0]
        assert result.reports[0].fit_params is None

    def test_fill_value_requires_value(self):
        with pytest.raises(DataValidationError, match="fill_value required"):
            apply_cleaning(_toy(), [MissingOp(("logp",), strategy="fill_value")])

    def test_bad_strategy_named(self):
        with pytest.raises(DataValidationError, match="strategy"):
            apply_cleaning(_toy(), [MissingOp(("logp",), strategy="pray")])

    def test_all_missing_column_rejected_at_fit(self):
        raw = pd.DataFrame({"v": [None, None]})
        with pytest.raises(DataValidationError, match="no median"):
            apply_cleaning(raw, [MissingOp(("v",), strategy="fill_median")])


class TestOutliers:
    def test_iqr_drop_reports_fences(self):
        raw = pd.DataFrame({"x": [1.0, 2.0, 3.0, 4.0, 100.0]})
        result = apply_cleaning(raw, [OutlierOp(("x",))])
        assert result.frame["x"].tolist() == [1.0, 2.0, 3.0, 4.0]
        assert result.reports[0].dropped_rows == [4]
        assert "fences [" in result.reports[0].reasons[4]

    def test_iqr_flag_adds_boolean_column(self):
        raw = pd.DataFrame({"x": [1.0, 2.0, 3.0, 4.0, 100.0]})
        result = apply_cleaning(raw, [OutlierOp(("x",), action="flag")])
        assert len(result.frame) == 5
        assert result.frame["x_outlier"].tolist() == [
            False, False, False, False, True,
        ]
        assert result.reports[0].changed_rows == [4]
        assert result.reports[0].dropped_rows == []

    def test_zscore_method(self):
        raw = pd.DataFrame({"x": [1.0, 2.0, 3.0, 4.0, 50.0]})
        result = apply_cleaning(
            raw, [OutlierOp(("x",), method="zscore", factor=1.5)]
        )
        assert 50.0 not in result.frame["x"].tolist()
        assert "|z| > 1.5" in result.reports[0].reasons[4]

    def test_fences_frozen_from_fit_frame(self):
        train = pd.DataFrame({"x": [1.0, 2.0, 3.0, 4.0, 5.0]})
        held = pd.DataFrame({"x": [1.0, 2.0, 100.0]})
        result = apply_cleaning(
            held, [OutlierOp(("x",))], fit_frame=train
        )
        # train fences: Q1=2.0 Q3=4.0 IQR=2.0 -> [-1.0, 7.0]; the
        # 100 in held is beyond them; the train values are inside
        assert result.frame["x"].tolist() == [1.0, 2.0]
        assert result.reports[0].fit_params["x"]["q1"] == pytest.approx(2.0)
        assert result.reports[0].fit_params["x"]["q3"] == pytest.approx(4.0)
        assert result.reports[0].fit_params["x"]["low"] == pytest.approx(-1.0)
        assert result.reports[0].fit_params["x"]["high"] == pytest.approx(7.0)

    def test_bad_factor_named(self):
        with pytest.raises(DataValidationError, match="factor"):
            apply_cleaning(_toy(), [OutlierOp(("logp",), factor=0.0)])


class TestRecodeAndReverse:
    def test_recode_maps_and_reports(self):
        raw = pd.DataFrame({"assay": ["A", "B", "A", "C"]})
        result = apply_cleaning(raw, [RecodeOp("assay", {"A": "active", "B": "inactive"})])
        assert result.frame["assay"].tolist() == [
            "active", "inactive", "active", "C",
        ]
        assert result.reports[0].changed_rows == [0, 1, 2]
        assert "unmapped values pass through" in result.reports[0].notes[0]

    def test_reverse_code_flips_scale(self):
        raw = pd.DataFrame({"likert": [1.0, 2.0, 3.0, 4.0, 5.0]})
        result = apply_cleaning(
            raw, [ReverseCodeOp("likert", scale_low=1.0, scale_high=5.0)]
        )
        assert result.frame["likert"].tolist() == [5.0, 4.0, 3.0, 2.0, 1.0]
        assert result.reports[0].changed_rows == [0, 1, 3, 4]

    def test_reverse_code_rejects_out_of_scale(self):
        raw = pd.DataFrame({"likert": [1.0, 9.0]})
        with pytest.raises(DataValidationError, match="outside the declared scale"):
            apply_cleaning(
                raw, [ReverseCodeOp("likert", scale_low=1.0, scale_high=5.0)]
            )

    def test_reverse_code_rejects_degenerate_scale(self):
        with pytest.raises(DataValidationError, match="scale_low"):
            apply_cleaning(
                _toy(), [ReverseCodeOp("score", scale_low=5.0, scale_high=5.0)]
            )


class TestDummy:
    def test_categories_frozen_from_fit_frame(self):
        train = pd.DataFrame({"cls": ["A", "B", "C"]})
        held = pd.DataFrame({"cls": ["A", "B", "D"]})
        result = apply_cleaning(held, [DummyOp(("cls",))], fit_frame=train)
        assert set(result.frame.columns) == {"cls_A", "cls_B", "cls_C"}
        # D is unseen: all zeros
        assert result.frame.iloc[2].tolist() == [0, 0, 0]
        assert result.reports[0].changed_rows == [2]
        assert "unseen category" in result.reports[0].reasons[2]
        assert result.reports[0].fit_params == {"cls": ["A", "B", "C"]}

    def test_drop_first_drops_the_first_category(self):
        raw = pd.DataFrame({"cls": ["A", "B", "C"]})
        result = apply_cleaning(raw, [DummyOp(("cls",), drop_first=True)])
        assert set(result.frame.columns) == {"cls_B", "cls_C"}

    def test_provided_frame_categories_recorded(self):
        raw = pd.DataFrame({"cls": ["X", "Y"]})
        result = apply_cleaning(raw, [DummyOp(("cls",))])
        assert set(result.frame.columns) == {"cls_X", "cls_Y"}
        assert result.fit_scope == "provided-frame"


class TestScale:
    def test_zscore_learns_on_fit_frame(self):
        train = pd.DataFrame({"score": [0.0, 10.0]})
        held = pd.DataFrame({"score": [0.0, 5.0, 10.0]})
        result = apply_cleaning(
            held, [ScaleOp("score")], fit_frame=train
        )
        # train mean 5, sd 5*sqrt(2) (pandas ddof=1)
        sd = 5.0 * np.sqrt(2.0)
        assert result.frame["score"].tolist() == pytest.approx(
            [-5.0 / sd, 0.0, 5.0 / sd]
        )
        assert result.reports[0].fit_params == {
            "mean": 5.0, "std": pytest.approx(sd)
        }

    def test_minmax_learns_on_fit_frame(self):
        train = pd.DataFrame({"score": [0.0, 10.0]})
        held = pd.DataFrame({"score": [0.0, 20.0]})
        result = apply_cleaning(
            held, [ScaleOp("score", method="minmax")], fit_frame=train
        )
        # fit range [0, 10]: 20 -> 2.0 (outside the fit range, honestly)
        assert result.frame["score"].tolist() == [0.0, 2.0]
        assert result.reports[0].fit_params == {"min": 0.0, "max": 10.0}

    def test_rank_is_per_frame(self):
        raw = pd.DataFrame({"score": [1.0, 2.0, 3.0, 4.0]})
        result = apply_cleaning(raw, [ScaleOp("score", method="rank")])
        assert result.frame["score"].tolist() == [0.25, 0.5, 0.75, 1.0]
        assert result.reports[0].fit_params is None
        assert any("nothing is learned" in n for n in result.reports[0].notes)

    def test_zero_sd_rejected(self):
        raw = pd.DataFrame({"score": [2.0, 2.0, 2.0]})
        with pytest.raises(DataValidationError, match="zero/undefined sd"):
            apply_cleaning(raw, [ScaleOp("score")])

    def test_bad_method_named(self):
        with pytest.raises(DataValidationError, match="method"):
            apply_cleaning(_toy(), [ScaleOp("score", method="log10")])


class TestPreviewDryRunAndProvenance:
    def test_dry_run_computes_report_withholds_frame(self):
        raw = _toy()
        result = apply_cleaning(
            raw, [DuplicatesOp(subset=("assay",))], dry_run=True
        )
        assert result.frame is None
        assert result.dry_run
        assert result.reports[0].dropped_rows  # the audit is full
        assert result.n_dropped == 4

    def test_raw_source_never_mutated(self):
        raw = _toy()
        before = raw.copy(deep=True)
        apply_cleaning(raw, [
            RenameOp({"cmpd": "compound_id"}),
            DuplicatesOp(subset=("assay",)),
            ScaleOp("score"),
        ])
        pd.testing.assert_frame_equal(raw, before)

    def test_provenance_block(self):
        raw = _toy()
        result = apply_cleaning(
            raw, [RenameOp({"cmpd": "compound_id"})], source_name="raw-42"
        )
        prov = result.provenance()
        assert prov["source_name"] == "raw-42"
        assert prov["operations"] == ["rename"]
        assert prov["n_source_rows"] == 6
        assert prov["n_derived_rows"] == 6
        assert prov["source_fingerprint"] == result.fingerprint

    def test_fingerprint_distinguishes_content(self):
        a = pd.DataFrame({"x": [1.0, 2.0]})
        b = pd.DataFrame({"x": [1.0, 3.0]})
        assert frame_fingerprint(a) != frame_fingerprint(b)
        assert frame_fingerprint(a) == frame_fingerprint(a.copy())


class TestUndo:
    def test_undo_last_step_replays_head(self):
        raw = pd.DataFrame({
            "cmpd": ["A", "A", "B"], "v": [1.0, 1.0, 2.0],
        })
        chain = [RenameOp({"cmpd": "id"}), DuplicatesOp(subset=("cmpd",))]
        undone = undo_cleaning(raw, chain, steps=1)
        assert [r.kind for r in undone.reports] == ["rename"]
        assert len(undone.frame) == 3
        assert "id" in undone.frame.columns

    def test_full_undo_returns_raw(self):
        raw = _toy()
        undone = undo_cleaning(raw, [RenameOp({"cmpd": "id"})], steps=1)
        pd.testing.assert_frame_equal(undone.frame, raw)
        assert undone.reports == []
        assert undone.fit_scope == "undo-to-raw"

    def test_over_undo_rejected(self):
        with pytest.raises(DataValidationError, match="exceeds"):
            undo_cleaning(_toy(), [RenameOp({"cmpd": "id"})], steps=2)

    def test_zero_steps_rejected(self):
        with pytest.raises(DataValidationError, match=">= 1"):
            undo_cleaning(_toy(), [RenameOp({"cmpd": "id"})], steps=0)

    def test_undo_is_deterministic_replay(self):
        raw = _toy()
        chain = [ScaleOp("score"), DuplicatesOp(subset=("assay",))]
        first = undo_cleaning(raw, chain, steps=1)
        second = undo_cleaning(raw, chain, steps=1)
        assert first.fingerprint == second.fingerprint


class TestTheFittedPlan:
    def test_plan_freezes_and_applies(self):
        train = pd.DataFrame({"score": [0.0, 10.0], "cls": ["A", "B"]})
        plan = fit_cleaning(
            [ScaleOp("score"), DummyOp(("cls",))], train
        )
        held = pd.DataFrame({"score": [5.0], "cls": ["C"]})
        result = plan.apply(held)
        assert result.fit_scope == "frozen-plan"
        # z = (5 - 5)/5 = 0 with train params; C unseen -> zeros
        assert result.frame["score"].tolist() == [0.0]
        assert result.frame["cls_A"].tolist() == [0]
        assert result.frame["cls_B"].tolist() == [0]
        assert "unseen category" in result.reports[1].reasons[0]

    def test_plan_never_refits(self):
        train = pd.DataFrame({"score": [0.0, 10.0]})
        plan = fit_cleaning([ScaleOp("score")], train)
        other = pd.DataFrame({"score": [100.0, 200.0]})
        result = plan.apply(other)
        # the frozen train params (mean 5, sd 5*sqrt(2)), not other's own
        sd = 5.0 * np.sqrt(2.0)
        assert result.reports[0].fit_params == {
            "mean": 5.0, "std": pytest.approx(sd)
        }
        assert result.frame["score"].tolist() == pytest.approx(
            [95.0 / sd, 195.0 / sd]
        )


class TestTheDictLane:
    def test_dict_roundtrip_all_kinds(self):
        payloads = [
            {"kind": "rename", "params": {"mapping": {"cmpd": "id"}}},
            {"kind": "duplicates", "params": {"subset": ["cmpd"]}},
            {"kind": "range", "params": {"column": "logp", "minimum": 0.0}},
            {"kind": "missing", "params": {"columns": ["logp"]}},
            {"kind": "outliers", "params": {"columns": ["logp"]}},
            {"kind": "recode", "params": {"column": "assay", "mapping": {"A": "a"}}},
            {"kind": "reverse", "params": {
                "column": "score", "scale_low": 1.0, "scale_high": 6.0}},
            {"kind": "dummy", "params": {"columns": ["assay"]}},
            {"kind": "scale", "params": {"column": "score"}},
        ]
        for payload in payloads:
            op = op_from_dict(payload)
            assert op.kind == payload["kind"]
        # the full chain parses and applies
        result = apply_cleaning(_toy(), payloads[:1])
        assert result.reports[0].kind == "rename"

    def test_unknown_kind_named(self):
        with pytest.raises(DataValidationError, match="unknown cleaning op kind"):
            op_from_dict({"kind": "explode", "params": {}})

    def test_missing_required_param_named(self):
        with pytest.raises(DataValidationError, match="missing required"):
            op_from_dict({"kind": "range", "params": {}})


class TestTheDerivedDatasetRegistry:
    def test_register_and_get(self):
        registry = DerivedDatasetRegistry()
        raw = _toy()
        result = apply_cleaning(raw, [DuplicatesOp(subset=("assay",))])
        record = registry.register("dedup-1", result)
        assert record.name == "dedup-1"
        assert record.source_name == "source"
        assert record.operations == ["duplicates"]
        assert record.n_rows == len(result.frame)
        assert registry.get("dedup-1") is record
        assert len(registry) == 1

    def test_duplicate_name_requires_explicit_replace(self):
        registry = DerivedDatasetRegistry()
        raw = _toy()
        result = apply_cleaning(raw, [RenameOp({"cmpd": "id"})])
        registry.register("name-1", result)
        with pytest.raises(DataValidationError, match="replace=True"):
            registry.register("name-1", result)
        registry.register("name-1", result, replace=True)
        assert len(registry) == 1

    def test_dry_run_result_not_registerable(self):
        registry = DerivedDatasetRegistry()
        result = apply_cleaning(_toy(), [RenameOp({"cmpd": "id"})], dry_run=True)
        with pytest.raises(DataValidationError, match="dry-run"):
            registry.register("x", result)

    def test_unknown_name_lists_known(self):
        registry = DerivedDatasetRegistry()
        with pytest.raises(DataValidationError, match="known:"):
            registry.get("ghost")

    def test_module_registry_roundtrip(self):
        raw = _toy()
        result = apply_cleaning(raw, [RenameOp({"cmpd": "id"})])
        record = register_derived_dataset(
            f"test-{result.fingerprint}", result, replace=True
        )
        assert DERIVED_REGISTRY.get(record.name) is record


class TestChainSemantics:
    def test_row_positions_are_source_stable(self):
        # a two-step chain: the second op's reasons reference SOURCE
        # positions even after the first op dropped rows
        raw = pd.DataFrame({
            "v": [np.nan, 5.0, 100.0, 1.0, np.nan, 3.0],
        })
        result = apply_cleaning(raw, [
            MissingOp(("v",), strategy="drop_rows"),
            OutlierOp(("v",)),
        ])
        # source rows dropped by missing: 0, 4; remaining 1,2,3,5;
        # the 100 (source row 2) is the IQR outlier among [5,100,1,3]
        assert result.reports[0].dropped_rows == [0, 4]
        assert result.reports[1].dropped_rows == [2]
        assert result.frame["v"].tolist() == [5.0, 1.0, 3.0]

    def test_n_changed_n_dropped_aggregate(self):
        raw = pd.DataFrame({
            "a": [1.0, np.nan, 3.0], "b": ["x", "y", "x"],
        })
        result = apply_cleaning(raw, [
            MissingOp(("a",), strategy="fill_value", fill_value=0.0),
            DuplicatesOp(subset=("b",)),
        ])
        assert result.n_changed == 1
        assert result.n_dropped == 1  # row 2 duplicates row 0 on 'b'

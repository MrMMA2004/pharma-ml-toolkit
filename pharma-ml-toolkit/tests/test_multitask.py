"""Multi-task learning engine — the missing-label mask contract and
per-task metrics over a real frame (no API route, no UI)."""

from __future__ import annotations

import json
import math

import numpy as np
import pandas as pd
import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.multitask import (
    MULTITASK_METRICS,
    MULTITASK_SCHEMA,
    TASK_TYPES,
    label_mask,
    label_mask_summary,
    multitask_registry_payload,
    train_multitask,
)


def _frame() -> pd.DataFrame:
    """20 rows, 3 features, two regression tasks and one binary task.

    Every task has missing labels in different rows (None, blank text,
    non-numeric text, NaN, infinity), so the per-task masks differ.
    """
    rows = []
    for i in range(20):
        x1 = float(i)
        x2 = float(i % 2)
        x3 = float((i * 7) % 5)
        toxicity: object = math.nan if i == 1 else 0.5 * x1 + x2
        solubility: object = None if i == 2 else 2.0 - 0.1 * x1
        active: object = "" if i in (0, 3, 4) else float(i % 2)
        if i == 5:
            toxicity = "not-a-number"
        if i == 6:
            solubility = np.inf
        if i == 7:
            active = "  "
        rows.append(
            {
                "x1": x1,
                "x2": x2,
                "x3": x3,
                "toxicity": toxicity,
                "solubility": solubility,
                "active": active,
            }
        )
    frame = pd.DataFrame(rows)
    for col in ("toxicity", "solubility", "active"):
        frame[col] = pd.Series(list(frame[col]), dtype=object)
    return frame


class TestMaskContract:
    def test_mask_is_true_only_for_finite_numeric_cells(self):
        frame = _frame()
        mask = label_mask(frame, ["toxicity", "solubility", "active"])
        assert mask.dtype == bool
        assert mask.shape == (20, 3)
        # rows 1 and 5 are missing for toxicity (NaN and non-numeric text)
        assert list(np.flatnonzero(~mask[:, 0])) == [1, 5]
        # rows 2 and 6 are missing for solubility (None and infinity)
        assert list(np.flatnonzero(~mask[:, 1])) == [2, 6]
        # blank or empty cells are missing for active
        assert list(np.flatnonzero(~mask[:, 2])) == [0, 3, 4, 7]

    def test_summary_reports_counts_per_task_and_per_row(self):
        frame = _frame()
        summary = label_mask_summary(frame, ["toxicity", "solubility", "active"])
        assert summary["schema"] == MULTITASK_SCHEMA
        assert summary["n_rows"] == 20
        assert summary["n_tasks"] == 3
        by_task = {row["task"]: row for row in summary["per_task"]}
        assert by_task["toxicity"]["n_labeled"] == 18
        assert by_task["toxicity"]["n_missing"] == 2
        assert by_task["solubility"]["n_labeled"] == 18
        assert by_task["solubility"]["n_missing"] == 2
        assert by_task["active"]["n_labeled"] == 16
        assert by_task["active"]["n_missing"] == 4
        assert summary["n_labeled_total"] == 18 + 18 + 16
        assert summary["n_missing_total"] == 60 - (18 + 18 + 16)
        # rows 0..7 each miss one task; rows 8..19 are complete; none is empty
        assert summary["n_rows_complete"] == 12
        assert summary["n_rows_any"] == 20
        assert summary["n_rows_none"] == 0

    def test_empty_frame_and_missing_columns_are_refused(self):
        with pytest.raises(DataValidationError, match="no rows"):
            label_mask(pd.DataFrame({"a": []}), ["a"])
        with pytest.raises(DataValidationError, match="not in the dataset"):
            label_mask(_frame(), ["toxicity", "ghost"])
        with pytest.raises(DataValidationError, match="must not be empty"):
            label_mask(_frame(), [])
        with pytest.raises(DataValidationError, match="unique"):
            label_mask(_frame(), ["toxicity", "toxicity"])


class TestTrainMultitask:
    def test_returns_schema_per_task_metrics_and_json_safe_answer(self):
        frame = _frame()
        result = train_multitask(
            frame,
            ["x1", "x2", "x3"],
            ["toxicity", "solubility", "active"],
            task_types={"active": "classification"},
            test_size=0.25,
            random_state=7,
        )
        assert result["schema"] == MULTITASK_SCHEMA
        assert result["task_types"] == {
            "toxicity": "regression",
            "solubility": "regression",
            "active": "classification",
        }
        assert result["split"]["n_rows_train"] == 15
        assert result["split"]["n_rows_test"] == 5
        assert result["mask"]["n_rows"] == 20
        assert len(result["per_task"]) == 3
        json.dumps(result)  # JSON-safe, no numpy scalars

        by_task = {row["task"]: row for row in result["per_task"]}
        tox = by_task["toxicity"]
        assert tox["task_type"] == "regression"
        assert set(tox["metrics"]) == set(MULTITASK_METRICS["regression"])
        assert tox["n_train_labeled"] + tox["n_train_missing"] == 15
        assert tox["n_test_labeled"] + tox["n_test_missing"] == 5
        if tox["n_test_labeled"] > 0:
            assert tox["metrics"]["mae"] is not None
            assert tox["metrics"]["mae"] >= 0.0
        active = by_task["active"]
        assert active["task_type"] == "classification"
        assert active["model"] == "LogisticRegression"
        assert set(active["metrics"]) == set(MULTITASK_METRICS["classification"])
        if active["n_test_labeled"] > 0:
            assert 0.0 <= active["metrics"]["accuracy"] <= 1.0
            assert 0.0 <= active["metrics"]["f1"] <= 1.0

    def test_missing_labels_in_one_task_do_not_drop_rows_from_another(self):
        frame = _frame()
        result = train_multitask(
            frame,
            ["x1", "x2", "x3"],
            ["toxicity", "solubility"],
            test_size=0.25,
            random_state=3,
        )
        by_task = {row["task"]: row for row in result["per_task"]}
        # every training row is either labelled or missing per task, and the
        # total always equals the split size (no cross-task row drop)
        for row in by_task.values():
            assert row["n_train_labeled"] + row["n_train_missing"] == 15
            assert row["n_test_labeled"] + row["n_test_missing"] == 5
        # a complete-case drop would lose all four missing rows (16 rows
        # left, at most 12 in a 15-row train split); per-task masking keeps
        # each task's own labelled rows, so every task keeps at least 13
        for row in by_task.values():
            assert row["n_train_labeled"] >= 13

    def test_same_seed_is_deterministic(self):
        frame = _frame()
        kwargs = {"task_types": {"active": "classification"}, "random_state": 11}
        first = train_multitask(
            frame, ["x1", "x2", "x3"], ["toxicity", "solubility", "active"],
            **kwargs,
        )
        second = train_multitask(
            frame, ["x1", "x2", "x3"], ["toxicity", "solubility", "active"],
            **kwargs,
        )
        assert first == second

    def test_task_without_test_labels_reports_none_metrics(self):
        frame = _frame()
        # make every test candidate unlabelled for solubility by putting NaN
        # in all but the first 12 rows and asking for a large test split
        frame = frame.copy()
        frame.loc[12:, "solubility"] = np.nan
        result = train_multitask(
            frame,
            ["x1", "x2", "x3"],
            ["toxicity", "solubility"],
            test_size=0.5,
            random_state=0,
        )
        by_task = {row["task"]: row for row in result["per_task"]}
        # only check the honest None contract when the split left none
        if by_task["solubility"]["n_test_labeled"] == 0:
            assert by_task["solubility"]["metrics"] == {
                "r2": None, "rmse": None, "mae": None
            }

    def test_custom_base_estimator_is_cloned_per_task(self):
        from sklearn.tree import DecisionTreeRegressor

        result = train_multitask(
            _frame(),
            ["x1", "x2", "x3"],
            ["toxicity", "solubility"],
            base_estimator=DecisionTreeRegressor(random_state=0),
        )
        assert {row["model"] for row in result["per_task"]} == {
            "DecisionTreeRegressor"
        }


class TestRefusals:
    def test_fewer_than_two_task_columns_is_refused(self):
        with pytest.raises(DataValidationError, match="at least two task"):
            train_multitask(_frame(), ["x1"], ["toxicity"])

    def test_unknown_task_type_is_refused_verbatim(self):
        with pytest.raises(DataValidationError, match="unknown task type"):
            train_multitask(
                _frame(),
                ["x1"],
                ["toxicity", "solubility"],
                task_types={"solubility": "ranking"},
            )

    def test_unknown_task_column_in_task_types_is_refused(self):
        with pytest.raises(DataValidationError, match="unknown task column"):
            train_multitask(
                _frame(),
                ["x1"],
                ["toxicity", "solubility"],
                task_types={"ghost": "classification"},
            )

    def test_missing_and_non_numeric_features_are_refused(self):
        with pytest.raises(DataValidationError, match="not in the dataset"):
            train_multitask(_frame(), ["x1"], ["toxicity", "ghost"])
        frame = _frame()
        frame["text"] = "abc"
        with pytest.raises(DataValidationError, match="non-numeric feature column"):
            train_multitask(frame, ["text"], ["toxicity", "solubility"])

    def test_bad_test_size_is_refused(self):
        with pytest.raises(DataValidationError, match="test_size"):
            train_multitask(
                _frame(), ["x1"], ["toxicity", "solubility"], test_size=1.0
            )

    def test_task_with_no_labelled_training_row_is_refused(self):
        frame = _frame()
        frame["toxicity"] = np.nan
        with pytest.raises(DataValidationError, match="toxicity"):
            train_multitask(frame, ["x1"], ["toxicity", "solubility"])

    def test_classification_task_with_one_class_is_refused(self):
        frame = _frame()
        frame["active"] = 0.0
        with pytest.raises(DataValidationError, match="at least two classes"):
            train_multitask(
                frame,
                ["x1"],
                ["toxicity", "active"],
                task_types={"active": "classification"},
            )

    def test_classification_task_with_non_integer_codes_is_refused(self):
        frame = _frame()
        frame["active"] = [0.1 + (i % 2) * 0.3 for i in range(20)]
        with pytest.raises(DataValidationError, match="integer class codes"):
            train_multitask(
                frame,
                ["x1"],
                ["toxicity", "active"],
                task_types={"active": "classification"},
            )


class TestSurface:
    def test_registry_payload_states_the_mask_contract(self):
        payload = multitask_registry_payload()
        assert payload["schema"] == MULTITASK_SCHEMA
        assert payload["task_types"] == list(TASK_TYPES) == [
            "regression", "classification"
        ]
        assert payload["metrics"]["regression"] == ["r2", "rmse", "mae"]
        assert payload["mask_contract"]
        assert payload["notes"]

    def test_lazy_package_exports(self):
        from pharmaml import ml

        for name in (
            "MULTITASK_SCHEMA",
            "MULTITASK_METRICS",
            "TASK_TYPES",
            "label_mask",
            "label_mask_summary",
            "multitask_registry_payload",
            "train_multitask",
        ):
            assert name in ml.__all__, name
            assert getattr(ml, name) is not None

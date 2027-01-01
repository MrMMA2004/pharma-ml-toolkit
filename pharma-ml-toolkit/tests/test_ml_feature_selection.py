"""part25 §6 Phase 3 items 21/22/23 — the leakage-safe Top-K lane.

The contract under test:

* **Item 21** — supervised selection (ANOVA F / mutual information) is
  fit INSIDE each CV fold: the selector never sees the held-out fold's
  target.  The leakage probe below constructs two features whose
  predictive power lives in opposite halves of the data — a global
  prefit selector would pick the same set everywhere, the fold-aware
  lane picks DIFFERENT sets per fold (the proof the selection is
  fold-fit, not full-data prefit).
* **Item 22** — without a target ONLY unsupervised methods (variance /
  redundancy) are legal; a supervised method with ``y=None`` is a
  typed rejection, and unsupervised reports never claim predictive
  relevance.
* **Item 23** — the report persists the provenance: method, k, seed,
  feature ids, selected columns, per-fold ranks/scores, engine version.
* §7.1 — k out of range (``k <= 0``, ``k > n_features``), bool k, and
  unknown methods are typed rejections; nothing is silently clamped.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.feature_selection import (
    FoldAwareTopK,
    top_k_report,
)


def _frame(rows: int = 24, features: int = 6, seed: int = 0) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    return pd.DataFrame(
        rng.normal(size=(rows, features)),
        columns=[f"f{i}" for i in range(features)],
    )


class TestFoldAwareTopKTransformer:
    def test_fit_selects_k_and_transform_slices(self):
        X = _frame()
        y = pd.Series([0, 1] * 12)
        sel = FoldAwareTopK(k=2, method="f_classif", random_state=0)
        X_t = sel.fit_transform(X, y)
        assert X_t.shape == (24, 2)
        assert list(X_t.columns) == list(sel.selected_)

    def test_pipeline_composition_is_cv_safe(self):
        from sklearn.linear_model import LogisticRegression
        from sklearn.model_selection import cross_val_score
        from sklearn.pipeline import Pipeline

        X = _frame(rows=40)
        y = pd.Series([0, 1] * 20)
        pipe = Pipeline(
            [
                ("select", FoldAwareTopK(k=2, method="f_classif")),
                ("clf", LogisticRegression()),
            ]
        )
        # the selector is a pipeline STEP: cross_val_score refits it on
        # every train fold — the leakage-safe composition by construction
        scores = cross_val_score(pipe, X, y, cv=3)
        assert len(scores) == 3

    def test_k_validation_on_the_transformer(self):
        X = _frame()
        y = pd.Series([0, 1] * 12)
        with pytest.raises(DataValidationError, match="k"):
            FoldAwareTopK(k=0).fit(X, y)
        with pytest.raises(DataValidationError, match="k"):
            FoldAwareTopK(k=99).fit(X, y)
        with pytest.raises(DataValidationError, match="bool"):
            FoldAwareTopK(k=True).fit(X, y)


class TestLeakageProbe:
    def _probe_frame(self) -> tuple[pd.DataFrame, pd.Series]:
        # feature A carries the target in the FIRST half only; feature
        # B in the SECOND half only; the rest is noise.  Fold 1 (rows
        # 0-11) must select A; fold 2 (rows 12-23) must select B.
        rows = 24
        y = pd.Series([0, 1, 0, 1] * (rows // 4))
        rng = np.random.default_rng(7)
        a = pd.Series(rng.normal(size=rows))
        b = pd.Series(rng.normal(size=rows))
        a.iloc[:12] = y.iloc[:12] + rng.normal(scale=0.01, size=12)
        b.iloc[12:] = y.iloc[12:] + rng.normal(scale=0.01, size=12)
        X = pd.DataFrame(
            {
                "signal_first_half": a,
                "signal_second_half": b,
                **{f"noise_{i}": rng.normal(size=rows) for i in range(4)},
            }
        )
        return X, y

    def test_supervised_selection_is_fold_fit_not_global(self):
        X, y = self._probe_frame()
        report = top_k_report(
            X, y, k=1, method="f_classif", cv=2, random_state=0
        )
        per_fold = report["per_fold"]
        assert len(per_fold) == 2
        # sklearn KFold semantics: fold 0 TRAINS on rows 12-23 (the
        # first chunk is its held-out side) — so fold 0's fold-fit
        # winner is the second-half signal, fold 1's the first-half one
        assert per_fold[0]["selected"] == ["signal_second_half"]
        assert per_fold[1]["selected"] == ["signal_first_half"]
        # the stable set (selected in EVERY fold) is honestly empty
        assert report["selected_columns"] == []
        # frequency-ranked candidates are still reported honestly
        freq = {c["feature"]: c["folds_selected"] for c in report["frequency"]}
        assert freq["signal_first_half"] == 1
        assert freq["signal_second_half"] == 1

    def test_global_prefit_would_have_been_the_leak(self):
        # the counterfactual this lane exists to prevent: selecting on
        # the FULL frame mixes both halves' signal into one ranking
        # (the classic selection-before-split leakage).
        X, y = self._probe_frame()
        from sklearn.feature_selection import f_classif

        scores, _ = f_classif(X.to_numpy(), y.to_numpy())
        ranking = list(X.columns[np.argsort(scores)[::-1]])
        assert ranking[0] in {"signal_first_half", "signal_second_half"}
        # ...and that global winner differs from at least one fold's
        # fold-fit winner (the leak the probe pins)
        report = top_k_report(X, y, k=1, method="f_classif", cv=2, random_state=0)
        fold_winners = {pf["selected"][0] for pf in report["per_fold"]}
        assert fold_winners != {ranking[0]}


class TestTaskAwareFoldProtocol:
    def test_classification_uses_stratified_folds_and_keeps_all_feature_scores(self):
        rng = np.random.default_rng(42)
        y = pd.Series([0, 1] * 30, name="activity")
        signal = y.to_numpy(dtype=float) + rng.normal(0, 0.05, len(y))
        X = pd.DataFrame({
            "signal": signal,
            "noise_a": rng.normal(size=len(y)),
            "noise_b": rng.normal(size=len(y)),
        })
        report = top_k_report(
            X, y, k=1, method="f_classif", cv=5,
            random_state=42, task="classification",
        )

        assert report["task"] == "classification"
        assert report["split_strategy"] == "StratifiedKFold"
        assert report["scores"].keys() == set(X.columns)
        assert report["score_spread"].keys() == set(X.columns)
        assert len(report["per_fold"]) == 5
        for fold in report["per_fold"]:
            assert fold["train_rows"] == 48
            assert fold["validation_rows"] == 12
            assert set(fold["scores"]) == set(X.columns)
            assert len(fold["train_indices_sha256"]) == 64
            assert len(fold["validation_indices_sha256"]) == 64
            assert len(fold["split_sha256"]) == 64
            assert "train_indices" not in fold
            assert "validation_indices" not in fold

    def test_regression_uses_kfold_and_rejects_classification_only_score(self):
        rng = np.random.default_rng(8)
        X = pd.DataFrame(rng.normal(size=(60, 4)), columns=list("abcd"))
        y = pd.Series(X["a"].to_numpy() * 2 + rng.normal(0, 0.1, 60))
        report = top_k_report(
            X, y, k=2, method="mutual_info", cv=4,
            random_state=4, task="regression",
        )
        assert report["task"] == "regression"
        assert report["split_strategy"] == "KFold"
        assert len(report["per_fold"]) == 4
        with pytest.raises(DataValidationError, match="classification task"):
            top_k_report(
                X, y, k=2, method="f_classif", cv=4,
                task="regression",
            )

    def test_stratified_folds_reject_a_class_smaller_than_cv(self):
        rng = np.random.default_rng(2)
        X = pd.DataFrame(rng.normal(size=(20, 3)), columns=list("abc"))
        y = pd.Series([0] * 17 + [1] * 3)
        with pytest.raises(DataValidationError, match="each class.*at least cv"):
            top_k_report(
                X, y, k=1, method="f_classif", cv=4,
                task="classification",
            )


class TestUnsupervisedLane:
    def test_variance_without_target(self):
        X = _frame(rows=30, seed=3)
        X["wide"] = np.random.default_rng(1).normal(scale=50, size=30)
        report = top_k_report(X, None, k=2, method="variance")
        assert report["method"] == "variance"
        assert report["claims_predictive_relevance"] is False
        assert "wide" in report["selected_columns"]

    @pytest.mark.parametrize("method", ["variance", "redundancy"])
    def test_unsupervised_frequency_is_one_full_frame_pass(self, method):
        X = _frame(rows=40, features=6, seed=9)
        report = top_k_report(X, None, k=2, method=method)
        frequency = {
            row["feature"]: row["folds_selected"]
            for row in report["frequency"]
        }
        assert set(frequency) == set(X.columns)
        assert set(frequency.values()) <= {0, 1}
        assert {
            name for name, count in frequency.items() if count == 1
        } == set(report["selected_columns"])

    def test_redundancy_prunes_correlated_copies(self):
        rng = np.random.default_rng(5)
        base = rng.normal(size=40)
        X = pd.DataFrame(
            {
                "base": base,
                "base_copy": base * 1.0 + 1e-9,  # ~perfect correlation
                "other": rng.normal(size=40),
            }
        )
        report = top_k_report(X, None, k=2, method="redundancy")
        selected = set(report["selected_columns"])
        assert "base" in selected
        assert not ({"base", "base_copy"} <= selected)

    def test_redundancy_may_return_fewer_than_k(self):
        rng = np.random.default_rng(6)
        base = rng.normal(size=30)
        X = pd.DataFrame({"a": base, "b": base + 1e-9, "c": base + 2e-9})
        report = top_k_report(X, None, k=3, method="redundancy")
        assert len(report["selected_columns"]) < 3
        assert report.get("fewer_than_k_reason")

    def test_supervised_with_no_target_is_rejected(self):
        X = _frame()
        with pytest.raises(DataValidationError, match="target"):
            top_k_report(X, None, k=2, method="f_classif")


class TestValidationAndProvenance:
    def test_k_out_of_range_rejected(self):
        X, y = _frame(), pd.Series([0, 1] * 12)
        with pytest.raises(DataValidationError, match="k"):
            top_k_report(X, y, k=0, method="f_classif")
        with pytest.raises(DataValidationError, match="k"):
            top_k_report(X, y, k=100, method="f_classif")

    def test_unknown_method_rejected(self):
        X, y = _frame(), pd.Series([0, 1] * 12)
        with pytest.raises(DataValidationError, match="method"):
            top_k_report(X, y, k=2, method="chi2_magic")

    def test_provenance_keys_ride_the_report(self):
        import pharmaml

        X, y = _frame(), pd.Series([0, 1] * 12)
        report = top_k_report(
            X, y, k=2, method="mutual_info", cv=3, random_state=11
        )
        for key in (
            "method", "k", "random_state", "feature_ids",
            "selected_columns", "engine_version", "cv",
        ):
            assert key in report, key
        assert report["feature_ids"] == list(X.columns)
        assert report["engine_version"] == pharmaml.__version__
        assert report["random_state"] == 11
        assert len(report["per_fold"]) == 3
        for fold in report["per_fold"]:
            assert fold["scores"], "per-fold ranks/scores must persist"

    def test_unsupervised_provenance_too(self):
        X = _frame()
        report = top_k_report(X, None, k=2, method="variance", random_state=4)
        assert report["engine_version"]
        assert report["feature_ids"] == list(X.columns)
        assert report["scores"], "variance scores must persist"

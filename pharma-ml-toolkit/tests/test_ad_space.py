"""part30 Phase 4 — the AD feature space (model space vs AD space).

The reported defect: a model trained on 1000 features hits the AD
engine's own 50-feature cap — a BLANKET model-level blocker.

The contract under test (the master prompt's four points):

* **separation** — the predictive model keeps its full original
  ordered feature matrix; the AD methods run in a reproducible,
  leakage-safe AD feature space (subset / PCA projection fitted on
  TRAINING rows only);
* **persistence** — the fitted AD space describes itself (exact
  columns/order, transformation kind, fitted parameters, training
  identity digest, method cap);
* **parity** — the SAME fitted transformation is applied to training
  and query rows; column order is enforced exactly; non-finite
  values are refused;
* **per-method caps** — the cap is a method-level constraint (the
  raw-matrix paste lane), never a blanket model-level blocker.
"""

from __future__ import annotations

import hashlib

import numpy as np
import pandas as pd
import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.ad_space import (
    AD_METHOD_CAP,
    AdSpaceModel,
    AdSpaceSpec,
    fit_ad_space,
)

#: the realistic high-dimensional width (Morgan/descriptor class)
_WIDE = 1000


def _frame(rng: np.random.Generator, rows: int, cols: int,
           prefix: str = "f") -> pd.DataFrame:
    return pd.DataFrame(
        rng.normal(size=(rows, cols)),
        columns=[f"{prefix}{i}" for i in range(cols)],
    )


def _digest(matrix: np.ndarray) -> str:
    return hashlib.sha256(
        np.ascontiguousarray(matrix, dtype=float).tobytes()
    ).hexdigest()


# ----------------------------------------------------------- subset lane

class TestSubsetAdSpace:

    def test_subset_selects_exact_columns_in_given_order(self):
        train = _frame(np.random.default_rng(0), 30, 6)
        spec = AdSpaceSpec(kind="subset", features=["f3", "f0"])
        ad = fit_ad_space(train, spec)
        projected = ad.transform(train)
        assert projected.shape == (30, 2)
        np.testing.assert_allclose(projected, train[["f3", "f0"]].to_numpy())

    def test_subset_up_to_the_method_cap(self):
        cols = AD_METHOD_CAP
        train = _frame(np.random.default_rng(1), 40, cols + 4)
        spec = AdSpaceSpec(
            kind="subset", features=[f"f{i}" for i in range(cols)]
        )
        ad = fit_ad_space(train, spec)
        assert ad.ad_dimension == cols
        assert ad.transform(train).shape == (40, cols)

    def test_subset_over_the_cap_is_refused(self):
        train = _frame(np.random.default_rng(2), 40, 60)
        spec = AdSpaceSpec(
            kind="subset", features=[f"f{i}" for i in range(AD_METHOD_CAP + 1)]
        )
        with pytest.raises(DataValidationError) as err:
            fit_ad_space(train, spec)
        assert "50" in str(err.value)

    def test_subset_unknown_feature_is_refused(self):
        train = _frame(np.random.default_rng(3), 30, 4)
        spec = AdSpaceSpec(kind="subset", features=["f0", "nope"])
        with pytest.raises(DataValidationError) as err:
            fit_ad_space(train, spec)
        assert "nope" in str(err.value)

    def test_subset_duplicate_feature_is_refused(self):
        train = _frame(np.random.default_rng(4), 30, 4)
        spec = AdSpaceSpec(kind="subset", features=["f0", "f0"])
        with pytest.raises(DataValidationError) as err:
            fit_ad_space(train, spec)
        assert "duplicate" in str(err.value).lower()

    def test_subset_empty_is_refused(self):
        train = _frame(np.random.default_rng(5), 30, 4)
        spec = AdSpaceSpec(kind="subset", features=[])
        with pytest.raises(DataValidationError):
            fit_ad_space(train, spec)


# ------------------------------------------------------------- pca lane

class TestPcaAdSpace:

    def test_pca_projects_train_and_query_with_the_same_fit(self):
        rng = np.random.default_rng(6)
        train = _frame(rng, 60, 12)
        spec = AdSpaceSpec(kind="pca", n_components=4)
        ad = fit_ad_space(train, spec)
        train_p = ad.transform(train)
        query = train.iloc[:5].copy()
        query_p = ad.transform(query)
        assert train_p.shape == (60, 4)
        assert query_p.shape == (5, 4)
        # parity: the SAME fitted transform on the shared rows
        np.testing.assert_allclose(query_p, train_p[:5])

    def test_pca_fitted_parameters_come_from_training_rows_only(self):
        rng = np.random.default_rng(7)
        train = _frame(rng, 80, 10)
        spec = AdSpaceSpec(kind="pca", n_components=3)
        ad = fit_ad_space(train, spec)
        # the fitted mean/std must equal the TRAINING statistics alone
        expected_mean = train.to_numpy().mean(axis=0)
        expected_std = train.to_numpy().std(axis=0)
        expected_std[expected_std == 0.0] = 1.0
        np.testing.assert_allclose(ad.fitted_mean, expected_mean, rtol=1e-12)
        np.testing.assert_allclose(ad.fitted_scale, expected_std, rtol=1e-12)

    def test_pca_transform_is_row_local(self):
        """Leakage probe: a query row's projection never depends on the
        other query rows (the fit is frozen at fit time)."""
        rng = np.random.default_rng(8)
        train = _frame(rng, 50, 8)
        ad = fit_ad_space(train, AdSpaceSpec(kind="pca", n_components=3))
        a = _frame(np.random.default_rng(9), 4, 8)
        b = pd.concat([a.iloc[:2], _frame(np.random.default_rng(10), 2, 8)])
        proj_a = ad.transform(a)
        proj_b = ad.transform(b)
        np.testing.assert_allclose(proj_a[:2], proj_b[:2])

    def test_pca_variance_ratio_is_reported_and_bounded(self):
        train = _frame(np.random.default_rng(11), 70, 9)
        ad = fit_ad_space(train, AdSpaceSpec(kind="pca", n_components=3))
        ratios = ad.explained_variance
        assert len(ratios) == 3
        assert all(0.0 <= r <= 1.0 for r in ratios)
        # standardized isotropic noise: the components split the
        # variance near 1/9 (the top biased up by the small-sample
        # eigenvalue spread — the Marchenko-Pastur window)
        assert np.mean(ratios) == pytest.approx(1.0 / 9.0, abs=0.05)
        assert ratios[0] > ratios[1] >= ratios[2] - 1e-12

    def test_pca_n_components_bounds(self):
        train = _frame(np.random.default_rng(12), 30, 10)
        for bad in (0, -1, 11, 31):
            with pytest.raises(DataValidationError):
                fit_ad_space(
                    train, AdSpaceSpec(kind="pca", n_components=bad)
                )

    def test_pca_handles_constant_column(self):
        rng = np.random.default_rng(13)
        train = _frame(rng, 40, 5)
        train["const"] = 7.5
        ad = fit_ad_space(train, AdSpaceSpec(kind="pca", n_components=2))
        out = ad.transform(train)
        assert out.shape == (40, 2)
        assert np.isfinite(out).all()


# ------------------------------------------------------------- auto lane

class TestAutoAdSpace:

    def test_auto_full_space_when_within_cap(self):
        train = _frame(np.random.default_rng(14), 30, 12)
        ad = fit_ad_space(train, None)
        assert ad.kind == "full"
        assert ad.ad_dimension == 12
        np.testing.assert_allclose(ad.transform(train), train.to_numpy())

    def test_auto_projects_when_over_cap(self):
        train = _frame(np.random.default_rng(15), 60, _WIDE)
        ad = fit_ad_space(train, None)
        assert ad.kind == "pca"
        assert ad.ad_dimension <= AD_METHOD_CAP
        assert ad.transform(train).shape == (60, ad.ad_dimension)

    def test_auto_pca_default_components_respect_rows(self):
        # fewer rows than the default component count — bounded to
        # min(rows, cap)
        train = _frame(np.random.default_rng(16), 12, _WIDE)
        ad = fit_ad_space(train, None)
        assert ad.ad_dimension <= 12


# --------------------------------------------------------- schema guards

class TestTransformGuards:

    def test_reordered_query_columns_are_refused(self):
        train = _frame(np.random.default_rng(17), 30, 5)
        ad = fit_ad_space(train, None)
        bad = train[list(reversed(train.columns))]
        with pytest.raises(DataValidationError) as err:
            fit_space_transform(ad, bad)
        assert "order" in str(err.value).lower()

    def test_extra_query_column_is_refused(self):
        train = _frame(np.random.default_rng(18), 30, 5)
        ad = fit_ad_space(train, None)
        extra = train.assign(f5=1.0)
        with pytest.raises(DataValidationError):
            fit_space_transform(ad, extra)

    def test_missing_query_column_is_refused(self):
        train = _frame(np.random.default_rng(19), 30, 5)
        ad = fit_ad_space(train, None)
        with pytest.raises(DataValidationError):
            fit_space_transform(ad, train.drop(columns=["f2"]))

    def test_nan_query_is_refused(self):
        train = _frame(np.random.default_rng(20), 30, 5)
        ad = fit_ad_space(train, None)
        bad = train.copy()
        bad.iloc[0, 0] = np.nan
        with pytest.raises(DataValidationError) as err:
            fit_space_transform(ad, bad)
        assert "nan" in str(err.value).lower()

    def test_inf_query_is_refused(self):
        train = _frame(np.random.default_rng(21), 30, 5)
        ad = fit_ad_space(train, None)
        bad = train.copy()
        bad.iloc[2, 3] = np.inf
        with pytest.raises(DataValidationError):
            fit_space_transform(ad, bad)

    def test_array_width_mismatch_is_refused(self):
        train = _frame(np.random.default_rng(22), 30, 5)
        ad = fit_ad_space(train, None)
        with pytest.raises(DataValidationError):
            fit_space_transform(ad, np.ones((4, 6)))

    def test_subset_transform_matches_selection_on_query(self):
        train = _frame(np.random.default_rng(23), 30, 6)
        ad = fit_ad_space(train, AdSpaceSpec(kind="subset", features=["f5", "f1"]))
        query = _frame(np.random.default_rng(24), 3, 6)
        out = ad.transform(query)
        np.testing.assert_allclose(out, query[["f5", "f1"]].to_numpy())


def fit_space_transform(ad: AdSpaceModel, X) -> np.ndarray:
    return ad.transform(X)


# ------------------------------------------------------- persistence

class TestPersistence:

    def test_describe_carries_the_full_contract(self):
        rng = np.random.default_rng(25)
        train = _frame(rng, 50, 60)
        digest = _digest(train.to_numpy())
        ad = fit_ad_space(
            train, None, dataset_id="ds-test", training_digest=digest
        )
        block = ad.describe()
        for key in (
            "kind", "n_source_features", "ad_dimension", "feature_names",
            "n_components", "explained_variance", "dataset_id",
            "training_digest", "fitted_on", "method_cap",
        ):
            assert key in block, f"describe() is missing {key}"
        assert block["kind"] == "pca"
        assert block["n_source_features"] == 60
        assert block["ad_dimension"] <= AD_METHOD_CAP
        assert block["dataset_id"] == "ds-test"
        assert block["training_digest"] == digest
        assert block["fitted_on"] == "training rows only"
        assert len(block["feature_names"]) == 60

    def test_describe_is_json_serializable(self):
        import json
        train = _frame(np.random.default_rng(26), 40, 60)
        ad = fit_ad_space(train, None)
        json.dumps(ad.describe())

    def test_describe_subset_carries_the_ordered_selection(self):
        train = _frame(np.random.default_rng(27), 30, 6)
        ad = fit_ad_space(train, AdSpaceSpec(kind="subset", features=["f2", "f4"]))
        block = ad.describe()
        assert block["kind"] == "subset"
        assert block["selected_features"] == ["f2", "f4"]
        assert block["ad_dimension"] == 2


# --------------------------------------------- the wide-model smoke lane

class TestWideMatrices:

    @pytest.mark.parametrize("cols", [50, 51, 1000, 2048])
    def test_fit_and_transform_at_every_width(self, cols):
        rng = np.random.default_rng(28)
        rows = 24
        train = _frame(rng, rows, cols)
        ad = fit_ad_space(train, None)
        projected = ad.transform(train)
        if cols <= AD_METHOD_CAP:
            assert (ad.kind, projected.shape) == ("full", (rows, cols))
        else:
            # auto PCA: the default component count bounded by rows
            assert (ad.kind, projected.shape) == ("pca", (rows, min(20, rows, cols)))
        assert np.isfinite(projected).all()

    def test_wide_query_transform_rejects_width_mismatch(self):
        train = _frame(np.random.default_rng(29), 24, 1000)
        ad = fit_ad_space(train, None)
        with pytest.raises(DataValidationError):
            fit_space_transform(ad, np.ones((3, 999)))


# ---------------------------------------- unchanged model predictions

class TestEngineIntegration:

    def test_applicability_domain_accepts_1000_features(self):
        from sklearn.linear_model import LinearRegression

        from pharmaml.ml.applicability import applicability_domain

        rng = np.random.default_rng(30)
        X = _frame(rng, 40, _WIDE)
        y = pd.Series(X.to_numpy()[:, :3].sum(axis=1) + 0.05 * rng.normal(size=40))
        model = LinearRegression().fit(X, y)
        X_test = X.iloc[:3]
        result = applicability_domain(
            model, X, y, X_test, k=3, n_models=2, uncertainty=True,
        )
        # the kNN half ran in the projected AD space
        assert result.feature_names != [f"f{i}" for i in range(_WIDE)]
        assert result.ad_space is not None
        assert result.ad_space["n_source_features"] == _WIDE
        # the bootstrap half ran in the FULL space — predictions present
        assert result.pred_mean is not None and result.pred_mean.size == 3

    def test_applicability_domain_ad_space_does_not_change_predictions(self):
        """The model-space/bootstrap half is untouched by the AD
        projection: with the SAME seed the ensemble predictions equal
        the full-space run."""
        from sklearn.linear_model import LinearRegression

        from pharmaml.ml.applicability import applicability_domain

        rng = np.random.default_rng(31)
        X = _frame(rng, 40, 60)
        y = pd.Series(X.to_numpy()[:, 0] * 2.0 + 0.05 * rng.normal(size=40))
        model = LinearRegression().fit(X, y)
        X_test = X.iloc[:4]
        full = applicability_domain(
            model, X, y, X_test, k=3, n_models=3, random_state=7,
        )
        projected = applicability_domain(
            model, X, y, X_test, k=3, n_models=3, random_state=7,
            ad_space=AdSpaceSpec(kind="pca", n_components=5),
        )
        np.testing.assert_allclose(projected.pred_mean, full.pred_mean)
        np.testing.assert_allclose(projected.pred_std, full.pred_std)

    def test_leverage_williams_accepts_high_dimensional_models(self):
        """p >= n used to be an honest refusal; through an explicit AD
        space (PCA projection) the hat matrix becomes computable while
        the model's own predictions stay in the full space."""
        from sklearn.linear_model import LinearRegression

        from pharmaml.ml.applicability import leverage_williams

        rng = np.random.default_rng(32)
        X = _frame(rng, 40, 200)          # p=200 > n=40: no full-rank design
        y = pd.Series(X.to_numpy()[:, 0] * 1.5 + 0.2 * rng.normal(size=40))
        model = LinearRegression().fit(X, y)
        X_test = X.iloc[:3]
        result = leverage_williams(
            model, X, y, X_test,
            ad_space=AdSpaceSpec(kind="pca", n_components=10),
        )
        assert result.n_train == 40
        assert result.test_leverage is not None
        assert result.test_leverage.shape == (3,)
        assert result.ad_space is not None
        # the threshold rides the AD dimension, not p=200
        assert result.ad_space["n_source_features"] == 200
        assert result.ad_space["ad_dimension"] == 10

    def test_leverage_williams_full_space_within_cap_unchanged(self):
        from sklearn.linear_model import LinearRegression

        from pharmaml.ml.applicability import leverage_williams

        rng = np.random.default_rng(33)
        X = _frame(rng, 60, 4)
        y = pd.Series(X.to_numpy()[:, 0] * 2.0 + 0.05 * rng.normal(size=60))
        model = LinearRegression().fit(X, y)
        result = leverage_williams(model, X, y)
        assert result.n_features == 4
        assert result.ad_space["kind"] == "full"
        # trace identity preserved in the full space
        assert float(result.train_leverage.sum()) == pytest.approx(5.0)

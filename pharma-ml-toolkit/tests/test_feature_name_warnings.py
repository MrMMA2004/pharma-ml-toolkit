"""W-04 regression pins: sklearn feature-name warnings at the source.

These tests fit real pipelines on named DataFrames and then call the
production prediction paths with bare numpy arrays (the API assembly
shape) or with DataFrames after a semi-supervised fit.  Every path must
hand the estimator the feature names it was trained with, so scikit-learn
never emits "X has feature names ..." / "X does not have valid feature
names ..." warnings.
"""

from __future__ import annotations

import warnings

import numpy as np
import pandas as pd
import pytest
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.pipeline import Pipeline

from pharmaml.ml.applicability import applicability_domain, leverage_williams
from pharmaml.ml.conformal import ConformalClassifier, calibrate_split_conformal
from pharmaml.ml.conformal_classification import (
    calibrate_label_conditional_classifier,
    calibrate_split_conformal_classifier,
)
from pharmaml.ml.preprocessing import build_preprocessor
from pharmaml.ml.semi_supervised import train_semi_supervised


def _assert_no_feature_name_warnings(caught: list[warnings.WarningMessage]) -> None:
    messages = [
        str(item.message)
        for item in caught
        if "feature names" in str(item.message)
    ]
    assert not messages, f"feature-name warning leaked to the caller: {messages}"


def _feature_frame(rows: int, cols: int, seed: int) -> tuple[np.ndarray, pd.DataFrame]:
    values = np.random.default_rng(seed).normal(size=(rows, cols))
    return values, pd.DataFrame(values, columns=[f"f{i}" for i in range(cols)])


def _regression_case(
    rows: int = 40, cols: int = 4
) -> tuple[pd.DataFrame, pd.Series, Pipeline]:
    values, frame = _feature_frame(rows, cols, 7)
    target = pd.Series(
        values[:, 0] * 2.0 - values[:, 1] + 0.05 * values[:, 2], name="y"
    )
    model = Pipeline(
        [("prep", build_preprocessor()), ("reg", Ridge(alpha=1.0))]
    ).fit(frame, target)
    return frame, target, model


def _classification_case(
    rows: int = 60, cols: int = 4
) -> tuple[pd.DataFrame, pd.Series, Pipeline]:
    values, frame = _feature_frame(rows, cols, 11)
    target = pd.Series(
        np.where(values[:, 0] + 0.6 * values[:, 1] > 0.0, 1, 0), name="y"
    )
    model = Pipeline(
        [
            ("prep", build_preprocessor()),
            ("clf", LogisticRegression(max_iter=1000)),
        ]
    ).fit(frame, target)
    return frame, target, model


def test_applicability_domain_handles_array_queries_for_named_pipeline() -> None:
    frame, target, model = _regression_case()
    query = frame.iloc[:5].to_numpy()
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        result = applicability_domain(
            model, frame, target, query, k=3, n_models=2, random_state=0
        )
    _assert_no_feature_name_warnings(caught)
    assert len(result.inside_ad) == 5
    assert result.pred_mean is not None
    assert result.pred_mean.shape == (5,)


def test_leverage_williams_handles_array_queries_for_named_pipeline() -> None:
    frame, target, model = _regression_case(rows=60)
    query = frame.iloc[:3].to_numpy()
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        result = leverage_williams(
            model, frame, target, X_test=query, residual_limit=3.0
        )
    _assert_no_feature_name_warnings(caught)
    assert result.test_predicted is not None
    assert result.test_predicted.shape == (3,)


def test_split_conformal_regressor_handles_array_rows_for_named_pipeline() -> None:
    frame, target, model = _regression_case()
    x_cal = frame.iloc[:25].to_numpy()
    y_cal = target.iloc[:25].to_numpy()
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        calibrated = calibrate_split_conformal(model, x_cal, y_cal, alpha=0.2)
        intervals = calibrated.predict_interval(frame.iloc[25:30].to_numpy())
    _assert_no_feature_name_warnings(caught)
    assert intervals.prediction.shape == (5,)


def test_conformal_classifiers_handle_array_rows_for_named_pipeline() -> None:
    frame, target, model = _classification_case()
    x_cal = frame.iloc[:30].to_numpy()
    y_cal = target.iloc[:30].to_numpy()
    x_test = frame.iloc[30:35].to_numpy()
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        split = calibrate_split_conformal_classifier(
            model, x_cal, y_cal, alpha=0.2
        )
        conditional = calibrate_label_conditional_classifier(
            model, x_cal, y_cal, alpha=0.2
        )
        split_sets = split.predict_set(x_test)
        conditional_sets = conditional.predict_set(x_test)
    _assert_no_feature_name_warnings(caught)
    assert split_sets.membership.shape[0] == 5
    assert conditional_sets.membership.shape[0] == 5


def test_conformal_classifier_wrapper_handles_array_rows_for_named_pipeline() -> None:
    frame, target, model = _classification_case()
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        wrapper = ConformalClassifier(model, alpha=0.2).calibrate(
            frame.iloc[:30].to_numpy(), target.iloc[:30].to_numpy()
        )
        sets = wrapper.predict_set(frame.iloc[30:35].to_numpy())
    _assert_no_feature_name_warnings(caught)
    assert len(sets) == 5


@pytest.mark.parametrize("method", ["self_training", "label_propagation"])
def test_semi_supervised_dataframe_fit_preserves_feature_names(
    method: str,
) -> None:
    frame, target, _ = _classification_case()
    labels = target.to_numpy().copy()
    labels[::4] = -1
    result = train_semi_supervised(frame, labels, method=method, random_state=0)
    assert list(result.model.feature_names_in_) == list(frame.columns)
    query = frame.iloc[:5].copy()
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        predictions = result.model.predict(query)
        probabilities = result.model.predict_proba(query)
    _assert_no_feature_name_warnings(caught)
    assert predictions.shape == (5,)
    assert probabilities.shape == (5, 2)

"""part34 Phase 3 — scientific-quality audit pins.

W-07: constant-series correlations are mathematically undefined.  The
scientific helpers must return the undefined value (``NaN`` matrix cells
or ``None``) without emitting a numpy divide ``RuntimeWarning``.
"""

from __future__ import annotations

import warnings

import numpy as np
import pytest

from pharmaml.application.deep_learning import _validation_correlation
from pharmaml.md.study import metric_correlations
from pharmaml.md.xvg import XvgSeries


def _divide_warnings(caught: list[warnings.WarningMessage]) -> list[str]:
    return [
        str(item.message)
        for item in caught
        if issubclass(item.category, RuntimeWarning)
        and "invalid value encountered in divide" in str(item.message)
    ]


def test_metric_correlations_constant_series_is_nan_without_divide_warning():
    rising = XvgSeries(
        time=np.arange(4.0), values=np.array([1.0, 2.0, 3.0, 4.0])
    )
    flat = XvgSeries(
        time=np.arange(4.0), values=np.array([2.0, 2.0, 2.0, 2.0])
    )
    doubling = XvgSeries(
        time=np.arange(4.0), values=np.array([2.0, 4.0, 6.0, 8.0])
    )
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        labels, corr = metric_correlations(
            {"rise": rising, "flat": flat, "double": doubling}
        )
    assert labels == ["rise", "flat", "double"]
    assert corr.shape == (3, 3)
    # constant series: undefined correlation with everything, itself included
    assert np.isnan(corr[1]).all() and np.isnan(corr[:, 1]).all()
    assert corr[0, 2] == pytest.approx(1.0)
    assert corr[0, 0] == pytest.approx(1.0)
    assert _divide_warnings(caught) == []


def test_validation_correlation_constant_side_is_null_without_divide_warning():
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        flat_target = _validation_correlation(
            np.array([1.0, 2.0, 3.0]),
            np.array([3.0, 3.0, 3.0]),
            n_rows=3,
        )
        flat_prediction = _validation_correlation(
            np.array([3.0, 3.0, 3.0]),
            np.array([1.0, 2.0, 3.0]),
            n_rows=3,
        )
        normal = _validation_correlation(
            np.array([1.0, 2.0, 3.0]),
            np.array([2.0, 4.0, 6.0]),
            n_rows=3,
        )
        too_few = _validation_correlation(
            np.array([1.0, 2.0]),
            np.array([2.0, 4.0]),
            n_rows=2,
        )
    assert flat_target is None
    assert flat_prediction is None
    assert too_few is None
    assert normal == pytest.approx(1.0)
    assert _divide_warnings(caught) == []

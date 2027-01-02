"""Small or imbalanced strata must refuse with the toolkit's own error.

``random`` and ``stratified`` delegate to scikit-learn. On a one-member class
or a holdout smaller than the class count, scikit-learn raises a bare
``ValueError``. The API maps :class:`DataValidationError` to an actionable 422;
a bare ``ValueError`` would surface as a server error, so the split must
translate it into the toolkit's own refusal (the same honest-refusal policy
the group and scaffold strategies already follow).
"""

import numpy as np
import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.splits import split_indices


def test_stratified_single_member_class_is_a_toolkit_refusal():
    y = np.array([0, 0, 0, 0, 0, 1])  # class 1 has one member
    X = np.arange(12, dtype=float).reshape(6, 2)
    with pytest.raises(DataValidationError, match="stratified"):
        split_indices(X, y, strategy="stratified", test_size=0.3, random_state=0)


def test_stratified_holdout_smaller_than_class_count_is_a_toolkit_refusal():
    y = np.array([0, 1, 2, 0, 1, 2, 0, 1, 2, 0])
    X = np.zeros((10, 2))
    with pytest.raises(DataValidationError):
        split_indices(X, y, strategy="stratified", test_size=0.05, random_state=0)


def test_refusal_is_not_a_raw_scikit_learn_error():
    y = np.array([0, 0, 0, 0, 0, 1])
    X = np.zeros((6, 2))
    with pytest.raises(DataValidationError) as info:
        split_indices(X, y, strategy="stratified", test_size=0.3, random_state=0)
    assert not isinstance(info.value, ValueError)
    assert info.value.__cause__ is not None  # the scikit-learn reason is chained


def test_feasible_stratified_split_is_unchanged():
    rng = np.random.default_rng(0)
    y = np.repeat([0, 1], 20)
    X = rng.normal(size=(40, 3))
    train, test = split_indices(X, y, strategy="stratified", test_size=0.25, random_state=7)
    assert len(train) + len(test) == 40
    assert set(train).isdisjoint(test)
    assert np.bincount(y[test]).tolist() == [5, 5]


def test_random_split_never_leaks_a_raw_error_for_tiny_data():
    X = np.zeros((2, 1))
    train, test = split_indices(X, None, strategy="random", test_size=0.5, random_state=0)
    assert len(train) == 1 and len(test) == 1

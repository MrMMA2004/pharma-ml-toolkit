"""Regression tests for NumPy-to-Python scalar conversion."""

from __future__ import annotations

import numpy as np

from pharmaml.utils.scalars import to_python_list, to_python_scalar


def test_numpy_scalar_becomes_native_python_scalar() -> None:
    result = to_python_scalar(np.int64(7))
    assert type(result) is int
    assert result == 7


def test_zero_dimensional_and_singleton_arrays_become_scalars() -> None:
    zero_dimensional = np.asarray(2.5)
    singleton = np.asarray([np.int64(3)])
    assert type(to_python_scalar(zero_dimensional)) is float
    assert type(to_python_scalar(singleton)) is int
    assert to_python_scalar(singleton) == 3


def test_non_numpy_sequences_are_returned_unchanged() -> None:
    values = [np.int64(4)]
    pair = (np.float64(1.5),)
    assert to_python_scalar(values) is values
    assert to_python_scalar(pair) is pair


def test_multi_element_array_is_returned_unchanged() -> None:
    values = np.asarray([1, 2])
    assert to_python_scalar(values) is values


def test_to_python_list_converts_nested_numpy_values() -> None:
    values = np.asarray([[np.int64(1)], [np.int64(2)]])
    assert to_python_list(values) == [[1], [2]]

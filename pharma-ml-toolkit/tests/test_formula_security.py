"""Security and compatibility tests for the formula I() numeric DSL."""

from __future__ import annotations

import os

import numpy as np
import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.formula import design_matrices


def test_identity_expression_supports_arithmetic_and_whitelisted_functions() -> None:
    data = {"y": [1.0, 2.0, 3.0], "x": np.asarray([1.0, 2.0, 3.0])}
    info = design_matrices("y ~ I(x**2 + log(x))", data)
    expected = data["x"] ** 2 + np.log(data["x"])
    assert np.allclose(info.design.iloc[:, 1].to_numpy(), expected)



def test_identity_expression_supports_safe_comparisons_inside_where() -> None:
    data = {"y": [1.0, 2.0, 3.0], "x": np.asarray([-1.0, 0.0, 2.0])}
    info = design_matrices("y ~ I(where(x > 0, x, 0))", data)
    assert np.allclose(info.design.iloc[:, 1].to_numpy(), [0.0, 0.0, 2.0])

def test_identity_expression_rejects_unlisted_calls_without_execution(monkeypatch) -> None:
    calls = []
    monkeypatch.setattr(os, "system", lambda command: calls.append(command) or 0)
    with pytest.raises(DataValidationError, match=r"I\("):
        design_matrices(
            "y ~ I(system('probe'))",
            {"y": [1.0, 2.0], "x": [2.0, 3.0]},
        )
    assert calls == []


def test_identity_expression_rejects_attribute_access() -> None:
    with pytest.raises(DataValidationError, match=r"I\("):
        design_matrices(
            "y ~ I(x.__class__)",
            {"y": [1.0, 2.0], "x": [2.0, 3.0]},
        )

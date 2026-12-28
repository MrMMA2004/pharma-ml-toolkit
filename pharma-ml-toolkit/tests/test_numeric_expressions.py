"""Tests for the allowlisted scientific numeric-expression compiler."""

from __future__ import annotations

import numpy as np
import pytest

from pharmaml.utils.expressions import (
    compile_numeric_expression,
    evaluate_numeric_expression,
)


def test_compiles_arithmetic_and_whitelisted_vector_functions() -> None:
    functions = {"sqrt": np.sqrt}
    code = compile_numeric_expression(
        "sqrt(x**2) + offset",
        allowed_names={"x", "offset"},
        allowed_functions=functions,
    )
    result = evaluate_numeric_expression(
        code, variables={"x": np.asarray([3.0, 4.0]), "offset": 1.0},
        functions=functions,
    )
    assert np.allclose(result, [4.0, 5.0])


def test_runtime_exponents_are_bounded_for_scalars_and_arrays() -> None:
    import numpy as np
    import pytest

    expression = compile_numeric_expression(
        "base ** power",
        allowed_names={"base", "power"},
        allowed_functions=set(),
    )
    assert evaluate_numeric_expression(
        expression, variables={"base": 2.0, "power": 3.0}, functions={}
    ) == 8.0
    with pytest.raises(ValueError, match="runtime exponent magnitude"):
        evaluate_numeric_expression(
            expression, variables={"base": 2.0, "power": 1001.0}, functions={}
        )
    with pytest.raises(ValueError, match="runtime exponent magnitude"):
        evaluate_numeric_expression(
            expression,
            variables={"base": np.array([2.0, 3.0]), "power": np.array([2.0, 1001.0])},
            functions={},
        )


def test_rejects_extreme_literal_exponents_and_non_finite_literals() -> None:
    with pytest.raises(ValueError, match="exponent magnitude"):
        compile_numeric_expression(
            "2 ** 1000000000", allowed_names=set(), allowed_functions=set()
        )
    with pytest.raises(ValueError, match="non-finite"):
        compile_numeric_expression(
            "1e309", allowed_names=set(), allowed_functions=set()
        )


@pytest.mark.parametrize(
    "expression",
    [
        "x.__class__",
        "x[0]",
        "__import__('os')",
        "system('probe')",
        "[value for value in x]",
        "(lambda value: value)(x)",
        "sqrt(x, axis=0)",
    ],
)
def test_rejects_non_numeric_or_unapproved_python_syntax(expression: str) -> None:
    with pytest.raises((ValueError, NameError)):
        compile_numeric_expression(
            expression,
            allowed_names={"x"},
            allowed_functions={"sqrt"},
        )

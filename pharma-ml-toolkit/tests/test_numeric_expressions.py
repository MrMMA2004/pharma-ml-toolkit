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
def test_ode_event_and_observation_times_reject_non_finite_or_negative_values() -> None:
    import pytest

    from pharmaml.pharma.odesim import Event, EventSchedule

    for kwargs in (
        {"time": -1.0},
        {"time": float("nan")},
        {"amt": float("inf")},
        {"amt": -1.0},
        {"rate": float("nan")},
        {"ii": float("inf")},
        {"rate": -1.0},
        {"ii": -1.0},
        {"addl": -1},
    ):
        with pytest.raises(ValueError):
            Event(**kwargs)

    with pytest.raises(ValueError, match="observation times"):
        EventSchedule(sampling=[-1.0])
    with pytest.raises(ValueError, match="observation times"):
        EventSchedule(sampling=[float("nan")])
    with pytest.raises(ValueError, match="grid start, end, and delta"):
        EventSchedule.grid(0.0, 1.0, float("inf"))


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


def test_ode_rejects_overflow_from_a_finite_dose_event_at_final_time() -> None:
    import pytest

    from pharmaml.pharma.odesim import EventSchedule, ODEModel, solve_ode

    model = ODEModel("d/dt(a) = 0; a(0) = 1e308")
    schedule = EventSchedule.dose(1e308)
    with pytest.raises(FloatingPointError, match="became non-finite after events"):
        solve_ode(model, schedule, times=[0.0])


def test_ode_rejects_non_finite_constants_derivatives_and_outputs() -> None:
    import numpy as np
    import pytest

    from pharmaml.pharma.odesim import ODEModel, solve_ode

    with pytest.raises(ValueError, match="constants must evaluate to finite"):
        ODEModel("d/dt(a) = -k * a; a(0) = 1; k = sqrt(-1)")

    derivative_model = ODEModel("d/dt(a) = sqrt(-1); a(0) = 1")
    with pytest.raises(FloatingPointError, match="derivative became non-finite"):
        solve_ode(derivative_model, times=np.array([0.0, 0.1]))

    output_model = ODEModel("d/dt(a) = 0; a(0) = 1; C = sqrt(a - 2)")
    with pytest.raises(FloatingPointError, match="output 'C' became non-finite"):
        solve_ode(output_model, times=np.array([0.0, 0.1]))

    finite_model = ODEModel("d/dt(a) = -k * a; a(0) = 1; k = 0.1")
    with pytest.raises(ValueError, match="finite positive integration step"):
        solve_ode(finite_model, times=[0.0, 1.0], h=float("nan"))


def test_rejects_extreme_literal_exponents_and_non_finite_literals() -> None:
    with pytest.raises(ValueError, match="exponent magnitude"):
        compile_numeric_expression(
            "2 ** 1000000000", allowed_names=set(), allowed_functions=set()
        )
    with pytest.raises(ValueError, match="non-finite"):
        compile_numeric_expression(
            "1e309", allowed_names=set(), allowed_functions=set()
        )


def test_rejects_non_numeric_or_unapproved_python_syntax(expression: str) -> None:
    with pytest.raises((ValueError, NameError)):
        compile_numeric_expression(
            expression,
            allowed_names={"x"},
            allowed_functions={"sqrt"},
        )

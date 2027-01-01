"""Registry-wide ``param_grid`` validity pin (the r713 part28 Batch B sweep).

The P-1 lesson (DEFECT_AND_GAP_REGISTER): a registry grid slot was silently
dropped by a dependency-freshness triage and no per-model test noticed —
the regression only surfaced through one CLI test family. This module locks
the whole class: every ``ModelSpec.param_grid`` key must be a real parameter
of the estimator the registry builds for its task(s), under the toolkit's
own documented validation rule — ``get_params()`` **union** the constructor
signature (CatBoost's ``get_params()`` reports only explicitly-set init
params, so constructor-signature membership is the honest second lane;
``build_model``'s docstring is the contract being pinned).

Value-level fitness (a value the estimator rejects at fit time) stays with
the tuner/HPO suites that actually fit; this pin is the name-validity and
grid-wellformedness lock.
"""

from __future__ import annotations

import inspect

import pytest

from pharmaml.ml.models import MODEL_REGISTRY, build_model


def _grid_specs():
    return sorted(
        (name, spec) for name, spec in MODEL_REGISTRY.items() if spec.param_grid
    )


def test_every_registry_grid_key_is_a_real_estimator_parameter():
    offenders: list[str] = []
    checked = 0
    for name, spec in _grid_specs():
        if not spec.available:
            continue  # optional backend absent -> build_model would raise
        tasks = (
            ["classification", "regression"] if spec.task == "both" else [spec.task]
        )
        for task in tasks:
            estimator = build_model(name, task)
            valid = set(estimator.get_params())
            try:
                valid |= set(inspect.signature(type(estimator).__init__).parameters)
            except (TypeError, ValueError):  # builtins without signatures
                pass
            valid.discard("self")
            for key in spec.param_grid:
                checked += 1
                if key not in valid:
                    offenders.append(f"{name}[{task}]: {key!r}")
    assert not offenders, (
        "registry param_grid keys unknown to their estimators "
        "(the P-1 dropped/renamed-slot class): " + ", ".join(offenders)
    )
    # the sweep must actually exercise the registry, not pass vacuously
    assert checked >= 100


def test_every_registry_grid_value_list_is_nonempty():
    offenders: list[str] = []
    for name, spec in _grid_specs():
        for key, values in spec.param_grid.items():
            if not isinstance(values, (list, tuple)) or len(values) == 0:
                offenders.append(f"{name}.{key}")
    assert not offenders, (
        "registry grid value lists must be non-empty lists/tuples: "
        + ", ".join(offenders)
    )


@pytest.mark.parametrize("name", [n for n, _ in _grid_specs()])
def test_registry_grid_builds_and_validates_per_model(name):
    """Per-model lane: the build succeeds and every grid key passes
    ``build_model``'s own params validation (get_params ∪ ctor signature)."""
    spec = MODEL_REGISTRY[name]
    if not spec.available:
        pytest.skip(f"optional backend {spec.requires!r} not installed")
    tasks = ["classification", "regression"] if spec.task == "both" else [spec.task]
    for task in tasks:
        estimator = build_model(name, task)
        valid = set(estimator.get_params())
        try:
            valid |= set(inspect.signature(type(estimator).__init__).parameters)
        except (TypeError, ValueError):
            pass
        valid.discard("self")
        unknown = set(spec.param_grid) - valid
        assert not unknown, f"{name}[{task}] unknown grid keys: {sorted(unknown)}"

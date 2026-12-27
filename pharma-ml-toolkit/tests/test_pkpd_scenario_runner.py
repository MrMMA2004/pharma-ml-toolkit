"""Regression tests for the PK/PD dose-scenario workflow runner."""

from __future__ import annotations

import pandas as pd
import pytest

from pharmaml.workflow.runners import _run_pkpd_scenario


def test_multiple_scenarios_use_their_own_dose_and_scale_linearly() -> None:
    frame = pd.DataFrame(
        {
            "scenario": ["low-dose", "high-dose"],
            "dose": [100.0, 200.0],
            "tau": [12.0, 12.0],
            "n_doses": [4, 4],
        }
    )

    result = _run_pkpd_scenario(
        {"dataset": frame},
        {
            "ka": 1.1,
            "ke": 0.12,
            "volume": 10.0,
            "t_end": 48.0,
            "dt": 0.5,
        },
    )["scenario_report"]

    assert isinstance(result["n_scenarios"], int)
    assert result["n_scenarios"] == 2
    low, high = result["scenarios"]
    assert low["scenario"] == "low-dose"
    assert high["scenario"] == "high-dose"
    assert low["dose"] == 100.0
    assert high["dose"] == 200.0

    # Bateman kinetics and linear superposition are dose-proportional when
    # ka, ke, tau, n_doses and volume are held constant.
    assert high["c_max"] == pytest.approx(2.0 * low["c_max"], rel=1e-10)
    assert high["auc"] == pytest.approx(2.0 * low["auc"], rel=1e-10)
    assert high["trough"] == pytest.approx(2.0 * low["trough"], rel=1e-10)

"""PK-2 (the roadmap's row 28) — the generic compartmental ODE
simulation lane over ``POST /api/v1/pkpd/ode``.

``pharmaml.pharma.odesim`` implements ``ODEModel``/``solve_ode``/the
``EventSchedule`` event grammar (bolus, infusion, ``ii``/``addl``
regimens, resets), and ``eventtable.py`` adds the steady-state helpers
— while ``routes/pkpd.py`` only ever served the closed-form
one-compartment family (iv-bolus, bateman, superposition) and the fixed
MinimalPBPK.  Multi-compartment models with arbitrary dosing events
(oral + infusion + missed doses) were unreachable from the API.  This
route is the lane the engines were always missing.

The roadmap's own acceptance clauses:

* an event-table b.i.d. regimen's steady-state trough matches the
  engine's own ``find_steady_state`` within tolerance on a seeded
  fixture;
* a missed-dose event is honored (a zero-``amt`` event adds nothing —
  the engine's own semantics, the profile shows the honest decay);
* the NCA-on-top applies ``nca_summary`` to the simulated series.
"""

from __future__ import annotations

import numpy as np
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.pharma.eventtable import find_steady_state
from pharmaml.pharma.odesim import ODEModel

TEST_TOKEN = "test-session-token-0123456789"

#: the seeded one-compartment IV fixture: kel = 0.15 /h
ONE_CMT = "d/dt(centr) = -kel * centr; kel = 0.15"
KEL = 0.15


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _ode(client, **body):
    return client.post(
        "/api/v1/pkpd/ode", headers=auth_headers(), json=body
    )


class TestOdeLane:

    def test_bid_regimen_trough_matches_find_steady_state(self, client):
        """The roadmap's own clause: the simulated b.i.d. steady-state
        trough equals the engine's own find_steady_state answer."""
        ii = 12.0
        dose = 100.0
        # 60 doses every 12 h (0..708); t=720 is the full interval past
        # the last dose — the pre-dose trough of the converged cycle
        r = _ode(
            client,
            model=ONE_CMT,
            events=[{"time": 0.0, "amt": dose, "ii": ii, "addl": 59}],
            times=[720.0],
        )
        assert r.status_code == 200, r.text
        simulated_trough = r.json()["profiles"]["centr"][0]

        # the engine's own steady-state answer over the SAME numeric rhs
        rhs = lambda t, y: -KEL * y
        ss = find_steady_state(
            rhs, np.array([0.0]), dose=dose, ii=ii
        )
        assert ss["doses"] > 3
        assert simulated_trough == pytest.approx(ss["trough"], rel=0.001)

    def test_missed_dose_event_is_honored(self, client):
        """A zero-``amt`` event adds nothing (the engine's own
        semantics): the profile decays through the missed interval
        exactly like the single-dose continuation."""
        t_eval = [11.9, 23.9]
        # the missed regimen: dose at 0, a zero-amount event at 12
        missed = _ode(
            client,
            model=ONE_CMT,
            events=[
                {"time": 0.0, "amt": 100.0},
                {"time": 12.0, "amt": 0.0},
            ],
            times=t_eval,
        )
        assert missed.status_code == 200, missed.text
        # the single-dose control: no event at 12 at all
        control = _ode(
            client,
            model=ONE_CMT,
            events=[{"time": 0.0, "amt": 100.0}],
            times=t_eval,
        )
        assert control.status_code == 200, control.text
        got = missed.json()["profiles"]["centr"]
        want = control.json()["profiles"]["centr"]
        # the zero-amount event changed nothing vs the pure decay
        assert got[0] == pytest.approx(want[0])
        assert got[1] == pytest.approx(want[1])
        # and the 24 h value is the honest single-bolus decay
        assert got[1] == pytest.approx(100.0 * np.exp(-KEL * 23.9), rel=1e-4)

    def test_two_compartment_oral_model(self, client):
        """The multi-compartment case the closed forms cannot express: a
        depot -> centr oral model with a concentration output."""
        model = (
            "d/dt(depot) = -KA * depot; "
            "d/dt(centr) = KA * depot - KE * centr; "
            "C2 = centr / V; "
            "KA = 1.0; KE = 0.3; V = 10.0"
        )
        grid = [round(0.25 * i, 2) for i in range(49)]  # 0..12 h
        r = _ode(
            client,
            model=model,
            events=[{"time": 0.0, "amt": 100.0, "cmt": "depot"}],
            times=grid,
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["states"] == ["depot", "centr"]
        assert set(payload["profiles"]) == {"depot", "centr"}
        # the declared output rides the answer
        assert "C2" in payload["outputs"]
        depot = payload["profiles"]["depot"]
        centr = payload["profiles"]["centr"]
        # the depot only falls; the central compartment rises then falls
        assert depot[0] == pytest.approx(100.0)
        assert all(depot[i + 1] <= depot[i] + 1e-9 for i in range(len(depot) - 1))
        assert max(centr) > 0.0 and centr.index(max(centr)) < len(centr) - 1
        # the output is the engine's own arithmetic
        assert payload["outputs"]["C2"][1] == pytest.approx(centr[1] / 10.0, rel=1e-6)

    @pytest.mark.parametrize("effect_name", ["ETA1", "EPS1"])
    def test_rhs_preserves_random_effect_parameter_overrides(self, effect_name):
        model = ODEModel(f"d/dt(centr) = -{effect_name} * centr")
        rhs = model.rhs_function({effect_name: 0.25})
        derivative = rhs(0.0, np.asarray([4.0]), np.zeros(1))
        assert derivative[0] == pytest.approx(-1.0)

    def test_model_rejects_cyclic_output_dependencies_at_parse_time(self):
        with pytest.raises(ValueError, match="output definitions form a cycle"):
            ODEModel(
                "d/dt(centr) = -k * centr; "
                "A = B + 1; "
                "B = A + 1; "
                "k = 0.1"
            )

    def test_model_rejects_duplicate_output_definitions(self):
        with pytest.raises(ValueError, match="duplicate ODE output definitions"):
            ODEModel(
                "d/dt(centr) = -k * centr; "
                "A = centr; "
                "A = centr * 2; "
                "k = 0.1"
            )

    def test_rhs_resolves_dependent_outputs_in_dependency_order(self, client):
        model = (
            "d/dt(centr) = -k * B; "
            "A = centr / V; "
            "B = A * 2; "
            "k = 0.1; V = 2.0"
        )
        response = _ode(
            client,
            model=model,
            events=[{"time": 0.0, "amt": 100.0, "cmt": "centr"}],
            times=[0.0, 0.01],
        )
        assert response.status_code == 200, response.text
        payload = response.json()
        assert payload["outputs"]["A"][0] == pytest.approx(50.0)
        assert payload["outputs"]["B"][0] == pytest.approx(100.0)
        assert payload["profiles"]["centr"][1] < payload["profiles"]["centr"][0]

    def test_infusion_event(self, client):
        """rate > 0 rides the mrgsolve duration rule (amt / rate)."""
        r = _ode(
            client,
            model=ONE_CMT,
            events=[{"time": 0.0, "amt": 300.0, "rate": 30.0}],
            times=[5.0, 10.0, 20.0],
        )
        assert r.status_code == 200, r.text
        v = r.json()["profiles"]["centr"]
        # rising through the 10 h infusion, decaying after the off
        assert v[0] < v[1]
        assert v[2] < v[1]

    def test_nca_on_top_over_a_concentration_output(self, client):
        """The NCA-on-top: nca_summary applied to the simulated series
        (the output is where a concentration lives)."""
        model = (
            "d/dt(centr) = -kel * centr; C2 = centr / V; kel = 0.25; V = 2.0"
        )
        grid = [round(0.5 * i, 1) for i in range(49)]  # 0..24 h
        r = _ode(
            client,
            model=model,
            events=[{"time": 0.0, "amt": 100.0}],
            times=grid,
            nca_column="C2",
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        nca = payload["nca"]
        assert nca["column"] == "C2"
        summary = nca["summary"]
        c2 = payload["outputs"]["C2"]
        # the NCA's own Cmax is the series' maximum (post-dose row 0)
        assert summary["Cmax"] == pytest.approx(max(c2), rel=1e-9)
        assert summary["Tmax"] == pytest.approx(grid[c2.index(max(c2))])
        # a positive series: the AUC is finite and positive
        assert summary["AUC"] > 0.0

    def test_unknown_nca_column_422(self, client):
        r = _ode(
            client,
            model=ONE_CMT,
            events=[{"time": 0.0, "amt": 100.0}],
            times=[1.0],
            nca_column="bogus",
        )
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "bogus" in detail and "centr" in detail

    def test_model_rejects_python_object_graph_expression_without_execution(
        self, client, monkeypatch
    ):
        import os
        import warnings

        # The old constant-expression eval could reach __import__ through
        # object.__subclasses__ even with __builtins__ removed.
        _ = warnings.catch_warnings
        calls = []
        monkeypatch.setattr(os, "system", lambda command: calls.append(command) or 0)
        payload = (
            "[candidate for candidate in ().__class__.__base__.__subclasses__() "
            "if candidate.__name__ == 'catch_warnings'][0].__init__.__globals__"
            "['__builtins__']['__import__']('os').system('probe')"
        )
        response = _ode(
            client,
            model=f"cmt(centr); d/dt(centr) = -k * centr; k = {payload}",
            events=[{"time": 0.0, "amt": 100.0}],
            times=[0.0, 1.0],
        )
        assert response.status_code == 422
        assert calls == []

    def test_non_finite_model_constants_and_runtime_outputs_are_422(self, client):
        invalid_constant = _ode(
            client,
            model="d/dt(centr) = -k * centr; k = sqrt(-1)",
            events=[{"time": 0.0, "amt": 100.0}],
            times=[0.0, 1.0],
        )
        assert invalid_constant.status_code == 422
        assert "finite" in invalid_constant.json()["detail"]

        invalid_derivative = _ode(
            client,
            model="d/dt(centr) = sqrt(-1)",
            events=[{"time": 0.0, "amt": 100.0}],
            times=[0.0, 1.0],
        )
        assert invalid_derivative.status_code == 422
        assert "derivative became non-finite" in invalid_derivative.json()["detail"]

        invalid_output = _ode(
            client,
            model="d/dt(centr) = 0; C2 = sqrt(centr - 200)",
            events=[{"time": 0.0, "amt": 100.0}],
            times=[0.0, 1.0],
        )
        assert invalid_output.status_code == 422
        assert "C2" in invalid_output.json()["detail"]
        assert "became non-finite" in invalid_output.json()["detail"]


    def test_model_without_odes_422(self, client):
        r = _ode(
            client,
            model="kel = 0.15",
            events=[{"time": 0.0, "amt": 100.0}],
            times=[1.0],
        )
        assert r.status_code == 422
        assert "d/dt" in r.json()["detail"]

    def test_euler_method_lane(self, client):
        """The teaching comparison: euler integrates the same system
        (a looser answer, still the honest physics)."""
        r = _ode(
            client,
            model=ONE_CMT,
            events=[{"time": 0.0, "amt": 100.0}],
            times=[8.0],
            method="euler",
            h=0.01,
        )
        assert r.status_code == 200, r.text
        got = r.json()["profiles"]["centr"][0]
        want = 100.0 * np.exp(-KEL * 8.0)
        assert got == pytest.approx(want, rel=0.05)

    def test_catalog_names_the_ode_lane(self, client):
        r = client.get("/api/v1/pkpd/catalog", headers=auth_headers())
        assert r.status_code == 200
        groups = r.json()["groups"]
        models = next(g for g in groups if g["group"] == "models")
        assert "/ode" in models["routes"]
        assert "odesim" in models["backend"]

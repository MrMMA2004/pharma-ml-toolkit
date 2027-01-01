"""part25 Phase 7 — the PK/PD chart contract, pinned at the API.

The MASTER_PROMPT's item 45 discipline: the chart contract (endpoint,
field mapping, units, expected chart type) is REGISTERED, and these
tests keep the raw side of it honest — every concentration-time family
answers with its OWN time grid (the exact X the chart draws), every
series the UI pairs rides the answer verbatim, and the sensitivity
tornado's rows carry the signed elasticities the OSP schema defines.

The frontend side of the contract (the axis labels, the sorting, the
zero baseline, the no-fabrication rules) is pinned by
``tests/test_pkpd_chart_contract.py`` and the vitest suite
(``ConcentrationTimeCharts.test.tsx``); the human-readable contract
itself is ``docs/QA/PKPD_CHART_CONTRACT.md``.
"""

from __future__ import annotations

import math

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


GRID = [0.0, 0.5, 1.0, 2.0, 4.0, 8.0, 12.0, 24.0]


def _post(client, path: str, body: dict):
    return client.post(path, headers=auth_headers(), json=body)


class TestConcentrationTimeFamiliesCarryTheirOwnGrid:
    """The chart's X rides the answer — never the UI's request grid."""

    @pytest.mark.parametrize(
        ("path", "body"),
        [
            (
                "/api/v1/pkpd/iv-bolus",
                {"c0": 5.0, "ke": 0.25, "times": GRID},
            ),
            (
                "/api/v1/pkpd/bateman",
                {"dose_per_volume": 10.0, "ka": 1.5, "ke": 0.25,
                 "times": GRID},
            ),
            (
                "/api/v1/pkpd/superposition",
                {"dose_per_volume": 10.0, "ka": 1.5, "ke": 0.25,
                 "tau": 6.0, "n_doses": 4, "times": GRID},
            ),
        ],
    )
    def test_times_ride_the_answer_verbatim(self, client, path, body):
        response = _post(client, path, body)
        assert response.status_code == 200, response.text
        payload = response.json()
        # the chart's own X: the request grid, verbatim and complete
        assert payload["times"] == GRID
        # exact pair lengths (the chart zips, never truncates)
        assert len(payload["times"]) == len(payload["concentration"])
        assert payload["n_points"] == len(GRID)
        # every Y the chart draws is finite (nothing fabricated)
        assert all(math.isfinite(v) for v in payload["concentration"])

    def test_the_answer_preserves_an_unsorted_request_grid(self, client):
        """The API stays verbatim (no silent sorting): the UI's line
        chart sorts the pairs ascending by X — the response's order is
        the request's order, so the sort is a documented presentation
        step, never a data mutation."""
        unsorted_grid = [12.0, 0.0, 8.0, 2.0]
        response = _post(client, "/api/v1/pkpd/iv-bolus", {
            "c0": 5.0, "ke": 0.25, "times": unsorted_grid,
        })
        assert response.status_code == 200, response.text
        assert response.json()["times"] == unsorted_grid

    def test_a_single_point_grid_answers_honestly(self, client):
        """One point is a valid request (min_length=1): the answer
        carries it; the CHART refuses to draw a one-point line (the
        UI's two-point minimum is the presentation lane's own rule)."""
        response = _post(client, "/api/v1/pkpd/iv-bolus", {
            "c0": 5.0, "ke": 0.25, "times": [0.0],
        })
        assert response.status_code == 200, response.text
        payload = response.json()
        assert payload["times"] == [0.0]
        assert payload["concentration"] == [5.0]

    def test_an_empty_grid_is_the_route_s_own_422(self, client):
        response = _post(client, "/api/v1/pkpd/iv-bolus", {
            "c0": 5.0, "ke": 0.25, "times": [],
        })
        assert response.status_code == 422

    def test_pbpk_rows_carry_per_row_time(self, client):
        """The PBPK family's X is per-row (``rows[i].time``) — the
        frame's own column, paired with ``C_plasma`` (mg/L)."""
        response = _post(client, "/api/v1/pkpd/pbpk", {
            "times": GRID, "dose_mg": 100.0,
        })
        assert response.status_code == 200, response.text
        payload = response.json()
        times = [row["time"] for row in payload["rows"]]
        assert times == GRID
        assert all(
            math.isfinite(row["C_plasma"]) for row in payload["rows"]
        )

    def test_pd_carries_both_charted_series(self, client):
        """The PD chart zips concentration (X, mg/L) with effect (Y,
        the model's own Emax units) — both ride the answer."""
        concentrations = [0.1, 1.0, 10.0, 100.0]
        response = _post(client, "/api/v1/pkpd/pd", {
            "concentrations": concentrations,
            "e0": 0.0, "emax": 80.0, "ec50": 5.0, "hill": 1.5,
        })
        assert response.status_code == 200, response.text
        payload = response.json()
        assert payload["concentration"] == concentrations
        assert len(payload["effect"]) == len(concentrations)
        assert all(math.isfinite(v) for v in payload["effect"])

    def test_the_population_sync_body_carries_its_own_grid(self, client):
        response = _post(client, "/api/v1/pkpd/population", {
            "theta": [100.0, 1.5, 0.25], "omega_diag": [0.09],
            "times": GRID, "n_subjects": 20, "seed": 42, "mode": "sync",
        })
        assert response.status_code == 200, response.text
        payload = response.json()
        assert payload["times"] == GRID
        # the three charted series all ride the SAME grid, exact pairs
        for series in ("mean", "p5", "p95"):
            assert len(payload["summary"][series]) == len(GRID)
            assert all(
                math.isfinite(v) for v in payload["summary"][series]
            )


class TestSensitivityTornadoSchema:
    """The tornado's own schema: parameter on Y, SIGNED elasticity on
    X, the zero baseline at elasticity 0, ranking by |elasticity|."""

    def test_iv_bolus_auc_signs(self, client):
        """AUC_inf = dose/CL: the CL elasticity is exactly -1, the V
        elasticity exactly 0 (the closed form's own algebra)."""
        response = _post(client, "/api/v1/pkpd/sensitivity", {
            "model": "iv-bolus", "params": {"CL": 5.0, "V": 20.0},
            "pk_parameter": "AUC_inf", "dose": 100.0,
        })
        assert response.status_code == 200, response.text
        rows = {row["Parameter"]: row["Value"]
                for row in response.json()["rows"]}
        assert rows["CL"] == pytest.approx(-1.0)
        assert rows["V"] == pytest.approx(0.0)

    def test_bateman_c_max_signed_mixed_effects(self, client):
        """C_max over the bateman family mixes signs (F up → C_max up,
        V/CL down) — the tornado's signed X axis is the point."""
        response = _post(client, "/api/v1/pkpd/sensitivity", {
            "model": "bateman",
            "params": {"CL": 5.0, "V": 20.0, "ka": 1.5},
            "pk_parameter": "C_max", "dose": 100.0,
        })
        assert response.status_code == 200, response.text
        rows = {row["Parameter"]: row["Value"]
                for row in response.json()["rows"]}
        # the proportionality anchor: C_max ∝ F exactly
        assert rows["F"] == pytest.approx(1.0)
        # the mixed signs the signed-X tornado exists to show
        assert rows["V"] < 0.0
        assert rows["CL"] < 0.0
        assert rows["ka"] > 0.0
        # every elasticity is a finite number (no fabricated rows)
        assert all(
            math.isfinite(v) for v in rows.values()
        )

    def test_the_rows_carry_the_sa_csv_schema_fields(self, client):
        response = _post(client, "/api/v1/pkpd/sensitivity", {
            "model": "iv-bolus", "params": {"CL": 5.0, "V": 20.0},
            "pk_parameter": "Thalf", "dose": 100.0,
        })
        assert response.status_code == 200, response.text
        for row in response.json()["rows"]:
            for field in ("QuantityPath", "Parameter", "PKParameter",
                          "Value"):
                assert field in row, f"the sa.csv field {field} drifted"

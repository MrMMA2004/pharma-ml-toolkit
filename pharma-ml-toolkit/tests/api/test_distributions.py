"""part25 Phase 13 (items 76–79) — the distributions API family over the
REAL scipy-backed backend.

Every route runs against the real frozen distributions: the nine
families, the density/mass + CDF evaluation, the PPF quantiles, the
seeded sampling, the honest-moment summary and the goodness-of-fit
diagnostics. No mocks: an invalid parameter surfaces the backend's own
typed error verbatim as a 422 (the parameter named), the discrete/
continuous distinction rides every response (the ``measure`` field +
the units statement), and the seeded draws reproduce byte-identically
through the API the same way they do in the backend.
"""

from __future__ import annotations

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


class TestCatalog:
    def test_the_nine_families_with_their_units(self, client):
        response = client.get("/api/v1/distributions", headers=auth_headers())
        assert response.status_code == 200
        body = response.json()
        assert len(body["kinds"]) == 9
        assert set(body["families"]["continuous"]) == {
            "normal", "student_t", "chi_square", "f", "uniform",
            "exponential", "lognormal",
        }
        assert set(body["families"]["discrete"]) == {"binomial", "poisson"}
        for kind in body["kinds"]:
            spec = body["specs"][kind]
            assert spec["parameters"], f"{kind} states its parameters"
            assert spec["units"], f"{kind} states its units (item 78)"


class TestEvaluate:
    def test_continuous_density_named(self, client):
        response = client.post(
            "/api/v1/distributions/evaluate",
            headers=auth_headers(),
            json={
                "kind": "normal",
                "params": {"mu": 0.0, "sigma": 1.0},
                "points": [-1.0, 0.0, 1.0],
            },
        )
        assert response.status_code == 200
        body = response.json()
        assert body["measure"] == "density"
        assert body["values"][1] == pytest.approx(0.3989422804, abs=1e-6)
        assert body["cdf_values"][2] == pytest.approx(0.841344746, abs=1e-6)

    def test_discrete_mass_named(self, client):
        response = client.post(
            "/api/v1/distributions/evaluate",
            headers=auth_headers(),
            json={
                "kind": "binomial",
                "params": {"n": 10, "p": 0.5},
                "points": [0, 5, 10],
            },
        )
        assert response.status_code == 200
        body = response.json()
        assert body["measure"] == "mass"
        assert body["values"][1] == pytest.approx(0.24609375)
        assert sum(body["values"]) < 1.0  # three points, not the whole support

    def test_invalid_parameter_is_the_named_422(self, client):
        response = client.post(
            "/api/v1/distributions/evaluate",
            headers=auth_headers(),
            json={
                "kind": "normal",
                "params": {"mu": 0.0, "sigma": -1.0},
                "points": [0.0],
            },
        )
        assert response.status_code == 422
        assert "sigma" in response.json()["detail"]

    def test_unknown_kind_is_the_named_422(self, client):
        response = client.post(
            "/api/v1/distributions/evaluate",
            headers=auth_headers(),
            json={"kind": "cauchy", "params": {}, "points": [0.0]},
        )
        assert response.status_code == 422
        assert "cauchy" in response.json()["detail"]


class TestQuantiles:
    def test_the_median_round_trip(self, client):
        response = client.post(
            "/api/v1/distributions/quantiles",
            headers=auth_headers(),
            json={
                "kind": "normal",
                "params": {"mu": 10.0, "sigma": 2.0},
                "probabilities": [0.025, 0.5, 0.975],
            },
        )
        assert response.status_code == 200
        body = response.json()
        assert body["values"][1] == pytest.approx(10.0)
        # the 95% interval: mu ± 1.959964 sigma
        assert body["values"][0] == pytest.approx(10.0 - 1.959964 * 2.0, abs=1e-4)
        assert body["values"][2] == pytest.approx(10.0 + 1.959964 * 2.0, abs=1e-4)

    def test_probability_bounds_enforced(self, client):
        response = client.post(
            "/api/v1/distributions/quantiles",
            headers=auth_headers(),
            json={"kind": "poisson", "params": {"mu": 3.0},
                  "probabilities": [0.5, 1.5]},
        )
        assert response.status_code == 422


class TestSample:
    def test_seeded_draws_reproduce(self, client):
        payload = {
            "kind": "poisson",
            "params": {"mu": 4.0},
            "size": 20,
            "seed": 9,
        }
        first = client.post(
            "/api/v1/distributions/sample", headers=auth_headers(),
            json=payload,
        )
        second = client.post(
            "/api/v1/distributions/sample", headers=auth_headers(),
            json=payload,
        )
        assert first.status_code == second.status_code == 200
        assert first.json()["values"] == second.json()["values"]
        # the population moments ride along (the light comparison)
        assert first.json()["population_mean"] == pytest.approx(4.0)

    def test_binomial_size_is_not_n(self, client):
        # the collision guard: size=50 draws, n=8 trials each
        response = client.post(
            "/api/v1/distributions/sample",
            headers=auth_headers(),
            json={
                "kind": "binomial",
                "params": {"n": 8, "p": 0.5},
                "size": 50,
                "seed": 3,
            },
        )
        assert response.status_code == 200
        body = response.json()
        assert len(body["values"]) == 50
        assert max(body["values"]) <= 8


class TestSummary:
    def test_honest_null_moments(self, client):
        response = client.post(
            "/api/v1/distributions/summary",
            headers=auth_headers(),
            json={"kind": "student_t", "params": {"df": 0.5}},
        )
        assert response.status_code == 200
        body = response.json()
        assert body["mean"] is None
        assert body["variance"] is None

    def test_the_lognormal_mean_above_median(self, client):
        response = client.post(
            "/api/v1/distributions/summary",
            headers=auth_headers(),
            json={"kind": "lognormal", "params": {"mu": 0.5, "sigma": 0.9}},
        )
        assert response.status_code == 200
        body = response.json()
        assert body["median"] == pytest.approx(1.6487212707, abs=1e-6)
        assert body["mean"] > body["median"]


class TestDiagnostics:
    def test_ks_on_a_true_sample(self, client):
        import numpy as np

        rng = np.random.default_rng(21)
        values = rng.normal(5.0, 1.5, 300).tolist()
        response = client.post(
            "/api/v1/distributions/diagnostics",
            headers=auth_headers(),
            json={
                "kind": "normal",
                "params": {"mu": 5.0, "sigma": 1.5},
                "values": values,
            },
        )
        assert response.status_code == 200
        body = response.json()
        assert body["test"]["name"] == "kolmogorov-smirnov"
        assert body["test"]["p_value"] > 0.01
        assert body["population_mean"] == pytest.approx(5.0)

    def test_chi_square_on_a_true_poisson_sample(self, client):
        import numpy as np

        rng = np.random.default_rng(8)
        values = rng.poisson(5.0, 500).tolist()
        response = client.post(
            "/api/v1/distributions/diagnostics",
            headers=auth_headers(),
            json={
                "kind": "poisson",
                "params": {"mu": 5.0},
                "values": values,
            },
        )
        assert response.status_code == 200
        body = response.json()
        assert body["test"]["name"] == "chi-square-pooled"
        assert body["test"]["verdict"] in ("consistent", "insufficient")

    def test_wrong_family_is_caught(self, client):
        import numpy as np

        rng = np.random.default_rng(5)
        values = rng.exponential(3.0, 400).tolist()
        response = client.post(
            "/api/v1/distributions/diagnostics",
            headers=auth_headers(),
            json={
                "kind": "normal",
                "params": {"mu": 3.0, "sigma": 3.0},
                "values": values,
            },
        )
        assert response.status_code == 200
        assert response.json()["test"]["p_value"] < 0.01

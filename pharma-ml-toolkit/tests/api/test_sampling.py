"""part25 Phase-14 — the /api/v1/sampling family, tested end to end.

The catalog contract (nine designs, the splits note, the honesty
rule), the seeded draws over inline tables with inclusion
probabilities and weights, and the non-probability honesty (null
probabilities, the not-representative statement).
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


AUTH_HEADERS = {"X-Session-Token": TEST_TOKEN}


def auth_headers():
    return dict(AUTH_HEADERS)


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        tc.headers.update(AUTH_HEADERS)  # every call carries the token
        yield tc



def _population(rows: int = 12) -> dict[str, list]:
    return {
        "id": [f"P{i:03d}" for i in range(rows)],
        "ward": (["A", "A", "A", "A", "B", "B", "B", "B",
                  "C", "C", "C", "C"])[:rows],
        "value": [float(i) for i in range(rows)],
    }


class TestCatalog:
    def test_nine_designs_with_honesty_rule(self, client):
        response = client.get("/api/v1/sampling", headers=auth_headers())
        assert response.status_code == 200
        body = response.json()
        assert len(body["designs"]) == 9
        assert body["probability"] == [
            "simple_random", "systematic", "stratified", "cluster",
            "multistage",
        ]
        assert "never reported representative" in body["honesty_rule"]
        assert "pharmaml.ml.splits" in body["splits_note"]


class TestDrawProbability:
    def test_simple_random_carries_probabilities_and_weights(self, client):
        response = client.post("/api/v1/sampling/draw", json={
            "design": "simple_random", "columns": _population(),
            "n": 4, "seed": 7,
        })
        assert response.status_code == 200
        body = response.json()
        assert body["probability"] is True
        assert body["representative"] is True
        assert body["inclusion_prob"] == [1.0 / 3.0] * 4  # 4 of 12
        assert body["weight"] == [3.0] * 4
        assert body["columns"]["id"]  # the sample rows ride along
        assert body["n_sample"] == 4

    def test_stratified_over_inline_table(self, client):
        response = client.post("/api/v1/sampling/draw", json={
            "design": "stratified", "columns": _population(),
            "stratum": "ward", "n": 6, "seed": 1,
        })
        assert response.status_code == 200
        body = response.json()
        assert body["n_sample"] == 6
        assert body["inclusion_prob"] == [0.5] * 6
        per_ward = body["report"]["per_stratum"]
        assert sum(v["selected"] for v in per_ward.values()) == 6

    def test_cluster_whole_wards(self, client):
        response = client.post("/api/v1/sampling/draw", json={
            "design": "cluster", "columns": _population(),
            "cluster": "ward", "n_clusters": 1, "seed": 2,
        })
        assert response.status_code == 200
        body = response.json()
        assert body["n_sample"] == 4
        assert len(set(body["columns"]["ward"])) == 1
        assert body["inclusion_prob"] == [1.0 / 3.0] * 4

    def test_seed_required_for_probability_designs(self, client):
        response = client.post("/api/v1/sampling/draw", json={
            "design": "simple_random", "columns": _population(), "n": 3,
        })
        assert response.status_code == 422
        assert "seed is required" in response.json()["detail"]

    def test_seeded_reproducibility_through_the_api(self, client):
        draws = [
            client.post("/api/v1/sampling/draw", json={
                "design": "systematic", "columns": _population(),
                "n": 4, "seed": 3,
            }).json()
            for _ in range(2)
        ]
        assert draws[0]["columns"]["id"] == draws[1]["columns"]["id"]


class TestDrawNonProbability:
    def test_convenience_is_honestly_non_representative(self, client):
        response = client.post("/api/v1/sampling/draw", json={
            "design": "convenience", "columns": _population(), "n": 3,
        })
        assert response.status_code == 200
        body = response.json()
        assert body["probability"] is False
        assert body["representative"] is False
        assert body["inclusion_prob"] is None
        assert body["weight"] is None
        assert "not representative" in body["statement"]
        assert body["columns"]["id"] == ["P000", "P001", "P002"]

    def test_quota_reports_unfilled(self, client):
        response = client.post("/api/v1/sampling/draw", json={
            "design": "quota", "columns": _population(6),
            "stratum": "ward", "quotas": {"A": 2, "B": 9},
        })
        assert response.status_code == 200
        body = response.json()
        assert body["report"]["unfilled"] == {"B": 7}  # ward B has only 2 rows

    def test_snowball_over_links(self, client):
        response = client.post("/api/v1/sampling/draw", json={
            "design": "snowball", "columns": _population(8),
            "seeds": [0], "links": {"0": [1, 2], "1": [3]}, "waves": 2,
        })
        assert response.status_code == 200
        body = response.json()
        assert body["n_sample"] == 4
        assert body["representative"] is False

    def test_purposive_positions(self, client):
        response = client.post("/api/v1/sampling/draw", json={
            "design": "purposive", "columns": _population(6),
            "positions": [1, 4],
        })
        assert response.status_code == 200
        assert response.json()["columns"]["id"] == ["P001", "P004"]


class TestValidation:
    def test_unknown_design_422(self, client):
        response = client.post("/api/v1/sampling/draw", json={
            "design": "grab_bag", "columns": _population(), "n": 2, "seed": 0,
        })
        assert response.status_code == 422
        assert "unknown sampling design" in response.json()["detail"]

    def test_row_bound_enforced(self, client):
        response = client.post("/api/v1/sampling/draw", json={
            "design": "simple_random",
            "columns": {"x": [float(i) for i in range(501)]},
            "n": 2, "seed": 0,
        })
        assert response.status_code == 422
        assert "500" in response.json()["detail"]

    def test_paths_registered(self, client):
        spec = client.app.openapi()
        for path in ("/api/v1/sampling", "/api/v1/sampling/draw"):
            assert path in spec["paths"]

"""part25 Phase-15 — the /api/v1/algorithms family, tested end to end.

The category catalog (with the ``?category=`` filter), the single
card, the search lane, and the 422 mapping for unknown names and
categories.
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



class TestCatalog:
    def test_categories_with_counts(self, client):
        response = client.get("/api/v1/algorithms", headers=auth_headers())
        assert response.status_code == 200
        body = response.json()
        assert body["n_entries"] == 37
        categories = body["categories"]
        assert categories["clustering"]["n_algorithms"] == 5
        assert categories["framework"]["n_algorithms"] == 1
        assert "mdp" in categories["framework"]["algorithms"]

    def test_category_filter(self, client):
        response = client.get(
            "/api/v1/algorithms", params={"category": "clustering"}
        )
        assert response.status_code == 200
        body = response.json()
        assert body["category"] == "clustering"
        assert {a["name"] for a in body["algorithms"]} == {
            "k_means", "hierarchical", "dbscan", "meanshift", "spectral",
        }

    def test_unknown_category_422(self, client):
        response = client.get(
            "/api/v1/algorithms", params={"category": "nonsense"}
        )
        assert response.status_code == 422
        assert "unknown category" in response.json()["detail"]


class TestCard:
    def test_full_card_fields(self, client):
        response = client.get("/api/v1/algorithms/t_sne", headers=auth_headers())
        assert response.status_code == 200
        card = response.json()
        assert set(card) == {
            "name", "categories", "task", "schema", "hyperparameters",
            "validation", "resources", "limitations", "persistence",
            "engine", "status", "tags",
        }
        assert card["status"] == "native"
        assert "visualization" in card["tags"]
        assert "not a prediction classifier" in card["limitations"]

    def test_reference_card_is_honest(self, client):
        response = client.get("/api/v1/algorithms/gan", headers=auth_headers())
        assert response.status_code == 200
        card = response.json()
        assert card["status"] == "reference"
        assert card["engine"].startswith("none")

    def test_unknown_name_422(self, client):
        response = client.get("/api/v1/algorithms/perceptron_v9", headers=auth_headers())
        assert response.status_code == 422
        assert "36 algorithms" in response.json()["detail"]


class TestSearch:
    def test_search_by_limitation(self, client):
        response = client.get(
            "/api/v1/algorithms/search", params={"q": "mode collapse"}
        )
        assert response.status_code == 200
        body = response.json()
        assert body["n_hits"] == 1
        assert body["algorithms"][0]["name"] == "gan"

    def test_search_empty_query_422(self, client):
        response = client.get("/api/v1/algorithms/search", params={"q": " "}, headers=auth_headers())
        assert response.status_code == 422

    def test_search_finds_the_framework(self, client):
        response = client.get(
            "/api/v1/algorithms/search", params={"q": "Markov"}
        )
        assert response.status_code == 200
        names = [a["name"] for a in response.json()["algorithms"]]
        assert "mdp" in names


class TestTheContract:
    def test_paths_registered(self, client):
        spec = client.app.openapi()
        for path in (
            "/api/v1/algorithms", "/api/v1/algorithms/search",
            "/api/v1/algorithms/{name}",
        ):
            assert path in spec["paths"]

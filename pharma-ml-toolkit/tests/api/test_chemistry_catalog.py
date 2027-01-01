"""part25 §6 Phase 3 — the catalog/estimate/exact-columns API lanes."""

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


class TestCatalogRoute:
    def test_catalog_lists_entries(self, client):
        r = client.get(
            "/api/v1/chemistry/descriptor-catalog", headers=auth_headers()
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["total"] > 200
        families = {e["family"] for e in body["entries"]}
        assert {"rdkit_2d", "fingerprint", "mordred"} <= families
        one = next(e for e in body["entries"] if e["id"] == "rdkit.MolWt")
        assert one["unit"] == "g/mol"
        assert one["kind"] == "descriptor"

    def test_catalog_family_and_query_filters(self, client):
        r = client.get(
            "/api/v1/chemistry/descriptor-catalog",
            params={"family": "fingerprint"},
            headers=auth_headers(),
        )
        assert r.status_code == 200
        assert all(e["family"] == "fingerprint" for e in r.json()["entries"])
        r = client.get(
            "/api/v1/chemistry/descriptor-catalog",
            params={"q": "molecular weight"},
            headers=auth_headers(),
        )
        assert any(e["label"] == "MolWt" for e in r.json()["entries"])

    def test_catalog_unknown_family_is_422(self, client):
        r = client.get(
            "/api/v1/chemistry/descriptor-catalog",
            params={"family": "nope"},
            headers=auth_headers(),
        )
        assert r.status_code == 422
        assert "family" in r.json()["detail"]


class TestEstimateRoute:
    def test_estimate_arithmetic(self, client):
        r = client.post(
            "/api/v1/chemistry/descriptor-estimate",
            json={"selection": ["rdkit.MolWt", "fp.morgan"], "n_rows": 500},
            headers=auth_headers(),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["columns"] == 1 + 2048
        assert body["estimated_bytes"] == 1 * 500 * 8 + 2048 * 500

    def test_estimate_rejects_unknown_id(self, client):
        r = client.post(
            "/api/v1/chemistry/descriptor-estimate",
            json={"selection": ["rdkit.Nope"], "n_rows": 10},
            headers=auth_headers(),
        )
        assert r.status_code == 422
        assert "unknown" in r.json()["detail"]

    def test_estimate_rejects_undeclared_control(self, client):
        # item 19: a radius on the path-based family (which declares no
        # radius) is a typed 422, never a silent ignore
        r = client.post(
            "/api/v1/chemistry/descriptor-estimate",
            json={
                "selection": [{"id": "fp.rdkit", "params": {"radius": 3}}],
                "n_rows": 10,
            },
            headers=auth_headers(),
        )
        assert r.status_code == 422
        assert "radius" in r.json()["detail"]


class TestExactColumnComputeRoute:
    def test_descriptors_with_catalog_columns(self, client):
        r = client.post(
            "/api/v1/chemistry/descriptors",
            json={
                "smiles": ["CCO", "c1ccccc1"],
                "columns": ["rdkit.MolWt", "rdkit.TPSA"],
                "mode": "sync",
            },
            headers=auth_headers(),
        )
        assert r.status_code == 200, r.text
        result = r.json()["result"]
        assert result["columns"] == ["SMILES", "MolWt", "TPSA"]

    def test_descriptors_unknown_catalog_id_is_422(self, client):
        r = client.post(
            "/api/v1/chemistry/descriptors",
            json={
                "smiles": ["CCO"],
                "columns": ["rdkit.Nope"],
                "mode": "sync",
            },
            headers=auth_headers(),
        )
        assert r.status_code == 422
        assert "unknown" in r.json()["detail"]

    def test_descriptors_fingerprint_id_in_columns_is_422(self, client):
        r = client.post(
            "/api/v1/chemistry/descriptors",
            json={
                "smiles": ["CCO"],
                "columns": ["fp.morgan"],
                "mode": "sync",
            },
            headers=auth_headers(),
        )
        assert r.status_code == 422
        assert "rdkit" in r.json()["detail"]

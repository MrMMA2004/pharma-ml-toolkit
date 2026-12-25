"""The molecule-level MPO API lane over the REAL in-tree backend
(``pharmaml.ml.mpo.score_mpo``): the registry vocabulary, real
constraint scoring over aspirin/caffeine, invalid-row accounting,
required gates, and the honest 422s.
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


class TestMpoRegistry:
    def test_registry_vocabulary(self, client):
        r = client.get("/api/v1/mpo/registry", headers=auth_headers())
        assert r.status_code == 200
        body = r.json()
        assert body["schema"] == "pharmaml-mpo/1"
        assert body["goals"] == ["maximize", "minimize", "target", "range"]
        assert "QED" in body["physchem_properties"]
        assert "molecular_weight" in body["physchem_properties"]
        assert body["limits"] == {"max_smiles": 200, "max_constraints": 32}
        assert body["provenance"]["backend"] == "pharmaml.ml.mpo"
        assert body["provenance"]["shipped_models"] == 0
        assert "never experimental facts" in body["provenance"]["disclaimer"]
        assert body["score_url"] == "/api/v1/mpo/score"


class TestMpoScore:
    def test_scores_real_molecules_and_counts_invalid_rows(self, client):
        r = client.post(
            "/api/v1/mpo/score",
            headers=auth_headers(),
            json={
                "smiles": [
                    "CC(=O)Oc1ccccc1C(=O)O",
                    "CN1C=NC2=C1C(=O)N(C)C(=O)N2C",
                    "not-a-smiles",
                ],
                "constraints": [
                    {
                        "property": "QED",
                        "goal": "maximize",
                        "low": 0.0,
                        "high": 1.0,
                        "weight": 1.0,
                    },
                    {
                        "property": "molecular_weight",
                        "goal": "range",
                        "low": 100.0,
                        "high": 500.0,
                        "weight": 1.0,
                    },
                ],
            },
        )
        assert r.status_code == 200
        body = r.json()
        assert body["schema"] == "pharmaml-mpo/1"
        assert body["n_rows"] == 3
        assert body["n_valid"] == 2
        assert body["n_invalid"] == 1
        assert body["n_feasible"] == 2
        assert body["invalid_rows"][0]["row"] == 2
        assert body["invalid_rows"][0]["smiles"] == "not-a-smiles"
        rows = body["rows"]
        # aspirin has the higher QED -> ranked first
        assert rows[0]["smiles"] == "CC(=O)Oc1ccccc1C(=O)O"
        assert rows[0]["score"] > rows[1]["score"] > 0.0
        assert body["best"]["smiles"] == rows[0]["smiles"]
        assert body["constraints"][0]["source"] == "physchem_panel"
        assert body["provenance"]["backend"] == "pharmaml.ml.mpo"

    def test_required_gate_marks_infeasible(self, client):
        r = client.post(
            "/api/v1/mpo/score",
            headers=auth_headers(),
            json={
                "smiles": ["CCO", "CCCCCCCCCCCCCCCCCCCC"],
                "constraints": [
                    {
                        "property": "molecular_weight",
                        "goal": "maximize",
                        "low": 100.0,
                        "high": 400.0,
                        "required": True,
                    }
                ],
            },
        )
        assert r.status_code == 200
        body = r.json()
        assert body["n_feasible"] == 1
        assert body["best"]["smiles"] == "CCCCCCCCCCCCCCCCCCCC"
        assert body["rows"][1]["feasible"] is False
        assert body["rows"][1]["violations"]

    def test_unknown_property_is_a_typed_422(self, client):
        r = client.post(
            "/api/v1/mpo/score",
            headers=auth_headers(),
            json={
                "smiles": ["CCO"],
                "constraints": [
                    {
                        "property": "not_a_property",
                        "goal": "maximize",
                        "low": 0.0,
                        "high": 1.0,
                    }
                ],
            },
        )
        assert r.status_code == 422
        assert "unknown property" in r.json()["detail"]

    def test_missing_constraints_rejected(self, client):
        r = client.post(
            "/api/v1/mpo/score",
            headers=auth_headers(),
            json={"smiles": ["CCO"], "constraints": []},
        )
        assert r.status_code == 422

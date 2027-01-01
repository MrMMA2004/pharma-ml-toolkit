"""part25 Phase 4 -- ``POST /api/v1/chemistry/sa-score``: the reference
lane the installed-sidecar acceptance test (packaging/windows/
verify_sidecar.py) exercises on the frozen bundle.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.exceptions import DependencyError

TEST_TOKEN = "test-session-token-0123456789"
ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O"
ETHANOL = "CCO"
CAFFEINE = "Cn1cnc2c1c(=O)n(C)c(=O)n2C"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth():
    return {"X-Session-Token": TEST_TOKEN}


def score(tc: TestClient, **body):
    return tc.post("/api/v1/chemistry/sa-score", json=body, headers=auth())


class TestReferenceValues:
    def test_reference_molecules_reproduce_the_source_tree_values(self, client):
        r = score(client, smiles=[ASPIRIN, ETHANOL, CAFFEINE])
        assert r.status_code == 200, r.text
        body = r.json()
        scores = [row["score"] for row in body["results"]]
        assert scores == [1.58, 1.98, 2.298]
        assert body["n_total"] == 3 and body["n_scored"] == 3 and body["n_invalid"] == 0
        assert body["statistics"]["min"] == 1.58
        assert body["statistics"]["max"] == 2.298

    def test_invalid_smiles_is_accounted_never_scored(self, client):
        r = score(client, smiles=[ASPIRIN, "not-a-smiles", ""])
        assert r.status_code == 200
        body = r.json()
        assert body["n_scored"] == 1 and body["n_invalid"] == 2
        bad = body["results"][1]
        assert bad["valid"] is False and bad["score"] is None
        assert bad["smiles"] == "not-a-smiles"
        assert bad["error"]
        assert body["statistics"]["min"] == 1.58

    def test_batch_preserves_input_order_and_canonical_smiles(self, client):
        r = score(client, smiles=[CAFFEINE, ASPIRIN])
        rows = r.json()["results"]
        assert [row["smiles"] for row in rows] == [CAFFEINE, ASPIRIN]
        # the canonical form is RDKit's, never the input string verbatim
        from rdkit import Chem

        expected = Chem.MolToSmiles(Chem.MolFromSmiles(CAFFEINE))
        assert rows[0]["canonicalSmiles"] == expected
        assert rows[0]["canonicalSmiles"] != CAFFEINE


class TestPayloadContract:
    def test_method_direction_limitations_and_provenance_ride_along(self, client):
        body = score(client, smiles=[ASPIRIN]).json()
        assert "Ertl" in body["method"]
        assert body["direction"] == "lower = estimated easier to synthesise"
        assert "not" in body["limitations"] and "synthesis" in body["limitations"]
        prov = body["provenance"]
        assert prov["path"] == "Contrib/SA_Score/fpscores.pkl.gz"
        assert prov["license"].startswith("BSD-3-Clause")
        located = prov["located"]
        assert located is not None
        assert located["verified"] is True
        assert located["source"] == "rdkit-wheel"
        assert len(located["sha256"]) == 64
        assert located["sha256"] in prov["known_sha256"]

    def test_filter_inactive_keeps_every_row(self, client):
        body = score(client, smiles=[ASPIRIN, "bad"]).json()
        assert body["filter"]["active"] is False
        assert body["filter"]["kept_indices"] == [0, 1]
        assert body["filter"]["rejected_indices"] == []

    def test_filter_returns_kept_and_rejected_indices(self, client):
        body = score(client, smiles=[ASPIRIN, CAFFEINE, "bad"], max_sa=2.0).json()
        assert body["filter"]["active"] is True
        assert body["filter"]["kept_indices"] == [0]
        assert body["filter"]["rejected_indices"] == [1, 2]

    def test_min_sa_filter(self, client):
        body = score(client, smiles=[ASPIRIN, CAFFEINE], min_sa=2.0).json()
        assert body["filter"]["kept_indices"] == [1]
        assert body["filter"]["rejected_indices"] == [0]


class TestValidation:
    @pytest.mark.parametrize(
        "body",
        [
            {"smiles": []},
            {"smiles": ["CCO"] * 501},
            {"smiles": ["CCO"], "min_sa": 0.5},
            {"smiles": ["CCO"], "max_sa": 11.0},
            {"smiles": ["C" * 2001]},
            {"smiles": "CCO"},
            {},
        ],
    )
    def test_typed_422_on_invalid_bodies(self, client, body):
        assert score(client, **body).status_code == 422

    def test_min_above_max_is_a_typed_422(self, client):
        r = score(client, smiles=["CCO"], min_sa=3.0, max_sa=2.0)
        assert r.status_code == 422
        assert "min_sa" in r.json()["detail"]

    def test_guard_requires_the_session_token(self, client):
        r = client.post("/api/v1/chemistry/sa-score", json={"smiles": ["CCO"]})
        assert r.status_code in (401, 403)


class TestMissingDependency:
    def test_missing_or_untrusted_database_is_a_typed_422_never_a_score(
        self, client, monkeypatch: pytest.MonkeyPatch
    ):
        from pharmaml.api.routes import chemistry

        def _missing(smiles):
            raise DependencyError(
                "The RDKit Contrib SA_Score database (Contrib/SA_Score/"
                "fpscores.pkl.gz) was not found. Paths tried: /x/fpscores.pkl.gz"
            )

        monkeypatch.setattr(chemistry, "sa_scores", _missing)
        r = score(client, smiles=[ASPIRIN])
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "fpscores.pkl.gz" in detail and "/x/fpscores.pkl.gz" in detail
        assert "score" not in r.json()

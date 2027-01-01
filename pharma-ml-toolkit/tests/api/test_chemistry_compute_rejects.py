"""part23 §2.1 — the compute lane's honest per-row reject accounting.

The descriptor/fingerprint compute endpoints carry the register lane's
own ``rejected`` contract (row/input/reason), and the fingerprint
payload's ``invalid_indices`` names the TRUE invalid positions (the
pre-existing misnomer carried the engine's valid list — found by the
Stage-B read-only audit and fixed with this suite).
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


class TestComputeRejectAccounting:
    def test_descriptors_carry_per_row_rejects(self, client):
        r = client.post(
            "/api/v1/chemistry/descriptors",
            headers=auth_headers(),
            json={
                "smiles": ["CCO", "not-a-smiles", "c1ccccc1"],
                "descriptor_set": "morgan",
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        result = r.json()["result"]
        assert result["shape"][0] == 2  # the two parseable rows
        assert result["rejected"] == [
            {"row": 1, "input": "not-a-smiles", "reason": "unparseable"}
        ]

    def test_all_valid_descriptors_carry_an_empty_reject_list(
        self, client
    ):
        r = client.post(
            "/api/v1/chemistry/descriptors",
            headers=auth_headers(),
            json={
                "smiles": ["CCO", "c1ccccc1"],
                "descriptor_set": "rdkit_all",
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        assert r.json()["result"]["rejected"] == []

    def test_fingerprint_invalid_indices_are_the_true_invalid(
        self, client
    ):
        r = client.post(
            "/api/v1/chemistry/fingerprints",
            headers=auth_headers(),
            json={
                "smiles": ["CCO", "bogus", "c1ccccc1"],
                "kind": "morgan",
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        result = r.json()["result"]
        # the TRUE invalid positions — never the engine's valid list
        assert result["invalid_indices"] == [1]
        assert result["shape"][0] == 2  # matrix rows == valid count
        assert result["rejected"] == [
            {"row": 1, "input": "bogus", "reason": "unparseable"}
        ]

    def test_fingerprint_all_valid_invalid_list_empty(self, client):
        r = client.post(
            "/api/v1/chemistry/fingerprints",
            headers=auth_headers(),
            json={
                "smiles": ["CCO", "CCC"],
                "kind": "morgan",
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        result = r.json()["result"]
        assert result["invalid_indices"] == []
        assert result["rejected"] == []
        assert result["shape"][0] == 2

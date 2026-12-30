"""FastAPI tests for the migrated Generative AI molecule-surgery lane."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "molecule-surgery-session-token-0123456789"


@pytest.fixture()
def client():
    pytest.importorskip("rdkit")
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as test_client:
        yield test_client


def _headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _post(client: TestClient, payload: dict):
    return client.post(
        "/api/v1/generative/surgery",
        headers=_headers(),
        json=payload,
    )


def test_ring_topology_enumerates_real_canonical_mutants_and_registers_grid(client):
    response = _post(
        client,
        {
            "mode": "topology",
            "smiles": "C1CCNCC1",
            "min_ring_size": 5,
            "max_ring_size": 8,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["mode"] == "topology"
    assert body["source"] == "C1CCNCC1"
    assert isinstance(body["mutants"], list)
    assert len(body["mutants"]) == len(set(body["mutants"]))
    assert all(isinstance(smiles, str) and smiles for smiles in body["mutants"])
    assert body["grid_panels"] == min(len(body["mutants"]), 24)
    assert body["artifact"]["kind"] == "figure"
    assert body["artifact"]["filename"].endswith(".png")
    assert body["artifact"]["provenance"]["context"]["operation"] == "ring-topology"


def test_aromatic_and_invalid_molecules_do_not_claim_ring_mutants(client):
    aromatic = _post(
        client,
        {"mode": "topology", "smiles": "c1ccccc1"},
    )
    assert aromatic.status_code == 200, aromatic.text
    assert aromatic.json()["mutants"] == []
    assert "No qualifying saturated ring" in aromatic.json()["summary"]

    invalid = _post(
        client,
        {"mode": "topology", "smiles": "not-a-smiles"},
    )
    assert invalid.status_code == 422
    assert "did not parse" in invalid.json()["detail"]


def test_scaffold_hop_breed_is_seeded_bounded_and_artifact_backed(client):
    payload = {
        "mode": "breed",
        "parent_a": "CC(=O)Oc1ccccc1C(=O)O",
        "parent_b": "NC(=O)c1ccccc1",
        "children": 4,
        "seed": 42,
        "max_smiles_length": 120,
        "min_heavy_atoms": 3,
    }
    first = _post(client, payload)
    second = _post(client, payload)
    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text
    body = first.json()
    assert body["mode"] == "breed"
    assert body["children"] == 4
    assert body["seed"] == 42
    assert len(body["litter"]) == 4
    assert body["viable"] == sum(child is not None for child in body["litter"])
    assert body["litter"] == second.json()["litter"]
    assert body["artifact"]["kind"] == "figure"
    assert body["artifact"]["provenance"]["context"]["operation"] == "scaffold-hop"
    assert "the generated structures are not a synthesis or activity prediction" in body["summary"]


def test_molecule_surgery_rejects_bad_inputs_and_requires_session(client):
    missing_parent = _post(
        client,
        {
            "mode": "breed",
            "parent_a": "CCO",
            "parent_b": "",
            "children": 2,
            "seed": 3,
        },
    )
    assert missing_parent.status_code == 422

    excessive_children = _post(
        client,
        {
            "mode": "breed",
            "parent_a": "CCO",
            "parent_b": "CCN",
            "children": 9,
            "seed": 3,
        },
    )
    assert excessive_children.status_code == 422

    no_auth = client.post(
        "/api/v1/generative/surgery",
        json={"mode": "topology", "smiles": "C1CCNCC1"},
    )
    assert no_auth.status_code == 401

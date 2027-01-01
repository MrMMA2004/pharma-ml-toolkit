"""Bounded structure conversion API for the installable Datasets workflow."""
from __future__ import annotations

import hashlib

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.exceptions import DependencyError

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def test_canonical_smiles_conversion_preserves_invalid_rows_and_registers_artifact(client):
    response = client.post(
        "/api/v1/chemistry/structures/convert",
        headers=auth_headers(),
        json={
            "smiles": ["C(C)O", "c1ccccc1", "C1("],
            "names": ["ethanol", "benzene", "invalid"],
            "output": "smiles",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["output"] == "smiles"
    assert body["nInput"] == 3
    assert body["nValid"] == 2
    assert body["nModels"] == 0
    assert [row["ok"] for row in body["rows"]] == [True, True, False]
    assert body["rows"][0]["output"] == "CCO"
    assert body["rows"][0]["name"] == "ethanol"
    assert body["rows"][2]["error"]
    artifact = body["artifact"]
    assert artifact["filename"] == "structures.smi"
    assert artifact["provenance"]["workflow"] == "datasets"
    download = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=auth_headers(),
    )
    assert download.status_code == 200
    assert hashlib.sha256(download.content).hexdigest() == artifact["sha256"]
    assert download.headers["x-artifact-sha256"] == artifact["sha256"]
    assert b"CCO\tethanol" in download.content


def test_canonical_tautomer_mode_maps_keto_enol_pair_to_same_output(client):
    response = client.post(
        "/api/v1/chemistry/structures/convert",
        headers=auth_headers(),
        json={
            "smiles": ["CC(=O)CC(C)=O", "CC(O)=CC(C)=O"],
            "output": "tautomer",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["nValid"] == 2
    assert all(row["ok"] for row in body["rows"])
    assert body["rows"][0]["output"] == body["rows"][1]["output"]


def test_sdf3d_uses_bounded_etkdgv3_models_and_real_sdf_artifact(client):
    response = client.post(
        "/api/v1/chemistry/structures/convert",
        headers=auth_headers(),
        json={
            "smiles": ["CCO", "CCN"],
            "names": ["ethanol", "ethylamine"],
            "output": "sdf3d",
            "num_confs": 2,
            "canonicalize": False,
            "seed": 4242,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["nInput"] == 2
    assert body["nValid"] == 2
    assert body["nModels"] == 4
    assert [row["conformers"] for row in body["rows"]] == [2, 2]
    assert body["seed"] == 4242
    artifact = body["artifact"]
    assert artifact["filename"] == "structures.sdf"
    assert artifact["content_type"].startswith("chemical/x-mdl-sdfile")
    download = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=auth_headers(),
    )
    assert download.status_code == 200
    assert hashlib.sha256(download.content).hexdigest() == artifact["sha256"]
    assert download.content.count(b"$$$$") == 4
    assert b"ethanol_conf1" in download.content
    assert b"ethylamine_conf2" in download.content


def test_all_invalid_rows_are_returned_without_an_empty_artifact(client):
    response = client.post(
        "/api/v1/chemistry/structures/convert",
        headers=auth_headers(),
        json={"smiles": ["C1(", "not-a-smiles"], "output": "smiles"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["nInput"] == 2
    assert body["nValid"] == 0
    assert body["artifact"] is None
    assert len(body["rows"]) == 2
    assert all(row["ok"] is False and row["error"] for row in body["rows"])


@pytest.mark.parametrize(
    "payload",
    [
        {"smiles": []},
        {"smiles": [" "]},
        {"smiles": ["C" * 4097]},
        {"smiles": ["CCO"] * 31},
        {"smiles": ["CCO"], "names": ["a", "b"]},
        {"smiles": ["CCO"], "num_confs": 21},
        {"smiles": ["CCO"], "seed": -1},
        {"smiles": ["CCO"], "seed": 0},
        {"smiles": ["CCO"], "num_confs": True},
    ],
)
def test_structure_converter_rejects_out_of_contract_inputs(client, payload):
    response = client.post(
        "/api/v1/chemistry/structures/convert",
        headers=auth_headers(),
        json=payload,
    )
    assert response.status_code == 422


def test_structure_converter_returns_typed_missing_rdkit_error(client, monkeypatch):
    def missing_rdkit():
        raise DependencyError("RDKit unavailable in this environment.")

    monkeypatch.setattr(
        "pharmaml.chem.structures.require_rdkit_standardize",
        missing_rdkit,
    )
    response = client.post(
        "/api/v1/chemistry/structures/convert",
        headers=auth_headers(),
        json={"smiles": ["CCO"]},
    )
    assert response.status_code == 422
    assert "RDKit unavailable" in response.json()["detail"]


def test_structure_converter_requires_session_token(client):
    response = client.post(
        "/api/v1/chemistry/structures/convert",
        json={"smiles": ["CCO"]},
    )
    assert response.status_code in (401, 403)

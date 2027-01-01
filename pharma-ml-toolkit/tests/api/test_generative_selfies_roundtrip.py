"""The installable Generative workflow's standalone SELFIES codec audit."""
from __future__ import annotations

import hashlib

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def test_selfies_roundtrip_uses_production_codec_and_registers_csv_artifact(client):
    response = client.post(
        "/api/v1/generative/selfies/roundtrip",
        headers=headers(),
        json={"smiles": ["CCO", "c1ccccc1", "C1("]},
    )
    assert response.status_code == 200, response.text
    body = response.json()

    assert body["nInput"] == 3
    assert body["nParsed"] == 2
    assert body["nEncoded"] == 2
    assert body["nDecoded"] == 2
    assert body["nCanonicalMatch"] == 2
    assert body["fidelity"] == pytest.approx(2 / 3)
    assert body["alphabetSize"] > 0
    assert body["maxSelfiesLen"] > 0
    assert body["rdkitVersion"]
    assert len(body["rows"]) == 3
    assert body["rows"][0]["selfies"]
    assert body["rows"][0]["decoded"]
    assert body["rows"][0]["canonicalMatch"] is True
    assert body["rows"][2]["ok"] is False
    assert body["rows"][2]["error"]

    artifact = body["artifact"]
    assert artifact["kind"] == "table"
    assert artifact["filename"] == "selfies-roundtrip-audit.csv"
    assert artifact["provenance"]["workflow"] == "generative"
    download = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=headers(),
    )
    assert download.status_code == 200
    assert hashlib.sha256(download.content).hexdigest() == artifact["sha256"]
    assert download.headers["x-artifact-sha256"] == artifact["sha256"]
    assert download.content.startswith(
        b"index,smiles,selfies,decoded,canonical_match,ok,error\n"
    )
    assert b"C1(" in download.content


def test_selfies_roundtrip_rejects_empty_oversized_and_long_inputs(client):
    base = "/api/v1/generative/selfies/roundtrip"
    empty = client.post(base, headers=headers(), json={"smiles": [" ", ""]})
    assert empty.status_code == 422
    assert "non-empty" in empty.json()["detail"].lower()

    too_many = client.post(
        base,
        headers=headers(),
        json={"smiles": ["CCO"] * 51},
    )
    assert too_many.status_code == 422

    too_long = client.post(
        base,
        headers=headers(),
        json={"smiles": ["C" * 4097]},
    )
    assert too_long.status_code == 422
    assert "4096" in too_long.json()["detail"]


def test_selfies_roundtrip_returns_typed_rdkit_dependency_error(client, monkeypatch):
    import builtins

    original_import = builtins.__import__

    def without_rdkit(name, globals=None, locals=None, fromlist=(), level=0):
        if name == "rdkit" or name.startswith("rdkit."):
            raise ImportError("simulated missing RDKit")
        return original_import(name, globals, locals, fromlist, level)

    monkeypatch.setattr(builtins, "__import__", without_rdkit)
    response = client.post(
        "/api/v1/generative/selfies/roundtrip",
        headers=headers(),
        json={"smiles": ["CCO"]},
    )
    assert response.status_code == 422
    assert "RDKit is required" in response.json()["detail"]
    assert "Chemistry extra" in response.json()["detail"]


def test_selfies_roundtrip_returns_typed_selfies_dependency_error(client, monkeypatch):
    import builtins

    original_import = builtins.__import__

    def without_selfies(name, globals=None, locals=None, fromlist=(), level=0):
        if name == "selfies" or name.startswith("selfies."):
            raise ImportError("simulated missing SELFIES")
        return original_import(name, globals, locals, fromlist, level)

    monkeypatch.setattr(builtins, "__import__", without_selfies)
    response = client.post(
        "/api/v1/generative/selfies/roundtrip",
        headers=headers(),
        json={"smiles": ["CCO"]},
    )
    assert response.status_code == 422
    assert "SELFIES" in response.json()["detail"]

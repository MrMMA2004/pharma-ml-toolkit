"""The installable Generative workflow's REINVENT score-transform preview."""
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


def test_score_transform_preview_uses_rdkit_engine_and_registers_csv_artifact(client):
    response = client.post(
        "/api/v1/generative/scoring/preview",
        headers=headers(),
        json={
            "smiles": [
                "CCO",
                "CC(=O)Oc1ccccc1C(=O)O",
                "Cc1ccc([N+](=O)[O-])cc1",
                "C1(",
            ],
            "component": "molecular_weight",
            "transform": "DoubleSigmoid",
            "params": {"low": 100, "high": 300, "k": 100},
            "alerts": ["[N+](=O)[O-]"],
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["component"] == "molecular_weight"
    assert body["transform"] == "doublesigmoid"
    assert body["component_label"] == "Molecular weight"
    assert body["rdkitVersion"]
    assert body["transforms"] == [
        "doublesigmoid",
        "exponentialdecay",
        "leftstep",
        "reversesigmoid",
        "rightstep",
        "sigmoid",
        "step",
    ]
    rows = body["rows"]
    assert len(rows) == 4
    assert rows[0]["raw"] == pytest.approx(46.069)
    assert rows[0]["score"] == pytest.approx(0.0, abs=1e-4)
    assert 0.0 <= rows[1]["score"] <= 1.0
    assert rows[2]["alerts"] == ["[N+](=O)[O-]"]
    assert rows[3]["score"] == 0.0
    assert rows[3]["ok"] is False
    assert "could not parse" in rows[3]["error"].lower()

    artifact = body["artifact"]
    assert artifact["kind"] == "table"
    assert artifact["filename"] == "reinvent-score-transform-preview.csv"
    assert artifact["provenance"]["workflow"] == "generative"
    download = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=headers(),
    )
    assert download.status_code == 200
    assert hashlib.sha256(download.content).hexdigest() == artifact["sha256"]
    assert download.headers["x-artifact-sha256"] == artifact["sha256"]
    assert download.content.startswith(b"index,smiles,raw,score,standardized,changed,alerts,error\n")
    assert b"Cc1ccc([N+](=O)[O-])cc1" in download.content


def test_score_transform_preview_refuses_unknown_components_and_transforms(client):
    base = {
        "smiles": ["CCO"],
        "component": "molecular_weight",
        "transform": "Sigmoid",
        "params": {"low": 0, "high": 1, "k": 1},
    }
    bad_component = client.post(
        "/api/v1/generative/scoring/preview",
        headers=headers(),
        json={**base, "component": "not-a-component"},
    )
    assert bad_component.status_code == 422
    assert "unknown raw component" in bad_component.json()["detail"].lower()

    categorical = client.post(
        "/api/v1/generative/scoring/preview",
        headers=headers(),
        json={**base, "transform": "ValueMapping", "params": {"MMP": 1}},
    )
    assert categorical.status_code == 422
    assert "numeric REINVENT transforms" in categorical.json()["detail"]


def test_score_transform_preview_validates_transform_params_and_custom_smarts(client):
    base = {"smiles": ["CCO"], "component": "qed"}
    invalid_params = client.post(
        "/api/v1/generative/scoring/preview",
        headers=headers(),
        json={
            **base,
            "transform": "Sigmoid",
            "params": {"low": 2, "high": 1, "k": 0},
        },
    )
    assert invalid_params.status_code == 422
    assert "low" in invalid_params.json()["detail"].lower() or "k" in invalid_params.json()["detail"].lower()

    invalid_smarts = client.post(
        "/api/v1/generative/scoring/preview",
        headers=headers(),
        json={
            **base,
            "transform": "Sigmoid",
            "params": {"low": 0, "high": 1, "k": 1},
            "alerts": ["["],
        },
    )
    assert invalid_smarts.status_code == 422
    assert "alert SMARTS" in invalid_smarts.json()["detail"]


def test_score_transform_preview_returns_typed_dependency_error_when_rdkit_is_missing(
    client, monkeypatch
):
    import builtins

    original_import = builtins.__import__

    def without_rdkit(name, globals=None, locals=None, fromlist=(), level=0):
        if name == "rdkit" or name.startswith("rdkit."):
            raise ImportError("simulated missing RDKit")
        return original_import(name, globals, locals, fromlist, level)

    monkeypatch.setattr(builtins, "__import__", without_rdkit)
    response = client.post(
        "/api/v1/generative/scoring/preview",
        headers=headers(),
        json={
            "smiles": ["CCO"],
            "component": "molecular_weight",
            "transform": "Sigmoid",
            "params": {"low": 0, "high": 100, "k": 1},
        },
    )
    assert response.status_code == 422
    assert "RDKit is required" in response.json()["detail"]
    assert "Chemistry extra" in response.json()["detail"]


def test_score_transform_preview_is_bounded_to_fifty_molecules(client):
    response = client.post(
        "/api/v1/generative/scoring/preview",
        headers=headers(),
        json={
            "smiles": ["CCO"] * 51,
            "component": "qed",
            "transform": "Sigmoid",
            "params": {"low": 0, "high": 1, "k": 1},
        },
    )
    assert response.status_code == 422

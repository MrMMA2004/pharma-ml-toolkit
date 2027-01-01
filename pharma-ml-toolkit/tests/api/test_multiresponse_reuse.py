"""Regression tests for saving, importing and reusing multi-response models."""
from __future__ import annotations

import io
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TOKEN = "test-session-token-0123456789"
HEADERS = {"X-Session-Token": TOKEN}
TRAIN = "/api/v1/multiresponse/train"
PREDICT = "/api/v1/multiresponse/predict"


def _csv_bytes(rows: int = 80, seed: int = 17) -> bytes:
    rng = np.random.default_rng(seed)
    x1, x2, x3 = (rng.normal(size=rows) for _ in range(3))
    y1 = 1.2 * x1 - 0.7 * x2 + rng.normal(0, 0.03, rows)
    y2 = -0.4 * x1 + 1.5 * x3 + rng.normal(0, 0.03, rows)
    frame = pd.DataFrame({"x1": x1, "x2": x2, "x3": x3, "y1": y1, "y2": y2})
    buffer = io.StringIO()
    frame.to_csv(buffer, index=False)
    return buffer.getvalue().encode("utf-8")


def _upload(client: TestClient, data: bytes, name: str = "multi.csv") -> str:
    response = client.post(
        "/api/v1/datasets",
        headers=HEADERS,
        files={"file": (name, data, "text/csv")},
        data={"target": "y1", "mode": "sync"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


def _train(client: TestClient, dataset_id: str) -> str:
    response = client.post(
        TRAIN,
        headers=HEADERS,
        json={
            "dataset_id": dataset_id,
            "feature_columns": ["x1", "x2", "x3"],
            "target_columns": ["y1", "y2"],
            "strategy": "ridge",
            "cv_folds": 2,
            "target_scaling": True,
            "random_state": 23,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["model"]["model_id"]


@pytest.fixture()
def client():
    app = create_app(token=TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as test_client:
        yield test_client


def test_dataset_prediction_validates_source_and_uses_feature_contract(client):
    data = _csv_bytes()
    dataset_id = _upload(client, data)
    model_id = _train(client, dataset_id)

    dataset_prediction = client.post(
        PREDICT,
        headers=HEADERS,
        json={"model_id": model_id, "dataset_id": dataset_id},
    )
    assert dataset_prediction.status_code == 200, dataset_prediction.text
    result = dataset_prediction.json()
    assert result["n_rows"] == 80
    assert result["target_names"] == ["y1", "y2"]
    assert len(result["predictions"]) == 80

    frame = pd.read_csv(io.BytesIO(data))
    inline = client.post(
        PREDICT,
        headers=HEADERS,
        json={
            "model_id": model_id,
            "rows": frame.head(5).to_dict(orient="records"),
        },
    )
    assert inline.status_code == 200, inline.text
    for actual, expected in zip(result["predictions"][:5], inline.json()["predictions"]):
        assert actual == pytest.approx(expected, abs=1e-12)

    no_source = client.post(
        PREDICT, headers=HEADERS, json={"model_id": model_id}
    )
    both_sources = client.post(
        PREDICT,
        headers=HEADERS,
        json={
            "model_id": model_id,
            "dataset_id": dataset_id,
            "rows": [{"x1": 0.1, "x2": 0.2, "x3": 0.3}],
        },
    )
    assert no_source.status_code == 422
    assert both_sources.status_code == 422
    assert "exactly one prediction source" in no_source.json()["detail"]
    assert "exactly one prediction source" in both_sources.json()["detail"]

    incompatible = client.post(
        "/api/v1/datasets",
        headers=HEADERS,
        files={
            "file": (
                "incompatible.csv",
                b"a,b,y\n0.1,0.2,0.3\n0.4,0.5,0.6\n",
                "text/csv",
            )
        },
        data={"target": "y", "mode": "sync"},
    )
    assert incompatible.status_code == 200, incompatible.text
    missing_features = client.post(
        PREDICT,
        headers=HEADERS,
        json={
            "model_id": model_id,
            "dataset_id": incompatible.json()["dataset"]["dataset_id"],
        },
    )
    assert missing_features.status_code == 422
    assert "missing model input features" in missing_features.json()["detail"]

    oversized_id = _upload(client, _csv_bytes(rows=501), "oversized.csv")
    oversized = client.post(
        PREDICT,
        headers=HEADERS,
        json={"model_id": model_id, "dataset_id": oversized_id},
    )
    assert oversized.status_code == 422
    assert "will not truncate silently" in oversized.json()["detail"]


def test_model_artifact_imports_and_predicts_with_multiresponse_contract(client):
    dataset_id = _upload(client, _csv_bytes())
    original_id = _train(client, dataset_id)

    exported = client.post(
        "/api/v1/artifacts/model",
        headers=HEADERS,
        json={"model_id": original_id, "filename": "multiresponse-ridge"},
    )
    assert exported.status_code == 200, exported.text
    artifact = exported.json()["artifact"]
    assert artifact["kind"] == "model"
    assert artifact["filename"].endswith(".joblib")

    download = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=HEADERS,
    )
    assert download.status_code == 200, download.text
    imported = client.post(
        "/api/v1/ml/import",
        headers=HEADERS,
        files={
            "file": (
                "multiresponse-ridge.joblib",
                download.content,
                "application/octet-stream",
            )
        },
    )
    assert imported.status_code == 200, imported.text
    imported_model = imported.json()["model"]
    assert imported_model["task"] == "multiresponse-regression"
    assert imported_model["features"] == ["x1", "x2", "x3"]
    assert imported_model["dataset_id"] is None

    before = client.post(
        PREDICT,
        headers=HEADERS,
        json={"model_id": original_id, "dataset_id": dataset_id},
    )
    after = client.post(
        PREDICT,
        headers=HEADERS,
        json={"model_id": imported_model["model_id"], "dataset_id": dataset_id},
    )
    assert before.status_code == after.status_code == 200
    assert after.json()["target_names"] == before.json()["target_names"]
    assert after.json()["target_units"] == before.json()["target_units"]
    for got, want in zip(after.json()["predictions"], before.json()["predictions"]):
        assert got == pytest.approx(want, abs=1e-12)


def test_imported_multiresponse_model_survives_backend_restart(tmp_path: Path):
    data_dir = tmp_path / "durable-studio"
    with TestClient(
        create_app(token=TOKEN, data_dir=data_dir),
        base_url="http://127.0.0.1",
    ) as first:
        dataset_id = _upload(first, _csv_bytes())
        trained_id = _train(first, dataset_id)
        artifact_response = first.post(
            "/api/v1/artifacts/model",
            headers=HEADERS,
            json={"model_id": trained_id, "filename": "durable-multiresponse"},
        )
        assert artifact_response.status_code == 200, artifact_response.text
        artifact = artifact_response.json()["artifact"]
        bundle = first.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=HEADERS,
        )
        assert bundle.status_code == 200, bundle.text
        imported = first.post(
            "/api/v1/ml/import",
            headers=HEADERS,
            files={
                "file": (
                    "durable-multiresponse.joblib",
                    bundle.content,
                    "application/octet-stream",
                )
            },
        )
        assert imported.status_code == 200, imported.text
        model_id = imported.json()["model"]["model_id"]
        before = first.post(
            PREDICT,
            headers=HEADERS,
            json={"model_id": model_id, "dataset_id": dataset_id},
        )
        assert before.status_code == 200, before.text

    with TestClient(
        create_app(token=TOKEN, data_dir=data_dir),
        base_url="http://127.0.0.1",
    ) as reopened:
        registry = reopened.get("/api/v1/ml/trained", headers=HEADERS)
        assert registry.status_code == 200
        model_ids = [item["model_id"] for item in registry.json()["models"]]
        assert model_id in model_ids
        assert trained_id in model_ids

        after = reopened.post(
            PREDICT,
            headers=HEADERS,
            json={"model_id": model_id, "dataset_id": dataset_id},
        )
        assert after.status_code == 200, after.text
        assert after.json()["target_names"] == before.json()["target_names"]
        assert after.json()["target_units"] == before.json()["target_units"]
        for got, want in zip(after.json()["predictions"], before.json()["predictions"]):
            assert got == pytest.approx(want, abs=1e-12)

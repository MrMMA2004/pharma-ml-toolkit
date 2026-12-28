"""API tests for the model/dataset card export routes."""

from __future__ import annotations

import io

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client, frame: pd.DataFrame, name: str = "data.csv") -> str:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, frame.to_csv(index=False).encode(), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]["dataset_id"]


def _train(client, dataset_id: str) -> str:
    r = client.post(
        "/api/v1/ml/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset_id,
            "model": "random_forest",
            "tune": False,
            "n_jobs": 1,
            "mode": "sync",
        },
    )
    assert r.status_code == 200, r.text
    return r.json()["model"]["model_id"]


@pytest.fixture()
def dataset_id(client):
    rng = np.random.default_rng(3)
    frame = pd.DataFrame(
        {
            "x1": rng.normal(size=30),
            "x2": rng.normal(size=30),
            "y": [i % 2 for i in range(30)],
        }
    )
    return _upload(client, frame)


@pytest.fixture()
def model_id(client, dataset_id):
    return _train(client, dataset_id)


class TestDatasetCardRoute:
    def test_post_path_returns_card_and_markdown(self, client, dataset_id):
        r = client.post(
            f"/api/v1/datasets/{dataset_id}/card",
            headers=auth_headers(),
            json={"fmt": "md"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["engine"] == "pharmaml.ml.dataset_card"
        assert body["dataset_id"] == dataset_id
        assert body["card"]["n_rows"] == 30
        assert "# Dataset card:" in body["markdown"]
        assert body["artifact"] is not None

    def test_get_path(self, client, dataset_id):
        r = client.get(
            f"/api/v1/datasets/{dataset_id}/card",
            headers=auth_headers(),
            params={"fmt": "html"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["fmt"] == "html"
        assert body["html"].startswith("<!DOCTYPE html>")

    def test_top_level_path(self, client, dataset_id):
        r = client.post(
            "/api/v1/datasets/card",
            headers=auth_headers(),
            json={"dataset_id": dataset_id, "fmt": "json"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["fmt"] == "json"
        assert body["card"]["n_rows"] == 30

    def test_unknown_dataset_is_404(self, client):
        r = client.post(
            "/api/v1/datasets/ds-missing/card",
            headers=auth_headers(),
            json={"fmt": "md"},
        )
        assert r.status_code == 404

    def test_artifact_download(self, client, dataset_id):
        r = client.post(
            f"/api/v1/datasets/{dataset_id}/card",
            headers=auth_headers(),
            json={"fmt": "md"},
        )
        assert r.status_code == 200, r.text
        art_id = r.json()["artifact"]["artifact_id"]
        dl = client.get(
            f"/api/v1/artifacts/{art_id}/download", headers=auth_headers()
        )
        assert dl.status_code == 200
        assert dl.text.startswith("# Dataset card")


class TestModelCardRoute:
    def test_post_path_returns_card_and_markdown(self, client, model_id, dataset_id):
        r = client.post(
            "/api/v1/ml/model-card",
            headers=auth_headers(),
            json={"model_id": model_id, "dataset_id": dataset_id, "fmt": "md"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["engine"] == "pharmaml.ml.model_card"
        assert body["model_id"] == model_id
        assert body["card"]["name"]
        assert "# Model card:" in body["markdown"]
        assert body["artifact"] is not None

    def test_trained_path_get(self, client, model_id):
        r = client.get(
            f"/api/v1/ml/trained/{model_id}/card",
            headers=auth_headers(),
            params={"fmt": "html"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["fmt"] == "html"
        assert body["html"].startswith("<!DOCTYPE html>")

    def test_trained_path_post(self, client, model_id, dataset_id):
        r = client.post(
            f"/api/v1/ml/trained/{model_id}/card",
            headers=auth_headers(),
            json={"dataset_id": dataset_id, "fmt": "json"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["fmt"] == "json"
        assert body["card"]["name"]

    def test_alias_card_path(self, client, model_id):
        r = client.post(
            "/api/v1/ml/card",
            headers=auth_headers(),
            json={"model_id": model_id, "fmt": "md"},
        )
        assert r.status_code == 200, r.text

    def test_unknown_model_is_404(self, client):
        r = client.post(
            "/api/v1/ml/model-card",
            headers=auth_headers(),
            json={"model_id": "m-missing", "fmt": "md"},
        )
        assert r.status_code == 404

    def test_unknown_dataset_is_404(self, client, model_id):
        r = client.post(
            "/api/v1/ml/model-card",
            headers=auth_headers(),
            json={"model_id": model_id, "dataset_id": "ds-missing", "fmt": "md"},
        )
        assert r.status_code == 404

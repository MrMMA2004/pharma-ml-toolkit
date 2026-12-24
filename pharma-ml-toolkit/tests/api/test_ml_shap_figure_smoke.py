"""Focused smoke tests for the extended SHAP figure families.

Each test trains a real model on an uploaded dataset and renders one
family through ``POST /api/v1/ml/figure``.
"""

from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def _headers():
    return {"X-Session-Token": TOKEN}


def _upload_and_train(client):
    buf = io.StringIO()
    buf.write("x1,x2,y\n")
    for i in range(40):
        buf.write(f"{0.25 * i + 0.5},{(i * 3) % 7 * 0.5},{2.0 * (0.25 * i + 0.5) + 0.25}\n")
    upload = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={"file": ("d.csv", buf.getvalue(), "text/csv")},
        data={"target": "y", "task": "regression", "mode": "sync"},
    )
    assert upload.status_code == 200, upload.text
    dataset_id = upload.json()["dataset"]["dataset_id"]
    train = client.post(
        "/api/v1/ml/train",
        headers=_headers(),
        json={"dataset_id": dataset_id, "model": "random_forest", "mode": "sync"},
    )
    assert train.status_code == 200, train.text
    model_id = train.json()["model"]["model_id"]
    return model_id, dataset_id


@pytest.mark.parametrize(
    "family",
    [
        "feature-importance",
        "permutation-importance",
        "shap-waterfall",
        "shap-heatmap",
        "signed-correlations",
        "correlation-heatmap",
    ],
)
def test_ml_shap_figure_family(client, family):
    model_id, dataset_id = _upload_and_train(client)
    response = client.post(
        "/api/v1/ml/figure",
        headers=_headers(),
        json={
            "family": family,
            "model_id": model_id,
            "dataset_id": dataset_id,
            "max_rows": 20,
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["artifact"]["kind"] == "figure"
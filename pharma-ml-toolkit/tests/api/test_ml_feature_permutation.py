"""Model-output permutation sensitivity across shared tabular estimators."""

from __future__ import annotations

import io

import numpy as np
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


def _client():
    app = create_app(token=TEST_TOKEN)
    return TestClient(app, base_url="http://127.0.0.1")


def _headers():
    return {"X-Session-Token": TEST_TOKEN}


def _upload_regression(client: TestClient) -> str:
    rng = np.random.default_rng(42)
    x1 = rng.normal(size=72)
    x2 = rng.normal(size=72)
    x3 = rng.normal(size=72)
    y = 2.5 * x1 - 0.75 * x2 + 0.1 * rng.normal(size=72)
    stream = io.StringIO()
    stream.write("x1,x2,x3,y\n")
    for row in zip(x1, x2, x3, y):
        stream.write(",".join(str(float(value)) for value in row) + "\n")
    response = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={"file": ("sensitivity-regression.csv", stream.getvalue().encode(), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


def _upload_classification(client: TestClient) -> str:
    rng = np.random.default_rng(43)
    x1 = rng.normal(size=72)
    x2 = rng.normal(size=72)
    x3 = rng.normal(size=72)
    y = (x1 - 0.4 * x2 > 0).astype(int)
    stream = io.StringIO()
    stream.write("x1,x2,x3,y\n")
    for row in zip(x1, x2, x3, y):
        stream.write(",".join(str(float(value)) for value in row) + "\n")
    response = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={"file": ("sensitivity-classification.csv", stream.getvalue().encode(), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


def _train(client: TestClient, dataset_id: str, task: str) -> dict:
    response = client.post(
        "/api/v1/ml/train",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "model": "random_forest",
            "task": task,
            "tune": False,
            "cv": 2,
            "n_jobs": 1,
            "random_state": 13,
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["model"]


def test_regression_output_sensitivity_probes_selected_model_features() -> None:
    with _client() as client:
        dataset_id = _upload_regression(client)
        model = _train(client, dataset_id, "regression")
        response = client.post(
            "/api/v1/ml/feature-permutation",
            headers=_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": dataset_id,
                "feature_columns": ["x1", "x3"],
                "max_rows": 32,
                "n_repeats": 3,
                "seed": 7,
            },
        )
        assert response.status_code == 200, response.text
        result = response.json()["sensitivity"]
        assert result["model_id"] == model["model_id"]
        assert result["task"] == "regression"
        assert result["score_kind"] == "mean_prediction"
        assert result["n_rows_available"] == 72
        assert result["n_rows_sampled"] == 32
        assert result["n_rows_complete"] == 32
        assert result["n_rows_skipped"] == 0
        assert result["n_samples"] == 32
        assert result["n_features_total"] == 3
        assert result["n_features_probed"] == 2
        assert set(result["feature_columns"]) == {"x1", "x3"}
        assert {row["feature"] for row in result["ranking"]} == {"x1", "x3"}
        assert all(
            np.isfinite(row["mean_output_drop"])
            and np.isfinite(row["absolute_mean_output_change"])
            for row in result["ranking"]
        )
        assert "not a predictive-performance metric" in result["interpretation_note"]


def test_classification_output_sensitivity_uses_probability_column() -> None:
    with _client() as client:
        dataset_id = _upload_classification(client)
        model = _train(client, dataset_id, "classification")
        response = client.post(
            "/api/v1/ml/feature-permutation",
            headers=_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": dataset_id,
                "max_rows": 24,
                "n_repeats": 2,
                "seed": 5,
                "output_index": 1,
            },
        )
        assert response.status_code == 200, response.text
        result = response.json()["sensitivity"]
        assert result["task"] == "classification"
        assert result["score_kind"] == "mean_predicted_probability"
        assert result["output_index"] == 1
        assert result["output_label"] == 1
        assert result["n_rows_sampled"] == 24
        assert result["n_rows_complete"] == 24
        assert result["n_samples"] == 24
        assert result["n_features_probed"] == 3
        assert len(result["ranking"]) == 3


def test_unknown_model_and_invalid_feature_selection_are_refused() -> None:
    with _client() as client:
        response = client.post(
            "/api/v1/ml/feature-permutation",
            headers=_headers(),
            json={"model_id": "missing-model"},
        )
        assert response.status_code == 404

        dataset_id = _upload_regression(client)
        model = _train(client, dataset_id, "regression")
        response = client.post(
            "/api/v1/ml/feature-permutation",
            headers=_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": dataset_id,
                "feature_columns": ["not-a-model-feature"],
            },
        )
        assert response.status_code == 422
        assert "trained model's input features" in response.json()["detail"]

def test_non_finite_rows_are_counted_inside_the_bounded_sample() -> None:
    with _client() as client:
        train_id = _upload_regression(client)
        model = _train(client, train_id, "regression")
        csv = (
            "x1,x2,x3,y\\n"
            "1,2,3,10\\n"
            ",4,5,20\\n"
            "3,4,5,30\\n"
            "4,5,6,40\\n"
            "5,6,7,50\\n"
        )
        uploaded = client.post(
            "/api/v1/datasets",
            headers=_headers(),
            files={"file": ("sample-with-missing.csv", csv.encode(), "text/csv")},
            data={"mode": "sync", "target": "y"},
        )
        assert uploaded.status_code == 200, uploaded.text
        dataset_id = uploaded.json()["dataset"]["dataset_id"]
        response = client.post(
            "/api/v1/ml/feature-permutation",
            headers=_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": dataset_id,
                "max_rows": 5,
                "n_repeats": 2,
                "seed": 3,
            },
        )
        assert response.status_code == 200, response.text
        result = response.json()["sensitivity"]
        assert result["n_rows_available"] == 5
        assert result["n_rows_sampled"] == 5
        assert result["n_rows_complete"] + result["n_rows_skipped"] == 5
        assert result["n_samples"] == result["n_rows_complete"]


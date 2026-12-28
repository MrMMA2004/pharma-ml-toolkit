"""Local Integrated Gradients API contract for fitted tabular Torch models."""

from __future__ import annotations

import io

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


def _csv_bytes(rows: int = 72) -> bytes:
    buffer = io.StringIO()
    buffer.write("x1,x2,x3,y\n")
    for index in range(rows):
        x1 = (index % 17) / 4.0
        x2 = (index % 7) / 3.0
        x3 = (index % 5) / 2.0
        target = int(x1 + 0.6 * x2 > 2.2)
        buffer.write(f"{x1:.6f},{x2:.6f},{x3:.6f},{target}\n")
    return buffer.getvalue().encode("utf-8")


@pytest.fixture()
def trained_classifier(client):
    upload = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("ig.csv", _csv_bytes(), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert upload.status_code == 200, upload.text
    dataset_id = upload.json()["dataset"]["dataset_id"]

    trained = client.post(
        "/api/v1/dl/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset_id,
            "network": "deep_mlp_classifier",
            "hyperparams": {
                "hidden_layers": [8],
                "epochs": 5,
                "batch_size": 16,
                "val_split": 0.2,
                "random_state": 7,
            },
            "mode": "sync",
        },
    )
    assert trained.status_code == 200, trained.text
    return dataset_id, trained.json()["model"]["model_id"]


def test_integrated_gradients_explains_the_public_class_probability(
    client, trained_classifier
):
    dataset_id, model_id = trained_classifier
    answer = client.post(
        "/api/v1/ml/integrated-gradients",
        headers=auth_headers(),
        json={
            "model_id": model_id,
            "dataset_id": dataset_id,
            "row_index": 5,
            "steps": 96,
            "baseline": "dataset_median",
            "seed": 17,
            "output_index": 1,
        },
    )
    assert answer.status_code == 200, answer.text
    result = answer.json()["attribution"]

    record = client.app.state.model_store.get(model_id)
    dataset = client.app.state.dataset_store.get(dataset_id)
    features = list(record.features)
    row = dataset.X.iloc[[5]].loc[:, features]
    baseline = dataset.X.loc[:, features].median(axis=0).to_frame().T
    direct_output = float(record.model.predict_proba(row)[0, 1])
    direct_baseline = float(record.model.predict_proba(baseline)[0, 1])

    assert result["model_id"] == model_id
    assert result["task"] == "classification"
    assert result["score_kind"] == "predicted_probability"
    assert result["output_index"] == 1
    assert result["baseline_strategy"] == "dataset_median"
    assert result["baseline_rows_sampled"] == 72
    assert result["baseline_rows_complete"] == 72
    assert result["baseline_rows_skipped"] == 0
    assert result["output_value"] == pytest.approx(direct_output, abs=1e-6)
    assert result["baseline_output_value"] == pytest.approx(
        direct_baseline, abs=1e-6
    )
    ranking = result["ranking"]
    assert {row["feature"] for row in ranking} == set(features)
    assert len(ranking) == len(features)
    attribution_sum = sum(row["attribution"] for row in ranking)
    expected_delta = direct_output - direct_baseline - attribution_sum
    assert result["convergence_delta"] == pytest.approx(expected_delta, abs=1e-6)
    assert abs(result["convergence_delta"]) < 0.02
    assert result["method"] == "integrated_gradients"
    assert "not a causal effect" in result["interpretation_note"]
    assert "molecular manifold" in result["interpretation_note"]
    assert "not a molecular perturbation" in result["interpretation_note"]


def test_zero_baseline_is_explicit_and_has_no_dataset_baseline_census(
    client, trained_classifier
):
    dataset_id, model_id = trained_classifier
    answer = client.post(
        "/api/v1/ml/integrated-gradients",
        headers=auth_headers(),
        json={
            "model_id": model_id,
            "dataset_id": dataset_id,
            "row_index": 3,
            "steps": 12,
            "baseline": "zero",
        },
    )
    assert answer.status_code == 200, answer.text
    result = answer.json()["attribution"]
    assert result["baseline_strategy"] == "zero"
    assert result["baseline_rows_sampled"] == 0
    assert result["baseline_rows_complete"] == 0
    assert result["baseline_rows_skipped"] == 0
    assert all(row["baseline_value"] == 0.0 for row in result["ranking"])


def test_integrated_gradients_refuses_invalid_row_and_class_index(
    client, trained_classifier
):
    dataset_id, model_id = trained_classifier
    out_of_range = client.post(
        "/api/v1/ml/integrated-gradients",
        headers=auth_headers(),
        json={
            "model_id": model_id,
            "dataset_id": dataset_id,
            "row_index": 1000,
        },
    )
    assert out_of_range.status_code == 422
    assert "out of range" in out_of_range.json()["detail"]

    bad_output = client.post(
        "/api/v1/ml/integrated-gradients",
        headers=auth_headers(),
        json={
            "model_id": model_id,
            "dataset_id": dataset_id,
            "row_index": 1,
            "output_index": 10,
        },
    )
    assert bad_output.status_code == 422
    assert "out of range" in bad_output.json()["detail"]


def test_regression_attributions_use_original_target_units(client):
    buffer = io.StringIO()
    buffer.write("x1,x2,x3,y\\n")
    for index in range(72):
        x1 = (index % 17) / 4.0
        x2 = (index % 7) / 3.0
        x3 = (index % 5) / 2.0
        target = 12.5 + 2.4 * x1 - 1.7 * x2 + 0.35 * x3
        buffer.write(f"{x1:.6f},{x2:.6f},{x3:.6f},{target:.8f}\\n")
    upload = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={
            "file": ("regression-ig.csv", buffer.getvalue().encode(), "text/csv")
        },
        data={"target": "y", "mode": "sync"},
    )
    assert upload.status_code == 200, upload.text
    dataset_id = upload.json()["dataset"]["dataset_id"]

    trained = client.post(
        "/api/v1/dl/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset_id,
            "network": "deep_mlp_regressor",
            "hyperparams": {
                "hidden_layers": [8],
                "epochs": 5,
                "batch_size": 16,
                "val_split": 0.0,
                "random_state": 13,
            },
            "mode": "sync",
        },
    )
    assert trained.status_code == 200, trained.text
    model_id = trained.json()["model"]["model_id"]
    answer = client.post(
        "/api/v1/ml/integrated-gradients",
        headers=auth_headers(),
        json={
            "model_id": model_id,
            "dataset_id": dataset_id,
            "row_index": 8,
            "steps": 64,
            "baseline": "dataset_median",
            "seed": 23,
        },
    )
    assert answer.status_code == 200, answer.text
    result = answer.json()["attribution"]

    model_record = client.app.state.model_store.get(model_id)
    dataset = client.app.state.dataset_store.get(dataset_id)
    features = list(model_record.features)
    row = dataset.X.iloc[[8]].loc[:, features]
    baseline = dataset.X.loc[:, features].median(axis=0).to_frame().T
    direct_output = float(model_record.model.predict(row)[0])
    direct_baseline = float(model_record.model.predict(baseline)[0])
    attribution_sum = sum(item["attribution"] for item in result["ranking"])

    assert result["task"] == "regression"
    assert result["score_kind"] == "original_scale_prediction"
    assert result["output_index"] == 0
    assert result["output_label"] is None
    assert result["output_value"] == pytest.approx(direct_output, abs=1e-6)
    assert result["baseline_output_value"] == pytest.approx(
        direct_baseline, abs=1e-6
    )
    assert result["convergence_delta"] == pytest.approx(
        direct_output - direct_baseline - attribution_sum,
        abs=1e-6,
    )
    assert all(
        item["input_value"] == pytest.approx(float(row.iloc[0][item["feature"]]))
        for item in result["ranking"]
    )


def test_integrated_gradients_refuses_unknown_model(client):
    answer = client.post(
        "/api/v1/ml/integrated-gradients",
        headers=auth_headers(),
        json={"model_id": "mdl-does-not-exist", "row_index": 0},
    )
    assert answer.status_code == 404
    assert answer.json()["detail"] == "Unknown model_id."

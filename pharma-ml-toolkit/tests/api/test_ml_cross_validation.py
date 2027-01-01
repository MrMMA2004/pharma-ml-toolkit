"""Fixed-config ML-CV uses the shared fold/scorer contract and RunStore."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TOKEN = "ml-cross-validation-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def _headers():
    return {"X-Session-Token": TOKEN}


def _upload(client, frame: pd.DataFrame) -> str:
    response = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={
            "file": (
                "shared-cv-classification.csv",
                frame.to_csv(index=False).encode("utf-8"),
                "text/csv",
            )
        },
        data={"target": "y", "mode": "sync"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


def _classification_frame(rows: int = 72) -> pd.DataFrame:
    rng = np.random.default_rng(2026)
    x1, x2 = rng.normal(size=rows), rng.normal(size=rows)
    return pd.DataFrame({
        "x1": x1,
        "x2": x2,
        "batch": [f"plate-{i // 12}" for i in range(rows)],
        "y": (x1 + 0.35 * x2 > 0).astype(int),
    })


def _run_id(client, family: str, dataset_id: str) -> str:
    response = client.get(
        "/api/v1/runs",
        headers=_headers(),
        params={"family": family, "dataset_id": dataset_id},
    )
    assert response.status_code == 200, response.text
    assert response.json()["count"] == 1
    return response.json()["runs"][0]["run_id"]


def test_ml_fixed_cv_records_provenance_and_compares_exactly_with_dl(client):
    dataset_id = _upload(client, _classification_frame())
    before = len(client.app.state.model_store.records())

    ml_response = client.post(
        "/api/v1/ml/cross-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "model": "random_forest",
            "model_params": {"n_estimators": 12, "max_depth": 3},
            "preprocess": True,
            "folds": 3,
            "strategy": "auto",
            "seed": 19,
            "mode": "sync",
        },
    )
    assert ml_response.status_code == 200, ml_response.text
    ml_result = ml_response.json()
    assert ml_result["mode"] == "sync"
    assert ml_result["strategy"] == "stratified"
    assert ml_result["task"] == "classification"
    assert ml_result["protocol"]["hyperparameter_policy"] == (
        "fixed_across_folds_no_tuning"
    )
    assert ml_result["protocol"]["metric_name"] == "roc_auc_ovo"
    assert len(ml_result["fold_results"]) == 3
    assert all(
        np.isfinite(fold["metrics"]["roc_auc_ovo"])
        for fold in ml_result["fold_results"]
    )
    assert len(ml_result["protocol"]["split_fingerprint"]) == 64

    dl_response = client.post(
        "/api/v1/dl/cross-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "network": "deep_mlp_classifier",
            "hyperparams": {
                "hidden_layers": [8],
                "epochs": 4,
                "batch_size": 16,
                "val_split": 0.2,
                "device": "cpu",
            },
            "folds": 3,
            "strategy": "auto",
            "seed": 19,
            "mode": "sync",
        },
    )
    assert dl_response.status_code == 200, dl_response.text
    dl_result = dl_response.json()
    assert (
        ml_result["protocol"]["split_fingerprint"]
        == dl_result["protocol"]["split_fingerprint"]
    )
    assert (
        ml_result["protocol"]["feature_order_sha256"]
        == dl_result["protocol"]["feature_order_sha256"]
    )
    assert (
        ml_result["protocol"]["target_order_sha256"]
        == dl_result["protocol"]["target_order_sha256"]
    )
    assert len(client.app.state.model_store.records()) == before

    ml_run_id = _run_id(client, "ml.cross_validation", dataset_id)
    dl_run_id = _run_id(client, "dl.cross_validation", dataset_id)
    ml_record_response = client.get(
        f"/api/v1/runs/{ml_run_id}", headers=_headers()
    )
    dl_record_response = client.get(
        f"/api/v1/runs/{dl_run_id}", headers=_headers()
    )
    assert ml_record_response.status_code == 200
    assert dl_record_response.status_code == 200
    ml_record = ml_record_response.json()
    dl_record = dl_record_response.json()
    assert ml_record["family"] == "ml.cross_validation"
    assert dl_record["family"] == "dl.cross_validation"
    assert len(ml_record["cross_validation"]["training_row_indices_sha256"]) == 64
    assert len(dl_record["cross_validation"]["training_row_indices_sha256"]) == 64
    assert ml_record["cross_validation"]["training_row_indices_sha256"] == (
        dl_record["cross_validation"]["training_row_indices_sha256"]
    )
    assert ml_record["evaluation"]["cv_metric_contract"] == (
        dl_record["evaluation"]["cv_metric_contract"]
    )
    assert ml_record["evaluation"]["cv_metric_implementation"] == (
        dl_record["evaluation"]["cv_metric_implementation"]
    )

    comparison = client.post(
        "/api/v1/runs/compare",
        headers=_headers(),
        json={"run_ids": [ml_run_id, dl_run_id]},
    )
    assert comparison.status_code == 200, comparison.text
    compared = comparison.json()
    assert compared["cv_metric"] == "roc_auc_ovo"
    assert compared["split_fingerprint"] == (
        ml_record["cross_validation"]["split_fingerprint"]
    )
    assert {row["family"] for row in compared["runs"]} == {
        "ml.cross_validation",
        "dl.cross_validation",
    }


def test_ml_fixed_cv_records_failure_without_fabricated_scores(client):
    frame = _classification_frame()
    frame["batch"] = ["single-class-a" if value == 0 else "single-class-b" for value in frame["y"]]
    dataset_id = _upload(client, frame)
    response = client.post(
        "/api/v1/ml/cross-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "model": "random_forest",
            "folds": 3,
            "strategy": "group",
            "group_column": "batch",
            "seed": 4,
            "mode": "sync",
        },
    )
    assert response.status_code == 422, response.text
    lineage = client.get(
        "/api/v1/runs",
        headers=_headers(),
        params={"family": "ml.cross_validation", "dataset_id": dataset_id},
    )
    assert lineage.status_code == 200
    assert lineage.json()["count"] == 1
    run_id = lineage.json()["runs"][0]["run_id"]
    detail = client.get(f"/api/v1/runs/{run_id}", headers=_headers())
    assert detail.status_code == 200
    assert detail.json()["status"] == "failed"
    assert detail.json()["evaluation"]["cv_scores"] is None


def test_nested_regression_validation_exposes_fold_local_ridge_engine(client):
    rng = np.random.default_rng(20261229)
    x1, x2 = rng.normal(size=72), rng.normal(size=72)
    frame = pd.DataFrame({
        "x1": x1,
        "x2": x2,
        "batch": [f"plate-{i // 12}" for i in range(72)],
        "y": 1.7 * x1 - 0.4 * x2 + rng.normal(0, 0.05, size=72),
    })
    dataset_id = _upload(client, frame)
    response = client.post(
        "/api/v1/ml/nested-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "features": ["x1", "x2"],
            "group_column": "batch",
            "outer_folds": 3,
            "inner_folds": 2,
            "seed": 17,
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    result = response.json()["result"]
    assert result["dataset_id"] == dataset_id
    assert result["task"] == "regression"
    assert result["model"] == "ridge"
    assert result["group"] == "batch"
    assert len(result["folds"]) == 3
    assert np.isfinite(result["mean_mae"])
    assert all(fold["selected_alpha"] in [0.1, 1.0, 10.0] for fold in result["folds"])


def test_nested_classification_validation_preserves_grouped_class_labels(client):
    index = np.arange(72)
    frame = pd.DataFrame({
        "x1": (index % 2) * 3 + index / 200,
        "x2": index / 20,
        "batch": [f"plate-{i // 12:02d}" for i in index],
        "y": np.where(index % 2, "pos", "neg"),
    })
    dataset_id = _upload(client, frame)
    response = client.post(
        "/api/v1/ml/nested-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "features": ["x1", "x2"],
            "group_column": "batch",
            "outer_folds": 3,
            "inner_folds": 2,
            "seed": 23,
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    result = response.json()["result"]
    assert result["task"] == "classification"
    assert result["model"] == "logistic_regression"
    assert result["classes"] == ["neg", "pos"]
    assert result["split_strategy"] == "group_kfold"
    assert len(result["folds"]) == 3
    assert all(0 <= fold["balanced_accuracy"] <= 1 for fold in result["folds"])


def test_nested_validation_refuses_unknown_features_and_unaligned_groups(client):
    dataset_id = _upload(client, _classification_frame())
    unknown = client.post(
        "/api/v1/ml/nested-validation",
        headers=_headers(),
        json={"dataset_id": dataset_id, "features": ["not_a_feature"], "mode": "sync"},
    )
    assert unknown.status_code == 422
    invalid_group = client.post(
        "/api/v1/ml/nested-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "features": ["x1", "x2"],
            "group_column": "x1",
            "mode": "sync",
        },
    )
    assert invalid_group.status_code == 422


def test_nested_validation_defaults_to_a_managed_single_worker_job(client):
    dataset_id = _upload(client, _classification_frame())
    response = client.post(
        "/api/v1/ml/nested-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "features": ["x1", "x2"],
            "outer_folds": 3,
            "inner_folds": 2,
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["mode"] == "job"
    assert payload["job"]["operation"] == "ml.nested-validation"
    assert payload["job"]["workspace"] == "ml"
    assert payload["job"]["configuration"]["dataset_id"] == dataset_id


def _feature_benchmark_frame(rows: int = 24) -> pd.DataFrame:
    molecules = ["CCO", "CCN", "CCOC", "CC(=O)O", "c1ccccc1", "CCCl"]
    return pd.DataFrame(
        {
            "SMILES": [molecules[i % len(molecules)] for i in range(rows)],
            "batch": [f"plate-{i // 6}" for i in range(rows)],
            "y": [i % 2 for i in range(rows)],
        }
    )


def test_feature_family_benchmark_sync_uses_one_model_and_returns_ranked_rows(client):
    dataset_id = _upload(client, _feature_benchmark_frame())
    response = client.post(
        "/api/v1/ml/feature-family-benchmark",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "families": ["maccs", "estate"],
            "model": "logistic_regression",
            "cv": 2,
            "n_jobs": 1,
            "scoring": "balanced_accuracy",
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["mode"] == "sync"
    result = payload["result"]
    assert result["dataset_id"] == dataset_id
    assert result["task"] == "classification"
    assert result["model"] == "logistic_regression"
    assert result["metric"] == "balanced_accuracy"
    assert result["metric_direction"] == "higher_is_better"
    assert result["families"] == ["maccs", "estate"]
    assert len(result["rows"]) == 2
    assert {row["family"] for row in result["rows"]} == {"maccs", "estate"}
    assert all(row["status"] == "completed" for row in result["rows"])
    assert all(row["metric_mean"] is not None for row in result["rows"])
    assert result["best_family"] in {"maccs", "estate"}


def test_feature_family_benchmark_defaults_to_2d_and_keeps_3d_opt_in(client):
    dataset_id = _upload(client, _feature_benchmark_frame())
    response = client.post(
        "/api/v1/ml/feature-family-benchmark",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "families": ["maccs", "estate"],
            "three_d_families": ["mordred_3d"],
            "mode": "sync",
        },
    )
    assert response.status_code == 422
    assert "not both" in response.json()["detail"]


def test_feature_family_benchmark_rejects_unknown_family_and_missing_smiles(client):
    dataset_id = _upload(client, _feature_benchmark_frame())
    unknown = client.post(
        "/api/v1/ml/feature-family-benchmark",
        headers=_headers(),
        json={"dataset_id": dataset_id, "families": ["not-a-family"], "mode": "sync"},
    )
    assert unknown.status_code == 422
    assert "unknown feature family" in unknown.json()["detail"]

    no_smiles_id = _upload(client, _classification_frame())
    no_smiles = client.post(
        "/api/v1/ml/feature-family-benchmark",
        headers=_headers(),
        json={"dataset_id": no_smiles_id, "mode": "sync"},
    )
    assert no_smiles.status_code == 422


def test_feature_family_benchmark_defaults_to_managed_job(client):
    dataset_id = _upload(client, _feature_benchmark_frame())
    response = client.post(
        "/api/v1/ml/feature-family-benchmark",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "families": ["maccs"],
            "model": "logistic_regression",
            "cv": 2,
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["mode"] == "job"
    assert payload["job"]["operation"] == "ml.feature-family-benchmark"
    assert payload["job"]["workspace"] == "ml"
    assert payload["job"]["configuration"]["families"] == ["maccs"]


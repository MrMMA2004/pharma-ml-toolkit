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

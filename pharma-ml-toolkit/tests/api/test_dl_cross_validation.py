"""Fold-isolated cross-validation for tabular Torch estimators."""

from __future__ import annotations

import numpy as np
import pandas as pd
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


def _upload(client, frame: pd.DataFrame, filename: str) -> str:
    response = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={"file": (filename, frame.to_csv(index=False).encode(), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


def _classification_frame(rows: int = 72) -> pd.DataFrame:
    rng = np.random.default_rng(2026)
    x1, x2 = rng.normal(size=rows), rng.normal(size=rows)
    return pd.DataFrame({
        "x1": x1, "x2": x2,
        "batch": [f"plate-{i // 12}" for i in range(rows)],
        "y": (x1 + 0.35 * x2 > 0).astype(int),
    })


def _classifier_params():
    return {
        "hidden_layers": [8], "epochs": 4, "batch_size": 16,
        "val_split": 0.2, "device": "cpu",
    }


def test_stratified_cv_uses_fresh_estimators_and_does_not_register_them(client):
    dataset_id = _upload(client, _classification_frame(), "dl-cv-class.csv")
    before = {record.model_id for record in client.app.state.model_store.records()}
    response = client.post(
        "/api/v1/dl/cross-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id, "network": "deep_mlp_classifier",
            "hyperparams": _classifier_params(), "folds": 3,
            "strategy": "auto", "seed": 19, "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["strategy"] == "stratified"
    assert result["task"] == "classification"
    assert set(result["metric_mean"]) == {
        "roc_auc_ovo", "accuracy", "balanced_accuracy", "precision_macro",
        "recall_macro", "f1_macro",
    }
    assert len(result["fold_results"]) == 3
    for fold in result["fold_results"]:
        assert (fold["train_rows"], fold["validation_rows"]) == (48, 24)
        assert fold["training"]["device_used"] == "cpu"
        assert 1 <= fold["training"]["epochs_run"] <= 4
    assert result["protocol"]["estimator_per_fold"] == "fresh_instance"
    assert result["protocol"]["preprocessing_fit_scope"] == "outer_training_fold_only"
    assert result["protocol"]["outer_validation_used_for_fitting_or_early_stopping"] is False
    assert result["protocol"]["hyperparameter_policy"] == "fixed_across_folds_no_tuning"
    after = {record.model_id for record in client.app.state.model_store.records()}
    assert after == before

    lineage = client.get(
        "/api/v1/runs?family=dl.cross_validation&dataset_id=" + dataset_id,
        headers=_headers(),
    )
    assert lineage.status_code == 200, lineage.text
    assert lineage.json()["count"] == 1
    run_id = lineage.json()["runs"][0]["run_id"]
    detail = client.get(f"/api/v1/runs/{run_id}", headers=_headers())
    assert detail.status_code == 200, detail.text
    record = detail.json()
    assert record["family"] == "dl.cross_validation"
    assert record["status"] == "completed"
    assert record["dataset"]["sha256"]
    assert record["feature_configuration"]["feature_order_sha256"]
    assert record["feature_configuration"]["feature_names"] == ["x1", "x2"]
    assert record["evaluation"]["primary_metric"] == (
        "roc_auc_ovo (balanced_accuracy without predict_proba)"
    )
    assert record["evaluation"]["cv_metric"] == "roc_auc_ovo"
    assert record["evaluation"]["cv_metric_contract"] == (
        "pharmaml-ml-grid-cv/1"
    )
    assert record["evaluation"]["cv_metric_implementation"] == (
        "sklearn.metrics.get_scorer('roc_auc_ovo')"
    )
    assert len(record["evaluation"]["cv_scores"]) == 3
    cv = record["cross_validation"]
    assert len(cv["split_fingerprint"]) == 64
    assert cv["protocol"]["feature_order_sha256"] == (
        record["feature_configuration"]["feature_order_sha256"]
    )
    assert len(cv["protocol"]["target_order_sha256"]) == 64
    assert len(cv["fold_index_fingerprints"]) == 3
    assert all(
        len(fold["train_indices_sha256"]) == 64
        and len(fold["validation_indices_sha256"]) == 64
        for fold in cv["fold_index_fingerprints"]
    )


def test_group_cv_keeps_metadata_groups_disjoint(client):
    dataset_id = _upload(client, _classification_frame(), "dl-cv-group.csv")
    response = client.post(
        "/api/v1/dl/cross-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id, "network": "deep_mlp_classifier",
            "hyperparams": _classifier_params(), "folds": 3,
            "strategy": "group", "group_column": "batch",
            "seed": 5, "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["strategy"] == "group"
    assert result["protocol"]["grouping_unit"] == "group"
    assert all(
        fold["groups_disjoint"] is True
        and fold["group_count_train"] > 0
        and fold["group_count_validation"] > 0
        for fold in result["fold_results"]
    )


def test_group_cv_requires_metadata_and_rejects_feature_as_group_column(client):
    dataset_id = _upload(client, _classification_frame(), "dl-cv-invalid-group.csv")
    for group_column, expected in [(None, "explicit group_column"), ("x1", "metadata")]:
        body = {
            "dataset_id": dataset_id, "network": "deep_mlp_classifier",
            "folds": 3, "strategy": "group", "mode": "sync",
        }
        if group_column is not None:
            body["group_column"] = group_column
        response = client.post(
            "/api/v1/dl/cross-validation", headers=_headers(), json=body
        )
        assert response.status_code == 422
        assert expected in response.json()["detail"]


def test_regression_auto_strategy_uses_kfold(client):
    rng = np.random.default_rng(31)
    x1, x2 = rng.normal(size=72), rng.normal(size=72)
    dataset_id = _upload(
        client,
        pd.DataFrame({"x1": x1, "x2": x2, "y": 8.5 + 2.2 * x1 - 1.1 * x2}),
        "dl-cv-regression.csv",
    )
    response = client.post(
        "/api/v1/dl/cross-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id, "network": "deep_mlp_regressor",
            "hyperparams": {
                "hidden_layers": [8], "epochs": 4, "batch_size": 16,
                "val_split": 0.2, "device": "cpu",
            },
            "folds": 3, "strategy": "auto", "seed": 23, "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["strategy"] == "kfold"
    assert result["task"] == "regression"
    assert set(result["metric_mean"]) == {
        "r2", "mae", "rmse", "neg_root_mean_squared_error",
    }
    assert all(row["validation_rows"] == 24 for row in result["fold_results"])
    assert all(
        np.isfinite(list(row["metrics"].values())).all()
        for row in result["fold_results"]
    )



def test_group_cv_refuses_single_class_validation_partitions(client):
    rows = 72
    groups = np.repeat(np.arange(6), 12)
    target = (groups >= 4).astype(int)
    x1 = np.linspace(-1.0, 1.0, rows)
    x2 = np.cos(np.arange(rows, dtype=float))
    frame = pd.DataFrame(
        {
            "x1": x1,
            "x2": x2,
            "batch": [f"plate-{value}" for value in groups],
            "y": target,
        }
    )
    dataset_id = _upload(client, frame, "dl-cv-single-class-validation.csv")
    response = client.post(
        "/api/v1/dl/cross-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "network": "deep_mlp_classifier",
            "hyperparams": _classifier_params(),
            "folds": 3,
            "strategy": "group",
            "group_column": "batch",
            "seed": 17,
            "mode": "sync",
        },
    )
    assert response.status_code == 422
    assert "validation partition contains" in response.json()["detail"]
    assert "of 2 classes" in response.json()["detail"]
    lineage = client.get(
        "/api/v1/runs?family=dl.cross_validation&dataset_id=" + dataset_id,
        headers=_headers(),
    )
    assert lineage.status_code == 200, lineage.text
    assert lineage.json()["count"] == 1
    run_id = lineage.json()["runs"][0]["run_id"]
    detail = client.get(f"/api/v1/runs/{run_id}", headers=_headers())
    assert detail.status_code == 200, detail.text
    assert detail.json()["status"] == "failed"
    assert detail.json()["evaluation"]["cv_scores"] is None



def test_group_cv_refuses_a_partition_missing_a_target_class(client):
    rows = 72
    groups = np.repeat(np.arange(6), 12)
    # The minority class is present in >= folds rows, but confined to one
    # group. A GroupKFold partition therefore cannot train every fold on
    # the complete class set; it must fail rather than silently omit it.
    target = (groups == 0).astype(int)
    frame = pd.DataFrame(
        {
            "x1": np.linspace(-1.0, 1.0, rows),
            "x2": np.sin(np.arange(rows, dtype=float)),
            "batch": [f"plate-{value}" for value in groups],
            "y": target,
        }
    )
    dataset_id = _upload(client, frame, "dl-cv-missing-train-class.csv")
    response = client.post(
        "/api/v1/dl/cross-validation",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "network": "deep_mlp_classifier",
            "hyperparams": _classifier_params(),
            "folds": 3,
            "strategy": "group",
            "group_column": "batch",
            "seed": 17,
            "mode": "sync",
        },
    )
    assert response.status_code == 422
    assert "partition contains" in response.json()["detail"]
    assert "of 2 classes" in response.json()["detail"]


def test_cancellation_during_fit_discards_the_in_progress_fold(monkeypatch):
    from threading import Event

    from pharmaml.application import deep_learning

    cancel_event = Event()

    class CancelDuringFit:
        def __init__(self, **_kwargs):
            self.training_summary_ = {}

        def fit(self, _features, _target):
            cancel_event.set()
            return self

        def predict(self, _features):
            raise AssertionError("cancelled fold must not be scored")

    monkeypatch.setitem(
        deep_learning.NETWORKS,
        "deep_mlp_classifier",
        (CancelDuringFit, "classification"),
    )
    features = pd.DataFrame(
        {
            "x1": np.linspace(-1.0, 1.0, 12),
            "x2": np.cos(np.arange(12, dtype=float)),
        }
    )
    target = np.asarray([0, 1] * 6)

    with pytest.raises(
        deep_learning.UseCaseCancelled,
        match="in-progress fit has finished.*fold result was discarded",
    ):
        deep_learning.cross_validate_tabular_network(
            dataset_id="ds-cancel",
            dataset_X=features,
            dataset_y=target,
            network_name="deep_mlp_classifier",
            hyperparams={},
            folds=2,
            strategy="stratified",
            seed=11,
            cancel_event=cancel_event,
        )

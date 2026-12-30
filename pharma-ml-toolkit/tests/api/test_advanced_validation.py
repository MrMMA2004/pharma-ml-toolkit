"""Session DatasetStore tests for nested validation and held-out procedures."""

from __future__ import annotations

import threading
import time

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "advanced-validation-token-0123456789"


@pytest.fixture()
def client(tmp_path):
    app = create_app(token=TEST_TOKEN, data_dir=tmp_path)
    with TestClient(app, base_url="http://127.0.0.1") as test_client:
        yield test_client


def _headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client: TestClient, filename: str, csv_text: str, target: str) -> dict:
    response = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={"file": (filename, csv_text.encode("utf-8"), "text/csv")},
        data={"mode": "sync", "target": target},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]


def _rows_regression(prefix: str, count: int, offset: int = 0) -> str:
    lines = ["sample_id,x1,x2,group,response"]
    for index in range(count):
        global_index = index + offset
        x1 = (global_index % 13) / 5.0
        x2 = ((global_index * 7) % 17) / 6.0
        response = 1.7 * x1 - 0.8 * x2 + 0.03 * (global_index % 5)
        lines.append(
            f"{prefix}-{index:03d},{x1:.8f},{x2:.8f},g{global_index % 5},{response:.8f}"
        )
    return "\n".join(lines) + "\n"


def _rows_classification(prefix: str, count: int, offset: int = 0) -> str:
    lines = ["sample_id,x1,x2,group,label"]
    for index in range(count):
        global_index = index + offset
        label = "active" if global_index % 2 else "inactive"
        direction = 1.0 if label == "active" else -1.0
        x1 = direction * (1.5 + (global_index % 7) * 0.06)
        x2 = direction * (0.9 + (global_index % 5) * 0.08)
        lines.append(
            f"{prefix}-{index:03d},{x1:.8f},{x2:.8f},g{global_index % 4},{label}"
        )
    return "\n".join(lines) + "\n"


def _post(client: TestClient, path: str, payload: dict):
    return client.post(path, headers=_headers(), json=payload)


def test_nested_regression_uses_registered_dataset_and_reports_fold_metrics(client):
    source = _upload(
        client,
        "regression.csv",
        _rows_regression("nested-reg", 72),
        "response",
    )
    response = _post(
        client,
        "/api/v1/ml/advanced-validation/nested",
        {
            "dataset_id": source["dataset_id"],
            "features": ["x1", "x2"],
            "target": "response",
            "task": "regression",
            "outer_folds": 3,
            "inner_folds": 2,
            "seed": 17,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["model"] == "ridge"
    assert body["outer_folds"] == 3
    assert len(body["folds"]) == 3
    assert body["mean_mae"] >= 0
    assert body["dataset"]["dataset_id"] == source["dataset_id"]
    assert body["execution"]["resumable"] is False
    assert "not a final fitted model" in body["limitations"]


def test_nested_classification_requires_classes_in_every_fold(client):
    source = _upload(
        client,
        "classification.csv",
        _rows_classification("nested-cls", 90),
        "label",
    )
    response = _post(
        client,
        "/api/v1/ml/advanced-validation/nested",
        {
            "dataset_id": source["dataset_id"],
            "features": ["x1", "x2"],
            "target": "label",
            "task": "classification",
            "outer_folds": 3,
            "inner_folds": 2,
            "seed": 19,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["model"] == "logistic_regression"
    assert body["classes"] == ["active", "inactive"]
    assert len(body["folds"]) == 3
    assert all(0 <= fold["balanced_accuracy"] <= 1 for fold in body["folds"])


def test_nested_validation_refuses_target_as_feature_and_unknown_dataset(client):
    source = _upload(
        client,
        "regression.csv",
        _rows_regression("nested-invalid", 30),
        "response",
    )
    leakage = _post(
        client,
        "/api/v1/ml/advanced-validation/nested",
        {
            "dataset_id": source["dataset_id"],
            "features": ["x1", "response"],
            "target": "response",
            "task": "regression",
        },
    )
    assert leakage.status_code == 422
    assert "exclude target" in leakage.json()["detail"]

    missing = _post(
        client,
        "/api/v1/ml/advanced-validation/nested",
        {
            "dataset_id": "ds-does-not-exist",
            "features": ["x1", "x2"],
            "target": "response",
            "task": "regression",
        },
    )
    assert missing.status_code == 404


def test_regression_uncertainty_requires_disjoint_train_calibration_test(client):
    train = _upload(client, "train.csv", _rows_regression("train", 60, 0), "response")
    calibration = _upload(client, "calibration.csv", _rows_regression("cal", 30, 200), "response")
    test = _upload(client, "test.csv", _rows_regression("test", 35, 400), "response")

    response = _post(
        client,
        "/api/v1/ml/advanced-validation/uncertainty",
        {
            "train_dataset_id": train["dataset_id"],
            "calibration_dataset_id": calibration["dataset_id"],
            "test_dataset_id": test["dataset_id"],
            "features": ["x1", "x2"],
            "target": "response",
            "key": "sample_id",
            "task": "regression",
            "alpha": 0.1,
            "diagnostics": True,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["task"] == "regression"
    assert body["n_train"] == 60
    assert body["n_calibration"] == 30
    assert body["n_test"] == 35
    assert body["radius"] >= 0
    assert len(body["partitions"]) == 3
    assert body["execution"]["model_persisted"] is False
    assert "does not prove independence" in body["execution"]["limitation"]
    assert "applicability" in body


def test_classification_uncertainty_and_probability_calibration_are_distinct_flows(client):
    train = _upload(client, "train.csv", _rows_classification("train-cls", 90, 0), "label")
    calibration = _upload(client, "calibration.csv", _rows_classification("cal-cls", 40, 200), "label")
    test = _upload(client, "test.csv", _rows_classification("test-cls", 40, 400), "label")

    uncertainty = _post(
        client,
        "/api/v1/ml/advanced-validation/uncertainty",
        {
            "train_dataset_id": train["dataset_id"],
            "calibration_dataset_id": calibration["dataset_id"],
            "test_dataset_id": test["dataset_id"],
            "features": ["x1", "x2"],
            "target": "label",
            "key": "sample_id",
            "task": "classification",
            "alpha": 0.1,
        },
    )
    assert uncertainty.status_code == 200, uncertainty.text
    ubody = uncertainty.json()
    assert ubody["task"] == "classification"
    assert len(ubody["classes"]) == 2
    assert 0 <= ubody["coverage"] <= 1
    assert ubody["n_multiple_sets"] + ubody["n_singleton_sets"] + ubody["n_empty_sets"] == 40

    calibration_result = _post(
        client,
        "/api/v1/ml/advanced-validation/probability-calibration",
        {
            "train_dataset_id": train["dataset_id"],
            "calibration_dataset_id": calibration["dataset_id"],
            "test_dataset_id": test["dataset_id"],
            "features": ["x1", "x2"],
            "target": "label",
            "key": "sample_id",
            "positive_label": "active",
        },
    )
    assert calibration_result.status_code == 200, calibration_result.text
    cbody = calibration_result.json()
    assert cbody["task"] == "binary_probability_recalibration"
    assert cbody["positive_label"] == "active"
    assert "uncalibrated" in cbody and "recalibrated" in cbody
    assert "This is not conformal calibration" in cbody["limitations"]


def test_uncertainty_refuses_partition_reuse_and_key_overlap(client):
    train = _upload(client, "train.csv", _rows_regression("overlap", 40, 0), "response")
    calibration = _upload(client, "calibration.csv", _rows_regression("overlap", 30, 0), "response")
    test = _upload(client, "test.csv", _rows_regression("test", 30, 100), "response")

    reused_id = _post(
        client,
        "/api/v1/ml/advanced-validation/uncertainty",
        {
            "train_dataset_id": train["dataset_id"],
            "calibration_dataset_id": train["dataset_id"],
            "test_dataset_id": test["dataset_id"],
            "features": ["x1", "x2"],
            "target": "response",
            "key": "sample_id",
            "task": "regression",
        },
    )
    assert reused_id.status_code == 422
    assert "three distinct" in reused_id.json()["detail"]

    overlapping_keys = _post(
        client,
        "/api/v1/ml/advanced-validation/uncertainty",
        {
            "train_dataset_id": train["dataset_id"],
            "calibration_dataset_id": calibration["dataset_id"],
            "test_dataset_id": test["dataset_id"],
            "features": ["x1", "x2"],
            "target": "response",
            "key": "sample_id",
            "task": "regression",
        },
    )
    assert overlapping_keys.status_code == 422
    assert "exact key overlap" in overlapping_keys.json()["detail"]


def test_advanced_validation_routes_require_session_token(client):
    response = client.post(
        "/api/v1/ml/advanced-validation/nested",
        json={
            "dataset_id": "ds-any",
            "features": ["x1", "x2"],
            "target": "response",
            "task": "regression",
        },
    )
    assert response.status_code == 401


def test_managed_nested_validation_persists_each_fold_and_returns_result(client):
    source = _upload(
        client,
        "managed-regression.csv",
        _rows_regression("managed-nested", 96),
        "response",
    )
    started = _post(
        client,
        "/api/v1/ml/advanced-validation/nested/jobs",
        {
            "dataset_id": source["dataset_id"],
            "features": ["x1", "x2"],
            "target": "response",
            "task": "regression",
            "outer_folds": 3,
            "inner_folds": 2,
            "seed": 31,
        },
    )
    assert started.status_code == 200, started.text
    run_id = started.json()["run_id"]
    deadline = time.monotonic() + 60
    snapshot = None
    while time.monotonic() < deadline:
        response = client.get(
            f"/api/v1/ml/advanced-validation/nested/runs/{run_id}",
            headers=_headers(),
        )
        assert response.status_code == 200, response.text
        snapshot = response.json()
        if snapshot["state"] in {"COMPLETED", "FAILED", "CANCELLED"}:
            break
        time.sleep(0.05)
    assert snapshot is not None
    assert snapshot["state"] == "COMPLETED", snapshot
    assert snapshot["completed_folds"] == snapshot["total_folds"] == 3
    assert [row["fold"] for row in snapshot["folds"]] == [1, 2, 3]
    assert snapshot["result"]["execution"]["resumable"] is True
    assert snapshot["result"]["execution"]["cancel_boundary"] == "outer_fold"
    assert snapshot["progress"]["percent"] == 100
    listed = client.get(
        "/api/v1/ml/advanced-validation/nested/runs",
        headers=_headers(),
    )
    assert listed.status_code == 200
    assert any(item["run_id"] == run_id for item in listed.json()["runs"])


def test_managed_nested_validation_cancels_at_fold_boundary_and_resumes_after_restart(
    client, tmp_path, monkeypatch
):
    from pharmaml.api.routes import advanced_validation as advanced_routes

    source = _upload(
        client,
        "cancel-resume-regression.csv",
        _rows_regression("cancel-resume", 120),
        "response",
    )
    first_fold_checkpointed = threading.Event()
    release_worker = threading.Event()
    original = advanced_routes.nested_ridge_validation

    def pause_after_first_fold(*args, **kwargs):
        checkpoint = kwargs["on_fold_result"]

        def checkpoint_and_pause(record, completed, total):
            checkpoint(record, completed, total)
            if completed == 1:
                first_fold_checkpointed.set()
                release_worker.wait(timeout=20)

        kwargs["on_fold_result"] = checkpoint_and_pause
        return original(*args, **kwargs)

    monkeypatch.setattr(advanced_routes, "nested_ridge_validation", pause_after_first_fold)
    started = _post(
        client,
        "/api/v1/ml/advanced-validation/nested/jobs",
        {
            "dataset_id": source["dataset_id"],
            "features": ["x1", "x2"],
            "target": "response",
            "task": "regression",
            "outer_folds": 3,
            "inner_folds": 2,
            "seed": 77,
        },
    )
    assert started.status_code == 200, started.text
    run_id = started.json()["run_id"]

    try:
        assert first_fold_checkpointed.wait(timeout=20), "the first fold was not checkpointed"
        cancelled = client.post(
            f"/api/v1/ml/advanced-validation/nested/runs/{run_id}/cancel",
            headers=_headers(),
        )
        assert cancelled.status_code == 200, cancelled.text
        assert cancelled.json()["state"] in {"CANCELLATION_REQUESTED", "CANCELLED"}
    finally:
        release_worker.set()

    deadline = time.monotonic() + 20
    snapshot = None
    while time.monotonic() < deadline:
        response = client.get(
            f"/api/v1/ml/advanced-validation/nested/runs/{run_id}",
            headers=_headers(),
        )
        assert response.status_code == 200, response.text
        snapshot = response.json()
        if snapshot["state"] == "CANCELLED":
            break
        time.sleep(0.05)
    assert snapshot is not None and snapshot["state"] == "CANCELLED", snapshot
    assert snapshot["completed_folds"] == 1

    # A new app instance performs startup recovery over the same SQLite DB.
    # Dataset registration is rehydrated from the persistent store and the
    # run can be resumed with exactly the same dataset SHA and request hash.
    with TestClient(create_app(token=TEST_TOKEN, data_dir=tmp_path), base_url="http://127.0.0.1") as restarted:
        listed = restarted.get(
            "/api/v1/ml/advanced-validation/nested/runs",
            headers=_headers(),
        )
        assert listed.status_code == 200, listed.text
        assert any(
            item["run_id"] == run_id and item["completed_folds"] == 1
            for item in listed.json()["runs"]
        )

        resumed = restarted.post(
            f"/api/v1/ml/advanced-validation/nested/runs/{run_id}/resume",
            headers=_headers(),
        )
        assert resumed.status_code == 200, resumed.text

        deadline = time.monotonic() + 60
        completed = None
        while time.monotonic() < deadline:
            response = restarted.get(
                f"/api/v1/ml/advanced-validation/nested/runs/{run_id}",
                headers=_headers(),
            )
            assert response.status_code == 200, response.text
            completed = response.json()
            if completed["state"] in {"COMPLETED", "FAILED", "CANCELLED"}:
                break
            time.sleep(0.05)
        assert completed is not None and completed["state"] == "COMPLETED", completed
        assert completed["completed_folds"] == 3
        assert [row["fold"] for row in completed["folds"]] == [1, 2, 3]

"""part25 §6 Phase 3 items 21-23 — the feature-selection API lane."""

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


def _csv_bytes(rows: int = 40) -> bytes:
    buf = io.StringIO()
    buf.write("x1,x2,x3,x4,y\n")
    for i in range(rows):
        buf.write(
            f"{(i * 7) % 5 * 0.25},{(i * 3) % 7 * 0.5},"
            f"{(i * 11) % 4 * 0.125},{(i * 5) % 9 * 0.2},{i % 2}\n"
        )
    return buf.getvalue().encode()


def _upload(client, rows: int = 40) -> str:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("toy.csv", _csv_bytes(rows), "text/csv")},
        data={"target": "y", "task": "classification", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]["dataset_id"]


class TestFeatureSelectionRoute:
    def test_supervised_report_with_provenance(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/ml/feature-selection",
            json={
                "dataset_id": dataset_id,
                "k": 2,
                "method": "f_classif",
                "cv": 3,
                "random_state": 7,
                "mode": "sync",
            },
            headers=auth_headers(),
        )
        assert r.status_code == 200, r.text
        report = r.json()["report"]
        assert report["dataset_id"] == dataset_id
        assert report["method"] == "f_classif"
        assert report["k"] == 2
        assert len(report["per_fold"]) == 3
        assert report["feature_ids"] == ["x1", "x2", "x3", "x4"]
        assert report["task"] == "classification"
        assert report["target"] == "y"
        assert report["n_rows"] == 40
        assert len(report["source_dataset_sha256"]) == 64
        assert report["split_strategy"] == "StratifiedKFold"
        assert set(report["scores"]) == set(report["feature_ids"])
        assert set(report["score_spread"]) == set(report["feature_ids"])
        for fold in report["per_fold"]:
            assert set(fold["scores"]) == set(report["feature_ids"])
            assert fold["train_rows"] + fold["validation_rows"] == 40
            assert len(fold["train_indices_sha256"]) == 64
            assert len(fold["validation_indices_sha256"]) == 64
            assert len(fold["split_sha256"]) == 64
            assert "train_indices" not in fold
        assert len(report["split_fingerprint"]) == 64
        assert report["engine_version"]

    def test_unsupervised_without_target_claim(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/ml/feature-selection",
            json={
                "dataset_id": dataset_id,
                "k": 2,
                "method": "variance",
                "mode": "sync",
            },
            headers=auth_headers(),
        )
        assert r.status_code == 200, r.text
        report = r.json()["report"]
        assert report["dataset_id"] == dataset_id
        assert report["claims_predictive_relevance"] is False
        assert len(report["selected_columns"]) == 2
        frequency = {
            row["feature"]: row["folds_selected"]
            for row in report["frequency"]
        }
        assert set(frequency) == set(report["feature_ids"])
        assert set(frequency.values()) <= {0, 1}
        assert {
            name for name, count in frequency.items() if count == 1
        } == set(report["selected_columns"])

    def test_unknown_dataset_is_404(self, client):
        r = client.post(
            "/api/v1/ml/feature-selection",
            json={
                "dataset_id": "ds-nope",
                "k": 2,
                "method": "variance",
                "mode": "sync",
            },
            headers=auth_headers(),
        )
        assert r.status_code == 404

    def test_k_exceeding_features_is_422(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/ml/feature-selection",
            json={
                "dataset_id": dataset_id,
                "k": 99,
                "method": "variance",
                "mode": "sync",
            },
            headers=auth_headers(),
        )
        assert r.status_code == 422
        assert "k" in r.json()["detail"]

    @pytest.mark.parametrize("bad_k", [True, "2", 0, -1])
    def test_k_is_strict_and_never_coerced(self, client, bad_k):
        dataset_id = _upload(client)
        response = client.post(
            "/api/v1/ml/feature-selection",
            json={
                "dataset_id": dataset_id,
                "k": bad_k,
                "method": "variance",
                "mode": "sync",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422

    def test_classification_requires_enough_rows_per_class_for_stratified_cv(self, client):
        dataset_id = _upload(client, rows=5)
        response = client.post(
            "/api/v1/ml/feature-selection",
            json={
                "dataset_id": dataset_id,
                "k": 1,
                "method": "f_classif",
                "cv": 3,
                "mode": "sync",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "each class" in response.json()["detail"]

    def test_f_classif_is_rejected_for_regression_task(self, client):
        response = client.post(
            "/api/v1/datasets",
            headers=auth_headers(),
            files={
                "file": (
                    "regression.csv",
                    _csv_bytes(),
                    "text/csv",
                )
            },
            data={"target": "y", "task": "regression", "mode": "sync"},
        )
        assert response.status_code == 200, response.text
        dataset_id = response.json()["dataset"]["dataset_id"]
        selected = client.post(
            "/api/v1/ml/feature-selection",
            headers=auth_headers(),
            json={
                "dataset_id": dataset_id,
                "k": 1,
                "method": "f_classif",
                "cv": 3,
                "mode": "sync",
            },
        )
        assert selected.status_code == 422
        assert "classification task" in selected.json()["detail"]

    def test_job_mode_returns_a_job_record(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/ml/feature-selection",
            json={
                "dataset_id": dataset_id,
                "k": 1,
                "method": "variance",
                "mode": "job",
            },
            headers=auth_headers(),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["mode"] == "job"
        assert body["job"]["job_id"].startswith("job-")

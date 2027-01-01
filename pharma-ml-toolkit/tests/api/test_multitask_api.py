"""r773 -- the multi-task learning (masked-label) analyze API.

``POST /api/v1/ml/multitask/analyze`` is a thin contract over the
existing :mod:`pharmaml.ml.multitask` engine.  The engine is pure
scikit-learn, so these tests drive the REAL evaluation path end to
end: one dataset with a shared feature block and several sparsely
observed task columns, the explicit missing-label mask (reported
verbatim, never imputed), one estimator per task fitted on that task's
own labelled rows, per-task metrics on each task's own labelled test
rows, and the typed validation gates.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.routes.ml import MultitaskAnalyzeRequest

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _csv(frame: pd.DataFrame) -> bytes:
    return frame.to_csv(index=False).encode("utf-8")


def _multitask_frame() -> pd.DataFrame:
    """Sixty rows, two features, three task columns.

    ``tox`` is fully labelled, ``sol`` carries 12 missing labels, and
    ``cls`` is a binary column with 9 missing labels -- the sparse
    multi-task shape the mask contract exists for.
    """
    rng = np.random.default_rng(7)
    n = 60
    x1 = rng.normal(size=n)
    x2 = rng.normal(size=n)
    tox = 2.0 * x1 + 0.5 * x2 + 0.1 * rng.normal(size=n)
    sol = 1.5 * x2 + 0.1 * rng.normal(size=n)
    sol_mask = rng.random(n) < 0.2  # ~12 missing
    sol = np.where(sol_mask, np.nan, sol)
    cls = (x1 + 0.5 * x2 + 0.1 * rng.normal(size=n)) > 0.0
    cls_mask = rng.random(n) < 0.15  # ~9 missing
    cls = np.where(cls_mask, np.nan, cls)
    return pd.DataFrame(
        {"x1": x1, "x2": x2, "tox": tox, "sol": sol, "cls": cls}
    )


def _upload(client: TestClient, frame: pd.DataFrame, name: str) -> str:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, _csv(frame), "text/csv")},
        data={"target": "tox", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]["dataset_id"]


@pytest.fixture()
def dataset(client):
    return _upload(client, _multitask_frame(), "multitask_sparse.csv")


def _body(dataset_id: str, **overrides) -> dict:
    body = {
        "dataset_id": dataset_id,
        "feature_columns": ["x1", "x2"],
        "task_columns": ["tox", "sol"],
    }
    body.update(overrides)
    return body


class TestMultitaskAnalyze:
    def test_real_analysis_reports_the_mask_and_per_task_metrics(
        self, client, dataset
    ):
        r = client.post(
            "/api/v1/ml/multitask/analyze",
            headers=auth_headers(),
            json=_body(dataset),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["schema"] == "pharmaml-multitask/1"
        assert body["mode"] == "sync"
        assert body["engine"] == "pharmaml.ml.multitask"
        assert body["feature_columns"] == ["x1", "x2"]
        assert body["tasks"] == ["tox", "sol"]
        assert body["n_rows"] == 60
        # the mask contract rides the notes verbatim
        assert any("never imputed" in note for note in body["notes"])
        by_task = {row["task"]: row for row in body["mask"]["per_task"]}
        assert by_task["tox"]["n_missing"] == 0
        assert by_task["sol"]["n_missing"] > 0
        assert body["mask"]["n_rows_complete"] >= 0
        assert body["mask"]["n_missing_total"] > 0
        # per-task rows carry each task's own metrics
        per_task = {row["task"]: row for row in body["per_task"]}
        assert set(per_task) == {"tox", "sol"}
        assert set(per_task["tox"]["metrics"]) == {"r2", "rmse", "mae"}
        assert per_task["tox"]["n_train_labeled"] > 0
        assert per_task["tox"]["n_test_missing"] == 0
        assert per_task["sol"]["n_test_missing"] > 0

    def test_classification_task_type_scores_the_auc_family(
        self, client, dataset
    ):
        r = client.post(
            "/api/v1/ml/multitask/analyze",
            headers=auth_headers(),
            json=_body(
                dataset,
                task_columns=["tox", "cls"],
                task_types={"cls": "classification"},
            ),
        )
        assert r.status_code == 200, r.text
        per_task = {row["task"]: row for row in r.json()["per_task"]}
        assert set(per_task["cls"]["metrics"]) == {
            "roc_auc",
            "accuracy",
            "f1",
        }
        assert set(per_task["tox"]["metrics"]) == {"r2", "rmse", "mae"}

    def test_unknown_dataset_id_is_a_typed_404(self, client):
        r = client.post(
            "/api/v1/ml/multitask/analyze",
            headers=auth_headers(),
            json=_body("dataset-that-does-not-exist"),
        )
        assert r.status_code == 404
        assert "dataset-that-does-not-exist" in r.json()["detail"]

    def test_missing_columns_is_a_typed_422(self, client, dataset):
        r = client.post(
            "/api/v1/ml/multitask/analyze",
            headers=auth_headers(),
            json=_body(dataset, feature_columns=["x1", "nope"]),
        )
        assert r.status_code == 422
        assert "nope" in r.json()["detail"]

    def test_feature_task_overlap_is_a_typed_422(self, client, dataset):
        r = client.post(
            "/api/v1/ml/multitask/analyze",
            headers=auth_headers(),
            json=_body(dataset, feature_columns=["x1", "tox"]),
        )
        assert r.status_code == 422
        assert "tox" in r.json()["detail"]

    def test_unknown_task_type_is_a_typed_422(self, client, dataset):
        r = client.post(
            "/api/v1/ml/multitask/analyze",
            headers=auth_headers(),
            json=_body(dataset, task_types={"tox": "banana"}),
        )
        assert r.status_code == 422
        assert "banana" in r.json()["detail"]

    def test_task_types_naming_an_unknown_task_is_a_typed_422(
        self, client, dataset
    ):
        r = client.post(
            "/api/v1/ml/multitask/analyze",
            headers=auth_headers(),
            json=_body(dataset, task_types={"ghost": "regression"}),
        )
        assert r.status_code == 422
        assert "ghost" in r.json()["detail"]

    def test_one_task_column_is_rejected_by_the_engine_contract(
        self, client, dataset
    ):
        r = client.post(
            "/api/v1/ml/multitask/analyze",
            headers=auth_headers(),
            json=_body(dataset, task_columns=["tox"]),
        )
        assert r.status_code == 422
        assert "two task columns" in r.json()["detail"]

    def test_an_all_missing_task_is_a_typed_422(self, client):
        frame = _multitask_frame()
        frame["empty"] = np.nan
        dataset_id = _upload(client, frame, "multitask_empty_task.csv")
        r = client.post(
            "/api/v1/ml/multitask/analyze",
            headers=auth_headers(),
            json=_body(dataset_id, task_columns=["tox", "empty"]),
        )
        assert r.status_code == 422
        assert "empty" in r.json()["detail"]


class TestMultitaskRequestModel:
    def test_the_request_model_is_registered_on_the_ml_router(self):
        fields = MultitaskAnalyzeRequest.model_fields
        assert set(fields) == {
            "dataset_id",
            "feature_columns",
            "task_columns",
            "task_types",
            "test_size",
            "random_state",
        }
        assert fields["task_types"].default is None

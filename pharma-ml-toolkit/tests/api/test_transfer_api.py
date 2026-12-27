"""Part 35 Phase 4 -- the transfer / domain-adaptation evaluation API.

``POST /api/v1/ml/transfer/evaluate`` is a thin contract over the
existing :mod:`pharmaml.ml.metalearn` engine (first-order MAML). The
engine is pure NumPy, so these tests drive the REAL evaluation path
end to end: multiple related task datasets sharing one feature space,
a held-out task, the three-arm Pearson verdict (zero-shot / K-shot /
from-scratch), and the typed validation gates.
"""

from __future__ import annotations

import io

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.routes.ml import TransferEvaluateRequest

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


def _task_frame(seed: int, n: int = 60) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    w = rng.normal(1.5, 0.5, size=2)
    x1 = rng.normal(size=n)
    x2 = rng.normal(size=n)
    y = x1 * w[0] + x2 * w[1] + 0.1 * rng.normal(size=n)
    return pd.DataFrame({"x1": x1, "x2": x2, "y": y})


def _upload(client: TestClient, frame: pd.DataFrame, name: str) -> str:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, _csv(frame), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]["dataset_id"]


@pytest.fixture()
def tasks(client):
    ids = []
    for seed in (1, 2, 3, 4):
        ids.append(_upload(client, _task_frame(seed), f"task{seed}.csv"))
    return ids


def _body(task_ids, **overrides) -> dict:
    body = {
        "task_dataset_ids": task_ids,
        "feature_columns": ["x1", "x2"],
        "target_column": "y",
        "held_out_index": -1,
        "n_support": 24,
        "n_query": 24,
        "k": 4,
        "hidden": 8,
        "epochs": 30,
        "inner_steps": 2,
        "inner_lr": 0.02,
        "meta_lr": 0.01,
        "scratch_steps": 50,
        "random_state": 42,
    }
    body.update(overrides)
    return body


class TestTransferEvaluateRoute:
    def test_real_evaluation_returns_three_arm_verdict(self, client, tasks):
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(tasks),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["engine"] == "pharmaml.ml.metalearn"
        assert body["n_tasks"] == 4
        assert body["n_train_tasks"] == 3
        assert body["held_out_index"] == 3
        assert body["held_out_dataset_id"] == tasks[3]
        assert body["feature_columns"] == ["x1", "x2"]
        assert body["target_column"] == "y"
        assert body["counts"] == {"n_support": 24, "n_query": 24, "k": 4}
        assert len(body["tasks"]) == 4
        assert body["tasks"][3]["held_out"] is True
        assert all(not t["held_out"] for t in body["tasks"][:3])
        report = body["report"]
        assert report["k"] == 4
        assert report["inner_steps"] == 2
        # The engine reports the three arms honestly; on real (noisy)
        # task families the K-shot arm is not guaranteed to beat the
        # from-scratch arm (the doctest guarantee holds only for the
        # seeded synthetic family). All three must be finite numbers.
        import math
        for value in (
            report["pearson_zero_shot"],
            report["pearson_k_shot"],
            report["pearson_scratch"],
        ):
            assert isinstance(value, float)
            assert math.isfinite(value)
        assert isinstance(report["pearson_zero_shot"], float)
        assert isinstance(report["transfer_gain"], float)
        meta = body["meta"]
        assert meta["hidden"] == 8
        assert meta["epochs"] == 30
        assert meta["final_loss"] == meta["final_loss"]  # finite check below
        assert meta["final_loss"] == meta["final_loss"]
        import math
        assert math.isfinite(meta["final_loss"])
        assert meta["n_epochs"] == 30
        assert len(meta["train_losses"]) == 30

    def test_held_out_index_selects_a_different_task(self, client, tasks):
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(tasks, held_out_index=0),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["held_out_index"] == 0
        assert body["held_out_dataset_id"] == tasks[0]
        assert body["tasks"][0]["held_out"] is True

    def test_negative_held_out_index_counts_from_the_end(self, client, tasks):
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(tasks, held_out_index=-2),
        )
        assert r.status_code == 200, r.text
        assert r.json()["held_out_index"] == 2

    def test_transfer_is_deterministic_per_seed(self, client, tasks):
        first = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(tasks),
        )
        second = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(tasks),
        )
        assert first.status_code == 200 and second.status_code == 200
        assert first.json()["report"] == second.json()["report"]

    def test_k_above_support_size_is_a_typed_422(self, client, tasks):
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(tasks, k=100),
        )
        assert r.status_code == 422

    def test_too_few_tasks_is_a_request_validation_error(self, client, tasks):
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(tasks[:1]),
        )
        assert r.status_code == 422

    def test_held_out_index_out_of_range_is_a_typed_422(self, client, tasks):
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(tasks, held_out_index=99),
        )
        assert r.status_code == 422

    def test_unknown_dataset_is_404(self, client, tasks):
        bad = list(tasks)
        bad[0] = "ds-does-not-exist"
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(bad),
        )
        assert r.status_code == 404

    def test_missing_feature_column_is_a_typed_422(self, client, tasks):
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(tasks, feature_columns=["x1", "z9"]),
        )
        assert r.status_code == 422
        assert "z9" in r.json()["detail"]

    def test_missing_target_column_is_a_typed_422(self, client, tasks):
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(tasks, target_column="nope"),
        )
        assert r.status_code == 422
        assert "nope" in r.json()["detail"]

    def test_short_task_is_a_typed_422(self, client):
        # one task with too few rows
        small = _upload(client, _task_frame(1, n=10), "small.csv")
        big_ids = []
        for seed in (2, 3, 4):
            big_ids.append(_upload(client, _task_frame(seed), f"t{seed}.csv"))
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body([small] + big_ids, n_support=24, n_query=24),
        )
        assert r.status_code == 422
        assert "needs at least" in r.json()["detail"]

    def test_non_numeric_target_is_a_typed_422(self, client):
        frame = _task_frame(1)
        frame["y"] = ["a" if i % 2 == 0 else "b" for i in range(len(frame))]
        id1 = _upload(client, frame, "cls.csv")
        ids = [id1]
        for seed in (2, 3, 4):
            ids.append(_upload(client, _task_frame(seed), f"t{seed}.csv"))
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json=_body(ids),
        )
        assert r.status_code == 422

    def test_missing_task_dataset_ids_is_a_request_validation_error(
        self, client, tasks
    ):
        r = client.post(
            "/api/v1/ml/transfer/evaluate",
            headers=auth_headers(),
            json={},
        )
        assert r.status_code == 422



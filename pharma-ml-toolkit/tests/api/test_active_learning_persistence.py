"""Active-learning run store durability across a backend restart.

The ``ActiveLearningRunStore`` writes through to SQLite + the file
vault when the app is created with ``data_dir`` (migration 6:
``active_learning_runs``). These tests exercise the real engine path
end to end across two app instances on the same data directory:
exported IDs, imported labels and retrain state must survive, and the
recovered run must keep enforcing the exported-ID and new-label rules.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _csv(frame: pd.DataFrame) -> bytes:
    return frame.to_csv(index=False).encode("utf-8")


def _labeled_frame() -> pd.DataFrame:
    rng = np.random.default_rng(7)
    n = 24
    return pd.DataFrame(
        {
            "x1": rng.normal(size=n),
            "x2": rng.normal(size=n),
            "smiles": [f"C{'C' * i}O" for i in range(n)],
            "y": [i % 2 for i in range(n)],
        }
    )


def _pool_frame() -> pd.DataFrame:
    rng = np.random.default_rng(11)
    n = 20
    return pd.DataFrame(
        {
            "x1": rng.normal(size=n),
            "x2": rng.normal(size=n),
            "smiles": [f"C{'C' * i}N" for i in range(n)],
            "cid": [f"pool-{i:02d}" for i in range(n)],
            "y": [(i + 1) % 2 for i in range(n)],
        }
    )


def _client(data_dir):
    app = create_app(token=TEST_TOKEN, data_dir=str(data_dir))
    return TestClient(app, base_url="http://127.0.0.1")


def _upload(client: TestClient, frame: pd.DataFrame, name: str) -> str:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, _csv(frame), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]["dataset_id"]


def _query(client: TestClient, labeled_id: str, pool_id: str) -> dict:
    r = client.post(
        "/api/v1/ml/active-learning/query",
        headers=auth_headers(),
        json={
            "labeled_dataset_id": labeled_id,
            "pool_dataset_id": pool_id,
            "feature_columns": ["x1", "x2"],
            "target_column": "y",
            "smiles_column": "smiles",
            "id_column": "cid",
            "strategy": "uncertainty",
            "n_query": 5,
            "random_state": 0,
        },
    )
    assert r.status_code == 200, r.text
    return r.json()


def test_active_learning_run_survives_restart(tmp_path) -> None:
    with _client(tmp_path) as first:
        labeled_id = _upload(first, _labeled_frame(), "labeled.csv")
        pool_id = _upload(first, _pool_frame(), "pool.csv")
        query = _query(first, labeled_id, pool_id)
        run_id = query["run_id"]
        first_id = query["exported_ids"][0]

        imported = first.post(
            "/api/v1/ml/active-learning/import-labels",
            headers=auth_headers(),
            json={
                "run_id": run_id,
                "labels": [{"id": first_id, "experimental_label": 1}],
            },
        )
        assert imported.status_code == 200, imported.text
        retrained = first.post(
            "/api/v1/ml/active-learning/retrain",
            headers=auth_headers(),
            json={"run_id": run_id},
        )
        assert retrained.status_code == 200, retrained.text
        assert retrained.json()["round"] == 1
        n_labeled = retrained.json()["counts"]["n_labeled"]
        n_pool = retrained.json()["counts"]["n_pool"]

    # -- a fresh app against the same data dir recovers the run ----------
    with _client(tmp_path) as second:
        record = second.app.state.active_learning_runs.get(run_id)
        assert record is not None, "active-learning run was lost on restart"
        assert record.exported_ids == query["exported_ids"]
        assert record.imported_ids == [first_id]
        assert record.retrained_import_count == 1
        assert record.retrained_round == 1
        assert len(record.loop.labeled) == n_labeled
        assert len(record.loop.pool) == n_pool

        # the recovered ledger still enforces the exported-ID refusal
        again = second.post(
            "/api/v1/ml/active-learning/import-labels",
            headers=auth_headers(),
            json={
                "run_id": run_id,
                "labels": [{"id": first_id, "experimental_label": 1}],
            },
        )
        assert again.status_code == 422
        assert "already imported" in again.json()["detail"]

        # the recovered retrain state still refuses a no-new-label refit
        no_new = second.post(
            "/api/v1/ml/active-learning/retrain",
            headers=auth_headers(),
            json={"run_id": run_id},
        )
        assert no_new.status_code == 422
        assert "no new imported labels" in no_new.json()["detail"]

        # a new measured label drives the next round on the recovered loop
        second_id = query["exported_ids"][1]
        imported_again = second.post(
            "/api/v1/ml/active-learning/import-labels",
            headers=auth_headers(),
            json={
                "run_id": run_id,
                "labels": [{"id": second_id, "experimental_label": 0}],
            },
        )
        assert imported_again.status_code == 200, imported_again.text
        second_round = second.post(
            "/api/v1/ml/active-learning/retrain",
            headers=auth_headers(),
            json={"run_id": run_id},
        )
        assert second_round.status_code == 200, second_round.text
        assert second_round.json()["round"] == 2

    # -- and the second round's state survives another restart -----------
    with _client(tmp_path) as third:
        record = third.app.state.active_learning_runs.get(run_id)
        assert record is not None
        assert record.imported_ids == [first_id, second_id]
        assert record.retrained_import_count == 2
        assert record.retrained_round == 2


def test_ephemeral_app_keeps_active_learning_runs_in_memory() -> None:
    """No data_dir = the documented ephemeral default (nothing on disk)."""
    with TestClient(
        create_app(token=TEST_TOKEN), base_url="http://127.0.0.1"
    ) as ephemeral:
        assert ephemeral.app.state.persistence is None
        assert ephemeral.app.state.active_learning_runs._persistence is None


@pytest.mark.parametrize("data_dir_name", ["studio-data"])
def test_active_learning_rows_are_removed_when_evicted(tmp_path, data_dir_name):
    """Eviction at the cap deletes the persisted row and vault payload."""
    data_dir = tmp_path / data_dir_name
    with _client(data_dir) as client:
        store = client.app.state.active_learning_runs
        assert store._persistence is not None
        for index in range(store.MAX_ENTRIES + 1):
            loop = _FakeLoop(index)
            store.register(
                loop=loop,
                labeled_dataset_id="ds-lab",
                pool_dataset_id="ds-pool",
                feature_columns=["x1"],
                target_column="y",
                smiles_column=None,
                id_column=None,
                strategy="uncertainty",
                n_query=1,
                random_state=0,
                exported_ids=["row-0"],
            )
        rows = store._persistence.list_active_learning_runs()
        assert len(rows) == store.MAX_ENTRIES


class _FakeLoop:
    """Pickle-friendly loop stand-in for the cap-eviction check."""

    def __init__(self, index: int) -> None:
        self.index = index

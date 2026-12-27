"""Part 35 Phase 4 -- the active-learning query API.

``POST /api/v1/ml/active-learning/query`` is a thin contract over the
existing :mod:`pharmaml.ml.active_learning` engine. The engine runs
without RDKit, so these tests drive the REAL query path end to end:
uploaded labeled + pool datasets, the default model fit, candidate
ranking for real strategies, the §14.1 retention set, and the typed
validation gates.
"""

from __future__ import annotations

import io
from typing import get_args

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.routes.ml import ActiveLearningQueryRequest
from pharmaml.ml.active_learning import QUERY_STRATEGIES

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
def datasets(client):
    labeled_id = _upload(client, _labeled_frame(), "labeled.csv")
    pool_id = _upload(client, _pool_frame(), "pool.csv")
    return labeled_id, pool_id


def _body(labeled_id: str, pool_id: str, **overrides) -> dict:
    body = {
        "labeled_dataset_id": labeled_id,
        "pool_dataset_id": pool_id,
        "feature_columns": ["x1", "x2"],
        "target_column": "y",
        "smiles_column": "smiles",
        "id_column": "cid",
        "strategy": "uncertainty",
        "n_query": 5,
        "random_state": 0,
    }
    body.update(overrides)
    return body


class TestActiveLearningQueryRoute:
    def test_real_query_returns_ranked_candidates_with_retention_set(
        self, client, datasets
    ):
        labeled_id, pool_id = datasets
        r = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(labeled_id, pool_id),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["engine"] == "pharmaml.ml.active_learning"
        assert body["labeled_dataset_id"] == labeled_id
        assert body["pool_dataset_id"] == pool_id
        assert body["feature_columns"] == ["x1", "x2"]
        assert body["target_column"] == "y"
        assert body["smiles_column"] == "smiles"
        assert body["id_column"] == "cid"
        assert body["settings"] == {
            "strategy": "uncertainty",
            "n_query": 5,
            "random_state": 0,
        }
        assert body["counts"] == {
            "n_labeled": 24,
            "n_pool": 20,
            "n_selected": 5,
        }
        assert body["strategies"] == list(QUERY_STRATEGIES)
        assert set(body["columns"]) >= {
            "id",
            "smiles",
            "predicted",
            "predicted_class",
            "max_probability",
            "uncertainty",
            "rationale",
            "strategy",
            "round",
        }
        candidates = body["candidates"]
        assert len(candidates) == 5
        pool_ids = set(_pool_frame()["cid"])
        for row in candidates:
            assert row["id"] in pool_ids
            assert isinstance(row["smiles"], str) and row["smiles"]
            assert row["predicted_class"] in ("0", "1")
            assert 0.0 <= row["max_probability"] <= 1.0
            assert row["uncertainty"] >= 0.0
            assert len(row["rationale"]) > 10
            assert row["strategy"] == "uncertainty"
            assert row["round"] == 0

    def test_query_is_deterministic_per_seed(self, client, datasets):
        labeled_id, pool_id = datasets
        first = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(labeled_id, pool_id, n_query=4),
        )
        second = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(labeled_id, pool_id, n_query=4),
        )
        assert first.status_code == 200 and second.status_code == 200
        assert [row["id"] for row in first.json()["candidates"]] == [
            row["id"] for row in second.json()["candidates"]
        ]

    def test_diversity_strategy_runs_through_the_real_loop(
        self, client, datasets
    ):
        labeled_id, pool_id = datasets
        r = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(
                labeled_id, pool_id, strategy="diversity", n_query=3
            ),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["counts"]["n_selected"] == 3
        assert all(
            row["strategy"] == "diversity" for row in body["candidates"]
        )
        assert all(
            "nearest labeled" in row["rationale"]
            for row in body["candidates"]
        )

    def test_n_query_above_the_pool_returns_the_whole_pool(
        self, client, datasets
    ):
        labeled_id, pool_id = datasets
        r = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(labeled_id, pool_id, n_query=1000),
        )
        assert r.status_code == 200, r.text
        assert r.json()["counts"]["n_selected"] == 20

    def test_optional_smiles_and_id_columns_can_be_omitted(
        self, client, datasets
    ):
        labeled_id, pool_id = datasets
        r = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(
                labeled_id,
                pool_id,
                smiles_column=None,
                id_column=None,
                n_query=2,
            ),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["smiles_column"] is None and body["id_column"] is None
        assert body["counts"]["n_selected"] == 2
        assert all(row["id"].startswith("row-") for row in body["candidates"])

    def test_request_strategy_vocabulary_matches_the_engine(self):
        annotation = ActiveLearningQueryRequest.model_fields["strategy"].annotation
        assert set(get_args(annotation)) == set(QUERY_STRATEGIES)

    def test_unknown_strategy_is_a_request_validation_error(self, client, datasets):
        labeled_id, pool_id = datasets
        r = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(labeled_id, pool_id, strategy="vibes"),
        )
        assert r.status_code == 422

    def test_unknown_labeled_dataset_is_404(self, client, datasets):
        _, pool_id = datasets
        r = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body("ds-does-not-exist", pool_id),
        )
        assert r.status_code == 404

    def test_unknown_pool_dataset_is_404(self, client, datasets):
        labeled_id, _ = datasets
        r = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(labeled_id, "ds-does-not-exist"),
        )
        assert r.status_code == 404

    def test_missing_target_column_is_the_engines_typed_422(self, client, datasets):
        labeled_id, pool_id = datasets
        r = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(labeled_id, pool_id, target_column="nope"),
        )
        assert r.status_code == 422
        assert "nope" in r.json()["detail"]
        assert "target column" in r.json()["detail"]

    def test_missing_feature_column_is_the_engines_typed_422(self, client, datasets):
        labeled_id, pool_id = datasets
        r = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(labeled_id, pool_id, feature_columns=["x1", "z1"]),
        )
        assert r.status_code == 422
        assert "z1" in r.json()["detail"]

    def test_missing_pool_smiles_column_is_a_typed_422(self, client, datasets):
        labeled_id, pool_id = datasets
        r = client.post(
            "/api/v1/ml/active-learning/query",
            headers=auth_headers(),
            json=_body(labeled_id, pool_id, smiles_column="missing_smiles"),
        )
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "missing_smiles" in detail
        assert "pool dataset" in detail

    def test_query_answer_carries_a_run_id_and_exported_ids(self, client, datasets):
        body = _query(client, datasets)
        assert body["run_id"].startswith("al-")
        assert body["exported_ids"] == [row["id"] for row in body["candidates"]]
        assert len(body["exported_ids"]) == 5

    def test_query_runs_are_registered_in_the_server_side_store(
        self, client, datasets
    ):
        body = _query(client, datasets)
        record = client.app.state.active_learning_runs.get(body["run_id"])
        assert record is not None
        assert record.exported_ids == body["exported_ids"]
        assert record.imported_ids == []
        assert record.labeled_dataset_id == body["labeled_dataset_id"]
        assert record.pool_dataset_id == body["pool_dataset_id"]


def _query(client, datasets, **overrides) -> dict:
    labeled_id, pool_id = datasets
    r = client.post(
        "/api/v1/ml/active-learning/query",
        headers=auth_headers(),
        json=_body(labeled_id, pool_id, **overrides),
    )
    assert r.status_code == 200, r.text
    return r.json()


def _import_labels(client, run_id: str, labels: list[dict]):
    return client.post(
        "/api/v1/ml/active-learning/import-labels",
        headers=auth_headers(),
        json={"run_id": run_id, "labels": labels},
    )


class TestActiveLearningImportLabelsRoute:
    def test_import_moves_measured_rows_and_skips_missing_values(
        self, client, datasets
    ):
        body = _query(client, datasets)
        ids = body["exported_ids"]
        r = _import_labels(
            client,
            body["run_id"],
            [
                {"id": ids[0], "experimental_label": 1},
                {"id": ids[1], "experimental_label": None},
            ],
        )
        assert r.status_code == 200, r.text
        answer = r.json()
        assert answer["run_id"] == body["run_id"]
        assert answer["labeled_dataset_id"] == body["labeled_dataset_id"]
        assert answer["pool_dataset_id"] == body["pool_dataset_id"]
        assert answer["engine"] == "pharmaml.ml.active_learning"
        assert answer["imported"] == 1
        assert answer["skipped"] == 1
        assert answer["imported_ids"] == [ids[0]]
        assert answer["skipped_ids"] == [ids[1]]
        assert answer["exported_ids"] == ids
        assert answer["counts"] == {
            "n_labeled": 25,
            "n_pool": 19,
            "n_exported": 5,
            "n_imported_total": 1,
        }
        # The live loop really moved the measured row from pool to labeled.
        record = client.app.state.active_learning_runs.get(body["run_id"])
        assert record.imported_ids == [ids[0]]
        assert len(record.loop.labeled) == 25
        assert len(record.loop.pool) == 19
        moved = record.loop.labeled[record.loop.labeled["cid"] == ids[0]]
        assert len(moved) == 1
        assert int(moved["y"].iloc[0]) == 1

    def test_import_accepts_string_labels_without_coercion(
        self, client, datasets
    ):
        body = _query(client, datasets)
        ids = body["exported_ids"]
        r = _import_labels(
            client, body["run_id"], [{"id": ids[0], "experimental_label": "active"}]
        )
        assert r.status_code == 200, r.text
        assert r.json()["imported"] == 1
        record = client.app.state.active_learning_runs.get(body["run_id"])
        moved = record.loop.labeled[record.loop.labeled["cid"] == ids[0]]
        assert moved["y"].iloc[0] == "active"

    def test_unexported_id_is_a_typed_422_refusal_and_no_row_moves(
        self, client, datasets
    ):
        body = _query(client, datasets)
        ids = body["exported_ids"]
        r = _import_labels(
            client,
            body["run_id"],
            [
                {"id": ids[0], "experimental_label": 1},
                {"id": "row-99", "experimental_label": 1},
            ],
        )
        assert r.status_code == 422
        assert (
            "id 'row-99' was never exported by query() — refusing"
            in r.json()["detail"]
        )
        record = client.app.state.active_learning_runs.get(body["run_id"])
        assert record.imported_ids == []
        assert len(record.loop.labeled) == 24
        assert len(record.loop.pool) == 20

    def test_id_from_a_different_run_is_refused(self, client, datasets):
        first = _query(client, datasets)
        second = _query(client, datasets, strategy="diversity", n_query=3)
        only_in_second = [
            i for i in second["exported_ids"] if i not in set(first["exported_ids"])
        ]
        assert only_in_second, "fixture runs must export at least one different id"
        r = _import_labels(
            client,
            first["run_id"],
            [{"id": only_in_second[0], "experimental_label": 1}],
        )
        assert r.status_code == 422
        assert "was never exported by query() — refusing" in r.json()["detail"]

    def test_reimporting_the_same_id_is_a_typed_422(self, client, datasets):
        body = _query(client, datasets)
        ids = body["exported_ids"]
        first = _import_labels(
            client, body["run_id"], [{"id": ids[0], "experimental_label": 1}]
        )
        assert first.status_code == 200, first.text
        again = _import_labels(
            client, body["run_id"], [{"id": ids[0], "experimental_label": 0}]
        )
        assert again.status_code == 422
        detail = again.json()["detail"]
        assert "was already imported for run" in detail
        assert "refusing" in detail
        record = client.app.state.active_learning_runs.get(body["run_id"])
        assert record.imported_ids == [ids[0]]

    def test_duplicate_ids_in_one_batch_are_refused(self, client, datasets):
        body = _query(client, datasets)
        ids = body["exported_ids"]
        r = _import_labels(
            client,
            body["run_id"],
            [
                {"id": ids[0], "experimental_label": 1},
                {"id": ids[0], "experimental_label": 0},
            ],
        )
        assert r.status_code == 422
        assert "more than once in the labels batch" in r.json()["detail"]
        record = client.app.state.active_learning_runs.get(body["run_id"])
        assert record.imported_ids == []

    def test_unknown_run_id_is_404(self, client, datasets):
        r = _import_labels(
            client,
            "al-does-not-exist",
            [{"id": "pool-01", "experimental_label": 1}],
        )
        assert r.status_code == 404
        assert "Unknown active-learning run_id" in r.json()["detail"]

    def test_empty_labels_list_is_a_request_validation_error(
        self, client, datasets
    ):
        body = _query(client, datasets)
        r = _import_labels(client, body["run_id"], [])
        assert r.status_code == 422
        assert isinstance(r.json()["detail"], list)


def _retrain(client, run_id: str):
    return client.post(
        "/api/v1/ml/active-learning/retrain",
        headers=auth_headers(),
        json={"run_id": run_id},
    )


class TestActiveLearningRetrainRoute:
    def test_retrain_without_imported_labels_is_a_typed_422(
        self, client, datasets
    ):
        body = _query(client, datasets)
        r = _retrain(client, body["run_id"])
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "has no imported labels yet" in detail
        assert "import labels before retraining" in detail
        record = client.app.state.active_learning_runs.get(body["run_id"])
        assert record.retrained_round == 0
        assert record.retrained_import_count == 0

    def test_retrain_refits_the_stored_loop_after_import(
        self, client, datasets
    ):
        body = _query(client, datasets)
        ids = body["exported_ids"]
        imported = _import_labels(
            client, body["run_id"], [{"id": ids[0], "experimental_label": 2}]
        )
        assert imported.status_code == 200, imported.text
        r = _retrain(client, body["run_id"])
        assert r.status_code == 200, r.text
        answer = r.json()
        assert answer["run_id"] == body["run_id"]
        assert answer["round"] == 1
        assert answer["model_class"] == "RandomForestClassifier"
        assert answer["engine"] == "pharmaml.ml.active_learning"
        assert answer["counts"] == {
            "n_labeled": 25,
            "n_pool": 19,
            "n_exported": 5,
            "n_imported_total": 1,
        }
        record = client.app.state.active_learning_runs.get(body["run_id"])
        assert record.retrained_round == 1
        assert record.retrained_import_count == 1
        # The live loop really retrained: a follow-up query runs in round 1
        # with the imported third class visible to the refit model.
        batch = record.loop.query(n_query=2, strategy="uncertainty")
        assert set(batch["round"]) == {1}
        assert set(batch.columns) >= {"id", "predicted_class", "rationale"}
        assert "2" in set(batch["predicted_class"])

    def test_retrain_with_no_new_labels_since_last_retrain_is_refused(
        self, client, datasets
    ):
        body = _query(client, datasets)
        ids = body["exported_ids"]
        assert _import_labels(
            client, body["run_id"], [{"id": ids[0], "experimental_label": 1}]
        ).status_code == 200
        assert _retrain(client, body["run_id"]).status_code == 200
        again = _retrain(client, body["run_id"])
        assert again.status_code == 422
        detail = again.json()["detail"]
        assert "no new imported labels since the last retrain" in detail
        record = client.app.state.active_learning_runs.get(body["run_id"])
        assert record.retrained_round == 1
        # A new imported label unlocks the next retrain round.
        assert _import_labels(
            client, body["run_id"], [{"id": ids[1], "experimental_label": 0}]
        ).status_code == 200
        second = _retrain(client, body["run_id"])
        assert second.status_code == 200, second.text
        assert second.json()["round"] == 2
        assert second.json()["counts"]["n_labeled"] == 26
        assert second.json()["counts"]["n_pool"] == 18
        assert second.json()["counts"]["n_imported_total"] == 2

    def test_single_class_retrain_refits_cleanly(self, client, datasets):
        body = _query(client, datasets)
        ids = body["exported_ids"]
        assert _import_labels(
            client, body["run_id"], [{"id": ids[0], "experimental_label": 1}]
        ).status_code == 200
        r = _retrain(client, body["run_id"])
        assert r.status_code == 200, r.text
        assert r.json()["round"] == 1

    def test_unknown_run_id_is_404(self, client, datasets):
        r = _retrain(client, "al-does-not-exist")
        assert r.status_code == 404
        assert "Unknown active-learning run_id" in r.json()["detail"]

    def test_missing_run_id_is_a_request_validation_error(
        self, client, datasets
    ):
        r = client.post(
            "/api/v1/ml/active-learning/retrain",
            headers=auth_headers(),
            json={},
        )
        assert r.status_code == 422
        assert isinstance(r.json()["detail"], list)

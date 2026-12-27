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

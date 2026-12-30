"""Session-guarded API coverage for the migrated Best-of-ML capabilities."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "best-of-ml-session-token-0123456789"


@pytest.fixture()
def client(tmp_path):
    app = create_app(token=TEST_TOKEN, data_dir=tmp_path)
    with TestClient(app, base_url="http://127.0.0.1") as test_client:
        yield test_client


def _headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client: TestClient, filename: str, csv_text: str, target: str | None = None) -> dict:
    response = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={"file": (filename, csv_text.encode("utf-8"), "text/csv")},
        data={"mode": "sync", "task": "regression", **({"target": target} if target else {})},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]


def _post(client: TestClient, path: str, payload: dict):
    return client.post(path, headers=_headers(), json=payload)


def test_dp_statistics_requires_public_bounds_and_never_returns_true_statistics(client, tmp_path):
    source = _upload(
        client,
        "assay.csv",
        "compound,solubility\nA,1.1\nB,1.8\nC,2.4\nD,3.2\nE,4.1\nF,5.0\nG,5.8\nH,6.6\n",
        target="solubility",
    )
    no_bounds = _post(
        client,
        "/api/v1/ml/best-of-ml/privacy",
        {"dataset_id": source["dataset_id"], "column": "solubility", "budget_id": "assay-study-01", "epsilon_limit": 2.0, "idempotency_key": "missing-bounds-01"},
    )
    assert no_bounds.status_code == 422

    response = _post(
        client,
        "/api/v1/ml/best-of-ml/privacy",
        {
            "dataset_id": source["dataset_id"],
            "column": "solubility",
            "budget_id": "assay-study-01",
            "epsilon_limit": 2.0,
            "idempotency_key": "release-0001",
            "epsilon": 1.0,
            "lower_bound": 0.0,
            "upper_bound": 10.0,
            "histogram_bins": 4,
            "accountant_epsilon": 4.0,
            "delta": 1e-5,
            "steps": 500,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert "n_values" not in body
    assert len(body["histogram"]) == 4
    assert body["bounds"] == [0.0, 10.0]
    assert body["rdp_plan"]["sigma"] > 0
    assert body["rdp_plan"]["executed"] is False
    assert "true_count" not in body
    assert "true_sum" not in body
    assert "true_mean" not in body
    assert body["privacy_ledger"]["epsilon_spent"] == pytest.approx(1.0)
    assert body["privacy_ledger"]["epsilon_remaining"] == pytest.approx(1.0)
    assert "SQLite ledger persists" in body["privacy_notice"]

    # Same key and same request must replay the stored noise without
    # charging another epsilon or revealing a new independent sample.
    replay = _post(client, "/api/v1/ml/best-of-ml/privacy", {
        "dataset_id": source["dataset_id"], "column": "solubility",
        "budget_id": "assay-study-01", "epsilon_limit": 2.0,
        "idempotency_key": "release-0001", "epsilon": 1.0,
        "lower_bound": 0.0, "upper_bound": 10.0, "histogram_bins": 4,
        "accountant_epsilon": 4.0, "delta": 1e-5, "steps": 500,
    })
    assert replay.status_code == 200, replay.text
    assert replay.json() == body

    exhausted = _post(client, "/api/v1/ml/best-of-ml/privacy", {
        "dataset_id": source["dataset_id"], "column": "solubility",
        "budget_id": "assay-study-01", "epsilon_limit": 2.0,
        "idempotency_key": "release-0002", "epsilon": 1.5,
        "lower_bound": 0.0, "upper_bound": 10.0, "histogram_bins": 4,
        "accountant_epsilon": 4.0, "delta": 1e-5, "steps": 500,
    })
    assert exhausted.status_code == 409
    status = client.get("/api/v1/ml/best-of-ml/privacy/budgets/assay-study-01", headers=_headers())
    assert status.status_code == 200
    assert status.json()["epsilon_spent"] == pytest.approx(1.0)
    assert len(status.json()["releases"]) == 1

    # A fresh app instance over the same data directory must see the
    # already-spent budget; the ledger is not tied to this TestClient.
    with TestClient(create_app(token=TEST_TOKEN, data_dir=tmp_path), base_url="http://127.0.0.1") as restarted:
        after_restart = restarted.get(
            "/api/v1/ml/best-of-ml/privacy/budgets/assay-study-01",
            headers=_headers(),
        )
        assert after_restart.status_code == 200, after_restart.text
        assert after_restart.json()["epsilon_spent"] == pytest.approx(1.0)
        assert len(after_restart.json()["releases"]) == 1



def test_recommender_uses_registered_user_item_rating_data(client):
    rows = ["user,item,rating"]
    values = [
        [5, 4, "", 3, 5, ""],
        [4, 5, 3, "", 4, ""],
        [3, 4, 5, 2, "", ""],
        [5, "", 4, 4, 3, 5],
        ["", 3, 4, 5, 2, 4],
        [4, 5, 3, "", 5, 2],
    ]
    for user_index, user_values in enumerate(values):
        for item_index, value in enumerate(user_values):
            if value != "":
                rows.append(f"u{user_index},i{item_index},{value}")
    # Deliberate duplicate to verify mean aggregation is reported.
    rows.append("u0,i0,3")
    source = _upload(client, "ratings.csv", "\n".join(rows) + "\n", target="rating")

    response = _post(
        client,
        "/api/v1/ml/best-of-ml/recommender",
        {
            "dataset_id": source["dataset_id"],
            "user_column": "user",
            "item_column": "item",
            "rating_column": "rating",
            "method": "item",
            "neighbours": 3,
            "top_n": 3,
            "user_id": "u0",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["source"] == "registered user/item/rating table"
    assert body["matrix_shape"] == [6, 6]
    assert body["duplicate_user_item_rows_averaged"] == 1
    assert body["evaluation"]["n_eval_users"] > 0
    assert body["evaluation"]["verdict"] in {
        "neighbourhood beat the popularity baseline",
        "popularity matched or beat the neighbourhood",
    }
    assert all(item["item_id"] not in {"i0"} for item in body["recommendations"])


def test_ann_search_returns_recall_and_candidate_tradeoff_from_dataset(client):
    rng = np.random.default_rng(42)
    rows = ["f1,f2,f3"]
    matrix = rng.normal(size=(55, 3))
    rows.extend(",".join(f"{value:.8f}" for value in row) for row in matrix)
    source = _upload(client, "vectors.csv", "\n".join(rows) + "\n", target="f1")

    response = _post(
        client,
        "/api/v1/ml/best-of-ml/ann-search",
        {
            "dataset_id": source["dataset_id"],
            "features": ["f1", "f2", "f3"],
            "probes": 2,
            "k": 5,
            "n_queries": 20,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["vectors"] == 55
    assert body["dimensions"] == 3
    assert len(body["reports"]) == 5
    assert [row["n_planes"] for row in body["reports"]] == [2, 4, 6, 8, 10]
    assert all(0 <= row["recall_at_k"] <= 1 for row in body["reports"])
    assert all(0 <= row["candidate_ratio"] <= 1 for row in body["reports"])


def test_adversarial_audit_uses_train_only_fit_and_heldout_test_rows(client):
    rng = np.random.default_rng(12)
    rows = ["x1,x2,class"]
    for index in range(80):
        label = index % 2
        x1 = rng.normal(2.0 if label else -2.0, 0.35)
        x2 = rng.normal(1.0 if label else -1.0, 0.4)
        rows.append(f"{x1:.8f},{x2:.8f},{label}")
    source = _upload(client, "binary.csv", "\n".join(rows) + "\n", target="class")

    response = _post(
        client,
        "/api/v1/ml/best-of-ml/adversarial",
        {
            "dataset_id": source["dataset_id"],
            "features": ["x1", "x2"],
            "target": "class",
            "task": "classification",
            "test_fraction": 0.25,
            "seed": 42,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["train_rows"] + body["audited_test_rows"] <= 80
    assert body["audited_test_rows"] == 20
    assert 0 <= body["audit"]["clean_accuracy"] <= 1
    assert [row["radius"] for row in body["audit"]["radii_results"]] == [
        0.05, 0.1, 0.25, 0.5
    ]
    assert "not a certified" in body["method_note"]


def test_time_series_returns_decomposition_changepoints_windows_and_spectrum(client):
    t = np.arange(96, dtype=float)
    values = 2.0 * np.sin(2.0 * np.pi * t / 12.0) + 0.01 * t
    csv_rows = ["time,response"]
    csv_rows.extend(f"{index},{value:.8f}" for index, value in enumerate(values))
    source = _upload(client, "series.csv", "\n".join(csv_rows) + "\n", target="response")

    response = _post(
        client,
        "/api/v1/ml/best-of-ml/time-series",
        {
            "dataset_id": source["dataset_id"],
            "column": "response",
            "order_by": "time",
            "period": 12,
            "max_lag": 20,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["n_observations"] == 96
    assert len(body["acf"]["values"]) == 21
    assert len(body["pacf"]["values"]) == 21
    assert len(body["window_features"]["rows"]) == 8
    assert body["spectrum"]["peak_period"] == pytest.approx(12, abs=1.5)
    assert body["decomposition"]["seasonal_strength"] >= 0


def test_association_rules_are_mined_from_explicit_transactions(client):
    response = _post(
        client,
        "/api/v1/ml/best-of-ml/association-rules",
        {
            "transactions": [
                ["aspirin", "metformin"],
                ["aspirin", "statin"],
                ["aspirin", "metformin", "statin"],
                ["metformin"],
                ["aspirin", "metformin"],
                ["aspirin", "statin"],
            ],
            "min_support": 0.2,
            "min_confidence": 0.2,
            "max_length": 3,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["n_transactions"] == 6
    assert body["n_items"] == 3
    assert body["n_frequent_itemsets"] >= 3
    assert body["n_rules"] > 0
    assert body["rules"][0]["lift"] >= 0
    assert all(0 <= row["support"] <= 1 for row in body["rules"])


def test_best_of_ml_routes_are_session_guarded(client):
    response = client.post(
        "/api/v1/ml/best-of-ml/association-rules",
        json={"transactions": [["a", "b"], ["a"]]},
    )
    assert response.status_code == 401

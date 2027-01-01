"""API-level W-04 pins: no sklearn feature-name warnings on the real routes.

The engine-level pins live in ``tests/test_feature_name_warnings.py``.
These tests call the real FastAPI routes through ``TestClient`` and assert
that no scikit-learn feature-name warning reaches the caller's warning
stream on the three route families that previously emitted W-04:

* ``/api/v1/applicability-domain/analyze`` and ``/leverage-williams``;
* ``/api/v1/model-evaluation/conformal-regression`` and
  ``/conformal-classification`` (split and label-conditional);
* ``/api/v1/semi-supervised/train`` followed by ``/api/v1/ml/predict``.
"""

from __future__ import annotations

import warnings

import numpy as np
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"
FEATURE_NAME_MARKER = "feature names"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _feature_name_warnings(
    caught: list[warnings.WarningMessage],
) -> list[str]:
    return [
        str(item.message)
        for item in caught
        if FEATURE_NAME_MARKER in str(item.message)
    ]


def _post_with_warning_capture(
    client: TestClient, path: str, payload: dict
):
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        response = client.post(path, headers=auth_headers(), json=payload)
    return response, _feature_name_warnings(caught)


def _regression_csv_bytes(rows: int = 48) -> bytes:
    rng = np.random.default_rng(0)
    lines = ["x1,x2,y"]
    for _ in range(rows):
        a = round(float(rng.normal()), 4)
        b = round(float(rng.normal()), 4)
        y = round(2.0 * a - b + 0.1 * float(rng.normal()), 4)
        lines.append(f"{a},{b},{y}")
    return ("\n".join(lines) + "\n").encode()


def _classification_csv_bytes(rows: int = 60) -> bytes:
    rng = np.random.default_rng(1)
    lines = ["x1,x2,label"]
    for _ in range(rows):
        a = round(float(rng.normal()), 4)
        b = round(float(rng.normal()), 4)
        label = int(a + b > 0.25)
        lines.append(f"{a},{b},{label}")
    return ("\n".join(lines) + "\n").encode()


def _semi_csv_bytes(rows: int = 24) -> bytes:
    lines = ["x1,x2,y"]
    for i in range(rows):
        lines.append(
            f"{round(0.1 * i + 0.5, 3)},{(i * 7) % 5 * 0.25},{i % 2}"
        )
    return ("\n".join(lines) + "\n").encode()


def _rows(data: bytes) -> list[list[float]]:
    lines = data.decode().strip().splitlines()[1:]
    return [[float(v) for v in line.split(",")] for line in lines]


def _upload(
    client: TestClient, data: bytes, *, target: str, name: str = "toy.csv"
) -> dict:
    response = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, data, "text/csv")},
        data={"target": target, "mode": "sync"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]


def _train(
    client: TestClient, dataset_id: str, *, task: str
) -> dict:
    response = client.post(
        "/api/v1/ml/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset_id,
            "model": "random_forest",
            "task": task,
            "tune": False,
            "n_jobs": -1,
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["model"]


@pytest.fixture()
def regression_model(client: TestClient) -> dict:
    dataset = _upload(
        client, _regression_csv_bytes(), target="y", name="regression.csv"
    )
    return _train(
        client, dataset["dataset_id"], task="regression"
    )


@pytest.fixture()
def classification_model(client: TestClient) -> dict:
    dataset = _upload(
        client, _classification_csv_bytes(), target="label",
        name="classification.csv",
    )
    return _train(
        client, dataset["dataset_id"], task="classification"
    )


def test_applicability_analyze_route_has_no_feature_name_warnings(
    client: TestClient, regression_model: dict
) -> None:
    response, leaked = _post_with_warning_capture(
        client,
        "/api/v1/applicability-domain/analyze",
        {
            "model_id": regression_model["model_id"],
            "x_test": [[0.5, -0.25], [0.1, 0.4]],
            "k": 3,
            "n_models": 2,
            "uncertainty": True,
            "random_state": 0,
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    assert leaked == [], f"feature-name warning leaked: {leaked}"
    analysis = response.json()["analysis"]
    assert len(analysis["frame"]) == 2
    assert "knn_distance" in analysis["frame"][0]


def test_applicability_williams_route_has_no_feature_name_warnings(
    client: TestClient, regression_model: dict
) -> None:
    response, leaked = _post_with_warning_capture(
        client,
        "/api/v1/applicability-domain/leverage-williams",
        {
            "model_id": regression_model["model_id"],
            "x_test": [[0.5, -0.25], [0.1, 0.4]],
            "residual_limit": 3.0,
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    assert leaked == [], f"feature-name warning leaked: {leaked}"
    test_frame = response.json()["analysis"]["test_frame"]
    assert len(test_frame) == 2


def test_conformal_regression_route_has_no_feature_name_warnings(
    client: TestClient, regression_model: dict
) -> None:
    rows = _rows(_regression_csv_bytes())
    response, leaked = _post_with_warning_capture(
        client,
        "/api/v1/model-evaluation/conformal-regression",
        {
            "model_id": regression_model["model_id"],
            "x_cal": [row[:2] for row in rows[:24]],
            "y_cal": [row[2] for row in rows[:24]],
            "x_test": [row[:2] for row in rows[24:28]],
            "y_test": [row[2] for row in rows[24:28]],
            "alpha": 0.2,
        },
    )
    assert response.status_code == 200, response.text
    assert leaked == [], f"feature-name warning leaked: {leaked}"
    assert len(response.json()["intervals"]) == 4


def test_conformal_classification_split_route_has_no_feature_name_warnings(
    client: TestClient, classification_model: dict
) -> None:
    rows = _rows(_classification_csv_bytes())
    response, leaked = _post_with_warning_capture(
        client,
        "/api/v1/model-evaluation/conformal-classification",
        {
            "model_id": classification_model["model_id"],
            "x_cal": [row[:2] for row in rows[:30]],
            "y_cal": [int(row[2]) for row in rows[:30]],
            "x_test": [row[:2] for row in rows[30:35]],
            "y_test": [int(row[2]) for row in rows[30:35]],
            "alpha": 0.2,
            "conditional": "split",
        },
    )
    assert response.status_code == 200, response.text
    assert leaked == [], f"feature-name warning leaked: {leaked}"
    payload = response.json()
    assert payload["conditional"] == "split"
    assert len(payload["sets"]) == 5


def test_conformal_classification_label_route_has_no_feature_name_warnings(
    client: TestClient, classification_model: dict
) -> None:
    rows = _rows(_classification_csv_bytes())
    response, leaked = _post_with_warning_capture(
        client,
        "/api/v1/model-evaluation/conformal-classification",
        {
            "model_id": classification_model["model_id"],
            "x_cal": [row[:2] for row in rows[:30]],
            "y_cal": [int(row[2]) for row in rows[:30]],
            "alpha": 0.2,
            "conditional": "label",
        },
    )
    assert response.status_code == 200, response.text
    assert leaked == [], f"feature-name warning leaked: {leaked}"
    payload = response.json()
    assert payload["conditional"] == "label"
    assert payload["n_calibration"] == 30


@pytest.mark.parametrize("method", ["self_training", "label_propagation"])
def test_semi_supervised_train_and_predict_routes_have_no_feature_name_warnings(
    client: TestClient, method: str
) -> None:
    dataset = _upload(client, _semi_csv_bytes(), target="y")
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        train = client.post(
            "/api/v1/semi-supervised/train",
            headers=auth_headers(),
            json={
                "dataset_id": dataset["dataset_id"],
                "method": method,
                "mask_fraction": 0.5,
                "random_state": 7,
                "mode": "sync",
            },
        )
        assert train.status_code == 200, train.text
        semi = train.json()["semi_supervised"]
        assert semi["model_id"]
        predict = client.post(
            "/api/v1/ml/predict",
            headers=auth_headers(),
            json={
                "model_id": semi["model_id"],
                "rows": [
                    {"x1": 1.0, "x2": 0.5},
                    {"x1": 3.0, "x2": 1.0},
                ],
            },
        )
        assert predict.status_code == 200, predict.text
        assert len(predict.json()["predictions"]) == 2
    leaked = _feature_name_warnings(caught)
    assert leaked == [], f"feature-name warning leaked: {leaked}"

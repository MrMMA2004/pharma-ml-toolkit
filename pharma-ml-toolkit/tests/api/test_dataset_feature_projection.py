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


def upload_source(client: TestClient) -> tuple[str, dict]:
    rows = ["x1,x2,x3,y"]
    for index in range(24):
        rows.append(f"{index},{index * 2},{index % 3},{index % 2}")
    response = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("source.csv", io.BytesIO(("\n".join(rows) + "\n").encode()), "text/csv")},
        data={"target": "y", "task": "classification", "mode": "sync"},
    )
    assert response.status_code == 200, response.text
    view = response.json()["dataset"]
    return view["dataset_id"], view


class TestDatasetFeatureProjection:
    def test_apply_selected_features_registers_immutable_ordered_dataset(self, client: TestClient):
        source_id, source = upload_source(client)
        response = client.post(
            f"/api/v1/datasets/{source_id}/select-features",
            headers=auth_headers(),
            json={
                "selected_columns": ["x2", "x1"],
                "source_sha256": source["sha256"],
                "method": "f_classif",
                "k": 2,
                "cv": 3,
                "random_state": 42,
            },
        )
        assert response.status_code == 200, response.text
        body = response.json()
        derived = body["dataset"]
        assert derived["dataset_id"] != source_id
        assert derived["columns"] == ["x2", "x1", "y"]
        assert derived["feature_names"] == ["x2", "x1"]
        assert derived["target"] == "y"
        assert derived["task"] == "classification"
        assert derived["shape"][0] == source["shape"][0] == 24
        assert derived["sha256"]
        assert body["provenance"]["source_dataset_id"] == source_id
        assert body["provenance"]["source_dataset_sha256"] == source["sha256"]
        assert body["provenance"]["row_order_preserved"] is True
        assert body["provenance"]["target_preserved"] is True
        assert body["provenance"]["missing_values_preserved"] is True

        source_after = client.get(
            f"/api/v1/datasets/{source_id}", headers=auth_headers()
        ).json()
        assert source_after["sha256"] == source["sha256"]
        assert source_after["columns"] == ["x1", "x2", "x3", "y"]
        source_preview = client.get(
            f"/api/v1/datasets/{source_id}/preview?limit=24",
            headers=auth_headers(),
        ).json()
        derived_preview = client.get(
            f"/api/v1/datasets/{derived['dataset_id']}/preview?limit=24",
            headers=auth_headers(),
        ).json()
        assert derived_preview["columns"] == ["x2", "x1", "y"]
        assert derived_preview["rows"] == [
            [row[1], row[0], row[3]] for row in source_preview["rows"]
        ]
        assert body["provenance"]["projected_values_sha256"]

    def test_preserves_missing_feature_cells_and_original_target(self, client: TestClient):
        rows = ["x1,x2,y", "1,,0", "2,4,1", "3,6,0"]
        response = client.post(
            "/api/v1/datasets",
            headers=auth_headers(),
            files={"file": ("missing.csv", io.BytesIO(("\n".join(rows) + "\n").encode()), "text/csv")},
            data={"target": "y", "task": "classification", "mode": "sync"},
        )
        assert response.status_code == 200, response.text
        source = response.json()["dataset"]
        projected = client.post(
            f"/api/v1/datasets/{source['dataset_id']}/select-features",
            headers=auth_headers(),
            json={
                "selected_columns": ["x2", "x1"],
                "source_sha256": source["sha256"],
                "method": "variance",
                "k": 2,
                "cv": None,
            },
        )
        assert projected.status_code == 200, projected.text
        derived = projected.json()["dataset"]
        preview = client.get(
            f"/api/v1/datasets/{derived['dataset_id']}/preview?limit=10",
            headers=auth_headers(),
        )
        assert preview.status_code == 200
        assert preview.json()["rows"] == [
            [None, 1, 0],
            [4, 2, 1],
            [6, 3, 0],
        ]
        assert projected.json()["provenance"]["missing_values_preserved"] is True

    def test_rejects_stale_source_hash_without_registering(self, client: TestClient):
        source_id, _ = upload_source(client)
        before = len(client.get("/api/v1/datasets", headers=auth_headers()).json()["datasets"])
        response = client.post(
            f"/api/v1/datasets/{source_id}/select-features",
            headers=auth_headers(),
            json={
                "selected_columns": ["x1"],
                "source_sha256": "0" * 64,
                "method": "variance",
                "k": 1,
                "cv": None,
            },
        )
        assert response.status_code == 409
        after = len(client.get("/api/v1/datasets", headers=auth_headers()).json()["datasets"])
        assert after == before

    @pytest.mark.parametrize(
        "payload,detail",
        [
            (
                {"selected_columns": ["y"], "method": "variance", "k": 1, "cv": None},
                "target column",
            ),
            (
                {"selected_columns": ["not-a-feature"], "method": "variance", "k": 1, "cv": None},
                "Unknown or non-feature",
            ),
            (
                {"selected_columns": ["x1", "x1"], "method": "variance", "k": 2, "cv": None},
                "duplicate",
            ),
            (
                {"selected_columns": ["x1", "x2"], "method": "variance", "k": 2, "cv": 3},
                "must not claim CV",
            ),
            (
                {"selected_columns": ["x1"], "method": "f_classif", "k": 1, "cv": None},
                "requires the CV fold count",
            ),
        ],
    )
    def test_rejects_invalid_projection_contract(self, client: TestClient, payload, detail):
        source_id, source = upload_source(client)
        request = {
            **payload,
            "source_sha256": source["sha256"],
        }
        response = client.post(
            f"/api/v1/datasets/{source_id}/select-features",
            headers=auth_headers(),
            json=request,
        )
        assert response.status_code == 422
        assert detail.lower() in str(response.json()["detail"]).lower()

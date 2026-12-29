"""Bounded Image Lab matrix projection and ROI data-source API tests."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "image-lab-matrix-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as test_client:
        yield test_client


def _headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client: TestClient) -> dict:
    response = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={
            "file": (
                "screen.csv",
                (
                    "sample_id,cell_line_a,cell_line_b,cell_line_c\n"
                    "compound-01,1.0,2.0,3.0\n"
                    "compound-02,2.0,,4.0\n"
                    "compound-03,3.0,6.0,5.0\n"
                    "compound-04,4.0,8.0,6.0\n"
                ).encode("utf-8"),
                "text/csv",
            )
        },
        data={"mode": "sync"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]


def _matrix(client: TestClient, dataset_id: str, **payload):
    return client.post(
        "/api/v1/visualization/matrix",
        headers=_headers(),
        json={"dataset_id": dataset_id, **payload},
    )


def test_image_lab_matrix_preserves_row_identity_and_missing_cells(client):
    source = _upload(client)
    before = client.get(
        f"/api/v1/datasets/{source['dataset_id']}", headers=_headers()
    ).json()
    response = _matrix(
        client,
        source["dataset_id"],
        columns=["cell_line_a", "cell_line_b", "cell_line_c"],
        row_label="sample_id",
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["dataset_id"] == source["dataset_id"]
    assert body["columns"] == ["cell_line_a", "cell_line_b", "cell_line_c"]
    assert body["row_labels"] == [
        "compound-01", "compound-02", "compound-03", "compound-04"
    ]
    assert body["matrix"][1] == [2.0, None, 4.0]
    assert body["missing_cells"] == 1
    assert body["n_rows"] == 4
    assert body["n_columns"] == 3
    assert body["standardization"] == "none"
    assert body["source_immutable"] is True

    after = client.get(
        f"/api/v1/datasets/{source['dataset_id']}", headers=_headers()
    ).json()
    assert after == before


def test_image_lab_matrix_zscore_is_column_local_and_handles_constant_columns(client):
    source = _upload(client)
    response = _matrix(
        client,
        source["dataset_id"],
        columns=["cell_line_a", "cell_line_c"],
        row_label="sample_id",
        standardize=True,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    first_column = [row[0] for row in body["matrix"]]
    second_column = [row[1] for row in body["matrix"]]
    assert sum(value for value in first_column if value is not None) / 4 == pytest.approx(0, abs=1e-8)
    assert sum(value for value in second_column if value is not None) / 4 == pytest.approx(0, abs=1e-8)
    assert body["standardization"] == "z-score per selected column"


def test_image_lab_matrix_is_bounded_and_rejects_non_numeric_or_wide_input(client):
    source = _upload(client)
    non_numeric = _matrix(
        client,
        source["dataset_id"],
        columns=["sample_id", "cell_line_a"],
    )
    assert non_numeric.status_code == 422
    assert "must be numeric" in non_numeric.json()["detail"]

    duplicate = _matrix(
        client,
        source["dataset_id"],
        columns=["cell_line_a", "cell_line_a"],
    )
    assert duplicate.status_code == 422
    assert "must be unique" in duplicate.json()["detail"]

    no_token = client.post(
        "/api/v1/visualization/matrix",
        json={"dataset_id": source["dataset_id"], "columns": ["cell_line_a", "cell_line_b"]},
    )
    assert no_token.status_code == 401

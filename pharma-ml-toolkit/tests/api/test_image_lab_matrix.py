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
        data={"mode": "sync", "target": "cell_line_a", "task": "regression"},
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


def _assay_csv(well_override: str | None = None, positive_count: int = 3) -> str:
    rows = ["plate,well,cell_line,treatment,concentration,replicate,readout,control"]
    controls = [
        ("A01", "DMSO", 0, "1", 100, "DMSO"),
        ("A02", "DMSO", 0, "2", 110, "DMSO"),
        ("A03", "DMSO", 0, "3", 90, "DMSO"),
    ]
    positives = [
        ("A04", "Staurosporine", 0, "1", 10, "Staurosporine"),
        ("A05", "Staurosporine", 0, "2", 20, "Staurosporine"),
        ("A06", "Staurosporine", 0, "3", 0, "Staurosporine"),
    ][:positive_count]
    samples = [
        ("A07", "Drug-X", 0.1, "1", 50, "compound"),
        ("A08", "Drug-X", 1.0, "2", 25, "compound"),
        ("A09", "Drug-X", 10.0, "3", 5, "compound"),
    ]
    for well, treatment, concentration, replicate, readout, control in controls + positives + samples:
        if well_override is not None and well == "A07":
            well = well_override
        rows.append(f"P01,{well},HCT116,{treatment},{concentration},{replicate},{readout},{control}")
    return "\n".join(rows) + "\n"


def _upload_assay(client: TestClient, csv_text: str) -> dict:
    response = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={"file": ("plate-assay.csv", csv_text.encode("utf-8"), "text/csv")},
        data={"mode": "sync", "target": "readout", "task": "regression"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]


def _normalize_assay(client: TestClient, dataset_id: str, **payload):
    return client.post(
        "/api/v1/visualization/image-lab/normalize",
        headers=_headers(),
        json={
            "dataset_id": dataset_id,
            "plate_id_column": "plate",
            "well_column": "well",
            "cell_line_column": "cell_line",
            "treatment_column": "treatment",
            "concentration_column": "concentration",
            "replicate_column": "replicate",
            "readout_column": "readout",
            "control_type_column": "control",
            "plate_format": "96",
            "normalization_method": "percent_of_vehicle",
            "positive_control_direction": "lower",
            "sample_label": "compound",
            "vehicle_label": "DMSO",
            "positive_label": "Staurosporine",
            "readout_unit": "% viability",
            "concentration_unit": "uM",
            **payload,
        },
    )


def test_image_lab_plate_assay_normalizes_per_plate_and_cell_line_with_explicit_controls(client):
    source = _upload_assay(client, _assay_csv())
    response = _normalize_assay(client, source["dataset_id"])
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["plate_format"] == "96"
    assert body["normalization_method"] == "percent_of_vehicle"
    assert body["grouping"] == ["plate_id", "cell_line"]
    assert body["n_wells"] == 9 and body["n_samples"] == 3
    samples = [row for row in body["wells"] if row["control_role"] == "sample"]
    assert [row["normalized_readout"] for row in samples] == pytest.approx([50.0, 25.0, 5.0])
    assert body["qc"][0]["vehicle_n"] == 3
    assert body["qc"][0]["positive_n"] == 3
    assert body["qc"][0]["positive_control_direction_pass"] is True
    assert body["source_immutable"] is True
    assert "B-score" in body["limitations"][2]


def test_image_lab_plate_assay_rejects_invalid_wells_and_under_replicated_controls(client):
    invalid_well = _upload_assay(client, _assay_csv(well_override="A13"))
    response = _normalize_assay(client, invalid_well["dataset_id"])
    assert response.status_code == 422
    assert "outside a 96-well plate layout" in response.json()["detail"]

    under_replicated = _upload_assay(client, _assay_csv(positive_count=2))
    response = _normalize_assay(client, under_replicated["dataset_id"])
    assert response.status_code == 422
    assert "at least three vehicle and three positive controls" in response.json()["detail"]


def test_image_lab_plate_assay_requires_explicit_distinct_control_mapping(client):
    source = _upload_assay(client, _assay_csv())
    response = _normalize_assay(
        client, source["dataset_id"], positive_label="DMSO"
    )
    assert response.status_code == 422
    assert "distinct" in response.json()["detail"]

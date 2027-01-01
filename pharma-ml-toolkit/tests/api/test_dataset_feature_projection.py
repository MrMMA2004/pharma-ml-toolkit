from __future__ import annotations

import io

import pandas as pd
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
    # r785 truing: x1/x2 carry the class signal (the fold-isolated
    # f_classif intersection must honestly reach k=2) while x3 stays
    # noise -- the earlier index-proportional columns tied and folded
    # to a 1-column intersection against the engine's own contract.
    rows = ["x1,x2,x3,y"]
    for index in range(24):
        rows.append(
            f"{(index % 2) * 4 + (index % 3)},{(index % 2) * 3 + (index % 5)},"
            f"{(index * 7) % 5},{index % 2}"
        )
    response = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("source.csv", io.BytesIO(("\n".join(rows) + "\n").encode()), "text/csv")},
        data={"target": "y", "task": "classification", "mode": "sync"},
    )
    assert response.status_code == 200, response.text
    view = response.json()["dataset"]
    return view["dataset_id"], view


def _selection_report(
    client: TestClient,
    dataset_id: str,
    *,
    method: str,
    k: int,
    cv: int | None,
    random_state: int | None = 42,
) -> dict:
    response = client.post(
        "/api/v1/ml/feature-selection",
        headers=auth_headers(),
        json={
            "dataset_id": dataset_id,
            "k": k,
            "method": method,
            "cv": cv,
            "random_state": random_state,
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["report"]


class TestDatasetFeatureProjection:
    def test_apply_selected_features_registers_immutable_ordered_dataset(self, client: TestClient):
        source_id, source = upload_source(client)
        report = _selection_report(
            client, source_id, method="f_classif", k=2, cv=3, random_state=42
        )
        selected_columns = list(reversed(report["selected_columns"]))
        assert len(selected_columns) == 2
        response = client.post(
            f"/api/v1/datasets/{source_id}/select-features",
            headers=auth_headers(),
            json={
                "selected_columns": selected_columns,
                "source_sha256": source["sha256"],
                "method": "f_classif",
                "k": 2,
                "cv": 3,
                "random_state": 42,
                "selection_report": report,
            },
        )
        assert response.status_code == 200, response.text
        body = response.json()
        derived = body["dataset"]
        assert derived["dataset_id"] != source_id
        assert derived["columns"] == [*selected_columns, "y"]
        assert derived["feature_names"] == selected_columns
        assert derived["target"] == "y"
        assert derived["task"] == "classification"
        assert derived["shape"][0] == source["shape"][0] == 24
        assert derived["sha256"]
        assert body["provenance"]["source_dataset_id"] == source_id
        assert body["provenance"]["source_dataset_sha256"] == source["sha256"]
        assert body["provenance"]["row_order_preserved"] is True
        assert body["provenance"]["target_preserved"] is True
        assert body["provenance"]["missing_values_preserved"] is True
        assert body["provenance"]["selection_report"] == report
        assert body["provenance"]["selection_report_sha256"]
        assert body["provenance"]["selection_split_fingerprint"] == report["split_fingerprint"]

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

    def test_preserves_non_default_source_row_identifiers_and_hashes_derived_bytes(self, client: TestClient):
        source_id, source = upload_source(client)
        source_record = client.app.state.dataset_store.get(source_id)
        assert source_record is not None
        source_index = pd.Index(
            [f"compound-{row * 7 + 11}" for row in range(len(source_record.frame))],
            name="source_row_id",
        )
        source_record.frame.index = source_index.copy()
        source_record.X.index = source_index.copy()
        source_record.y.index = source_index.copy()

        report = _selection_report(
            client, source_id, method="variance", k=2, cv=None
        )
        response = client.post(
            f"/api/v1/datasets/{source_id}/select-features",
            headers=auth_headers(),
            json={
                "selected_columns": report["selected_columns"],
                "source_sha256": source["sha256"],
                "method": "variance",
                "k": 2,
                "cv": None,
                "random_state": 42,
                "selection_report": report,
            },
        )
        assert response.status_code == 200, response.text
        body = response.json()
        derived_id = body["dataset"]["dataset_id"]
        derived_record = client.app.state.dataset_store.get(derived_id)
        assert derived_record is not None
        assert derived_record.frame.index.equals(source_index)
        assert derived_record.X.index.equals(source_index)
        assert derived_record.y.index.equals(source_index)
        assert body["provenance"]["source_row_index_name"] == "source_row_id"
        assert body["provenance"]["source_row_index_dtype"] == str(source_index.dtype)
        assert body["provenance"]["derived_dataset_sha256"] == derived_record.sha256
        assert body["provenance"]["row_order_preserved"] is True

    def test_preserves_source_identifier_and_smiles_columns_as_metadata(self, client: TestClient):
        rows = ["compound_id,smiles,x1,x2,x3,y"]
        for index in range(24):
            rows.append(
                f"cmp-{index},{'C' * (index + 1)},{index},{index * 2},{index % 3},{index % 2}"
            )
        response = client.post(
            "/api/v1/datasets",
            headers=auth_headers(),
            files={
                "file": (
                    "metadata-source.csv",
                    io.BytesIO(("\n".join(rows) + "\n").encode()),
                    "text/csv",
                )
            },
            data={"target": "y", "task": "classification", "mode": "sync"},
        )
        assert response.status_code == 200, response.text
        source = response.json()["dataset"]
        source_id = source["dataset_id"]
        report = _selection_report(
            client, source_id, method="variance", k=2, cv=None
        )

        projected = client.post(
            f"/api/v1/datasets/{source_id}/select-features",
            headers=auth_headers(),
            json={
                "selected_columns": report["selected_columns"],
                "source_sha256": source["sha256"],
                "method": "variance",
                "k": 2,
                "cv": None,
                "random_state": 42,
                "selection_report": report,
            },
        )
        assert projected.status_code == 200, projected.text

        derived_id = projected.json()["dataset"]["dataset_id"]
        derived = client.app.state.dataset_store.get(derived_id)
        original = client.app.state.dataset_store.get(source_id)
        assert derived is not None and original is not None
        assert derived.frame["compound_id"].tolist() == [
            f"cmp-{index}" for index in range(24)
        ]
        assert derived.frame["smiles"].tolist() == [
            "C" * (index + 1) for index in range(24)
        ]
        assert list(derived.X.columns) == report["selected_columns"]
        assert derived.dropped_columns == ["compound_id", "smiles"]
        assert list(original.frame.columns) == [
            "compound_id", "smiles", "x1", "x2", "x3", "y"
        ]

    def test_rejects_tampered_selection_report_without_registering_projection(self, client: TestClient):
        source_id, source = upload_source(client)
        report = _selection_report(
            client, source_id, method="f_classif", k=2, cv=3, random_state=42
        )
        # Keep the stable feature set intact, but forge a fold training score.
        report["per_fold"][0]["scores"]["x1"] += 123.0
        before = len(
            client.get("/api/v1/datasets", headers=auth_headers()).json()["datasets"]
        )
        response = client.post(
            f"/api/v1/datasets/{source_id}/select-features",
            headers=auth_headers(),
            json={
                "selected_columns": report["selected_columns"],
                "source_sha256": source["sha256"],
                "method": "f_classif",
                "k": 2,
                "cv": 3,
                "random_state": 42,
                "selection_report": report,
            },
        )
        assert response.status_code == 409
        assert "does not match a fresh calculation" in response.json()["detail"]
        after = len(
            client.get("/api/v1/datasets", headers=auth_headers()).json()["datasets"]
        )
        assert after == before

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
        report = _selection_report(
            client, source["dataset_id"], method="variance", k=2, cv=None
        )
        projected = client.post(
            f"/api/v1/datasets/{source['dataset_id']}/select-features",
            headers=auth_headers(),
            json={
                "selected_columns": ["x2", "x1"],
                "source_sha256": source["sha256"],
                "method": "variance",
                "k": 2,
                "cv": None,
                "random_state": 42,
                "selection_report": report,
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
        source_id, source = upload_source(client)
        report = _selection_report(
            client, source_id, method="variance", k=1, cv=None
        )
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
                "random_state": 42,
                "selection_report": report,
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
        method = payload["method"]
        report = _selection_report(
            client,
            source_id,
            method=method,
            k=2 if method == "variance" else 1,
            cv=3 if method == "f_classif" else None,
        )
        request = {
            **payload,
            "source_sha256": source["sha256"],
            "selection_report": report,
        }
        response = client.post(
            f"/api/v1/datasets/{source_id}/select-features",
            headers=auth_headers(),
            json=request,
        )
        assert response.status_code == 422
        assert detail.lower() in str(response.json()["detail"]).lower()

"""API integration tests for the registered-dataset Table Tools lane."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "table-tools-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as test_client:
        yield test_client


def _headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client: TestClient, filename: str, csv_text: str, target: str) -> dict:
    response = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={"file": (filename, csv_text.encode("utf-8"), "text/csv")},
        data={"mode": "sync", "target": target, "task": "regression"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]


def _reshape(client: TestClient, dataset_id: str, **payload):
    return client.post(
        f"/api/v1/datasets/{dataset_id}/reshape",
        headers=_headers(),
        json=payload,
    )


SOURCE_CSV = (
    "SMILES,pIC50,batch,name\n"
    "CCO,6.1,b1,  Aspirin  \n"
    "CC,5.2,b1,Ibuprofen\n"
    "CCC,7.3,b2,Warfarin\n"
    "C,4.4,b2,  Caffeine \n"
)


def test_filter_preview_is_read_only_and_returns_bounded_table(client):
    source = _upload(client, "potency.csv", SOURCE_CSV, "pIC50")

    before = client.get(
        f"/api/v1/datasets/{source['dataset_id']}", headers=_headers()
    ).json()
    response = _reshape(
        client,
        source["dataset_id"],
        operation="filter",
        expression="pIC50 > 5.0",
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["mode"] == "preview"
    assert body["shape"] == [3, 4]
    assert body["preview"]["columns"] == ["SMILES", "pIC50", "batch", "name"]
    assert body["preview"]["returned"] == 3
    assert "kept 3 of 4 rows" in body["report"]["summary"]
    assert body["suggested_target"] == "pIC50"

    after = client.get(
        f"/api/v1/datasets/{source['dataset_id']}", headers=_headers()
    ).json()
    assert after == before, "preview must never mutate the source dataset"


def test_register_creates_derived_dataset_and_keeps_source_unchanged(client):
    source = _upload(client, "potency.csv", SOURCE_CSV, "pIC50")
    before = client.get(
        f"/api/v1/datasets/{source['dataset_id']}", headers=_headers()
    ).json()

    response = _reshape(
        client,
        source["dataset_id"],
        operation="filter",
        action="register",
        expression="pIC50 > 5.0",
        target="pIC50",
    )
    assert response.status_code == 200, response.text
    body = response.json()
    derived = body["dataset"]
    assert body["mode"] == "registered"
    assert body["source_dataset_id"] == source["dataset_id"]
    assert derived["dataset_id"] != source["dataset_id"]
    assert derived["target"] == "pIC50"
    assert derived["task"] == "regression"
    assert derived["shape"] == [3, 4]
    assert derived["derived"]["kind"] == "table-reshape"
    assert derived["derived"]["operation"] == "filter"
    assert derived["derived"]["source_dataset_id"] == source["dataset_id"]

    after = client.get(
        f"/api/v1/datasets/{source['dataset_id']}", headers=_headers()
    ).json()
    assert after == before, "registering a result must not alter the source"


def test_target_is_required_for_explicit_registration(client):
    source = _upload(client, "potency.csv", SOURCE_CSV, "pIC50")
    response = _reshape(
        client,
        source["dataset_id"],
        operation="filter",
        action="register",
        expression="pIC50 > 5.0",
    )
    assert response.status_code == 422
    assert "Choose a target column" in response.json()["detail"]


def test_registration_refuses_a_target_with_missing_values(client):
    csv_text = (
        "compound,pIC50,assay\n"
        "A,6.1,active\n"
        "B,5.2,\n"
        "C,7.3,inactive\n"
    )
    source = _upload(client, "labels.csv", csv_text, "pIC50")
    response = _reshape(
        client,
        source["dataset_id"],
        operation="clean_strings",
        action="register",
        column="assay",
        target="assay",
    )
    assert response.status_code == 422
    assert "missing value" in response.json()["detail"]


def test_merge_preview_uses_a_second_registered_dataset(client):
    left = _upload(
        client,
        "left.csv",
        "compound,pIC50\nA,6.1\nB,5.2\nC,7.3\n",
        "pIC50",
    )
    right = _upload(
        client,
        "right.csv",
        "compound,solubility\nA,1.1\nC,2.4\nD,3.8\n",
        "solubility",
    )
    response = _reshape(
        client,
        left["dataset_id"],
        operation="merge",
        second_dataset_id=right["dataset_id"],
        on="compound",
        how="left",
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["shape"] == [3, 3]
    assert body["preview"]["columns"] == ["compound", "pIC50", "solubility"]
    assert body["second_dataset_id"] == right["dataset_id"]


def test_side_by_side_combine_preserves_disambiguated_column_names(client):
    left = _upload(
        client,
        "left.csv",
        "SMILES,pIC50,batch\nCCO,6.1,b1\nCC,5.2,b1\nCCC,7.3,b2\nC,4.4,b2\n",
        "pIC50",
    )
    right = _upload(
        client,
        "right.csv",
        "SMILES,solubility\nCCO,1.1\nCC,2.2\nCCC,3.3\nC,4.4\n",
        "solubility",
    )

    preview = _reshape(
        client,
        left["dataset_id"],
        operation="combine",
        second_dataset_id=right["dataset_id"],
        axis=1,
    )
    assert preview.status_code == 200, preview.text
    columns = preview.json()["preview"]["columns"]
    assert "left::SMILES" in columns
    assert "right::SMILES" in columns
    assert "pIC50" in columns
    assert "solubility" in columns

    registered = _reshape(
        client,
        left["dataset_id"],
        operation="combine",
        action="register",
        second_dataset_id=right["dataset_id"],
        axis=1,
        target="pIC50",
    )
    assert registered.status_code == 200, registered.text
    derived = registered.json()["dataset"]
    assert len(columns) == 5
    assert "batch" in columns
    # Three columns from the left frame plus two from the right frame;
    # the duplicate SMILES label is renamed, not duplicated or augmented.
    assert derived["shape"] == [4, 5]
    assert derived["target"] == "pIC50"

def test_merge_preflights_many_to_many_output_before_materializing(client):
    duplicate_rows = 3_200
    left_csv = "compound,pIC50\n" + ("A,6.1\n" * duplicate_rows)
    right_csv = "compound,solubility\n" + ("A,1.1\n" * duplicate_rows)
    left = _upload(client, "left-duplicates.csv", left_csv, "pIC50")
    right = _upload(client, "right-duplicates.csv", right_csv, "solubility")

    response = _reshape(
        client,
        left["dataset_id"],
        operation="merge",
        second_dataset_id=right["dataset_id"],
        on="compound",
        how="left",
    )
    assert response.status_code == 422
    assert "estimated to produce" in response.json()["detail"]
    assert "output budget" in response.json()["detail"]

def test_combine_requires_a_second_registered_dataset(client):
    source = _upload(client, "potency.csv", SOURCE_CSV, "pIC50")
    response = _reshape(
        client,
        source["dataset_id"],
        operation="combine",
    )
    assert response.status_code == 422
    assert "requires a second registered dataset" in response.json()["detail"]


def test_groupby_and_pivot_use_the_validated_engines(client):
    source = _upload(client, "potency.csv", SOURCE_CSV, "pIC50")

    grouped = _reshape(
        client,
        source["dataset_id"],
        operation="groupby",
        by=["batch"],
        aggregations={"pIC50": ["mean", "count"]},
    )
    assert grouped.status_code == 200, grouped.text
    assert grouped.json()["shape"] == [2, 3]

    pivoted = _reshape(
        client,
        source["dataset_id"],
        operation="pivot",
        index=["batch"],
        columns="name",
        values="pIC50",
        aggfunc="mean",
    )
    assert pivoted.status_code == 200, pivoted.text
    assert pivoted.json()["shape"][0] == 2


def test_groupby_numeric_key_does_not_duplicate_a_statistic_column(client):
    source = _upload(
        client,
        "dose-response.csv",
        "dose,pIC50,batch\n1,5.1,b1\n1,6.1,b2\n2,7.2,b1\n",
        "pIC50",
    )
    response = _reshape(
        client,
        source["dataset_id"],
        operation="groupby",
        by=["dose"],
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["shape"] == [2, 6]
    assert body["preview"]["columns"] == [
        "dose",
        "pIC50_mean",
        "pIC50_std",
        "pIC50_min",
        "pIC50_max",
        "pIC50_count",
    ]


def test_invalid_filter_expression_is_refused_by_safe_filter_engine(client):
    source = _upload(client, "potency.csv", SOURCE_CSV, "pIC50")
    response = _reshape(
        client,
        source["dataset_id"],
        operation="filter",
        expression="pIC50 >",
    )
    assert response.status_code == 422
    assert "invalid filter expression" in response.json()["detail"]


def test_unknown_source_and_second_dataset_are_404(client):
    missing_source = _reshape(client, "ds-missing", operation="filter", expression="pIC50 > 1")
    assert missing_source.status_code == 404

    source = _upload(client, "potency.csv", SOURCE_CSV, "pIC50")
    missing_second = _reshape(
        client,
        source["dataset_id"],
        operation="merge",
        second_dataset_id="ds-missing",
        on="SMILES",
    )
    assert missing_second.status_code == 404


def test_table_tools_remain_behind_session_guard(client):
    response = client.post(
        "/api/v1/datasets/ds-any/reshape",
        json={"operation": "filter", "expression": "pIC50 > 1"},
    )
    assert response.status_code == 401

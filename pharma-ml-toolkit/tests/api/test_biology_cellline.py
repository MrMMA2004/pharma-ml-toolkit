"""API tests for real-data cell-line biology in the installable Studio."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "cell-line-biology-session-token-0123456789"
URL = "/api/v1/biology/analyze"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as test_client:
        yield test_client


def _headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client: TestClient, filename: str, csv_text: str, target: str) -> str:
    response = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={"file": (filename, csv_text.encode("utf-8"), "text/csv")},
        data={"mode": "sync", "target": target, "task": "regression"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


SCREEN = (
    "cell_line,compound,tissue,LN_IC50,AUC\n"
    "A,D1,lung,1.0,0.20\n"
    "A,D1,lung,1.2,0.25\n"
    "B,D1,lung,2.0,0.40\n"
    "C,D1,breast,3.0,0.60\n"
    "D,D1,breast,4.0,0.80\n"
    "A,D2,lung,4.0,0.80\n"
    "B,D2,lung,3.0,0.70\n"
    "C,D2,breast,2.0,0.40\n"
    "D,D2,breast,1.0,0.20\n"
)

EXPRESSION = (
    "cell_line,G1,G2,G3\n"
    "A,1,2,10\n"
    "B,2,2,9\n"
    "C,3,2,8\n"
    "D,4,2,7\n"
)


def test_screen_audit_reports_replicates_without_mutating_source(client):
    dataset_id = _upload(client, "screen.csv", SCREEN, "LN_IC50")
    response = client.post(
        URL,
        headers=_headers(),
        json={
            "operation": "screen-audit",
            "screen_dataset_id": dataset_id,
            "metrics": ["LN_IC50", "AUC"],
            "metric": "LN_IC50",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["screen"]["n_cell_lines"] == 4
    assert body["screen"]["n_compounds"] == 2
    assert body["screen"]["metrics"] == ["LN_IC50", "AUC"]
    assert any(row["issue"] == "duplicate pairs" for row in body["audit"]["rows"])
    assert body["replicate_variability"]["total_rows"] == 2
    assert body["compound_summary"]["total_rows"] == 2

    # The source remains registered with its original rows and columns.
    source = client.get(f"/api/v1/datasets/{dataset_id}", headers=_headers()).json()
    assert source["shape"] == [9, 5]


def test_sensitivity_matrix_collapses_replicates_and_labels_direction(client):
    dataset_id = _upload(client, "screen.csv", SCREEN, "LN_IC50")
    response = client.post(
        URL,
        headers=_headers(),
        json={
            "operation": "sensitivity-matrix",
            "screen_dataset_id": dataset_id,
            "metrics": ["LN_IC50"],
            "metric": "LN_IC50",
            "compound": "D1",
            "sensitive_quantile": 0.25,
            "resistant_quantile": 0.75,
            "lower_is_sensitive": True,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["n_cell_lines"] == 4
    assert body["n_compounds"] == 2
    calls = {row["cell_line"]: row["call"] for row in body["sensitivity_calls"]}
    assert calls["A"] == "sensitive"
    assert calls["D"] == "resistant"
    assert "lower values" in body["direction"]


def test_variable_gene_ranking_uses_registered_expression_data(client):
    dataset_id = _upload(client, "expression.csv", EXPRESSION, "G1")
    response = client.post(
        URL,
        headers=_headers(),
        json={
            "operation": "variable-genes",
            "expression_dataset_id": dataset_id,
            "expression_cell_column": "cell_line",
            "top_n": 3,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["n_cell_lines"] == 4
    assert body["n_genes"] == 3
    rows = body["ranked_genes"]["rows"]
    assert rows[0]["gene"] in {"G1", "G3"}
    assert rows[-1]["gene"] == "G2"
    assert rows[-1]["mad"] == 0.0


def test_biomarker_discovery_aligns_real_datasets_and_applies_bh(client):
    screen_id = _upload(client, "screen.csv", SCREEN, "LN_IC50")
    expression_id = _upload(client, "expression.csv", EXPRESSION, "G1")
    response = client.post(
        URL,
        headers=_headers(),
        json={
            "operation": "biomarkers",
            "screen_dataset_id": screen_id,
            "expression_dataset_id": expression_id,
            "cell_column": "cell_line",
            "compound_column": "compound",
            "metrics": ["LN_IC50"],
            "metric": "LN_IC50",
            "compound": "D2",
            "expression_cell_column": "cell_line",
            "method": "spearman",
            "log_transform": False,
            "z_score": False,
            "impute_strategy": "none",
            "top_n": 3,
            "lower_is_sensitive": True,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["n_cell_lines_overlap"] == 4
    assert body["n_genes_tested"] == 3
    top = {row["gene"]: row for row in body["top_biomarkers"]["rows"]}
    assert top["G1"]["rho"] == pytest.approx(-1.0)
    assert top["G1"]["direction"] == "expression high -> more sensitive"
    assert "Benjamini-Hochberg" in body["note"]


def test_cell_line_analysis_requires_session_token(client):
    response = client.post(URL, json={"operation": "screen-audit"})
    assert response.status_code == 401

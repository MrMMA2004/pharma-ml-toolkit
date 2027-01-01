"""The VIZ-3 chem figure family API suite (the roadmap's row 36).

``POST /api/v1/visualization/chem`` over the REAL ``viz/chem_plots.py``
engines: the four kinds each register an artifact through the shared
export stack (the digest contract); the similarity heatmap computes the
Tanimoto matrix server-side through the toolkit's own fingerprints +
:func:`tanimoto_matrix`; a non-SMILES column 422s on the similarity
kind (the roadmap's own acceptance clause); the honest refusals (the
unknown dataset 404, the missing/unknown smiles_column 422s, the
unknown/unique columns 422s, the comparison's missing second dataset
and id column); the catalog's chem-figures family row.
"""

from __future__ import annotations

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

SMILES = [
    "CCO",
    "c1ccccc1",
    "CC(=O)Oc1ccccc1C(=O)O",
    "CCN",
    "CCCC",
    "c1ccncc1",
    "CCC(C)O",
    "c1ccc(cc1)Cl",
]


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client: TestClient, name: str, rows: list[dict]) -> str:
    csv = pd.DataFrame(rows).to_csv(index=False)
    response = client.post(
        "/api/v1/datasets",
        files={"file": (f"{name}.csv", csv.encode(), "text/csv")},
        data={"target": "MW", "task": "regression", "mode": "sync"},
        headers=auth_headers(),
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


@pytest.fixture()
def dataset_id(client):
    rows = [
        {
            "mol_id": f"M{i:03d}",
            "smiles": smiles,
            "MW": 20.0 + i * 7.5,
            "logP": -1.0 + i * 0.6,
        }
        for i, smiles in enumerate(SMILES)
    ]
    return _upload(client, "mols", rows)


class TestDescriptorDistributions:
    def test_renders_and_registers(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "descriptor-distributions",
                "dataset_id": dataset_id,
                "columns": ["MW", "logP"],
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        artifact = body["artifact"]
        assert artifact["filename"] == "chem-descriptor-distributions.png"
        assert artifact["kind"] == "figure"
        assert len(artifact["sha256"]) == 64
        assert body["dataset_id"] == dataset_id
        assert body["kind"] == "descriptor-distributions"

    def test_unknown_column_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "descriptor-distributions",
                "dataset_id": dataset_id,
                "columns": ["MW", "nope"],
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "unknown column(s): nope" in response.json()["detail"]

    def test_duplicate_columns_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "descriptor-distributions",
                "dataset_id": dataset_id,
                "columns": ["MW", "MW"],
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "unique" in response.json()["detail"]


class TestSimilarityHeatmap:
    def test_tanimoto_heatmap_registers(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "similarity-heatmap",
                "dataset_id": dataset_id,
                "smiles_column": "smiles",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["artifact"]["filename"] == "chem-similarity-heatmap.png"
        # the honest meta: every molecule fingerprinted, none dropped
        assert body["n_valid_molecules"] == len(SMILES)
        assert body["molecule_cap"] == 64

    def test_non_smiles_column_422(self, client, dataset_id):
        # the roadmap's own acceptance clause
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "similarity-heatmap",
                "dataset_id": dataset_id,
                "smiles_column": "mol_id",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "no valid SMILES" in response.json()["detail"]

    def test_missing_smiles_column_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={"kind": "similarity-heatmap", "dataset_id": dataset_id},
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "needs smiles_column" in response.json()["detail"]

    def test_unknown_smiles_column_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "similarity-heatmap",
                "dataset_id": dataset_id,
                "smiles_column": "not_there",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "unknown smiles_column" in response.json()["detail"]


class TestTableComparison:
    def test_reconciliation_registers(self, client, dataset_id):
        rows_b = [
            {"mol_id": f"M{i:03d}", "MW": 1.0 + i}
            for i in range(5)
        ] + [{"mol_id": "M900", "MW": 999.0}]
        dataset_b = _upload(client, "mols_b", rows_b)
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "table-comparison",
                "dataset_id": dataset_id,
                "dataset_b_id": dataset_b,
                "id_column": "mol_id",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["artifact"]["filename"] == "chem-table-comparison.png"
        assert body["dataset_a"] == dataset_id
        assert body["dataset_b"] == dataset_b
        assert body["id_column"] == "mol_id"

    def test_missing_second_dataset_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "table-comparison",
                "dataset_id": dataset_id,
                "id_column": "mol_id",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "needs dataset_b_id" in response.json()["detail"]

    def test_missing_id_column_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "table-comparison",
                "dataset_id": dataset_id,
                "dataset_b_id": dataset_id,
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "needs id_column" in response.json()["detail"]

    def test_unknown_id_column_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "table-comparison",
                "dataset_id": dataset_id,
                "dataset_b_id": dataset_id,
                "id_column": "not_there",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "unknown id_column" in response.json()["detail"]


class TestSelfiesRobustness:
    def test_experiment_registers(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "selfies-robustness",
                "dataset_id": dataset_id,
                "smiles_column": "smiles",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["artifact"]["filename"] == "chem-selfies-robustness.png"
        assert body["pool_size"] == len(SMILES)

    def test_missing_smiles_column_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={"kind": "selfies-robustness", "dataset_id": dataset_id},
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "needs smiles_column" in response.json()["detail"]


class TestTheRefusalsAndCatalog:
    def test_unknown_dataset_404(self, client):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "descriptor-distributions",
                "dataset_id": "ds-does-not-exist",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 404
        assert response.json()["detail"] == "Unknown dataset_id."

    def test_svg_artifact(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/chem",
            json={
                "kind": "descriptor-distributions",
                "dataset_id": dataset_id,
                "format": "SVG",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200
        assert response.json()["artifact"]["filename"].endswith(".svg")

    def test_catalog_chem_family_row(self, client):
        response = client.get(
            "/api/v1/visualization/catalog", headers=auth_headers()
        )
        assert response.status_code == 200
        families = {
            family["family"]: family
            for family in response.json()["families"]
        }
        assert "chem-figures" in families
        assert families["chem-figures"]["kinds"] == [
            "descriptor-distributions",
            "similarity-heatmap",
            "table-comparison",
            "selfies-robustness",
        ]
        assert families["chem-figures"]["backend"] == "pharmaml.viz.chem_plots"

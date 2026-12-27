"""part33 Phase 3.1 (VIZ-01) — the six StatPlots kinds from the Imported
dataset path.

The composed lane the part33 register's VIZ-01 row demands: register a
fixture dataset, pull the needed columns through the ALIGNED batch
contract (``POST /api/v1/datasets/{id}/columns/batch``), then drive each
of the six kinds over ``POST /api/v1/visualization/stat`` — box /
histogram / ecdf from one aligned column, regression from one aligned
x/y pair, pairgrid / clustermap from one aligned matrix.  No column is
ever assembled from separately truncated 500-row pulls: one batch pull
per lane, row identity preserved end to end.

The honest clauses pinned here:

* every kind answers 200 with its stats + a registered artifact;
* a truncated pull keeps pairing — both members of an x/y pair truncate
  on the SAME ``row_index`` (4 rows in, 4 paired points out);
* a null row is excluded from EVERY selected column at once (the
  aligned ``null_masks`` drive the row exclusion; 6 rows, 1 masked →
  5 finite pairs) — and the backend remains the authority: the raw
  arrays still carrying the null are refused 422 by the stat route's
  own contract, never silently coerced.
"""

from __future__ import annotations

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


CLEAN_CSV = """MW,logP,TPSA
312.4,2.10,68.1
289.7,1.55,74.9
341.2,3.02,51.3
266.3,0.87,92.6
377.8,2.64,63.0
298.5,1.90,70.2
"""

#: one missing logP cell (row 5) — the null-row exclusion clause rides it.
GAPPED_CSV = """MW,logP,TPSA
312.4,2.10,68.1
289.7,1.55,74.9
341.2,3.02,51.3
266.3,0.87,92.6
377.8,,63.0
298.5,1.90,70.2
"""


def _upload(client, text: str) -> str:
    response = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("props.csv", text.encode("utf-8"), "text/csv")},
        data={"mode": "sync", "target": "TPSA"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


def _batch(client, dataset_id: str, columns, limit: int = 1000) -> dict:
    response = client.post(
        f"/api/v1/datasets/{dataset_id}/columns/batch",
        headers=auth_headers(),
        json={"columns": list(columns), "limit": limit},
    )
    assert response.status_code == 200, response.text
    return response.json()


def _column(client, body: dict, column: str) -> list:
    return body["values"][column]


def _stat(client, payload: dict):
    return client.post(
        "/api/v1/visualization/stat", json=payload, headers=auth_headers()
    )


class TestOneDimensionalKindsFromImportedDataset:
    """box / histogram / ecdf: ONE aligned column pull per request."""

    def test_box_from_aligned_column(self, client):
        ds = _upload(client, CLEAN_CSV)
        body = _batch(client, ds, ["MW"])
        values = _column(client, body, "MW")
        assert len(values) == body["returned"] == 6
        response = _stat(client, {"kind": "box", "values": values, "whis": 1.5})
        assert response.status_code == 200, response.text
        result = response.json()
        assert result["kind"] == "box"
        assert result["n_points"] == 6
        assert result["artifact"]["filename"] == "stat-box.png"

    def test_histogram_from_aligned_column(self, client):
        ds = _upload(client, CLEAN_CSV)
        values = _column(client, _batch(client, ds, ["MW"]), "MW")
        response = _stat(client, {"kind": "histogram", "values": values})
        assert response.status_code == 200, response.text
        assert response.json()["n_points"] == 6

    def test_ecdf_from_aligned_column(self, client):
        ds = _upload(client, CLEAN_CSV)
        values = _column(client, _batch(client, ds, ["logP"]), "logP")
        response = _stat(client, {"kind": "ecdf", "values": values})
        assert response.status_code == 200, response.text
        assert response.json()["n_points"] == 6


class TestRegressionKindFromImportedDataset:
    """regression: ONE aligned x/y pull — never two single-column pulls."""

    def test_regression_from_one_aligned_pair_pull(self, client):
        ds = _upload(client, CLEAN_CSV)
        body = _batch(client, ds, ["logP", "TPSA"])
        x = _column(client, body, "logP")
        y = _column(client, body, "TPSA")
        assert len(x) == len(y) == 6
        response = _stat(client, {"kind": "regression", "x": x, "y": y})
        assert response.status_code == 200, response.text
        result = response.json()
        assert result["n_points"] == 6
        assert result["artifact"] is not None

    def test_truncated_pull_keeps_pairing(self, client):
        ds = _upload(client, CLEAN_CSV)
        body = _batch(client, ds, ["logP", "TPSA"], limit=4)
        assert body["truncated"] is True
        assert body["row_index"] == [0, 1, 2, 3]
        x = _column(client, body, "logP")
        y = _column(client, body, "TPSA")
        assert len(x) == len(y) == 4
        response = _stat(client, {"kind": "regression", "x": x, "y": y})
        assert response.status_code == 200, response.text
        assert response.json()["n_points"] == 4

    def test_null_row_excluded_from_both_columns_at_once(self, client):
        ds = _upload(client, GAPPED_CSV)
        body = _batch(client, ds, ["logP", "TPSA"])
        masks = body["null_masks"]
        keep = [
            i
            for i in body["row_index"]
            if not masks["logP"][i] and not masks["TPSA"][i]
        ]
        assert keep == [0, 1, 2, 3, 5]  # row 4 carries the missing logP
        x = [body["values"]["logP"][i] for i in keep]
        y = [body["values"]["TPSA"][i] for i in keep]
        response = _stat(client, {"kind": "regression", "x": x, "y": y})
        assert response.status_code == 200, response.text
        assert response.json()["n_points"] == 5

    def test_raw_arrays_still_carrying_null_refused_422(self, client):
        """the backend stays the authority: nulls are never coerced."""
        ds = _upload(client, GAPPED_CSV)
        body = _batch(client, ds, ["logP"])
        response = _stat(
            client,
            {"kind": "regression", "x": body["values"]["logP"], "y": [1.0] * 6},
        )
        assert response.status_code == 422


class TestMatrixKindsFromImportedDataset:
    """pairgrid / clustermap: ONE aligned matrix pull with real labels."""

    def _aligned_matrix(self, client, columns):
        ds = _upload(client, CLEAN_CSV)
        body = _batch(client, ds, columns)
        matrix = [
            [body["values"][c][i] for c in columns] for i in body["row_index"]
        ]
        return matrix, columns

    def test_pairgrid_from_aligned_matrix(self, client):
        columns = ["MW", "logP", "TPSA"]
        matrix, col_labels = self._aligned_matrix(client, columns)
        response = _stat(
            client,
            {
                "kind": "pairgrid",
                "matrix": matrix,
                "col_labels": col_labels,
            },
        )
        assert response.status_code == 200, response.text
        result = response.json()
        # the rows are the pair-grid's own n (the engine's pinned contract)
        assert result["n_points"] == 6
        assert result["stats"]["names"] == columns
        assert len(result["stats"]["r"]) == 3
        assert result["artifact"]["filename"] == "stat-pairgrid.png"

    def test_clustermap_from_aligned_matrix(self, client):
        columns = ["MW", "logP", "TPSA"]
        matrix, col_labels = self._aligned_matrix(client, columns)
        response = _stat(
            client,
            {
                "kind": "clustermap",
                "matrix": matrix,
                "col_labels": col_labels,
            },
        )
        assert response.status_code == 200, response.text
        result = response.json()
        assert result["n_points"] == 18
        assert result["stats"]["n_rows"] == 6
        assert result["stats"]["n_cols"] == 3

    def test_truncated_matrix_pull_stays_rectangular(self, client):
        columns = ["MW", "logP", "TPSA"]
        ds = _upload(client, CLEAN_CSV)
        body = _batch(client, ds, columns, limit=4)
        matrix = [
            [body["values"][c][i] for c in columns] for i in range(body["returned"])
        ]
        assert len(matrix) == 4
        assert all(len(row) == 3 for row in matrix)
        response = _stat(
            client,
            {"kind": "clustermap", "matrix": matrix, "col_labels": columns},
        )
        assert response.status_code == 200, response.text
        assert response.json()["n_points"] == 12


class TestImportedDatasetColumnsRouteForStatPlots:
    """Exercise the exact /datasets/{id}/columns route used by the GUI."""

    def _columns(self, client, dataset_id: str, columns: list[str], limit: int = 5000):
        response = client.post(
            f"/api/v1/datasets/{dataset_id}/columns",
            headers=auth_headers(),
            json={"columns": columns, "limit": limit, "sampling": "evenly"},
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["returned"] == len(body["row_index"])
        assert all(len(body["values"][column]) == body["returned"] for column in columns)
        assert all(len(body["null_masks"][column]) == body["returned"] for column in columns)
        return body

    def test_one_dimensional_kinds_use_the_gui_columns_route(self, client):
        dataset_id = _upload(client, CLEAN_CSV)
        for kind, column in (("box", "MW"), ("histogram", "MW"), ("ecdf", "logP")):
            body = self._columns(client, dataset_id, [column])
            values = body["values"][column]
            response = _stat(client, {"kind": kind, "values": values})
            assert response.status_code == 200, f"{kind}: {response.text}"
            assert response.json()["n_points"] == body["returned"]

    def test_regression_uses_aligned_gui_columns(self, client):
        dataset_id = _upload(client, CLEAN_CSV)
        body = self._columns(client, dataset_id, ["logP", "TPSA"])
        response = _stat(
            client,
            {
                "kind": "regression",
                "x": body["values"]["logP"],
                "y": body["values"]["TPSA"],
            },
        )
        assert response.status_code == 200, response.text
        assert response.json()["n_points"] == body["returned"]

    def test_matrix_kinds_use_a_bounded_gui_columns_matrix(self, client):
        dataset_id = _upload(client, CLEAN_CSV)
        columns = ["MW", "logP", "TPSA"]
        body = self._columns(client, dataset_id, columns, limit=200)
        matrix = [
            [body["values"][column][offset] for column in columns]
            for offset in range(body["returned"])
        ]
        assert len(matrix) <= 200
        for kind in ("pairgrid", "clustermap"):
            response = _stat(
                client,
                {"kind": kind, "matrix": matrix, "col_labels": columns},
            )
            assert response.status_code == 200, f"{kind}: {response.text}"
            assert response.json()["stats"] is not None

"""The VIZ-2 matrix-kind API suite (the roadmap's row 35).

The stat family's DataFrame-wide kinds over the REAL statplots
engines: ``plot_clustermap`` / ``plot_pairgrid`` served by
``POST /api/v1/visualization/stat`` -- the 3-column fixture renders
both kinds and registers the artifact; the honest 422s (missing
matrix, ragged rows, a one-column matrix, the width-mismatched
labels, the engine's own label-mismatch and constant-column
verdicts); the catalog's six-kind listing; the regression clause --
the four pre-existing kinds keep their contract (the values lane
still rides ``plot_box`` with the same fliers math).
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


# the roadmap's own acceptance fixture: a 3-column descriptor matrix
# (five compounds x MW / logP / TPSA), varied enough for the UPGMA
# seriation and the Pearson r to be honest.
MATRIX = [
    [312.4, 2.10, 68.1],
    [289.7, 1.55, 74.9],
    [341.2, 3.02, 51.3],
    [266.3, 0.87, 92.6],
    [377.8, 2.64, 63.0],
]
ROW_LABELS = ["cmp-01", "cmp-02", "cmp-03", "cmp-04", "cmp-05"]
COL_LABELS = ["MW", "logP", "TPSA"]


class TestClustermapKind:
    def test_clustermap_renders_and_registers(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={
                "kind": "clustermap",
                "matrix": MATRIX,
                "row_labels": ROW_LABELS,
                "col_labels": COL_LABELS,
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["kind"] == "clustermap"
        # the plotted cells: 5 rows x 3 columns
        assert body["n_points"] == 15
        stats = body["stats"]
        assert stats["n_rows"] == 5
        assert stats["n_cols"] == 3
        # the seriation orders are permutations of the input axes
        assert sorted(stats["row_order"]) == [0, 1, 2, 3, 4]
        assert sorted(stats["col_order"]) == [0, 1, 2]
        artifact = body["artifact"]
        assert artifact is not None
        assert artifact["filename"] == "stat-clustermap.png"
        assert artifact["kind"] == "figure"
        assert len(artifact["sha256"]) == 64
        assert artifact["meta"]["kind"] == "clustermap"

    def test_clustermap_label_mismatch_422(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={
                "kind": "clustermap",
                "matrix": MATRIX,
                "row_labels": ["a", "b"],
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        # the engine's own verdict, verbatim
        assert "row_labels needs 5 label(s), got 2" in response.json()["detail"]

    def test_clustermap_without_artifact(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "clustermap", "matrix": MATRIX, "with_artifact": False},
            headers=auth_headers(),
        )
        assert response.status_code == 200
        body = response.json()
        assert body["artifact"] is None
        assert body["stats"]["n_rows"] == 5

    def test_clustermap_column_cap_422(self, client):
        wide = [[float(i + j) for j in range(10)] for i in range(4)]
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "clustermap", "matrix": wide},
            headers=auth_headers(),
        )
        assert response.status_code == 422
        detail = response.json()["detail"]
        assert "at most 9 columns, got 10" in detail
        assert "bounded pairwise work" in detail

    def test_clustermap_nine_columns_within_cap(self, client):
        nine = [[float(i + j) for j in range(9)] for i in range(4)]
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "clustermap", "matrix": nine},
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        assert response.json()["stats"]["n_cols"] == 9


class TestPairgridKind:
    def test_pairgrid_renders_named_columns(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={
                "kind": "pairgrid",
                "matrix": MATRIX,
                "col_labels": COL_LABELS,
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["kind"] == "pairgrid"
        # the rows are the pair-grid's own n
        assert body["n_points"] == 5
        stats = body["stats"]
        assert stats["names"] == COL_LABELS
        matrix = stats["r"]
        assert len(matrix) == 3
        for i, row in enumerate(matrix):
            assert len(row) == 3
            # the diagonal is the exact Pearson self-correlation
            assert row[i] == pytest.approx(1.0)
        artifact = body["artifact"]
        assert artifact is not None
        assert artifact["filename"] == "stat-pairgrid.png"

    def test_pairgrid_svg_artifact(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={
                "kind": "pairgrid",
                "matrix": MATRIX,
                "col_labels": COL_LABELS,
                "format": "SVG",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200
        assert response.json()["artifact"]["filename"] == "stat-pairgrid.svg"

    def test_pairgrid_constant_column_422(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={
                "kind": "pairgrid",
                "matrix": [[1.0, 1.0], [2.0, 1.0], [3.0, 1.0], [4.0, 1.0]],
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        # the engine's own verdict, verbatim
        assert "constant column" in response.json()["detail"]

    def test_pairgrid_two_by_two_minimum(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "pairgrid", "matrix": [[1.0, 2.0]]},
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "at least 2" in str(response.json()["detail"])

    def test_pairgrid_column_cap_422(self, client):
        wide = [[float(i + j) for j in range(10)] for i in range(4)]
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "pairgrid", "matrix": wide},
            headers=auth_headers(),
        )
        assert response.status_code == 422
        detail = response.json()["detail"]
        assert "at most 9 columns, got 10" in detail
        assert "bounded pairwise work" in detail

    def test_pairgrid_nine_columns_within_cap(self, client):
        nine = [[float(i + j) for j in range(9)] for i in range(4)]
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "pairgrid", "matrix": nine},
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        assert len(response.json()["stats"]["names"]) == 9


class TestHonestRefusals:
    def test_missing_matrix_422(self, client):
        for kind in ("clustermap", "pairgrid"):
            response = client.post(
                "/api/v1/visualization/stat",
                json={"kind": kind},
                headers=auth_headers(),
            )
            assert response.status_code == 422
            assert "needs matrix=[[...]]" in response.json()["detail"]

    def test_ragged_rows_422(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "clustermap", "matrix": [[1.0, 2.0], [3.0]]},
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "same width" in response.json()["detail"]

    def test_one_column_matrix_422(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={
                "kind": "pairgrid",
                "matrix": [[1.0], [2.0], [3.0], [4.0]],
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "at least 2 columns" in response.json()["detail"]

    def test_col_labels_width_mismatch_422(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={
                "kind": "pairgrid",
                "matrix": MATRIX,
                "col_labels": ["MW", "logP"],
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        detail = response.json()["detail"]
        assert "col_labels has 2 name(s)" in detail
        assert "3 column(s)" in detail

    def test_unknown_kind_still_422(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "scatter"},
            headers=auth_headers(),
        )
        assert response.status_code == 422


class TestTheRegressionClause:
    def test_catalog_lists_six_kinds(self, client):
        response = client.get(
            "/api/v1/visualization/catalog", headers=auth_headers()
        )
        assert response.status_code == 200
        stat_family = next(
            family
            for family in response.json()["families"]
            if family["family"] == "stat"
        )
        assert stat_family["kinds"] == [
            "box", "histogram", "ecdf", "regression", "clustermap", "pairgrid",
        ]

    def test_box_kind_unchanged(self, client):
        # the regression clause: the four pre-existing kinds keep their
        # own contract over the values lane
        values = [2.4, 2.9, 3.3, 3.7, 4.1, 4.4, 4.9, 8.8, 9.3, 30.8]
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "box", "values": values},
            headers=auth_headers(),
        )
        assert response.status_code == 200
        body = response.json()
        assert body["kind"] == "box"
        assert body["n_points"] == len(values)
        # the engine's own verdict keys, verbatim
        assert body["stats"]["n"] == len(values)
        assert "median" in body["stats"]
        assert "outliers" in body["stats"]
        assert body["artifact"]["filename"] == "stat-box.png"

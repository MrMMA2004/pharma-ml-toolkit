"""part33 Phase 3.1 (VIZ-01) — the aligned batch column/matrix contract.

``POST /api/v1/datasets/{id}/columns/batch`` — ONE bounded request that
fetches several registered columns ALIGNED: the original row order rides
``row_index``, every column carries its own null mask over the same rows,
and the schema metadata (``dtypes`` + ``kinds``) lets the stat lanes pick
numeric columns honestly.  This is the contract the VisualizationPage's
regression-pair and matrix pulls ride — the six StatPlots kinds from an
Imported dataset must never be assembled from separately truncated
500-row single-column pulls without row identity (part33 §3.1).

The honest clauses pinned here:

* the aligned answer: ``values``/``null_masks``/``null_counts`` share
  ``row_index``'s order; a null cell is a True mask bit, never a silent
  zero (§17.3's display-limit rule);
* the deterministic cap: ``limit`` default 1000, bounds [1, 2000];
  ``truncated`` + ``n_rows`` + ``returned`` name every exclusion;
* the lane bounds: 1..12 columns, duplicates refused (422);
* the refusals: unknown dataset (404), unknown columns named ALL at
  once (404 — one round trip, not one per column);
* the single-column bridge (``GET .../column/{column}``, the §11.1
  chemistry-stage lane) keeps its exact contract — backward compatible.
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


def _upload(client, text: str, target: str | None = None) -> dict:
    data: dict = {"mode": "sync"}
    if target is not None:
        data["target"] = target
    response = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("props.csv", text.encode("utf-8"), "text/csv")},
        data=data,
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]


#: a clean numeric fixture (the six-kind happy path rides this one)
CLEAN_CSV = """MW,logP,TPSA
312.4,2.10,68.1
289.7,1.55,74.9
341.2,3.02,51.3
266.3,0.87,92.6
377.8,2.64,63.0
298.5,1.90,70.2
"""

#: a mixed fixture — a string column, one missing logP cell (row 5):
#: the aligned null-mask + schema-metadata clauses ride this one.
MIXED_CSV = """MW,logP,name
312.4,2.10,cmp-01
289.7,1.55,cmp-02
341.2,3.02,cmp-03
266.3,0.87,cmp-04
299.9,1.77,cmp-05
377.8,,cmp-06
"""


@pytest.fixture()
def clean_id(client):
    return _upload(client, CLEAN_CSV, target="TPSA")["dataset_id"]


@pytest.fixture()
def mixed_id(client):
    return _upload(client, MIXED_CSV, target="MW")["dataset_id"]


def _batch(client, dataset_id: str, columns, **overrides) -> dict:
    body: dict = {"columns": list(columns)}
    body.update(overrides)
    return client.post(
        f"/api/v1/datasets/{dataset_id}/columns/batch",
        headers=auth_headers(),
        json=body,
    )


class TestBatchAlignedAnswer:
    def test_batch_returns_aligned_columns_with_row_identity(self, client, clean_id):
        response = _batch(client, clean_id, ["MW", "logP", "TPSA"])
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["dataset_id"] == clean_id
        assert body["columns"] == ["MW", "logP", "TPSA"]
        assert body["n_rows"] == 6
        assert body["returned"] == 6
        assert body["truncated"] is False
        assert body["row_index"] == [0, 1, 2, 3, 4, 5]
        assert body["values"]["MW"][0] == 312.4
        assert body["values"]["TPSA"][5] == 70.2
        # every column rides the SAME row order — no ragged assembly
        assert all(len(body["values"][c]) == 6 for c in body["columns"])

    def test_batch_carries_schema_metadata(self, client, mixed_id):
        response = _batch(client, mixed_id, ["MW", "logP", "name"])
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["dtypes"]["MW"]
        assert body["kinds"]["name"] == "string"
        assert body["kinds"]["MW"] == "numeric"
        # the missing logP cell: a True mask bit, never a silent zero
        assert body["null_masks"]["logP"][5] is True
        assert body["null_masks"]["logP"][:5] == [False] * 5
        assert body["null_counts"]["logP"] == 1
        assert body["null_counts"]["MW"] == 0
        assert body["null_counts"]["name"] == 0


class TestBatchDeterministicCap:
    def test_batch_limit_slices_original_order_and_discloses_exclusions(
        self, client, clean_id
    ):
        response = _batch(client, clean_id, ["MW", "logP"], limit=4)
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["n_rows"] == 6
        assert body["returned"] == 4
        assert body["truncated"] is True
        assert body["row_index"] == [0, 1, 2, 3]
        assert body["values"]["MW"] == [312.4, 289.7, 341.2, 266.3]

    def test_batch_default_limit_is_1000(self, client, clean_id):
        response = _batch(client, clean_id, ["MW"])
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["returned"] == 6
        assert body["truncated"] is False


class TestBatchRefusals:
    def test_batch_unknown_dataset_404(self, client):
        response = _batch(client, "no-such-dataset", ["MW"])
        assert response.status_code == 404
        assert "Unknown dataset_id" in response.json()["detail"]

    def test_batch_unknown_columns_404_names_all_at_once(self, client, clean_id):
        response = _batch(client, clean_id, ["MW", "nope", "nada"])
        assert response.status_code == 404
        detail = response.json()["detail"]
        assert "nope" in detail
        assert "nada" in detail
        assert "MW" not in detail

    def test_batch_duplicate_columns_422(self, client, clean_id):
        response = _batch(client, clean_id, ["MW", "MW"])
        assert response.status_code == 422

    def test_batch_column_count_422_above_twelve(self, client, clean_id):
        response = _batch(client, clean_id, [f"c{i}" for i in range(13)])
        assert response.status_code == 422

    def test_batch_empty_columns_422(self, client, clean_id):
        response = _batch(client, clean_id, [])
        assert response.status_code == 422

    def test_batch_limit_bounds_422(self, client, clean_id):
        too_low = _batch(client, clean_id, ["MW"], limit=0)
        assert too_low.status_code == 422
        too_high = _batch(client, clean_id, ["MW"], limit=2001)
        assert too_high.status_code == 422
        assert "limit must be in [1, 2000]" in too_high.json()["detail"]

    def test_batch_requires_session_token(self, client, clean_id):
        response = client.post(
            f"/api/v1/datasets/{clean_id}/columns/batch",
            json={"columns": ["MW"]},
        )
        assert response.status_code == 401


class TestSingleColumnBridgeUnchanged:
    """the backward-compatibility clause: the §11.1 lane keeps its shape."""

    def test_single_column_bridge_still_answers(self, client, clean_id):
        response = client.get(
            f"/api/v1/datasets/{clean_id}/column/MW",
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["column"] == "MW"
        assert body["n_rows"] == 6
        assert body["returned"] == 6
        assert body["truncated"] is False
        assert body["values"][0] == 312.4

    def test_single_column_bridge_cap_still_enforced(self, client, clean_id):
        response = client.get(
            f"/api/v1/datasets/{clean_id}/column/MW?limit=501",
            headers=auth_headers(),
        )
        assert response.status_code == 422

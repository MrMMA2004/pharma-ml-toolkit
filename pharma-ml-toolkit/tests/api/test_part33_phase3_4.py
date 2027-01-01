"""part33 Phases 3.1 + 4.1 — dataset batch columns + server-side x_test.

Covers:

* ``POST /api/v1/datasets/{id}/columns`` — one bounded batch request for an
  ordered column list with original row index/order, aligned null masks,
  schema/type/units metadata and explicit head/evenly sampling provenance;
  duplicates/unknown columns/empty datasets/bounds are rejected with
  guidance;
* ``POST /api/v1/applicability-domain/x-test`` — server-side assembly of
  the model-ordered matrix from a registered dataset: exact feature order,
  target exclusion, skipped-row identity, bounded preview + sha256, and
  the 1,433-row × 1,000-feature reported shape assembled in full;
* dataset-backed ``/analyze`` and ``/leverage-williams`` via
  ``use_dataset_x_test=true`` (no giant x_test JSON body), plus the
  one-source validator (both/neither refused).
"""

from __future__ import annotations

import hashlib

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from tests.api.test_docking_pkpd_md_viz_ad import (
    _regression_csv_bytes,
    _train,
    _upload,
    auth_headers,
)

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


MISSING_CSV = (
    b"a,b,y\n"
    b"1,10,2.1\n"
    b"2,,4.2\n"
    b"3,30,6.3\n"
    b"4,40,8.4\n"
)


CATEGORY_CSV = (
    b"a,b,label,y\n"
    b"1,10,cat,2.1\n"
    b"2,20,dog,4.2\n"
    b"3,30,cat,6.3\n"
    b"4,40,dog,8.4\n"
)


def _upload_regression(client, data: bytes, name: str) -> dict:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, data, "text/csv")},
        data={"target": "y", "task": "regression", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


def _batch(client, dataset_id: str, columns, **extra):
    return client.post(
        f"/api/v1/datasets/{dataset_id}/columns",
        headers=auth_headers(),
        json={"columns": columns, **extra},
    )


class TestBatchDatasetColumns:

    def test_ordered_batch_preserves_row_index_alignment_and_null_masks(self, client):
        ds = _upload_regression(client, CATEGORY_CSV, "mixed.csv")
        r = _batch(
            client, ds["dataset_id"], ["b", "a", "label"],
            limit=3, sampling="head",
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["dataset_id"] == ds["dataset_id"]
        assert body["dataset_name"] == "mixed"
        # requested column order is preserved
        assert [c["name"] for c in body["columns"]] == ["b", "a", "label"]
        assert body["n_rows"] == 4
        assert body["returned"] == 3
        assert body["truncated"] is True
        assert body["sampling_method"] == "head"
        assert body["row_index"] == [0, 1, 2]
        assert body["values"]["b"] == [10, 20, 30]
        assert body["values"]["a"] == [1, 2, 3]
        assert body["values"]["label"] == ["cat", "dog", "cat"]
        schema = {c["name"]: c for c in body["columns"]}
        assert schema["a"]["numeric"] is True
        assert schema["label"]["numeric"] is False
        assert "dtype" in schema["a"] and "unit" in schema["a"]
        assert schema["a"]["non_null"] == 3
        assert body["null_masks"]["a"] == [False, False, False]

    def test_evenly_sampling_is_deterministic_and_null_mask_is_aligned(self, client):
        ds = _upload_regression(client, MISSING_CSV, "missing.csv")
        r = _batch(
            client, ds["dataset_id"], ["b", "a"], limit=2, sampling="evenly",
        )
        assert r.status_code == 200, r.text
        body = r.json()
        # 4 rows, limit 2 -> first and last positions deterministically
        assert body["row_index"] == [0, 3]
        assert body["returned"] == 2
        assert body["truncated"] is True
        assert body["sampling_method"] == "evenly"
        assert body["values"]["b"] == [10, 40]
        assert body["null_masks"]["b"] == [False, False]

        head = _batch(
            client, ds["dataset_id"], ["b"], limit=3, sampling="head",
        ).json()
        assert head["row_index"] == [0, 1, 2]
        assert head["values"]["b"] == [10, None, 30]
        assert head["null_masks"]["b"] == [False, True, False]

    def test_unknown_and_duplicate_columns_rejected_with_guidance(self, client):
        ds = _upload_regression(client, CATEGORY_CSV, "mixed.csv")
        r = _batch(client, ds["dataset_id"], ["a", "ghost"])
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "ghost" in detail and "a" in detail and "label" in detail
        dup = _batch(client, ds["dataset_id"], ["a", "a"])
        assert dup.status_code == 422
        assert "duplicate" in dup.json()["detail"]

    def test_bounds_and_empty_columns_rejected(self, client):
        ds = _upload_regression(client, CATEGORY_CSV, "mixed.csv")
        assert _batch(client, ds["dataset_id"], []).status_code == 422
        assert _batch(client, ds["dataset_id"], ["a"], limit=0).status_code == 422
        assert _batch(client, ds["dataset_id"], ["a"], limit=5001).status_code == 422
        assert _batch(client, "missing-id", ["a"]).status_code == 404
        too_many = [f"c{i}" for i in range(41)]
        assert _batch(client, ds["dataset_id"], too_many).status_code == 422

    def test_single_column_bridge_is_preserved(self, client):
        ds = _upload_regression(client, CATEGORY_CSV, "mixed.csv")
        r = client.get(
            f"/api/v1/datasets/{ds['dataset_id']}/column/a",
            headers=auth_headers(),
        )
        assert r.status_code == 200
        assert r.json()["values"] == [1, 2, 3, 4]



def test_imported_model_cannot_claim_a_training_baseline_for_ad_or_williams(client):
    ds = _upload_regression(client, CATEGORY_CSV, "portable-model.csv")
    trained = _train(client, ds["dataset_id"], model="ridge")

    exported = client.post(
        "/api/v1/artifacts/model",
        headers=auth_headers(),
        json={"model_id": trained["model_id"], "filename": "portable-ridge"},
    )
    assert exported.status_code == 200, exported.text
    artifact = exported.json()["artifact"]
    download = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=auth_headers(),
    )
    assert download.status_code == 200, download.text

    imported = client.post(
        "/api/v1/ml/import",
        headers=auth_headers(),
        files={
            "file": (
                "portable-ridge.joblib",
                download.content,
                "application/octet-stream",
            )
        },
    )
    assert imported.status_code == 200, imported.text
    model = imported.json()["model"]
    assert model["dataset_id"] is None
    assert model["features"] == trained["features"]

    x_test = [[1.0, 10.0], [2.0, 20.0]]
    assembled = client.post(
        "/api/v1/applicability-domain/x-test",
        headers=auth_headers(),
        json={"model_id": model["model_id"], "features": model["features"]},
    )
    assert assembled.status_code == 404
    assert "training dataset is not registered" in assembled.json()["detail"]

    ad = client.post(
        "/api/v1/applicability-domain/analyze",
        headers=auth_headers(),
        json={"model_id": model["model_id"], "x_test": x_test, "mode": "sync"},
    )
    assert ad.status_code == 404
    assert "training dataset is not registered" in ad.json()["detail"]

    williams = client.post(
        "/api/v1/applicability-domain/leverage-williams",
        headers=auth_headers(),
        json={"model_id": model["model_id"], "x_test": x_test, "mode": "sync"},
    )
    assert williams.status_code == 404
    assert "training dataset is not registered" in williams.json()["detail"]

class TestServerSideXTestAssembly:

    def test_x_test_assembles_full_matrix_with_exact_schema_and_digest(self, client):
        ds = _upload_regression(client, MISSING_CSV, "missing.csv")
        model = _train(client, ds["dataset_id"], model="ridge")
        r = client.post(
            "/api/v1/applicability-domain/x-test",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": ds["dataset_id"],
                "features": model["features"],
                "preview_rows": 2,
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["feature_names"] == ["a", "b"]
        assert body["n_features"] == 2
        assert body["dataset_rows"] == 4
        assert body["assembled_rows"] == 3
        assert body["skipped_rows"] == 1
        assert body["skipped_row_index"] == ["1"]
        assert body["row_index"] == ["0", "2", "3"]
        assert body["target"] == "y"
        assert body["target_excluded"] is True
        assert body["dtype"] == "float64"
        assert body["truncated"] is False
        assert len(body["preview"]) == 2
        assert len(body["preview"][0]) == 2
        expected = np.array([[1, 10], [3, 30], [4, 40]], dtype=np.float64)
        assert body["matrix_sha256"] == hashlib.sha256(
            np.ascontiguousarray(expected).tobytes()
        ).hexdigest()

    def test_feature_order_subset_and_target_mismatches_are_422(self, client):
        ds = _upload_regression(client, CATEGORY_CSV, "mixed.csv")
        model = _train(client, ds["dataset_id"], model="ridge")
        reversed_r = client.post(
            "/api/v1/applicability-domain/x-test",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": ds["dataset_id"],
                "features": list(reversed(model["features"])),
            },
        )
        assert reversed_r.status_code == 422
        assert "exact feature order" in reversed_r.json()["detail"]

        subset_r = client.post(
            "/api/v1/applicability-domain/x-test",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": ds["dataset_id"],
                "features": model["features"][:1],
            },
        )
        assert subset_r.status_code == 422

        target_r = client.post(
            "/api/v1/applicability-domain/x-test",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": ds["dataset_id"],
                "features": [*model["features"], "y"],
            },
        )
        assert target_r.status_code == 422
        assert "target" in target_r.json()["detail"].lower()

        unknown_model = client.post(
            "/api/v1/applicability-domain/x-test",
            headers=auth_headers(),
            json={"model_id": "ghost", "features": ["f1"]},
        )
        assert unknown_model.status_code == 404

    def test_dataset_backed_analyze_and_williams_use_full_dataset(self, client):
        ds = _upload(client, data=_regression_csv_bytes(24), name="reg.csv")
        model = _train(client, ds["dataset_id"], model="ridge")
        both = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.0, 0.0]],
                "use_dataset_x_test": True,
                "mode": "sync",
            },
        )
        assert both.status_code == 422
        neither = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "mode": "sync",
            },
        )
        assert neither.status_code == 422

        analyzed = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": ds["dataset_id"],
                "use_dataset_x_test": True,
                "k": 3,
                "n_models": 2,
                "uncertainty": False,
                "mode": "sync",
            },
        )
        assert analyzed.status_code == 200, analyzed.text
        body = analyzed.json()
        assert body["x_test_assembly"]["assembled_rows"] == 24
        assert body["x_test_assembly"]["n_features"] == 2
        assert body["x_test_assembly"]["feature_names"] == ["x1", "x2"]
        assert len(body["analysis"]["frame"]) == 24

        williams = client.post(
            "/api/v1/applicability-domain/leverage-williams",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": ds["dataset_id"],
                "use_dataset_x_test": True,
                "mode": "sync",
            },
        )
        assert williams.status_code == 200, williams.text
        wbody = williams.json()
        assert wbody["x_test_assembly"]["assembled_rows"] == 24
        assert len(wbody["analysis"]["test_frame"]) == 24


class TestReportedLargeShape:
    """The reported 1,433 rows × 1,000 features assembly, server-side."""

    def test_1433_rows_by_1000_features_assembled_in_full(self, client):
        rows, cols = 1433, 1000
        rng = np.random.default_rng(7)
        X = rng.normal(size=(rows, cols))
        y = X[:, 0] * 2.0 + X[:, 1] - 0.5 * X[:, 2]
        frame = pd.DataFrame(X, columns=[f"f{i}" for i in range(cols)])
        frame["y"] = y
        csv = frame.round(4).to_csv(index=False).encode()
        ds = _upload(client, data=csv, name="wide1433.csv")
        model = _train(client, ds["dataset_id"], model="ridge")
        assert len(model["features"]) == cols

        r = client.post(
            "/api/v1/applicability-domain/x-test",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": ds["dataset_id"],
                "features": model["features"],
                "preview_rows": 3,
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["dataset_rows"] == rows
        assert body["assembled_rows"] == rows  # no 500-row cap
        assert body["skipped_rows"] == 0
        assert body["truncated"] is False
        assert body["sampling_method"] == "none"
        assert body["feature_names"] == [f"f{i}" for i in range(cols)]
        assert len(body["row_index"]) == rows
        assert len(body["preview"]) == 3
        assert all(len(row) == cols for row in body["preview"])
        assert len(body["matrix_sha256"]) == 64

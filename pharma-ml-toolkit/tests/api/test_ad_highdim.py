"""part30 Phase 4 — the AD routes through a 1000-feature model.

The reported defect (the route lane): "the model trained on 1000
features; the AD engine's own cap is 50" — the /analyze lane 422s at
``_matrix``'s blanket 50-feature cap even though the model's own
training dataset carries the full width.

The contract under test:

* the model-backed lanes (/analyze, /leverage-williams) accept the
  MODEL's feature width and answer with a transparent, leakage-safe
  ``ad_space`` block (original count, AD dimension, kind);
* the raw-matrix paste lane (/knn) keeps its 50-cap as an explicit
  method-level constraint;
* x_test width must still match the model exactly (422 otherwise);
* non-finite x_test rows are refused;
* the response's ad_space block carries the persistence contract
  (dataset identity, training digest, fitted-on-training-only).
"""

from __future__ import annotations

import numpy as np
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from tests.api.test_docking_pkpd_md_viz_ad import (
    _job_result,
    _regression_csv_bytes,
    _train,
    _upload,
    _wait_job,
    auth_headers,
)

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def _wide_csv_bytes(rows: int, cols: int) -> bytes:
    """A regression CSV with the requested shape (feature columns
    f0..f{cols-1} + the target y)."""
    rng = np.random.default_rng(1234)
    X = rng.normal(size=(rows, cols)) * 1.0
    y = X[:, : min(3, cols)].sum(axis=1) + 0.05 * rng.normal(size=rows)
    header = ",".join([f"f{i}" for i in range(cols)]) + ",y"
    body = "\n".join(
        ",".join(f"{v:.6g}" for v in list(row) + [target])
        for row, target in zip(X, y)
    )
    return (header + "\n" + body + "\n").encode()


def _wide_train(client, rows: int, cols: int) -> dict:
    ds = _upload(client, data=_wide_csv_bytes(rows, cols))
    return _train(client, ds["dataset_id"])


class TestAdHighDimensional:

    def test_analyze_accepts_1000_features_auto_pca(self, client):
        model = _wide_train(client, rows=30, cols=1000)
        x_test = [[0.5] * 1000, [-0.25] * 1000]
        r = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": x_test,
                "k": 3, "n_models": 2, "uncertainty": False,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        analysis = r.json()["analysis"]
        ad_space = analysis["ad_space"]
        assert ad_space["kind"] == "pca"
        assert ad_space["n_source_features"] == 1000
        assert ad_space["ad_dimension"] <= 50
        assert ad_space["fitted_on"] == "training rows only"
        assert ad_space["dataset_id"]
        assert ad_space["training_digest"]
        # the distance half ran in the projected space
        assert analysis["distance_threshold"] > 0.0
        assert len(analysis["frame"]) == 2
        assert analysis["frame"][0]["knn_distance"] is not None

    def test_analyze_60_features_default_full_space_unchanged(self, client):
        model = _wide_train(client, rows=30, cols=60)
        # 60 > 50 → auto still projects; explicit subset brings it home
        # in 20 selected features
        r = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.5] * 60],
                "k": 3, "uncertainty": False, "mode": "sync",
                "ad_space": {
                    "kind": "subset",
                    "features": [f"f{i}" for i in range(20)],
                },
            },
        )
        assert r.status_code == 200, r.text
        ad_space = r.json()["analysis"]["ad_space"]
        assert ad_space["kind"] == "subset"
        assert ad_space["selected_features"] == [f"f{i}" for i in range(20)]
        assert ad_space["ad_dimension"] == 20
        assert ad_space["n_source_features"] == 60

    def test_analyze_subset_unknown_feature_422(self, client):
        model = _wide_train(client, rows=30, cols=60)
        r = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.5] * 60],
                "k": 3, "uncertainty": False, "mode": "sync",
                "ad_space": {"kind": "subset", "features": ["f0", "ghost"]},
            },
        )
        assert r.status_code == 422
        assert "ghost" in r.json()["detail"]

    def test_analyze_subset_duplicate_feature_422(self, client):
        model = _wide_train(client, rows=30, cols=60)
        r = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.5] * 60],
                "k": 3, "uncertainty": False, "mode": "sync",
                "ad_space": {"kind": "subset", "features": ["f0", "f0"]},
            },
        )
        assert r.status_code == 422

    def test_analyze_subset_over_cap_422(self, client):
        model = _wide_train(client, rows=30, cols=60)
        r = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.5] * 60],
                "k": 3, "uncertainty": False, "mode": "sync",
                "ad_space": {
                    "kind": "subset",
                    "features": [f"f{i}" for i in range(51)],
                },
            },
        )
        assert r.status_code == 422
        assert "50" in r.json()["detail"]

    def test_analyze_pca_explicit_components(self, client):
        model = _wide_train(client, rows=30, cols=60)
        r = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.5] * 60],
                "k": 3, "uncertainty": False, "mode": "sync",
                "ad_space": {"kind": "pca", "n_components": 8},
            },
        )
        assert r.status_code == 200, r.text
        ad_space = r.json()["analysis"]["ad_space"]
        assert ad_space["kind"] == "pca"
        assert ad_space["n_components"] == 8
        assert ad_space["ad_dimension"] == 8
        assert len(ad_space["explained_variance"]) == 8

    def test_analyze_width_mismatch_still_422(self, client):
        model = _wide_train(client, rows=30, cols=60)
        r = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.5] * 59],
                "k": 3, "uncertainty": False, "mode": "sync",
            },
        )
        assert r.status_code == 422

    def test_analyze_malformed_x_test_422(self, client):
        # NaN/inf cannot ride JSON itself (the strict parser refuses the
        # literal); the engine-level non-finite guards live in
        # tests/test_ad_space.py — here the malformed row stays an
        # honest 422
        model = _wide_train(client, rows=30, cols=60)
        r = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.5, "not-a-number"]],
                "k": 3, "uncertainty": False, "mode": "sync",
            },
        )
        assert r.status_code == 422

    def test_analyze_1000_features_job_mode(self, client):
        model = _wide_train(client, rows=30, cols=1000)
        r = client.post(
            "/api/v1/applicability-domain/analyze",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.5] * 1000, [-1.0] * 1000],
                "k": 3, "n_models": 2, "uncertainty": True,
            },
        )
        assert r.status_code == 200, r.text
        job = r.json()["job"]
        final = _wait_job(client, job["job_id"])
        assert final["state"] == "COMPLETED", final
        result = _job_result(client, job["job_id"])
        analysis = result["analysis"]
        assert analysis["ad_space"]["n_source_features"] == 1000
        assert analysis["ad_space"]["ad_dimension"] <= 50
        # the bootstrap half ran in the FULL model space
        assert analysis["n_models"] == 2
        assert all(row["predicted"] is not None for row in analysis["frame"])

    def test_williams_accepts_60_features(self, client):
        model = _wide_train(client, rows=40, cols=60)
        r = client.post(
            "/api/v1/applicability-domain/leverage-williams",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.5] * 60],
                "residual_limit": 3.0, "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        payload = r.json()["analysis"]
        assert payload["ad_space"]["n_source_features"] == 60
        assert payload["ad_space"]["ad_dimension"] <= 50
        assert payload["leverage_threshold"] > 0.0
        assert payload["test_frame"][0]["leverage"] >= 0.0

    def test_williams_small_model_full_space_unchanged(self, client):
        ds = _upload(client, data=_regression_csv_bytes())
        model = _train(client, ds["dataset_id"])
        r = client.post(
            "/api/v1/applicability-domain/leverage-williams",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "x_test": [[0.5, 0.5]],
                "residual_limit": 3.0, "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        payload = r.json()["analysis"]
        assert payload["ad_space"]["kind"] == "full"
        assert payload["ad_space"]["n_source_features"] == 2

    def test_knn_paste_lane_keeps_its_method_cap(self, client):
        rng = np.random.default_rng(7)
        train = rng.normal(size=(12, 51)).tolist()
        r = client.post(
            "/api/v1/applicability-domain/knn",
            headers=auth_headers(),
            json={"x_train": train, "x_test": [[0.5] * 51], "k": 3},
        )
        assert r.status_code == 422
        assert "limit is 50" in r.json()["detail"]

    def test_catalog_documents_the_ad_space(self, client):
        r = client.get(
            "/api/v1/applicability-domain/catalog", headers=auth_headers()
        )
        assert r.status_code == 200
        payload = r.json()
        ad_space = payload["ad_space"]
        assert ad_space["default"] == "auto"
        assert ad_space["kinds"] == ["auto", "full", "subset", "pca"]
        assert ad_space["method_cap"] == 50
        assert "n_source_features" in ad_space["response_keys"]
        assert ad_space["paste_lane_cap"] == 50

"""part25 Phase-14 — the /api/v1/cleaning family, tested end to end.

The catalog contract, the preview (dry run, frame withheld), the
apply (derived frame + audit + registration), the undo (deterministic
replay), the fit-columns leakage lane, and the 422 mapping for every
typed validation error.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


AUTH_HEADERS = {"X-Session-Token": TEST_TOKEN}


def auth_headers():
    return dict(AUTH_HEADERS)


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        tc.headers.update(AUTH_HEADERS)  # every call carries the token
        yield tc



def _table(rows: int = 4) -> dict[str, list]:
    return {
        "cmpd": [f"C{i}" for i in range(rows)],
        "logp": [1.0, None, 3.0, 100.0][:rows],
        "assay": ["A", "B", "A", "B"][:rows],
    }


def _ops() -> list[dict]:
    return [
        {"kind": "rename", "params": {"mapping": {"cmpd": "compound_id"}}},
        {"kind": "missing", "params": {
            "columns": ["logp"], "strategy": "fill_median",
        }},
        {"kind": "outliers", "params": {"columns": ["logp"]}},
    ]


class TestCatalog:
    def test_catalog_lists_the_kinds_and_rules(self, client):
        response = client.get("/api/v1/cleaning", headers=auth_headers())
        assert response.status_code == 200
        body = response.json()
        assert len(body["kinds"]) == 9
        assert body["learning_kinds"] == [
            "dummy", "missing", "outliers", "scale",
        ]
        assert "fit frame" in body["fit_frame_rule"]
        assert "dry_run" in body["dry_run_rule"]
        assert "replay" in body["undo_rule"]


class TestPreview:
    def test_preview_returns_reports_without_frame(self, client):
        response = client.post("/api/v1/cleaning/preview", json={
            "columns": _table(), "ops": _ops(),
        })
        assert response.status_code == 200
        body = response.json()
        assert body["dry_run"] is True
        assert "columns" not in body
        assert [r["kind"] for r in body["reports"]] == [
            "rename", "missing", "outliers",
        ]
        # the missing report carries the learned median of [1, 3, 100]
        missing = body["reports"][1]
        assert missing["fit_params"] == {"logp": 3.0}
        assert missing["n_changed"] == 1
        assert body["provenance"]["operations"] == [
            "rename", "missing", "outliers",
        ]

    def test_preview_validation_error_maps_to_422(self, client):
        response = client.post("/api/v1/cleaning/preview", json={
            "columns": _table(),
            "ops": [{"kind": "explode", "params": {}}],
        })
        assert response.status_code == 422
        assert "unknown cleaning op kind" in response.json()["detail"]

    def test_preview_rejects_unequal_columns(self, client):
        response = client.post("/api/v1/cleaning/preview", json={
            "columns": {"a": [1.0, 2.0], "b": [1.0]},
            "ops": _ops()[:1],
        })
        assert response.status_code == 422
        assert "equal length" in response.json()["detail"]


class TestApply:
    def test_apply_returns_derived_columns(self, client):
        response = client.post("/api/v1/cleaning/apply", json={
            "columns": _table(), "ops": [
                {"kind": "missing", "params": {
                    "columns": ["logp"], "strategy": "fill_median",
                }},
            ],
        })
        assert response.status_code == 200
        body = response.json()
        assert body["dry_run"] is False
        assert body["fit_scope"] == "provided-frame"
        assert body["columns"]["logp"] == [1.0, 3.0, 3.0, 100.0]
        assert body["n_rows"] == 4

    def test_apply_fit_columns_freeze_the_learning(self, client):
        # the fit frame has NO outlier at 100 by its own fences
        response = client.post("/api/v1/cleaning/apply", json={
            "columns": _table(),
            "ops": [{"kind": "outliers", "params": {"columns": ["logp"]}}],
            "fit_columns": {"logp": [50.0, 100.0, 150.0, 200.0]},
        })
        assert response.status_code == 200
        body = response.json()
        assert body["fit_scope"] == "fit-frame"
        # fit fences from [50..200]: Q1=87.5 Q3=162.5 -> wide; the
        # 1..100 values all survive
        assert body["n_rows"] == 4
        assert body["reports"][0]["n_dropped"] == 0

    def test_apply_registration_roundtrip(self, client):
        name = "api-derived-1"
        response = client.post("/api/v1/cleaning/apply", json={
            "columns": _table(),
            "ops": [{"kind": "duplicates", "params": {"subset": ["assay"]}}],
            "register_derived": True,
            "register_name": name,
        })
        assert response.status_code == 200
        body = response.json()
        assert body["registration"]["name"] == name
        assert body["registration"]["operations"] == ["duplicates"]
        assert body["registration"]["n_rows"] == 2

        listing = client.get("/api/v1/cleaning/derived", headers=auth_headers())
        assert listing.status_code == 200
        names = [d["name"] for d in listing.json()["derived"]]
        assert name in names

    def test_apply_registration_requires_name(self, client):
        response = client.post("/api/v1/cleaning/apply", json={
            "columns": _table(),
            "ops": [{"kind": "duplicates", "params": {}}],
            "register_derived": True,
        })
        assert response.status_code == 422
        assert "register_name" in response.json()["detail"]

    def test_apply_row_bound_enforced(self, client):
        big = {"x": [float(i) for i in range(201)]}
        response = client.post("/api/v1/cleaning/apply", json={
            "columns": big,
            "ops": [{"kind": "scale", "params": {"column": "x"}}],
        })
        assert response.status_code == 422
        assert "200" in response.json()["detail"]


class TestUndo:
    def test_undo_replays_the_head(self, client):
        columns = _table()
        response = client.post("/api/v1/cleaning/undo", json={
            "columns": columns, "ops": _ops(), "steps": 1,
        })
        assert response.status_code == 200
        body = response.json()
        assert [r["kind"] for r in body["reports"]] == ["rename", "missing"]
        assert body["n_rows"] == 4

    def test_undo_to_raw(self, client):
        response = client.post("/api/v1/cleaning/undo", json={
            "columns": _table(), "ops": _ops(), "steps": 3,
        })
        assert response.status_code == 200
        body = response.json()
        assert body["reports"] == []
        assert body["fit_scope"] == "undo-to-raw"
        assert body["n_rows"] == 4

    def test_undo_over_step_rejected(self, client):
        response = client.post("/api/v1/cleaning/undo", json={
            "columns": _table(), "ops": _ops()[:1], "steps": 2,
        })
        assert response.status_code == 422
        assert "exceeds" in response.json()["detail"]


class TestTheContract:
    def test_paths_registered(self, client):
        spec = client.get("/api/v1/openapi.json", headers=auth_headers()).json() \
            if client.get("/api/v1/openapi.json", headers=auth_headers()).status_code == 200 \
            else client.app.openapi()
        for path in (
            "/api/v1/cleaning", "/api/v1/cleaning/preview",
            "/api/v1/cleaning/apply", "/api/v1/cleaning/undo",
            "/api/v1/cleaning/derived",
        ):
            assert path in spec["paths"], f"{path} missing from the contract"

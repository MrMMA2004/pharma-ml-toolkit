"""Part 35 Phase 4 -- the similarity scan/campaign API.

``POST /api/v1/chemistry/similarity/scan`` is a thin contract over the
existing :mod:`pharmaml.chem.similarity` engine. These tests drive the
route: the direct scan and the chunked campaign lane through the real
engine entry points (captured and answered with real DataFrames), the
dataset-target resolution, the request validation gates, and the typed
RDKit refusal (422) when the wheel is absent.
"""

from __future__ import annotations

import io

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.exceptions import DependencyError

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _pairs_frame() -> pd.DataFrame:
    return pd.DataFrame(
        [
            {
                "reference": "CCO",
                "target": "CCO",
                "reference_index": 0,
                "target_index": 0,
                "similarity": 1.0,
            },
            {
                "reference": "CCO",
                "target": "CCC",
                "reference_index": 0,
                "target_index": 1,
                "similarity": 0.5,
            },
        ],
        columns=[
            "reference",
            "target",
            "reference_index",
            "target_index",
            "similarity",
        ],
    )


def _upload(client: TestClient) -> str:
    rows = [
        ("c1ccccc1O", "5.0"),
        ("c1ccccc1N", "6.5"),
        ("CCO", "1.0"),
    ]
    buf = io.StringIO()
    buf.write("smiles,y\n")
    for smiles, y in rows:
        buf.write(f"{smiles},{y}\n")
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("similarity.csv", buf.getvalue().encode(), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]["dataset_id"]


class TestSimilarityScanRoute:
    def test_scan_over_explicit_targets_uses_the_real_engine_entry(
        self, client, monkeypatch
    ):
        captured: dict = {}

        def fake_scan(reference, target, **kwargs):
            captured["reference"] = list(reference)
            captured["target"] = list(target)
            captured["kwargs"] = kwargs
            return _pairs_frame()

        monkeypatch.setattr("pharmaml.chem.similarity.similarity_scan", fake_scan)
        r = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                "reference_smiles": ["CCO"],
                "target_smiles": ["CCO", "CCC"],
                "threshold": 0.4,
                "fingerprint": "morgan",
                "n_bits": 512,
                "radius": 2,
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert captured["reference"] == ["CCO"]
        assert captured["target"] == ["CCO", "CCC"]
        assert captured["kwargs"] == {
            "threshold": 0.4,
            "fingerprint": "morgan",
            "n_bits": 512,
            "radius": 2,
        }
        assert body["engine"] == "pharmaml.chem.similarity"
        assert body["mode"] == "scan"
        assert body["target_kind"] == "smiles"
        assert body["dataset_id"] is None and body["smiles_column"] is None
        assert body["settings"] == {
            "threshold": 0.4,
            "fingerprint": "morgan",
            "n_bits": 512,
            "radius": 2,
        }
        assert body["counts"] == {
            "n_reference": 1,
            "n_target": 2,
            "n_pairs": 2,
        }
        assert body["pairs"][0] == {
            "reference": "CCO",
            "target": "CCO",
            "reference_index": 0,
            "target_index": 0,
            "similarity": 1.0,
        }

    def test_dataset_target_resolves_the_smiles_column_server_side(
        self, client, monkeypatch
    ):
        dataset_id = _upload(client)
        captured: dict = {}

        def fake_scan(reference, target, **kwargs):
            captured["reference"] = list(reference)
            captured["target"] = list(target)
            return _pairs_frame()

        monkeypatch.setattr("pharmaml.chem.similarity.similarity_scan", fake_scan)
        r = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                "reference_smiles": ["CCO"],
                "target_dataset_id": dataset_id,
                "target_smiles_column": "smiles",
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert captured["target"] == ["c1ccccc1O", "c1ccccc1N", "CCO"]
        assert body["target_kind"] == "dataset"
        assert body["dataset_id"] == dataset_id
        assert body["smiles_column"] == "smiles"
        assert body["counts"]["n_target"] == 3

    def test_campaign_mode_calls_the_campaign_entry_not_the_one_shot_scan(
        self, client, monkeypatch
    ):
        calls: dict[str, int] = {"scan": 0, "campaign": 0}

        def fake_scan(*_args, **_kwargs):
            calls["scan"] += 1
            return _pairs_frame()

        def fake_campaign(reference, target, **kwargs):
            calls["campaign"] += 1
            assert list(reference) == ["CCO"]
            assert list(target) == ["CCO", "CCC"]
            assert kwargs["threshold"] == 0.5
            return _pairs_frame()

        monkeypatch.setattr("pharmaml.chem.similarity.similarity_scan", fake_scan)
        monkeypatch.setattr(
            "pharmaml.chem.similarity.run_similarity_campaign", fake_campaign
        )
        r = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                "reference_smiles": ["CCO"],
                "target_smiles": ["CCO", "CCC"],
                "threshold": 0.5,
                "mode": "campaign",
            },
        )
        assert r.status_code == 200, r.text
        assert calls == {"scan": 0, "campaign": 1}
        assert r.json()["mode"] == "campaign"

    def test_both_or_neither_target_source_is_a_typed_422(self, client):
        base = {"reference_smiles": ["CCO"]}
        neither = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json=base,
        )
        assert neither.status_code == 422
        assert "exactly one target source" in neither.json()["detail"]

        both = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                **base,
                "target_smiles": ["CCC"],
                "target_dataset_id": "ds-1",
                "target_smiles_column": "smiles",
            },
        )
        assert both.status_code == 422
        assert "exactly one target source" in both.json()["detail"]

    def test_partial_dataset_target_fields_is_a_typed_422(self, client):
        r = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                "reference_smiles": ["CCO"],
                "target_dataset_id": "ds-1",
            },
        )
        assert r.status_code == 422
        assert "provided together" in r.json()["detail"]

    def test_unknown_dataset_is_404(self, client):
        r = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                "reference_smiles": ["CCO"],
                "target_dataset_id": "ds-does-not-exist",
                "target_smiles_column": "smiles",
            },
        )
        assert r.status_code == 404

    def test_missing_column_is_a_typed_422(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                "reference_smiles": ["CCO"],
                "target_dataset_id": dataset_id,
                "target_smiles_column": "missing",
            },
        )
        assert r.status_code == 422
        assert "missing" in r.json()["detail"]

    def test_threshold_outside_bounds_is_a_request_validation_error(self, client):
        r = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                "reference_smiles": ["CCO"],
                "target_smiles": ["CCO"],
                "threshold": 1.5,
            },
        )
        assert r.status_code == 422

    def test_rdkit_refusal_is_surfaced_as_the_typed_422(self, client, monkeypatch):
        def refuse(*_args, **_kwargs):
            raise DependencyError(
                "RDKit is required for the SMILES-based similarity scan. "
                "From the toolkit package root, run:  python -m pip install -e '.[chem]'"
            )

        monkeypatch.setattr("pharmaml.chem.similarity.similarity_scan", refuse)
        r = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                "reference_smiles": ["CCO"],
                "target_smiles": ["CCC"],
            },
        )
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "RDKit is required for the SMILES-based similarity scan" in detail
        assert "pip install" in detail

    def test_real_rdkit_refusal_when_rdkit_is_absent(self, client):
        try:
            import rdkit  # noqa: F401
        except ImportError:
            pass
        else:
            pytest.skip("RDKit is installed in this environment")
        r = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                "reference_smiles": ["CCO"],
                "target_smiles": ["CCO", "CCC"],
                "threshold": 0.2,
            },
        )
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "RDKit is required for the SMILES-based similarity scan" in detail
        assert "pip install" in detail

    def test_real_scan_when_rdkit_is_available(self, client):
        try:
            import rdkit  # noqa: F401
        except ImportError:
            pytest.skip("RDKit is not installed in this environment")
        r = client.post(
            "/api/v1/chemistry/similarity/scan",
            headers=auth_headers(),
            json={
                "reference_smiles": ["CCO"],
                "target_smiles": ["CCO", "CCC", "c1ccccc1O"],
                "threshold": 0.2,
                "fingerprint": "morgan",
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["counts"]["n_reference"] == 1
        assert body["counts"]["n_target"] == 3
        assert body["counts"]["n_pairs"] >= 1
        assert body["pairs"][0]["target"] == "CCO"
        assert body["pairs"][0]["similarity"] == pytest.approx(1.0)

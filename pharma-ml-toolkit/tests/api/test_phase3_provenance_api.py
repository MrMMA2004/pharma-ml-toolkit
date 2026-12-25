"""part34 Phase 3 — dataset content digest in the API view and RunStore.

A run record names the dataset it trained on by id and shape; scientific
reproducibility also needs the exact source-content digest.  The digest
must come from the registered source bytes (never recomputed from a
different source) and survive a persistence restart.
"""

from __future__ import annotations

import hashlib

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def _auth() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _csv_bytes() -> bytes:
    rng = np.random.default_rng(7)
    x = rng.normal(size=40)
    frame = pd.DataFrame(
        {"x": x, "z": rng.normal(size=40), "y": 1.0 + 0.5 * x}
    )
    return frame.to_csv(index=False).encode("utf-8")


def _upload(client: TestClient, csv: bytes, name: str = "audit.csv") -> dict:
    r = client.post(
        "/api/v1/datasets",
        headers=_auth(),
        files={"file": (name, csv, "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


def test_dataset_view_and_run_lineage_carry_source_sha256(client):
    csv = _csv_bytes()
    digest = hashlib.sha256(csv).hexdigest()
    dataset = _upload(client, csv)
    assert dataset["sha256"] == digest

    r = client.post(
        "/api/v1/ml/train",
        headers=_auth(),
        json={
            "dataset_id": dataset["dataset_id"],
            "model": "random_forest",
            "task": "regression",
            "tune": False,
            "cv": 2,
            "n_jobs": 1,
            "mode": "sync",
        },
    )
    assert r.status_code == 200, r.text
    listing = client.get("/api/v1/runs", headers=_auth()).json()
    assert listing["runs"], "no run recorded for the sync train"
    record = client.get(
        f"/api/v1/runs/{listing['runs'][0]['run_id']}", headers=_auth()
    ).json()
    assert record["dataset"]["dataset_id"] == dataset["dataset_id"]
    assert record["dataset"]["sha256"] == digest


def test_dataset_sha256_survives_persistence_restart(tmp_path):
    csv = _csv_bytes()
    digest = hashlib.sha256(csv).hexdigest()
    data_dir = tmp_path / "studio"
    app = create_app(token=TEST_TOKEN, data_dir=data_dir)
    with TestClient(app, base_url="http://127.0.0.1") as first:
        dataset = _upload(first, csv)
        assert dataset["sha256"] == digest

    app2 = create_app(token=TEST_TOKEN, data_dir=data_dir)
    with TestClient(app2, base_url="http://127.0.0.1") as second:
        r = second.get(
            f"/api/v1/datasets/{dataset['dataset_id']}", headers=_auth()
        )
        assert r.status_code == 200, r.text
        assert r.json()["sha256"] == digest

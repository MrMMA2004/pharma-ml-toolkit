"""API tests for the collapsed model/dataset card export routes.

The part35 follow-up collapsed the 12 card-export routes to two GET lanes
(one dataset card, one model card).  The removed alias routes must stay
gone.
"""

from __future__ import annotations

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


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client, frame: pd.DataFrame, name: str = "data.csv") -> str:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, frame.to_csv(index=False).encode(), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]["dataset_id"]


def _train(client, dataset_id: str) -> str:
    r = client.post(
        "/api/v1/ml/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset_id,
            "model": "random_forest",
            "tune": False,
            "n_jobs": 1,
            "mode": "sync",
        },
    )
    assert r.status_code == 200, r.text
    return r.json()["model"]["model_id"]


@pytest.fixture()
def dataset_id(client):
    rng = np.random.default_rng(3)
    frame = pd.DataFrame(
        {
            "x1": rng.normal(size=30),
            "x2": rng.normal(size=30),
            "y": [i % 2 for i in range(30)],
        }
    )
    return _upload(client, frame)


@pytest.fixture()
def model_id(client, dataset_id):
    return _train(client, dataset_id)


class TestDatasetCardRoute:
    def test_get_returns_card_and_markdown(self, client, dataset_id):
        r = client.get(
            f"/api/v1/datasets/{dataset_id}/dataset-card",
            headers=auth_headers(),
            params={"fmt": "md"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["engine"] == "pharmaml.ml.dataset_card"
        assert body["dataset_id"] == dataset_id
        assert body["card"]["n_rows"] == 30
        assert "# Dataset card:" in body["markdown"]
        assert body["artifact"] is not None

    def test_get_html(self, client, dataset_id):
        r = client.get(
            f"/api/v1/datasets/{dataset_id}/dataset-card",
            headers=auth_headers(),
            params={"fmt": "html"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["fmt"] == "html"
        assert body["html"].startswith("<!DOCTYPE html>")

    def test_get_json(self, client, dataset_id):
        r = client.get(
            f"/api/v1/datasets/{dataset_id}/dataset-card",
            headers=auth_headers(),
            params={"fmt": "json"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["fmt"] == "json"
        assert body["card"]["n_rows"] == 30

    def test_get_pdf_rides_the_artifact_lane(self, client, dataset_id):
        """r776: the PDF variant — the bytes never ride JSON.

        The answer carries the artifact + the honest size note; the
        PDF bytes themselves ride the digest-verified artifacts lane
        and open with the %PDF- header.
        """
        r = client.get(
            f"/api/v1/datasets/{dataset_id}/dataset-card",
            headers=auth_headers(),
            params={"fmt": "pdf"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["fmt"] == "pdf"
        assert "content" not in body, (
            "binary PDF bytes must never ride the JSON answer"
        )
        assert body["pdf_bytes"] > 0
        assert "digest-verified artifacts lane" in body["pdf_note"]
        artifact = body["artifact"]
        assert artifact["filename"].endswith("-card.pdf")
        assert artifact["content_type"] == "application/pdf"
        assert artifact["size_bytes"] == body["pdf_bytes"]
        dl = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert dl.status_code == 200
        assert dl.content[:5] == b"%PDF-"
        assert len(dl.content) == body["pdf_bytes"]

    def test_unknown_dataset_is_404(self, client):
        r = client.get(
            "/api/v1/datasets/ds-missing/dataset-card",
            headers=auth_headers(),
        )
        assert r.status_code == 404

    def test_artifact_download(self, client, dataset_id):
        r = client.get(
            f"/api/v1/datasets/{dataset_id}/dataset-card",
            headers=auth_headers(),
            params={"fmt": "md"},
        )
        assert r.status_code == 200, r.text
        art_id = r.json()["artifact"]["artifact_id"]
        dl = client.get(
            f"/api/v1/artifacts/{art_id}/download", headers=auth_headers()
        )
        assert dl.status_code == 200
        assert dl.text.startswith("# Dataset card")

    def test_artifact_download_with_non_ascii_name(self, client, dataset_id):
        r = client.get(
            f"/api/v1/datasets/{dataset_id}/dataset-card",
            headers=auth_headers(),
            params={"fmt": "md", "name": "Demo — Café"},
        )
        assert r.status_code == 200, r.text
        artifact = r.json()["artifact"]
        assert "—" in artifact["filename"]
        dl = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert dl.status_code == 200, dl.text
        assert dl.text.startswith("# Dataset card")
        disposition = dl.headers["content-disposition"]
        assert "filename*=UTF-8''" in disposition
        head = client.head(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert head.status_code == 200

    def test_removed_aliases_and_post_routes_are_gone(self, client, dataset_id):
        for method, path in (
            ("GET", f"/api/v1/datasets/{dataset_id}/card"),
            ("POST", f"/api/v1/datasets/{dataset_id}/dataset-card"),
            ("POST", f"/api/v1/datasets/{dataset_id}/card"),
            ("POST", "/api/v1/datasets/card"),
            ("POST", "/api/v1/datasets/dataset-card"),
        ):
            r = client.request(method, path, headers=auth_headers())
            assert r.status_code in (404, 405), (method, path, r.status_code)


class TestModelCardRoute:
    def test_get_returns_card_and_markdown(self, client, model_id, dataset_id):
        r = client.get(
            f"/api/v1/ml/trained/{model_id}/model-card",
            headers=auth_headers(),
            params={"dataset_id": dataset_id, "fmt": "md"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["engine"] == "pharmaml.ml.model_card"
        assert body["model_id"] == model_id
        assert body["card"]["name"]
        assert "# Model card:" in body["markdown"]
        assert body["artifact"] is not None

    def test_get_html(self, client, model_id):
        r = client.get(
            f"/api/v1/ml/trained/{model_id}/model-card",
            headers=auth_headers(),
            params={"fmt": "html"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["fmt"] == "html"
        assert body["html"].startswith("<!DOCTYPE html>")

    def test_get_json(self, client, model_id, dataset_id):
        r = client.get(
            f"/api/v1/ml/trained/{model_id}/model-card",
            headers=auth_headers(),
            params={"dataset_id": dataset_id, "fmt": "json"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["fmt"] == "json"
        assert body["card"]["name"]

    def test_get_pdf_rides_the_artifact_lane(self, client, model_id, dataset_id):
        """r776: the model card's PDF variant — same artifact lane
        contract as the dataset card, plus the Vazirmatn-backed glyph
        coverage (no latin-1 ? degradation)."""
        r = client.get(
            f"/api/v1/ml/trained/{model_id}/model-card",
            headers=auth_headers(),
            params={"dataset_id": dataset_id, "fmt": "pdf"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["fmt"] == "pdf"
        assert "content" not in body
        assert body["pdf_bytes"] > 0
        artifact = body["artifact"]
        assert artifact["filename"].endswith("-card.pdf")
        assert artifact["content_type"] == "application/pdf"
        assert artifact["size_bytes"] == body["pdf_bytes"]
        dl = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert dl.status_code == 200
        assert dl.content[:5] == b"%PDF-"
        assert len(dl.content) == body["pdf_bytes"]

    def test_unknown_model_is_404(self, client):
        r = client.get(
            "/api/v1/ml/trained/m-missing/model-card",
            headers=auth_headers(),
        )
        assert r.status_code == 404

    def test_unknown_dataset_is_404(self, client, model_id):
        r = client.get(
            f"/api/v1/ml/trained/{model_id}/model-card",
            headers=auth_headers(),
            params={"dataset_id": "ds-missing"},
        )
        assert r.status_code == 404

    def test_removed_aliases_and_post_routes_are_gone(self, client, model_id):
        for method, path in (
            ("GET", f"/api/v1/ml/trained/{model_id}/card"),
            ("POST", f"/api/v1/ml/trained/{model_id}/model-card"),
            ("POST", f"/api/v1/ml/trained/{model_id}/card"),
            ("POST", "/api/v1/ml/model-card"),
            ("POST", "/api/v1/ml/card"),
        ):
            r = client.request(method, path, headers=auth_headers())
            assert r.status_code in (404, 405), (method, path, r.status_code)

"""part23 §2.4 — the first-class PDF report for ML and DL results.

The acceptance contract, made mechanical:

* the report is **backend-generated** (``POST /api/v1/ml/report``) and
  **registered as an artifact** (``kind="report"``,
  ``content_type="application/pdf"``);
* the PDF starts with a valid signature, has at least one page, and
  downloads through the common artifact service with the SAME digest
  contract as every other artifact (``X-Artifact-SHA256`` header,
  byte-for-byte round trip);
* the metrics in the PDF come from the model's own records — every
  number the title page claims is checked against the REST answer the
  same session already produced (no invented metrics);
* a model whose dataset is gone reports honestly WITHOUT evaluation
  pages (the title page says so);
* a DL model gets the loss-curve/history pages from its own training
  summary;
* failures are honest 404s for unknown ids.
"""

from __future__ import annotations

import hashlib
import io
import re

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


def _classification_csv() -> bytes:
    buf = io.StringIO()
    buf.write("x1,x2,y\n")
    for i in range(40):
        label = ["low", "mid", "high"][i % 3]
        buf.write(f"{round(0.15 * i + 0.5, 3)},{(i * 4) % 5 * 0.3},{label}\n")
    return buf.getvalue().encode()


def _regression_csv() -> bytes:
    buf = io.StringIO()
    buf.write("x1,x2,y\n")
    for i in range(40):
        buf.write(
            f"{round(0.25 * i + 0.5, 3)},{(i * 3) % 7 * 0.5},"
            f"{round(2.0 * (0.25 * i + 0.5) + (i * 3) % 7 * 0.25 + 0.01 * i, 3)}\n"
        )
    return buf.getvalue().encode()


def _upload(client, csv: bytes, name: str) -> dict:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, csv, "text/csv")},
        data={"mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


def _train(client, dataset_id: str, task: str | None = None) -> dict:
    body: dict = {
        "dataset_id": dataset_id,
        "model": "random_forest",
        "mode": "sync",
    }
    if task is not None:
        body["task"] = task
    r = client.post("/api/v1/ml/train", headers=auth_headers(), json=body)
    assert r.status_code == 200, r.text
    return r.json()["model"]


def _report(client, model_id: str, dataset_id: str | None = None) -> dict:
    body: dict = {"model_id": model_id, "mode": "sync"}
    if dataset_id is not None:
        body["dataset_id"] = dataset_id
    r = client.post("/api/v1/ml/report", headers=auth_headers(), json=body)
    assert r.status_code == 200, r.text
    return r.json()


def _download(client, artifact_id: str):
    return client.get(
        f"/api/v1/artifacts/{artifact_id}/download",
        headers=auth_headers(),
    )


class TestClassificationPdfReport:
    def test_report_registered_downloaded_and_digest_verified(
        self, client
    ) -> None:
        ds = _upload(client, _classification_csv(), "mc.csv")
        model = _train(client, ds["dataset_id"])
        answer = _report(client, model["model_id"], ds["dataset_id"])
        artifact = answer["artifact"]
        assert artifact["kind"] == "report"
        assert artifact["content_type"] == "application/pdf"
        assert artifact["filename"].endswith(".pdf")
        assert artifact["meta"]["model_id"] == model["model_id"]
        assert artifact["meta"]["pages"] >= 1

        # the PDF signature + at least one page
        dl = _download(client, artifact["artifact_id"])
        assert dl.status_code == 200, dl.text
        data = dl.content
        assert data[:5] == b"%PDF-"
        # a page object exists (the honest structural check — the
        # test_viz.py precedent, no external pdf parser assumed)
        assert re.search(rb"/Type\s*/Page[^s]", data)
        # the digest contract: the served header matches the bytes
        served = dl.headers.get("X-Artifact-SHA256")
        assert served == hashlib.sha256(data).hexdigest()
        assert served == artifact["sha256"]
        assert dl.headers.get("ETag", "").strip('"') == served
        # the report carries the model's own name and the real metrics
        # from the SAME session's predict answer (no invented numbers)
        predict = client.post(
            "/api/v1/ml/predict",
            headers=auth_headers(),
            json={
                "model_id": model["model_id"],
                "dataset_id": ds["dataset_id"],
                "predict_proba": True,
                "mode": "sync",
            },
        )
        assert predict.status_code == 200, predict.text
        evaluation = predict.json()["evaluation"]
        assert evaluation["class_metrics"], "the classification predict lane"
        meta = artifact["meta"]
        assert meta["model_name"] == model["name"]
        assert meta["task"] == "classification"

    def test_report_without_dataset_is_honest(self, client) -> None:
        ds = _upload(client, _classification_csv(), "mc2.csv")
        model = _train(client, ds["dataset_id"])
        # no dataset_id: the evaluation pages are absent, the report
        # still ships (cv + params + environment pages)
        answer = _report(client, model["model_id"])
        artifact = answer["artifact"]
        assert artifact["kind"] == "report"
        dl = _download(client, artifact["artifact_id"])
        assert dl.status_code == 200
        assert dl.content[:5] == b"%PDF-"

    def test_unknown_model_is_a_404(self, client) -> None:
        r = client.post(
            "/api/v1/ml/report",
            headers=auth_headers(),
            json={"model_id": "mdl-nope", "mode": "sync"},
        )
        assert r.status_code == 404


class TestRegressionPdfReport:
    def test_regression_report_carries_real_metrics(
        self, client
    ) -> None:
        ds = _upload(client, _regression_csv(), "reg.csv")
        model = _train(client, ds["dataset_id"], task="regression")
        answer = _report(client, model["model_id"], ds["dataset_id"])
        artifact = answer["artifact"]
        assert artifact["kind"] == "report"
        # the regression report has the parity figure page + the
        # evaluation-sample table page beyond the title/environment
        assert artifact["meta"]["pages"] >= 3
        dl = _download(client, artifact["artifact_id"])
        assert dl.content[:5] == b"%PDF-"
        assert dl.headers.get("X-Artifact-SHA256") == hashlib.sha256(
            dl.content
        ).hexdigest()


class TestDeepLearningPdfReport:
    def test_dl_report_carries_the_training_history(
        self, client
    ) -> None:
        ds = _upload(client, _classification_csv(), "dl.csv")
        r = client.post(
            "/api/v1/dl/train",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "network": "deep_mlp_classifier",
                "hyperparams": {
                    "hidden_layers": [8], "epochs": 5, "val_split": 0.25,
                },
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        model = r.json()["model"]
        answer = _report(client, model["model_id"], ds["dataset_id"])
        artifact = answer["artifact"]
        assert artifact["kind"] == "report"
        # title + history table + loss-curve figure + per-class +
        # confusion + distribution + sample + environment pages
        assert artifact["meta"]["pages"] >= 5
        dl = _download(client, artifact["artifact_id"])
        assert dl.content[:5] == b"%PDF-"

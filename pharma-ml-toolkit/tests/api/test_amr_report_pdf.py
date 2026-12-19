"""The AMR export report's PDF artifact lane (part24 module 10 residue)."""

from __future__ import annotations

import hashlib

from fastapi.testclient import TestClient

from pharmaml.api import create_app


TEST_TOKEN = "test-session-token-amr-report-0123456789"


def _client() -> TestClient:
    app = create_app(token=TEST_TOKEN)
    tc = TestClient(app, base_url="http://127.0.0.1")
    tc.headers.update({"X-Session-Token": TEST_TOKEN})
    return tc


def test_export_report_registers_a_digest_verified_pdf_artifact():
    client = _client()
    assert client.post("/api/v1/amr/isolates/demo-cohort").status_code == 200
    r = client.post("/api/v1/amr/export/report")
    assert r.status_code == 200
    body = r.json()
    artifact = body["artifact"]
    assert artifact["kind"] == "report"
    assert artifact["filename"] == "amr-session-report.pdf"
    assert artifact["content_type"] == "application/pdf"
    assert artifact["meta"]["format"] == "pdf"
    assert artifact["meta"]["payload_sha256"] == body["sha256"]
    assert artifact["meta"]["n_isolates"] == 12
    assert "NOT a clinical diagnosis" in artifact["meta"]["boundary"]
    assert artifact["provenance"]["workflow"] == "bacteriology-amr"
    dl = client.get(artifact["download_url"])
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF")
    assert len(dl.content) == artifact["size_bytes"]
    assert hashlib.sha256(dl.content).hexdigest() == artifact["sha256"]


def test_export_report_pdf_lane_handles_an_empty_session():
    client = _client()
    r = client.post("/api/v1/amr/export/report")
    assert r.status_code == 200
    artifact = r.json()["artifact"]
    assert artifact["meta"]["n_isolates"] == 0
    assert client.get(artifact["download_url"]).content.startswith(b"%PDF")

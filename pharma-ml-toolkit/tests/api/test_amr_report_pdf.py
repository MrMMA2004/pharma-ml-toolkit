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


def test_export_report_en_lane_stays_byte_stable_under_the_locale_knob():
    """(part30 Phase 8) the locale parameter must not perturb the English PDF.

    The default call and the explicit ``locale="en"`` call render
    byte-identical documents for the same payload — the only byte the
    writes may differ in is fpdf2's ``/CreationDate`` stamp (second
    resolution, written by the library, not the lane), which is masked
    out before the comparison.
    """
    import re

    from pharmaml.amr.report import build_amr_pdf_report
    from pharmaml.api.routes.amr import RESEARCH_BOUNDARY
    from pharmaml.runtime.stores import ArtifactStore

    payload = {
        "report_type": "bacteriology-amr-session-export",
        "schema_version": "1",
        "generated_at": "2026-12-20T12:00:00+00:00",
        "engine_version": "1.1.0-part25-phase16",
        "boundary": RESEARCH_BOUNDARY,
        "manifest": {
            "n_isolates": 0,
            "n_interpretations": 0,
            "n_gene_call_sets": 0,
        },
        "sections": {"isolates": [], "interpretations": {}, "gene_calls": {}},
    }
    store_default = ArtifactStore()
    store_en = ArtifactStore()
    view_default = build_amr_pdf_report(payload, store_default, payload_sha256="b" * 64)
    view_en = build_amr_pdf_report(payload, store_en, payload_sha256="b" * 64, locale="en")

    def _pdf_bytes(store: ArtifactStore, view: dict) -> bytes:
        record = store.get(view["artifact_id"])
        assert record is not None
        return record.data

    def _mask_creation_date(data: bytes) -> bytes:
        # fpdf2 writes two time-seeded identity stamps the lane does not
        # control: the /CreationDate (second resolution) AND the trailer's
        # /ID pair (the document UUID hashed from content + the current
        # time — verified by a 1.2s-gap reproduction: the /ID flips while
        # the content bytes hold). Both are masked before the comparison.
        data = re.sub(rb"/CreationDate \(D:\d+Z\)", b"", data)
        return re.sub(rb"/ID \[<[0-9A-F]+><[0-9A-F]+>\]", b"", data)

    assert view_default["meta"]["locale"] == "en"
    assert view_en["meta"]["locale"] == "en"
    assert _mask_creation_date(_pdf_bytes(store_default, view_default)) == (
        _mask_creation_date(_pdf_bytes(store_en, view_en))
    )
    assert b"Vazirmatn" not in _pdf_bytes(store_default, view_default)

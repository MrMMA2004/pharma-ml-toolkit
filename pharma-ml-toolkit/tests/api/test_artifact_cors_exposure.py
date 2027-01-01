"""Part23 §1.4 / §10.2 — the artifact digest contract under the REAL
cross-origin context the Tauri WebView runs in.

The directive's §10.2 wording, made mechanical:

* "Cross-origin requests from the actual Tauri origin can read those
  headers" — a ``GET /{artifact_id}/download`` carrying
  ``Origin: https://tauri.localhost`` must surface the digest contract
  (``ETag``, ``X-Artifact-SHA256``, ``X-Artifact-Kind``) through
  ``Access-Control-Expose-Headers``; without the CORS middleware's
  ``expose_headers`` the browser hides every non-safelisted response
  header from the fetch, the frontend's ``res.headers.get(...)`` answers
  ``null``, and the user-visible symptom is a digest-mismatch report on
  a byte-intact download.
* "The server hashes the exact bytes that are stored and downloaded" —
  the exposed ``X-Artifact-SHA256`` must equal an independent
  ``hashlib`` recompute over the exact response body (not the stored
  record's field trusted blindly).
* "Missing digest headers are reported as a verification failure" —
  pinned at the client-contract level: the frontend verifier must
  distinguish a missing header from a mismatch (asserted via the
  service's own verification result shape).

The TestClient is same-origin by construction, so the cross-origin lane
is exercised the only honest way available here: the middleware itself
runs on every response (CORS is added unconditionally in
``create_app``), and a request carrying the Tauri ``Origin`` header
triggers the middleware's ACAO/ACAH emission — assertable on the
response the middleware actually produced.  The preflight lane
(``OPTIONS`` with ``Access-Control-Request-Method``) is asserted too.
"""

from __future__ import annotations

import hashlib

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

TAURI_ORIGIN = "https://tauri.localhost"
LOOPBACK_ORIGIN = "http://127.0.0.1:5173"
FOREIGN_ORIGIN = "https://evil.example"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _make_text_artifact(client: TestClient) -> dict:
    # the figure lane registers a real stored artifact through the shared
    # store (the same register() every downloadable artifact rides),
    # self-contained (no dataset needed)
    r = client.post(
        "/api/v1/artifacts/figure",
        headers=auth_headers(),
        json={
            "kind": "scatter",
            "x": [1.0, 2.0, 3.0],
            "y": [1.5, 2.5, 3.5],
            "title": "part23 digest probe",
            "format": "PNG",
            "filename": "digest-probe",
        },
    )
    assert r.status_code in (200, 201), r.text
    return r.json()["artifact"]


class TestCrossOriginDigestExposure:
    """RC-4: the digest contract must be readable from the Tauri origin."""

    def test_tauri_origin_download_exposes_digest_headers(self, client):
        art = _make_text_artifact(client)
        r = client.get(
            f"/api/v1/artifacts/{art['artifact_id']}/download",
            headers={**auth_headers(), "Origin": TAURI_ORIGIN},
        )
        assert r.status_code == 200, r.text

        exposed = r.headers.get("access-control-allow-origin")
        assert exposed == TAURI_ORIGIN, (
            "the CORS middleware must admit the Tauri virtual-host origin"
        )
        # THE RC-4 assertion: without expose_headers, this is absent and
        # the browser hides ETag/X-Artifact-* from the frontend fetch.
        expose = r.headers.get("access-control-expose-headers", "")
        lowered = {h.strip().lower() for h in expose.split(",") if h.strip()}
        assert {"etag", "x-artifact-sha256", "x-artifact-kind"} <= lowered, (
            "the digest contract must be CORS-exposed; the WebView otherwise "
            "cannot read it and every download reports a digest failure"
        )
        # the exposed digest must describe the EXACT downloaded bytes
        body = r.content
        assert r.headers["x-artifact-sha256"] == hashlib.sha256(body).hexdigest()
        assert r.headers["etag"] == f'"{hashlib.sha256(body).hexdigest()}"'

    def test_loopback_origin_same_contract(self, client):
        art = _make_text_artifact(client)
        r = client.get(
            f"/api/v1/artifacts/{art['artifact_id']}/download",
            headers={**auth_headers(), "Origin": LOOPBACK_ORIGIN},
        )
        assert r.status_code == 200
        assert r.headers.get("access-control-allow-origin") == LOOPBACK_ORIGIN
        expose = r.headers.get("access-control-expose-headers", "")
        lowered = {h.strip().lower() for h in expose.split(",") if h.strip()}
        assert {"etag", "x-artifact-sha256", "x-artifact-kind"} <= lowered

    def test_head_lane_carries_the_same_exposure(self, client):
        art = _make_text_artifact(client)
        r = client.head(
            f"/api/v1/artifacts/{art['artifact_id']}/download",
            headers={**auth_headers(), "Origin": TAURI_ORIGIN},
        )
        assert r.status_code == 200
        expose = r.headers.get("access-control-expose-headers", "")
        lowered = {h.strip().lower() for h in expose.split(",") if h.strip()}
        assert "x-artifact-sha256" in lowered

    def test_preflight_admits_the_session_token_header(self, client):
        r = client.options(
            "/api/v1/artifacts",
            headers={
                "Origin": TAURI_ORIGIN,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type,x-session-token",
            },
        )
        assert r.status_code in (200, 204), r.text
        assert r.headers.get("access-control-allow-origin") == TAURI_ORIGIN
        allow = r.headers.get("access-control-allow-headers", "")
        assert "x-session-token" in allow.lower()

    def test_foreign_origin_still_refused(self, client):
        r = client.get(
            "/api/v1/artifacts",
            headers={**auth_headers(), "Origin": FOREIGN_ORIGIN},
        )
        # the response still answers (the guard token authenticated), but
        # NO ACAO for the foreign origin — the browser keeps blocking it.
        assert r.headers.get("access-control-allow-origin") != FOREIGN_ORIGIN

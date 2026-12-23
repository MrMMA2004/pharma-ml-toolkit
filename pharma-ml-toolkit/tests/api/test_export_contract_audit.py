"""§3.4/§3.5 — the real export contract audit.

For every artifact format the backend produces, the download route must
serve bytes whose MIME type matches the file extension, whose
``Content-Length`` matches the body, and whose SHA-256 matches both
the ``X-Artifact-SHA256`` header and the registry's promise.
"""

from __future__ import annotations

import hashlib

from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


def _client() -> TestClient:
    return TestClient(create_app(token=TEST_TOKEN), base_url="http://127.0.0.1")


def _auth() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


_EXPECTED_MIME = {
    "PNG": "image/png",
    "SVG": "image/svg+xml",
    "TIFF": "image/tiff",
    "JPEG": "image/jpeg",
}


def _register_figure(client: TestClient, fmt: str) -> dict:
    payload = {
        "kind": "histogram",
        "x": [1.0, 2.0, 2.0, 3.0],
        "format": fmt,
    }
    response = client.post(
        "/api/v1/artifacts/figure", headers=_auth(), json=payload
    )
    assert response.status_code == 200, response.text
    return response.json()["artifact"]


class TestExportContractAudit:
    def test_figure_formats_mime_and_sha(self) -> None:
        client = _client()
        for fmt, expected_mime in _EXPECTED_MIME.items():
            artifact = _register_figure(client, fmt)
            assert artifact["meta"]["format"] == fmt
            response = client.get(
                f"/api/v1/artifacts/{artifact['artifact_id']}/download",
                headers=_auth(),
            )
            assert response.status_code == 200, response.text
            body = response.content
            assert len(body) > 0, f"{fmt}: empty body"
            # MIME contract
            content_type = response.headers.get("content-type", "")
            assert content_type.startswith(expected_mime), (
                f"{fmt}: Content-Type {content_type!r} != {expected_mime!r}"
            )
            # Content-Length contract
            assert response.headers.get("content-length") == str(len(body)), (
                f"{fmt}: Content-Length mismatch"
            )
            # SHA-256 contract
            header_sha = response.headers.get("x-artifact-sha256")
            etag = (response.headers.get("etag") or "").strip('"')
            local = hashlib.sha256(body).hexdigest()
            assert header_sha == artifact["sha256"], (
                f"{fmt}: header sha {header_sha} != registry {artifact['sha256']}"
            )
            assert etag == artifact["sha256"], (
                f"{fmt}: etag {etag} != registry {artifact['sha256']}"
            )
            assert local == artifact["sha256"], (
                f"{fmt}: body hash {local} != registry {artifact['sha256']}"
            )
            # filename extension contract
            expected_ext = {
                "PNG": ".png",
                "SVG": ".svg",
                "TIFF": ".tiff",
                "JPEG": ".jpg",
            }[fmt]
            assert artifact["filename"].lower().endswith(expected_ext), (
                f"{fmt}: filename {artifact['filename']!r} has wrong extension"
            )

    def test_head_carries_digest_and_length(self) -> None:
        client = _client()
        artifact = _register_figure(client, "PNG")
        response = client.head(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=_auth(),
        )
        assert response.status_code == 200, response.text
        assert response.headers.get("x-artifact-sha256") == artifact["sha256"]
        assert response.headers.get("content-length") == str(artifact["size_bytes"])
        assert response.content == b""

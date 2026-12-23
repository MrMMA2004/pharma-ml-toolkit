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


def _load_demo(client: TestClient, sample_id: str = "walkthrough-classification") -> dict:
    r = client.post(
        f"/api/v1/samples/{sample_id}/load", headers=_auth()
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


def _train_sync(client: TestClient, dataset_id: str) -> dict:
    payload = {
        "dataset_id": dataset_id,
        "model": "logistic_regression",
        "task": "classification",
        "tune": False,
        "cv": 2,
        "n_jobs": 1,
        "mode": "sync",
    }
    r = client.post("/api/v1/ml/train", headers=_auth(), json=payload)
    assert r.status_code == 200, r.text
    return r.json()


class TestExportContractAuditTable:
    _TABLE_MIME = {
        "csv": "text/csv",
        "tsv": "text/tab-separated-values",
        "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }

    def _register_table(self, client: TestClient, dataset_id: str, fmt: str) -> dict:
        r = client.post(
            "/api/v1/artifacts/table",
            headers=_auth(),
            json={"dataset_id": dataset_id, "format": fmt},
        )
        assert r.status_code == 200, r.text
        return r.json()["artifact"]

    def test_table_formats_mime_and_sha(self) -> None:
        client = _client()
        dataset = _load_demo(client)
        for fmt, expected_mime in self._TABLE_MIME.items():
            artifact = self._register_table(client, dataset["dataset_id"], fmt)
            response = client.get(
                f"/api/v1/artifacts/{artifact['artifact_id']}/download",
                headers=_auth(),
            )
            assert response.status_code == 200, response.text
            body = response.content
            assert len(body) > 0, f"{fmt}: empty body"
            content_type = response.headers.get("content-type", "")
            assert content_type.startswith(expected_mime), (
                f"{fmt}: Content-Type {content_type!r} != {expected_mime!r}"
            )
            assert response.headers.get("content-length") == str(len(body)), (
                f"{fmt}: Content-Length mismatch"
            )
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
            expected_ext = {"csv": ".csv", "tsv": ".tsv", "xlsx": ".xlsx"}[fmt]
            assert artifact["filename"].lower().endswith(expected_ext), (
                f"{fmt}: filename {artifact['filename']!r} has wrong extension"
            )


class TestExportContractAuditModel:
    def test_model_artifact_mime_and_sha(self) -> None:
        client = _client()
        dataset = _load_demo(client)
        trained = _train_sync(client, dataset["dataset_id"])
        model_id = trained["model"]["model_id"]
        r = client.post(
            "/api/v1/artifacts/model",
            headers=_auth(),
            json={"model_id": model_id},
        )
        assert r.status_code == 200, r.text
        artifact = r.json()["artifact"]
        assert artifact["kind"] == "model"
        assert artifact["filename"].endswith(".joblib")
        response = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=_auth(),
        )
        assert response.status_code == 200, response.text
        body = response.content
        assert len(body) > 0, "model: empty body"
        content_type = response.headers.get("content-type", "")
        assert content_type.startswith("application/octet-stream"), (
            f"model: Content-Type {content_type!r}"
        )
        assert response.headers.get("content-length") == str(len(body)), (
            "model: Content-Length mismatch"
        )
        header_sha = response.headers.get("x-artifact-sha256")
        etag = (response.headers.get("etag") or "").strip('"')
        local = hashlib.sha256(body).hexdigest()
        assert header_sha == artifact["sha256"], (
            f"model: header sha {header_sha} != registry {artifact['sha256']}"
        )
        assert etag == artifact["sha256"], (
            f"model: etag {etag} != registry {artifact['sha256']}"
        )
        assert local == artifact["sha256"], (
            f"model: body hash {local} != registry {artifact['sha256']}"
        )

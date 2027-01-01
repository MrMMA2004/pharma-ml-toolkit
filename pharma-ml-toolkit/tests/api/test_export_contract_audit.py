"""§3.4/§3.5 — the real export contract audit.

For every artifact format the backend produces, the download route must
serve bytes whose MIME type matches the file extension, whose
``Content-Length`` matches the body, and whose SHA-256 matches both
the ``X-Artifact-SHA256`` header and the registry's promise.
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import zipfile
from typing import ClassVar

import joblib
import openpyxl
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.content_types import CONTENT_TYPES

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

    def test_conditional_get_answers_304_for_matching_etag(self) -> None:
        client = _client()
        artifact = _register_figure(client, "PNG")
        url = f"/api/v1/artifacts/{artifact['artifact_id']}/download"
        first = client.get(url, headers=_auth())
        assert first.status_code == 200, first.text
        etag = first.headers["etag"]
        cached = client.get(url, headers={**_auth(), "If-None-Match": etag})
        assert cached.status_code == 304, cached.text
        assert cached.content == b""
        assert cached.headers.get("x-artifact-sha256") == artifact["sha256"]
        # a mismatched ETag still serves the full body
        fresh = client.get(
            url, headers={**_auth(), "If-None-Match": '"deadbeef"'}
        )
        assert fresh.status_code == 200, fresh.text
        assert fresh.content == first.content

    def test_download_records_the_digest_in_the_audit_trail(self) -> None:
        client = _client()
        artifact = _register_figure(client, "PNG")
        response = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=_auth(),
        )
        assert response.status_code == 200, response.text
        audit = client.get(
            "/api/v1/audit",
            headers=_auth(),
            params={
                "event_type": "artifact.download",
                "subject_id": artifact["artifact_id"],
            },
        )
        assert audit.status_code == 200, audit.text
        events = audit.json()["events"]
        assert events, "the download must write an artifact.download audit row"
        event = events[0]
        assert event["subject_id"] == artifact["artifact_id"]
        assert event["detail"]["sha256"] == artifact["sha256"]
        assert event["detail"]["kind"] == "figure"

    def test_tampered_stored_bytes_are_refused(self) -> None:
        client = _client()
        artifact = _register_figure(client, "PNG")
        record = client.app.state.artifact_store.get(artifact["artifact_id"])
        assert record is not None
        record.data = b"tampered-bytes"
        response = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=_auth(),
        )
        assert response.status_code == 500, response.text
        assert "integrity" in response.text.lower()

    def test_unsafe_filename_is_sanitised_in_content_disposition(self) -> None:
        client = _client()
        r = client.post(
            "/api/v1/artifacts/figure",
            headers=_auth(),
            json={
                "kind": "histogram",
                "x": [1.0, 2.0, 2.0, 3.0],
                "format": "PNG",
                "filename": 'evil"\r\nX-Injected: 1',
            },
        )
        assert r.status_code == 200, r.text
        artifact = r.json()["artifact"]
        response = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=_auth(),
        )
        assert response.status_code == 200, response.text
        disposition = response.headers.get("content-disposition", "")
        assert "\r" not in disposition and "\n" not in disposition
        assert "x-injected" not in response.headers

    def test_catalog_formats_are_covered_by_the_mime_registry(self) -> None:
        client = _client()
        catalog = client.get(
            "/api/v1/visualization/catalog", headers=_auth()
        )
        assert catalog.status_code == 200, catalog.text
        for family in catalog.json()["families"]:
            for fmt in family["formats"]:
                if fmt == "HTML":
                    continue
                if family["family"] == "table":
                    assert fmt in {
                        **TestExportContractAuditTable._TABLE_MIME,
                        **TestExportContractAuditTable._VIS_TABLE_MIME,
                    }, f"table format {fmt!r} is not audited"
                else:
                    assert fmt in _EXPECTED_MIME, (
                        f"{family['family']} format {fmt!r} is not audited"
                    )
        # the shared registry matches the audit's expected MIME types
        for fmt, ext in {
            "PNG": ".png",
            "SVG": ".svg",
            "TIFF": ".tiff",
            "JPEG": ".jpg",
        }.items():
            assert CONTENT_TYPES[ext] == _EXPECTED_MIME[fmt]
        for fmt, expected in {
            **TestExportContractAuditTable._TABLE_MIME,
            **TestExportContractAuditTable._VIS_TABLE_MIME,
        }.items():
            assert CONTENT_TYPES[f".{fmt}"].startswith(expected)

    def test_visualization_table_markdown_json_html_contract(self) -> None:
        client = _client()
        rows = [{"name": "a", "value": 1.0}, {"name": "b", "value": 2.0}]
        for fmt, expected_mime in TestExportContractAuditTable._VIS_TABLE_MIME.items():
            r = client.post(
                "/api/v1/visualization/table",
                headers=_auth(),
                json={"rows": rows, "format": fmt, "filename": "vis-table"},
            )
            assert r.status_code == 200, r.text
            artifact = r.json()["artifact"]
            response = client.get(
                f"/api/v1/artifacts/{artifact['artifact_id']}/download",
                headers=_auth(),
            )
            assert response.status_code == 200, response.text
            body = response.content
            assert len(body) > 0
            assert response.headers.get("content-type", "").startswith(
                expected_mime
            )
            assert (
                response.headers.get("content-length") == str(len(body))
            )
            assert (
                hashlib.sha256(body).hexdigest() == artifact["sha256"]
            )
            if fmt == "json":
                import json as _json

                assert _json.loads(body.decode("utf-8"))
            elif fmt == "md":
                assert b"|" in body
            else:
                assert b"<" in body

    def _assert_download_audited(
        self, client: TestClient, artifact: dict, kind: str
    ) -> None:
        audit = client.get(
            "/api/v1/audit",
            headers=_auth(),
            params={
                "event_type": "artifact.download",
                "subject_id": artifact["artifact_id"],
            },
        )
        assert audit.status_code == 200, audit.text
        events = audit.json()["events"]
        assert events, f"{kind}: the download must write an audit row"
        assert events[0]["detail"]["sha256"] == artifact["sha256"]
        assert events[0]["detail"]["kind"] == kind

    def test_table_and_model_downloads_are_audited_and_tamper_refused(
        self,
    ) -> None:
        client = _client()
        dataset = _load_demo(client)
        table = TestExportContractAuditTable()._register_table(
            client, dataset["dataset_id"], "csv"
        )
        r = client.get(
            f"/api/v1/artifacts/{table['artifact_id']}/download",
            headers=_auth(),
        )
        assert r.status_code == 200, r.text
        self._assert_download_audited(client, table, "table")
        record = client.app.state.artifact_store.get(table["artifact_id"])
        assert record is not None
        record.data = b"tampered"
        refused = client.get(
            f"/api/v1/artifacts/{table['artifact_id']}/download",
            headers=_auth(),
        )
        assert refused.status_code == 500, refused.text

        trained = _train_sync(client, dataset["dataset_id"])
        model_id = trained["model"]["model_id"]
        created = client.post(
            "/api/v1/artifacts/model",
            headers=_auth(),
            json={"model_id": model_id},
        )
        assert created.status_code == 200, created.text
        model = created.json()["artifact"]
        r = client.get(
            f"/api/v1/artifacts/{model['artifact_id']}/download",
            headers=_auth(),
        )
        assert r.status_code == 200, r.text
        self._assert_download_audited(client, model, "model")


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
    _TABLE_MIME: ClassVar[dict[str, str]] = {
        "csv": "text/csv",
        "tsv": "text/tab-separated-values",
        "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }
    # the visualization table route serves the rendered lane's three
    # additional formats (the catalog advertises all six)
    _VIS_TABLE_MIME: ClassVar[dict[str, str]] = {
        "md": "text/markdown",
        "json": "application/json",
        "html": "text/html",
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
            # round-trip: the bytes are a valid table of the declared format
            if fmt == "csv":
                parsed = list(csv.DictReader(io.StringIO(body.decode("utf-8"))))
                assert len(parsed) > 0
            elif fmt == "tsv":
                parsed = list(
                    csv.DictReader(
                        io.StringIO(body.decode("utf-8")), delimiter="\t"
                    )
                )
                assert len(parsed) > 0
            else:
                book = openpyxl.load_workbook(io.BytesIO(body))
                sheet = book.active
                rows = list(sheet.iter_rows(values_only=True))
                assert len(rows) >= 2, "xlsx must carry a header and at least one row"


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
        # round-trip: the bytes load as the standard joblib bundle
        bundle = joblib.load(io.BytesIO(body))
        assert isinstance(bundle, dict) and bundle


def _bundle_zip(client: TestClient) -> bytes:
    r = client.post(
        "/api/v1/artifacts/export-bundle", headers=_auth(), json={}
    )
    assert r.status_code == 200, r.text
    artifact = r.json()["artifact"]
    download = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=_auth(),
    )
    assert download.status_code == 200, download.text
    return download.content


def _make_bundle_zip(manifest: dict, files: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "manifest.json", json.dumps(manifest, indent=2, sort_keys=True)
        )
        for path, payload in files.items():
            archive.writestr(path, payload)
    return buffer.getvalue()


class TestBundleImport:
    def test_import_restores_artifacts_with_digests_and_provenance(self) -> None:
        source = _client()
        figure = _register_figure(source, "PNG")
        dataset = _load_demo(source)
        table = TestExportContractAuditTable()._register_table(
            source, dataset["dataset_id"], "csv"
        )
        payload = _bundle_zip(source)

        target = _client()
        r = target.post(
            "/api/v1/artifacts/import-bundle",
            headers=_auth(),
            files={
                "file": ("results.zip", io.BytesIO(payload), "application/zip")
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["count"] == 2
        kinds = {row["kind"] for row in body["imported"]}
        assert kinds == {"figure", "table"}
        shas = {row["sha256"] for row in body["imported"]}
        assert shas == {figure["sha256"], table["sha256"]}
        for row in body["imported"]:
            download = target.get(
                f"/api/v1/artifacts/{row['artifact_id']}/download",
                headers=_auth(),
            )
            assert download.status_code == 200, download.text
            assert hashlib.sha256(download.content).hexdigest() == row["sha256"]
            assert row["provenance"].get("dataset_id") == dataset["dataset_id"] or (
                row["kind"] == "figure"
            )

    def test_import_rejects_a_tampered_digest(self) -> None:
        client = _client()
        manifest = {
            "schema": "pharmaml-artifact-bundle/1",
            "artifacts": [
                {
                    "archive_path": "artifacts/art-1/a.txt",
                    "filename": "a.txt",
                    "kind": "figure",
                    "content_type": "text/plain",
                    "size_bytes": 3,
                    "sha256": "0" * 64,
                    "meta": {},
                    "provenance": {},
                }
            ],
        }
        payload = _make_bundle_zip(manifest, {"artifacts/art-1/a.txt": b"abc"})
        r = client.post(
            "/api/v1/artifacts/import-bundle",
            headers=_auth(),
            files={
                "file": ("tampered.zip", io.BytesIO(payload), "application/zip")
            },
        )
        assert r.status_code == 422, r.text
        assert "sha256" in r.text

    def test_import_rejects_a_decompression_bomb_by_declared_size(self) -> None:
        client = _client()
        declared = 257 * 1024 * 1024
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
            info = zipfile.ZipInfo("artifacts/art-bomb/big.bin")
            info.compress_type = zipfile.ZIP_DEFLATED
            with archive.open(info, "w") as handle:
                chunk = b"\0" * (1024 * 1024)
                for _ in range(257):
                    handle.write(chunk)
            manifest = {
                "schema": "pharmaml-artifact-bundle/1",
                "artifacts": [
                    {
                        "archive_path": "artifacts/art-bomb/big.bin",
                        "filename": "big.bin",
                        "kind": "figure",
                        "content_type": "application/octet-stream",
                        "size_bytes": declared,
                        "sha256": "0" * 64,
                        "meta": {},
                        "provenance": {},
                    }
                ],
            }
            archive.writestr("manifest.json", json.dumps(manifest))
        r = client.post(
            "/api/v1/artifacts/import-bundle",
            headers=_auth(),
            files={
                "file": ("bomb.zip", io.BytesIO(buffer.getvalue()), "application/zip")
            },
        )
        assert r.status_code == 422, r.text
        assert "byte cap" in r.text

    def test_import_rejects_path_traversal(self) -> None:
        client = _client()
        manifest = {
            "schema": "pharmaml-artifact-bundle/1",
            "artifacts": [
                {
                    "archive_path": "../evil.txt",
                    "filename": "evil.txt",
                    "kind": "figure",
                    "content_type": "text/plain",
                    "size_bytes": 3,
                    "sha256": hashlib.sha256(b"abc").hexdigest(),
                    "meta": {},
                    "provenance": {},
                }
            ],
        }
        payload = _make_bundle_zip(manifest, {"../evil.txt": b"abc"})
        r = client.post(
            "/api/v1/artifacts/import-bundle",
            headers=_auth(),
            files={"file": ("evil.zip", io.BytesIO(payload), "application/zip")},
        )
        assert r.status_code == 422, r.text
        assert "unsafe" in r.text


class TestExportBundle:
    def test_one_click_bundle_carries_artifacts_and_manifest(self) -> None:
        client = _client()
        figure = _register_figure(client, "PNG")
        dataset = _load_demo(client)
        table = TestExportContractAuditTable()._register_table(
            client, dataset["dataset_id"], "csv"
        )
        r = client.post(
            "/api/v1/artifacts/export-bundle",
            headers=_auth(),
            json={"filename": "my results"},
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["artifact_count"] >= 2
        artifact = payload["artifact"]
        assert artifact["kind"] == "export-bundle"
        assert artifact["filename"] == "my_results.zip"
        assert artifact["content_type"] == "application/zip"
        download = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=_auth(),
        )
        assert download.status_code == 200, download.text
        assert download.headers["content-type"].startswith("application/zip")
        assert hashlib.sha256(download.content).hexdigest() == artifact["sha256"]
        with zipfile.ZipFile(io.BytesIO(download.content)) as archive:
            names = set(archive.namelist())
            assert "manifest.json" in names
            manifest = json.loads(archive.read("manifest.json"))
            assert manifest["schema"] == "pharmaml-artifact-bundle/1"
            by_id = {row["artifact_id"]: row for row in manifest["artifacts"]}
            for record in (figure, table):
                assert record["artifact_id"] in by_id
                row = by_id[record["artifact_id"]]
                assert row["sha256"] == record["sha256"]
                assert row["archive_path"] in names
                assert hashlib.sha256(
                    archive.read(row["archive_path"])
                ).hexdigest() == record["sha256"]
            assert all(
                row["kind"] != "export-bundle"
                for row in manifest["artifacts"]
            )

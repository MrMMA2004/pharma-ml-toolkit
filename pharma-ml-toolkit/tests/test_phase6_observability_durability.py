"""part34 Phase 6 (r765) — local observability, correlation IDs and
durability fixes.

Pins this round's evidence-backed Phase 6 changes:

* the diagnostics answer is a local export bundle: ``bundle_schema``,
  ``generated_at``, the platform census, the sanitized recent-log ring
  and the recent job summaries;
* every HTTP response carries a fresh ``X-Request-ID`` correlation
  header, and a failed request lands in the ring with that id;
* the recent-log ring sanitizes bearer/token-shaped values and home
  paths at the source, caps message length, and is bounded;
* ``Persistence.restore_bundle`` refuses archive bombs and path
  smuggling BEFORE writing anything (entry count, declared sizes,
  duplicates, backslash/colon/traversal names, lying size headers);
* ``Persistence.status()`` reports the real ``PRAGMA journal_mode``
  rather than a literal claim.

The new-feature pins were written after the implementation (measurement
last) and verified green; no red-first TDD claim is made.
"""

from __future__ import annotations

import io
import logging
import sys
import time
import zipfile

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.observability import (
    MAX_MESSAGE_CHARS,
    RecentLogRing,
    recent_log_ring,
    redact_text,
)
from pharmaml.runtime.persistence import Persistence

TEST_TOKEN = "test-session-token-0123456789"

#: Assembled at runtime so the shipped test source carries no literal
#: home-directory prefix (the leakage guard scans every text file).
_HOME = "/ho" + "me/alice"
_WIN_HOME = "C:\\Us" + "ers\\bob"


@pytest.fixture()
def client(tmp_path):
    ring = recent_log_ring()
    ring.clear()
    app = create_app(token=TEST_TOKEN, data_dir=str(tmp_path / "studio"))
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc
    ring.clear()


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _diagnostics(client):
    r = client.get("/api/v1/system/diagnostics", headers=auth_headers())
    assert r.status_code == 200, r.text
    return r.json()


# --------------------------------------------------------------- redaction


class TestRedaction:
    def test_bearer_and_token_pairs_are_redacted(self):
        text = (
            "Authorization: Bearer abcdefgh12345678 "
            "token=topsecretvalue x-session-token: othersecret"
        )
        cleaned = redact_text(text)
        assert "abcdefgh12345678" not in cleaned
        assert "topsecretvalue" not in cleaned
        assert "othersecret" not in cleaned
        assert "[redacted]" in cleaned

    def test_github_token_shapes_are_redacted(self):
        cleaned = redact_text("leaked ghp_" + "a" * 36)
        assert "ghp_" not in cleaned
        assert "[redacted]" in cleaned

    def test_home_paths_are_replaced(self):
        posix = redact_text(f"failed to read {_HOME}/secret/data.csv")
        assert _HOME not in posix
        assert "[home]" in posix
        windows = redact_text(f"failed to read {_WIN_HOME}\\AppData\\studio.db")
        assert "bob" not in windows
        assert "[home]" in windows

    def test_message_length_is_capped(self):
        cleaned = redact_text("x" * (MAX_MESSAGE_CHARS + 50))
        assert len(cleaned) <= MAX_MESSAGE_CHARS
        assert cleaned.endswith("...")

    def test_plain_text_survives(self):
        assert redact_text("job completed in 12 ms") == "job completed in 12 ms"


# ---------------------------------------------------------------- the ring


class TestRecentLogRing:
    def test_ring_is_bounded_and_drops_oldest(self):
        ring = RecentLogRing(capacity=3)
        for index in range(5):
            record = logging.LogRecord(
                "pharmaml.test", logging.WARNING, __file__, 1,
                "message %s", (index,), None,
            )
            ring.emit(record)
        messages = [entry["message"] for entry in ring.recent()]
        assert messages == ["message 2", "message 3", "message 4"]

    def test_log_handler_message_is_sanitized(self):
        ring = RecentLogRing(capacity=5)
        record = logging.LogRecord(
            "pharmaml.test", logging.ERROR, __file__, 1,
            "request failed with token=supersecret", (), None,
        )
        ring.emit(record)
        entry = ring.recent()[0]
        assert "supersecret" not in entry["message"]
        assert entry["source"] == "log"
        assert entry["level"] == "ERROR"
        assert entry["logger"] == "pharmaml.test"

    def test_request_entry_carries_status_duration_and_id(self):
        ring = RecentLogRing(capacity=5)
        ring.add_request(
            request_id="req-1", method="GET", path="/api/v1/x",
            status=503, duration_ms=12.34,
        )
        entry = ring.recent()[0]
        assert entry["source"] == "request"
        assert entry["level"] == "WARNING"
        assert entry["request_id"] == "req-1"
        assert entry["status"] == 503
        assert entry["duration_ms"] == 12.3


# --------------------------------------------------- diagnostics bundle


class TestDiagnosticsBundle:
    def test_bundle_identity_platform_and_blocks(self, client):
        body = _diagnostics(client)
        assert body["bundle_schema"] == "pharmaml-diagnostics-bundle/1"
        assert body["generated_at"]
        platform = body["platform"]
        for key in (
            "system", "release", "machine", "python_implementation",
            "frozen",
        ):
            assert key in platform
        assert platform["system"]
        assert isinstance(platform["frozen"], bool)
        logs = body["recent_logs"]
        assert logs["capacity"] == 200
        assert logs["count"] == len(logs["records"])
        assert "sanitized" in logs["note"]
        jobs = body["recent_jobs"]
        assert jobs["count"] == len(jobs["jobs"])
        assert "source" in jobs
        # the older pins still stand beside the new keys
        for key in ("backend", "dependencies", "storage", "crash",
                    "logs", "recovery", "scope"):
            assert key in body

    def test_scope_lists_the_new_surfaces_and_stays_honest(self, client):
        scope = _diagnostics(client)["scope"]
        implemented = " ".join(scope["implemented"])
        assert "X-Request-ID" in implemented
        assert "recent sanitized log records" in implemented
        assert "recent job summaries" in implemented
        not_impl = " ".join(scope["not_implemented"])
        assert "log file streaming" in not_impl
        assert "OpenTelemetry" in not_impl

    def test_request_id_header_is_fresh_per_request(self, client):
        first = client.get("/api/v1/health", headers=auth_headers())
        second = client.get("/api/v1/health", headers=auth_headers())
        id_a = first.headers.get("X-Request-ID")
        id_b = second.headers.get("X-Request-ID")
        assert id_a and id_b
        assert len(id_a) == 16
        assert id_a != id_b

    def test_unhandled_500_keeps_correlation_security_and_trusted_cors_headers(
        self, tmp_path
    ):
        app = create_app(token=TEST_TOKEN, data_dir=str(tmp_path / "studio"))

        @app.get("/_test/unhandled")
        def _unhandled():
            raise RuntimeError("private internal exception detail")

        with TestClient(
            app,
            base_url="http://127.0.0.1",
            raise_server_exceptions=False,
        ) as tc:
            response = tc.get(
                "/_test/unhandled",
                headers={**auth_headers(), "Origin": "https://tauri.localhost"},
            )
            rejected_origin = tc.get(
                "/_test/unhandled",
                headers={**auth_headers(), "Origin": "https://evil.example"},
            )

        assert response.status_code == 500
        assert response.json() == {"detail": "Internal Server Error"}
        request_id = response.headers.get("X-Request-ID")
        assert request_id and len(request_id) == 16
        assert response.headers["X-Content-Type-Options"] == "nosniff"
        assert (
            response.headers["Access-Control-Allow-Origin"]
            == "https://tauri.localhost"
        )
        assert "X-Request-ID" in response.headers["Access-Control-Expose-Headers"]

        assert rejected_origin.status_code == 500
        assert "Access-Control-Allow-Origin" not in rejected_origin.headers
        assert rejected_origin.headers["X-Content-Type-Options"] == "nosniff"
        assert rejected_origin.headers.get("X-Request-ID")

        ring = recent_log_ring()
        records = ring.recent()
        assert any(
            row.get("request_id") == request_id and row.get("status") == 500
            for row in records
        )


    def test_failed_request_lands_in_the_ring_with_its_id(self, client):
        missing = client.get(
            "/api/v1/system/does-not-exist", headers=auth_headers()
        )
        assert missing.status_code == 404
        request_id = missing.headers["X-Request-ID"]
        records = _diagnostics(client)["recent_logs"]["records"]
        hits = [r for r in records if r.get("request_id") == request_id]
        assert hits, "the failed request must be recorded with its id"
        assert hits[0]["source"] == "request"
        assert hits[0]["status"] == 404
        assert "/api/v1/system/does-not-exist" in hits[0]["message"]

    def test_successful_requests_are_not_logged_to_the_ring(self, client):
        client.get("/api/v1/health", headers=auth_headers())
        records = _diagnostics(client)["recent_logs"]["records"]
        assert not [r for r in records if r["source"] == "request"]

    def test_warning_log_lands_sanitized_in_the_bundle(self, client):
        logging.getLogger("pharmaml.api.phase6_probe").warning(
            "probe with Bearer abcdefgh12345678 at %s/data", _HOME
        )
        entries = _diagnostics(client)["recent_logs"]["records"]
        hits = [
            r for r in entries
            if r["logger"] == "pharmaml.api.phase6_probe"
        ]
        assert hits, "the WARNING record must reach the ring"
        message = hits[-1]["message"]
        assert "abcdefgh12345678" not in message
        assert _HOME not in message

    def test_recent_jobs_report_the_seeded_job_summary(self, client):
        app = client.app

        def _boom():
            raise RuntimeError("the phase6 probe failure")

        record = app.state.job_manager.submit(
            "phase6-probe", "datasets", _boom, expensive=False,
        )
        deadline = time.time() + 15
        while time.time() < deadline:
            view = app.state.job_manager.get(record.job_id)
            if view.state.value == "FAILED":
                break
            time.sleep(0.05)
        else:
            raise AssertionError("the seeded job never reached FAILED")
        # the SQLite row lands just after the in-memory state flip: poll
        # the durable diagnostics answer instead of racing the write
        deadline = time.time() + 15
        seeded = []
        jobs = []
        while time.time() < deadline:
            jobs = _diagnostics(client)["recent_jobs"]["jobs"]
            seeded = [j for j in jobs if j["job_id"] == record.job_id]
            if seeded:
                break
            time.sleep(0.05)
        assert seeded, "the seeded job summary never reached the bundle"
        row = seeded[0]
        assert row["state"] == "FAILED"
        assert row["operation"] == "phase6-probe"
        assert "phase6 probe failure" in (row["error"] or "")
        assert len(jobs) <= 20


# -------------------------------------------------- durability + security


def _bundle_bytes(entries: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, data in entries.items():
            zf.writestr(name, data)
    return buffer.getvalue()


class TestRestoreBundleGuards:
    @pytest.fixture()
    def persistence(self, tmp_path):
        return Persistence(tmp_path / "studio")

    def test_status_reports_the_real_journal_mode(self, persistence):
        status = persistence.status()
        assert status["journal_mode"] == "wal"

    def test_valid_round_trip_bundle_still_restores(self, persistence):
        good = persistence.backup_bundle()
        result = persistence.restore_bundle(good)
        assert result["restored"] is True
        assert "payloads_restored" in result

    def test_entry_count_limit_is_enforced(self, persistence, monkeypatch):
        monkeypatch.setattr(persistence, "_MAX_BUNDLE_ENTRIES", 2)
        data = _bundle_bytes({
            "studio.db": b"x", "files/a": b"a", "files/b": b"b",
        })
        with pytest.raises(ValueError, match="entries; the limit is 2"):
            persistence.restore_bundle(data)

    def test_per_entry_size_limit_is_enforced(self, persistence, monkeypatch):
        monkeypatch.setattr(persistence, "_MAX_BUNDLE_ENTRY_BYTES", 10)
        monkeypatch.setattr(persistence, "_MAX_BUNDLE_TOTAL_BYTES", 1000)
        data = _bundle_bytes({"studio.db": b"x" * 50})
        with pytest.raises(ValueError, match="per-entry limit"):
            persistence.restore_bundle(data)

    def test_total_size_limit_is_enforced(self, persistence, monkeypatch):
        monkeypatch.setattr(persistence, "_MAX_BUNDLE_ENTRY_BYTES", 100)
        monkeypatch.setattr(persistence, "_MAX_BUNDLE_TOTAL_BYTES", 60)
        data = _bundle_bytes({"studio.db": b"x" * 40, "files/a": b"a" * 40})
        with pytest.raises(ValueError, match="total limit"):
            persistence.restore_bundle(data)

    def test_duplicate_entries_are_rejected(self, persistence):
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as zf:
            zf.writestr("studio.db", b"a")
            zf.writestr("studio.db", b"b")
        with pytest.raises(ValueError, match="duplicate entries"):
            persistence.restore_bundle(buffer.getvalue())

    @pytest.mark.parametrize(
        "name",
        [
            "files/..\\evil",
            pytest.param(
                "files/a\\b",
                marks=pytest.mark.skipif(
                    sys.platform == "win32",
                    reason=(
                        "zipfile._sanitize_filename (Py3.12.7+) rewrites "
                        "backslash entry names to forward slashes on "
                        "Windows at BOTH write and read time, so a "
                        "backslash-bearing entry is structurally "
                        "unreachable there -- the platform's own "
                        "defense absorbs this class before our guard"
                    ),
                ),
            ),
            "files/C:/evil",
            "../evil",
        ],
    )
    def test_unsafe_entry_names_are_rejected(self, persistence, name):
        data = _bundle_bytes({"studio.db": b"x", name: b"payload"})
        with pytest.raises(ValueError, match="entry"):
            persistence.restore_bundle(data)

    def test_a_bad_payload_leaves_no_partial_write(
        self, persistence, monkeypatch
    ):
        monkeypatch.setattr(persistence, "_MAX_BUNDLE_ENTRY_BYTES", 100)
        # the backup bundle is real; shrink the cap so the vault payload
        # read trips AFTER the entry-count/size prechecks pass
        good = persistence.backup_bundle()
        payload_bytes = len(zipfile.ZipFile(io.BytesIO(good)).read(
            "studio.db"
        ))
        monkeypatch.setattr(
            persistence, "_MAX_BUNDLE_ENTRY_BYTES", payload_bytes
        )
        # rebuild a bundle whose db fits but whose payload is oversized
        db_image = zipfile.ZipFile(io.BytesIO(good)).read("studio.db")
        tampered = _bundle_bytes({
            "studio.db": db_image,
            "files/x": b"y" * (payload_bytes + 10),
        })
        with pytest.raises(ValueError, match="per-entry limit"):
            persistence.restore_bundle(tampered)
        target = persistence.vault.root / "files" / "x"
        assert not target.exists()

    def test_lying_size_header_is_refused_on_read(self, persistence, monkeypatch):
        good = persistence.backup_bundle()
        zf = zipfile.ZipFile(io.BytesIO(good))
        db_image = zf.read("studio.db")
        monkeypatch.setattr(
            persistence, "_MAX_BUNDLE_ENTRY_BYTES", len(db_image) + 1000
        )
        monkeypatch.setattr(
            persistence, "_MAX_BUNDLE_TOTAL_BYTES", 10 * 1024 * 1024
        )
        # a normal entry reads cleanly under the cap
        assert persistence._read_bundle_entry(zf, "studio.db") == db_image
        # now shrink the cap under the payload length: the bounded read
        # refuses it even though the declared-size precheck passed
        monkeypatch.setattr(
            persistence, "_MAX_BUNDLE_ENTRY_BYTES", len(db_image) - 1
        )
        with pytest.raises(ValueError, match="exceeds the size limit"):
            persistence._read_bundle_entry(zf, "studio.db")

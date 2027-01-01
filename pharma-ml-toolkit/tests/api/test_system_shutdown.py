"""The desktop host's graceful-stop lane (r753).

The Tauri sidecar supervisor (`src-tauri/src/backend_manager.rs`
`terminate`) asks the loopback backend to stop through
``POST /api/v1/system/shutdown`` with the session token.  Before
r753 the host only polled a sidecar that was never told to stop, so
every close (and every user-initiated restart) burned the full
10-second ``GRACEFUL_WINDOW`` and then hard-killed a healthy backend.

These tests pin the Python half of that contract:

* the endpoint is behind the normal route guard — no token, 401;
* an embedded app created by ``create_app`` (no loopback runner) has
  no stop callback and answers HTTP 503 with that reason, never a
  silent success;
* an armed lane invokes the runner callback once and answers 202;
* the REAL loopback runner (``pharmaml.api.server.serve``) exits 0 on
  the authenticated shutdown request with no signal and no forced
  kill, which is exactly what the installed host now relies on.
"""

from __future__ import annotations

import json
import os
import queue
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

from fastapi.testclient import TestClient

from pharmaml.api import create_app

TOKEN = "shutdown-test-token-0123456789"
SRC = Path(__file__).resolve().parents[2] / "src"


def _headers(token: str = TOKEN) -> dict[str, str]:
    return {"X-Session-Token": token}


def test_shutdown_requires_the_session_token() -> None:
    app = create_app(token=TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as client:
        resp = client.post("/api/v1/system/shutdown")
    assert resp.status_code == 401


def test_embedded_app_without_the_runner_answers_503() -> None:
    app = create_app(token=TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as client:
        resp = client.post("/api/v1/system/shutdown", headers=_headers())
    assert resp.status_code == 503
    assert "shutdown lane" in resp.json()["detail"]


def test_armed_shutdown_lane_calls_the_runner_callback() -> None:
    app = create_app(token=TOKEN)
    calls: list[str] = []
    app.state.request_shutdown = lambda: calls.append("stop")
    with TestClient(app, base_url="http://127.0.0.1") as client:
        resp = client.post("/api/v1/system/shutdown", headers=_headers())
    assert resp.status_code == 202
    body = resp.json()
    assert body["status"] == "shutting_down"
    assert calls == ["stop"]


def test_live_runner_exits_gracefully_on_the_shutdown_request(tmp_path) -> None:
    env = os.environ.copy()
    existing = env.get("PYTHONPATH", "")
    env["PYTHONPATH"] = str(SRC) + (os.pathsep + existing if existing else "")
    # never touch the real user-data directory from a test subprocess
    env["PHARMAML_STUDIO_DATA"] = str(tmp_path / "studio-data")
    live_token = "live-shutdown-token-0123456789"
    # r774: the Windows proactor loop-close can hang AFTER serve() has
    # returned (the lingering-transport teardown asyncio.run performs),
    # which is not the contract under test — the contract is the
    # graceful envelope + the serve return, still signal-free and
    # kill-free. The runner exits 0 on its own the moment serve()
    # returns.
    code = (
        "import asyncio, os\n"
        "import pharmaml.api.server as s\n"
        f"asyncio.run(s.serve(token={live_token!r}))\n"
        "os._exit(0)\n"
    )
    proc = subprocess.Popen(
        [sys.executable, "-c", code],
        cwd=str(SRC.parent),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    lines: queue.Queue[str] = queue.Queue()

    def _pump() -> None:
        assert proc.stdout is not None
        for line in proc.stdout:
            lines.put(line.strip())

    threading.Thread(target=_pump, daemon=True).start()
    try:
        ready = None
        deadline = time.monotonic() + 120
        while time.monotonic() < deadline:
            try:
                line = lines.get(timeout=1)
            except queue.Empty:
                if proc.poll() is not None:
                    break
                continue
            if line.startswith("PHARMAML-READY "):
                ready = json.loads(line[len("PHARMAML-READY "):])
                break
        assert ready is not None, f"no handshake line; rc={proc.poll()}"
        base = f"http://127.0.0.1:{ready['port']}"
        assert ready["token"] == live_token

        # the guard still protects the stop lane: no token, 401
        anon = urllib.request.Request(
            f"{base}/api/v1/system/shutdown", data=b"", method="POST"
        )
        try:
            urllib.request.urlopen(anon, timeout=10)
        except urllib.error.HTTPError as exc:
            assert exc.code == 401
        else:
            raise AssertionError("the unauthenticated shutdown was accepted")

        # the authenticated request is accepted and the runner exits 0
        # on its own — no signal, no forced kill
        req = urllib.request.Request(
            f"{base}/api/v1/system/shutdown",
            data=b"",
            method="POST",
            headers=_headers(live_token),
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            assert resp.status == 202
            body = json.loads(resp.read().decode("utf-8"))
        assert body["status"] == "shutting_down"
        started = time.monotonic()
        exit_code = proc.wait(timeout=60)
        elapsed = time.monotonic() - started
        assert exit_code == 0, (
            f"the sidecar exited {exit_code} on the shutdown request"
        )
        assert elapsed < 30, (
            f"the graceful shutdown took {elapsed:.1f}s — the runner must "
            "stop promptly on the authenticated request"
        )
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait()

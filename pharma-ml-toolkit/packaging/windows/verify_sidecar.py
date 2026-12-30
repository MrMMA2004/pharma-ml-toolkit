"""Verify the frozen backend sidecar on a Windows build host (part11_2 §4
step 13: "Verify the generated backend executable").

Runs the REAL frozen ``pharmaml-backend.exe`` from the PyInstaller
onedir, waits for the single ``PHARMAML-READY {port, token, pid,
version}`` handshake line (the same wire contract the Tauri host's
backend_manager.rs implements and ``tests/api/test_backend_service.py``
pins), then exercises the live server:

* ``GET /api/v1/health`` with the session token (expect 200);
* the same request WITHOUT the token (expect 401/403 — the guard
  works in the frozen bundle too);
* ``POST /api/v1/chemistry/sa-score`` with the reference molecules plus
  an invalid SMILES (part25 Phase 4: the official RDKit
  ``Contrib/SA_Score/fpscores.pkl.gz`` must have ridden the bundle —
  aspirin/caffeine reproduce the source-tree values, the batch
  accounts the invalid row, and the payload reports the database as
  digest-verified; a bundle that lost the file answers 422 here);
* a graceful SIGTERM-equivalent shutdown (CTRL_BREAK on Windows is
  the subprocess-equivalent of the tested SIGTERM path where the
  shutdown envelope reaches WS clients before close).

Exit code 0 = the sidecar is verified; anything else = a loud,
nonzero failure (§4 step 25).  Usage::

    python packaging/windows/verify_sidecar.py <path-to-onedir>

Never prints the session token (§4: "Do not expose GitHub tokens or
API credentials in build logs" — the session token is redacted).
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HANDSHAKE_PREFIX = "PHARMAML-READY "
STARTUP_TIMEOUT_S = 180.0

# part25 Phase 4 reference lane: the SMILES and the source-tree SA values
# (tests/test_sa_score.py pins the same numbers against the official
# sascorer.py on this stack); the tolerance absorbs the 3-decimal rounding.
SA_REFERENCE = (
    ("aspirin", "CC(=O)Oc1ccccc1C(=O)O", 1.580),
    ("caffeine", "Cn1cnc2c1c(=O)n(C)c(=O)n2C", 2.298),
)
SA_INVALID = "not-a-smiles"
SA_TOLERANCE = 0.01


def main() -> int:
    if len(sys.argv) != 2:
        print(
            "usage: verify_sidecar.py <path-to-pharmaml-backend-onedir>",
            file=sys.stderr,
        )
        return 2
    onedir = Path(sys.argv[1]).resolve()
    if not onedir.is_dir():
        print(f"FAIL: the onedir {onedir} does not exist", file=sys.stderr)
        return 2
    exe = onedir / "pharmaml-backend.exe"
    if not exe.is_file():
        print(f"FAIL: {exe} does not exist", file=sys.stderr)
        return 2

    creationflags = 0
    if os.name == "nt":
        # r297: CREATE_NEW_PROCESS_GROUP, NOT CREATE_NO_WINDOW -- the
        # graceful-shutdown leg needs send_signal(CTRL_BREAK_EVENT) to
        # REACH the child, and that requires a SHARED console. The flag
        # still isolates the parent (the child is its own process group,
        # so the CTRL_BREAK does not hit the verifier itself) -- the
        # canonical Windows pattern for a graceful console child. The
        # previous CREATE_NO_WINDOW gave the sidecar its own hidden
        # console: the CTRL_BREAK was undeliverable, the leg always
        # timed out, and kill() (TerminateProcess -> exit 1) reported a
        # broken sidecar that was actually serving perfectly.
        creationflags = subprocess.CREATE_NEW_PROCESS_GROUP

    proc = subprocess.Popen(
        [str(exe)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        creationflags=creationflags,
    )
    try:
        deadline = time.monotonic() + STARTUP_TIMEOUT_S
        ready: dict | None = None
        while time.monotonic() < deadline:
            line = proc.stdout.readline() if proc.stdout else ""
            if line == "" and proc.poll() is not None:
                break
            line = line.strip()
            if line.startswith(HANDSHAKE_PREFIX):
                ready = json.loads(line[len(HANDSHAKE_PREFIX):])
                break
        if ready is None:
            print(
                "FAIL: no PHARMAML-READY line within the startup window",
                file=sys.stderr,
            )
            return 1
        port = int(ready["port"])
        token = str(ready["token"])
        version = str(ready["version"])
        print(f"OK handshake: port={port} pid={ready['pid']} "
              f"version={version} token=<redacted>")
        if str(ready.get("pid")) != str(proc.pid):
            print(
                f"FAIL: handshake pid {ready.get('pid')} != child pid {proc.pid}",
                file=sys.stderr,
            )
            return 1

        base = f"http://127.0.0.1:{port}"
        # 1. the authenticated health probe
        req = urllib.request.Request(
            f"{base}/api/v1/health",
            headers={"X-Session-Token": token},
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            health = json.loads(response.read().decode("utf-8"))
        print(f"OK health (authenticated): {json.dumps(health)}")

        # 2. the unauthenticated probe must be refused (the guard works
        #    frozen too — part11 §15)
        try:
            urllib.request.urlopen(f"{base}/api/v1/health", timeout=10)
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 403):
                print(f"OK guard: unauthenticated probe refused ({exc.code})")
            else:
                print(f"FAIL: unexpected guard status {exc.code}", file=sys.stderr)
                return 1
        else:
            print("FAIL: the unauthenticated probe was NOT refused",
                  file=sys.stderr)
            return 1

        # 2b. part25 Phase 4 -- SA scoring on the FROZEN sidecar (the
        #     reference molecules, a batch with an invalid SMILES, and the
        #     database provenance -- all through the live installed API).
        sa_body = json.dumps(
            {"smiles": [smiles for _, smiles, _ in SA_REFERENCE] + [SA_INVALID]}
        ).encode("utf-8")
        sa_req = urllib.request.Request(
            f"{base}/api/v1/chemistry/sa-score",
            data=sa_body,
            method="POST",
            headers={"X-Session-Token": token,
                     "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(sa_req, timeout=120) as response:
                sa = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            print(
                f"FAIL: frozen SA score lane answered {exc.code}: "
                f"{exc.read().decode('utf-8', 'replace')[:300]} -- the "
                "official fpscores.pkl.gz did not ride the bundle intact",
                file=sys.stderr,
            )
            return 1
        scores = [row.get("score") for row in sa.get("results", [])]
        located = (sa.get("provenance") or {}).get("located") or {}
        reference_ok = all(
            scores[i] is not None and abs(scores[i] - expected) <= SA_TOLERANCE
            for i, (_, _, expected) in enumerate(SA_REFERENCE)
        )
        if (
            reference_ok
            and sa.get("n_scored") == len(SA_REFERENCE)
            and sa.get("n_invalid") == 1
            and scores[len(SA_REFERENCE)] is None
            and located.get("verified") is True
        ):
            print(
                "OK sa-score (frozen): "
                + ", ".join(
                    f"{name}={scores[i]}" for i, (name, _, _) in enumerate(SA_REFERENCE)
                )
                + f", invalid=1, database={located.get('source')} "
                f"sha256={str(located.get('sha256', ''))[:12]} verified"
            )
        else:
            print(
                "FAIL: the frozen SA score lane drifted from the reference "
                f"values / accounting / provenance: {json.dumps(sa)[:400]}",
                file=sys.stderr,
            )
            return 1

        # 3. graceful shutdown: the r753 lane the installed host actually
        #    exercises -- POST /api/v1/system/shutdown with the session
        #    token flips uvicorn's should_exit (the envelope-first
        #    shutdown, the WebSocket clients notified before the
        #    sockets close) and the sidecar exits 0 on its own, with
        #    no signal and no forced kill.  The pre-r753 substitute
        #    (CTRL_BREAK_EVENT on Windows / terminate on POSIX) exits 1
        #    on the frozen PyInstaller child -- the runner caught it
        #    live at v1.2.306 (run 51645915621, step 16) -- while the
        #    authenticated HTTP request is the exact lane the Tauri
        #    supervisor's terminate() drives at every app close.
        shutdown_req = urllib.request.Request(
            f"{base}/api/v1/system/shutdown",
            data=b"",
            method="POST",
            headers={"X-Session-Token": token},
        )
        with urllib.request.urlopen(shutdown_req, timeout=10) as resp:
            if resp.status != 202:
                print(
                    f"FAIL: the shutdown lane answered {resp.status}",
                    file=sys.stderr,
                )
                return 1
            ack = json.loads(resp.read().decode("utf-8"))
        if ack.get("status") != "shutting_down":
            print(
                f"FAIL: unexpected shutdown ack: {json.dumps(ack)[:200]}",
                file=sys.stderr,
            )
            return 1
        print("OK shutdown request accepted (envelope-first lane)")
        timed_out = False
        try:
            code = proc.wait(timeout=30)
        except subprocess.TimeoutExpired:
            timed_out = True
            print(
                "WARN: the graceful shutdown did not exit within 30 seconds; "
                "the verifier is terminating the still-running child.",
                file=sys.stderr,
            )
            proc.kill()
            code = proc.wait()
        stderr_output = proc.stderr.read() if proc.stderr else ""
        stdout_tail = proc.stdout.read() if proc.stdout else ""
        if code in (0, None):
            print(f"OK shutdown: exit={code}")
        else:
            print(
                f"FAIL: the sidecar exited {code} on the graceful shutdown "
                f"(timed_out={timed_out}; the envelope-first path must exit 0)",
                file=sys.stderr,
            )
            if stderr_output.strip():
                print(
                    "Sidecar stderr tail:\\n" + stderr_output[-12_000:],
                    file=sys.stderr,
                )
            if stdout_tail.strip():
                print(
                    "Sidecar stdout tail:\\n" + stdout_tail[-4_000:],
                    file=sys.stderr,
                )
            return 1
        print("SIDECAR-VERIFIED")
        return 0
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait()


if __name__ == "__main__":
    raise SystemExit(main())

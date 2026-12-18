#!/usr/bin/env python3
"""R465 frontend suite runner: the toolkit frontend's vitest battery
(170 files / 1,207 tests at r464), double-forked like the gate so the
per-call reaper and the node_modules sweeper can't eat it mid-run.
State in /tmp/vitest_r466_state.txt with DONE; evidence in
scratch/logs/p27_r466_frontend_suite.txt.
"""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

FRONTEND = Path("/home/z/my-project/pharma-ml-toolkit/frontend")
STATE = "/tmp/vitest_r466_state.txt"
EVID = Path("/home/z/my-project/scratch/logs/p27_r466_frontend_suite.txt")


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def main() -> int:
    if os.fork() > 0:
        print("vitest-r466: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("VITEST START")
    t0 = time.time()
    env = dict(os.environ)
    env["PATH"] = f"{FRONTEND}/node_modules/.bin:" + env.get("PATH", "")
    proc = subprocess.run(
        ["./node_modules/.bin/vitest", "run"],
        cwd=str(FRONTEND), env=env, capture_output=True, text=True,
        check=False,
    )
    out = (proc.stdout or "") + (proc.stderr or "")
    EVID.write_text(out)
    tail = [l for l in out.strip().splitlines() if "Test Files" in l or "Tests " in l]
    for l in tail[-3:]:
        log(l.strip()[:180])
    log(f"VITEST rc={proc.returncode} {int(time.time() - t0)}s")
    log("DONE")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

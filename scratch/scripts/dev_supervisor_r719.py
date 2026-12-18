#!/usr/bin/env python3
"""r719 dev supervisor: the console-supervisor's self-healing loop in the
dev_daemon's SURVIVING shape. This round's live finds, all fixed here:
(1) `bun run dev` dies in the detached shell — bun's pipe-fallback bash
    loses node_modules/.bin from PATH (the r531/r463 class, re-hit live);
    the fix launches the next binary by ABSOLUTE path.
(2) The supervisor_daemon.py execv-form tree died at every call boundary
    this round; the dev_daemon/reinstall-loop subprocess.run shape
    demonstrably survives (a 13-minute tree + the r719 reinstall loop's
    cross-call completion). This daemon uses the surviving shape.
(3) The sandbox node_modules reaper eats the tree on disk pressure —
    the loop re-installs and restarts; disk was relieved by clearing
    1.45G of re-downloadable caches this round.
Usage: python3 scratch/scripts/dev_supervisor_r719.py start|stop
"""
from __future__ import annotations

import os
import signal
import subprocess
import sys
import time
from pathlib import Path

REPO = Path("/home/z/my-project")

LOOP = (
    "cd /home/z/my-project; "
    "while true; do "
    "if [ ! -x node_modules/.bin/next ]; then "
    "bun install >> scratch/console-supervisor.log 2>&1; fi; "
    "/home/z/my-project/node_modules/.bin/next dev -p 3000 2>&1 | tee -a dev.log; "
    "sleep 3; "
    "done"
)


def _already_up() -> bool:
    probe = subprocess.run(
        ["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}",
         "--max-time", "3", "http://localhost:3000/"],
        capture_output=True, text=True, check=False,
    )
    return probe.stdout.strip() == "200"


def start() -> int:
    if _already_up():
        print("dev-supervisor-r719: already up (GET / 200), nothing to do")
        return 0
    if os.fork() > 0:  # the parent reports and exits immediately
        print("dev-supervisor-r719: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:  # the intermediate dies -- the daemon is orphaned
        os._exit(0)
    os.chdir(REPO)
    env = dict(os.environ)
    env["PATH"] = f"{REPO}/node_modules/.bin:" + env.get("PATH", "")
    subprocess.run(["bash", "-c", LOOP], env=env)
    os._exit(0)  # unreachable while the loop lives


def stop() -> int:
    killed = 0
    scan = subprocess.run(["ps", "-eo", "pid,args"], capture_output=True, text=True, check=False)
    for line in scan.stdout.splitlines():
        line = line.strip()
        if not line or "dev_supervisor_r719" in line:
            continue
        pid, _, args = line.partition(" ")
        if "next dev" in args or "next-server" in args or "console-supervisor" in args:
            try:
                os.kill(int(pid), signal.SIGTERM)
                killed += 1
            except (ValueError, ProcessLookupError, PermissionError):
                pass
    time.sleep(2)
    for line in subprocess.run(["ps", "-eo", "pid,args"], capture_output=True, text=True, check=False).stdout.splitlines():
        line = line.strip()
        if not line:
            continue
        pid, _, args = line.partition(" ")
        if "next-server" in args:
            try:
                os.kill(int(pid), signal.SIGKILL)
            except (ValueError, ProcessLookupError, PermissionError):
                pass
    print(f"dev-supervisor-r719: stopped ({killed} SIGTERM round)")
    return 0


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "start"
    sys.exit({"start": start, "stop": stop}.get(mode, start)())

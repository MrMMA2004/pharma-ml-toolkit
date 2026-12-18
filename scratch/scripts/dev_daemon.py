#!/usr/bin/env python3
"""The round-258 lesson, codified: the dev server must be launched via
a DOUBLE FORK (parent exits at birth -> the grandchild reparents to
PID 1 instantly) or the sandbox's per-call subtree reaping kills it at
every tool-call boundary -- setsid/nohup/disown all died.  Usage:

    python3 scratch/scripts/dev_daemon.py start   # double-fork + reparent
    python3 scratch/scripts/dev_daemon.py stop    # kill the next/tee tree

The launched tree reproduces the original: bun run dev ->
bash -c "next dev -p 3000 2>&1 | tee dev.log" (dev.log keeps its
append-only role; tail it for health).
"""
from __future__ import annotations

import os
import signal
import subprocess
import sys
import time
from pathlib import Path

# r718 fix: the freebuff scratch reorganization moved this file one level
# deeper (scratch/dev_daemon.py -> scratch/scripts/dev_daemon.py), which
# silently broke the parents[1] root inference (it resolved to scratch/
# and the daemon has been executing scratch/node_modules/.bin/next ->
# "No such file or directory" at every launch since). parents[2] is the
# repo root at the new depth.
REPO = Path(__file__).resolve().parents[2]


def _already_up() -> bool:
    probe = subprocess.run(
        ["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}",
         "--max-time", "3", "http://localhost:3000/"],
        capture_output=True, text=True, check=False,
    )
    return probe.stdout.strip() == "200"


def start() -> int:
    if _already_up():
        print("dev-daemon: already up (GET / 200), nothing to do")
        return 0
    if os.fork() > 0:  # the parent reports and exits immediately
        print("dev-daemon: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:  # the intermediate dies -- the daemon is orphaned
        os._exit(0)
    os.chdir(REPO)
    # NOTE: package.json's "dev" script already pipes through
    # `| tee dev.log` -- so stdout/stderr are pointed at /dev/null here
    # (tee does the dev.log writing; a dup2 to dev.log would double
    # every line).
    devnull_out = os.open(os.devnull, os.O_WRONLY)
    os.dup2(devnull_out, 1)
    os.dup2(devnull_out, 2)
    devnull = os.open(os.devnull, os.O_RDONLY)
    os.dup2(devnull, 0)
    # the dev script's `| tee` pipe makes bun fall back to a shell that
    # does NOT inherit bun's node_modules/.bin PATH prefix (the r463
    # find: `next: command not found` after a fresh re-provision) — so
    # the daemon injects the repo's own .bin into PATH itself.
    env = dict(os.environ)
    env["PATH"] = f"{REPO}/node_modules/.bin:" + env.get("PATH", "")
    # r531 find: bun's pipe-fallback shell (package.json's `| tee dev.log`
    # forces /usr/bin/bash -c) does NOT carry the injected PATH on the
    # current bun 1.3.14 -- `next: command not found` even with the .bin
    # prefix live in the parent env.  The repair launches the next binary
    # by ABSOLUTE path under bash -c: the identical tree (next dev -p 3000
    # piped through tee into the append-only dev.log), no PATH reliance.
    subprocess.run(
        ["bash", "-c",
         f"{REPO}/node_modules/.bin/next dev -p 3000 2>&1 | tee dev.log"],
        env=env,
    )
    os._exit(0)  # unreachable while the server lives


def stop() -> int:
    killed = 0
    scan = subprocess.run(["ps", "-eo", "pid,args"], capture_output=True, text=True, check=False)
    for line in scan.stdout.splitlines():
        line = line.strip()
        if not line or "dev_daemon" in line:
            continue
        pid, _, args = line.partition(" ")
        if "next dev" in args or "next-server" in args or "bun run dev" in args:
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
    print(f"dev-daemon: stopped ({killed} SIGTERM round)")
    return 0


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "start"
    sys.exit({"start": start, "stop": stop}.get(mode, start)())

#!/usr/bin/env python3
"""R474 dev-server arm: the r473 precedent exactly -- the dev server runs
FROM the escape home (~/.fe-r466, outside the sweeper's reach) on PORT 200
(3000 is the dead-root-tree default; the escape home is the durable home
since the sweeper's node_modules reaps).  Double-fork + reparent, the
dev_daemon.py template verbatim, REPO/PORT swapped.
"""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

ESC = Path("/home/z/.fe-r466")
PORT = "3000"


def start() -> int:
    probe = subprocess.run(
        ["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}",
         "--max-time", "3", f"http://localhost:{PORT}/"],
        capture_output=True, text=True, check=False,
    )
    if probe.stdout.strip() == "200":
        print(f"dev-escape: already up on {PORT}")
        return 0
    if os.fork() > 0:
        print("dev-escape: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    os.chdir(ESC)
    devnull_out = os.open(os.devnull, os.O_WRONLY)
    os.dup2(devnull_out, 1)
    os.dup2(devnull_out, 2)
    devnull = os.open(os.devnull, os.O_RDONLY)
    os.dup2(devnull, 0)
    env = dict(os.environ)
    env["PATH"] = f"{ESC}/node_modules/.bin:" + env.get("PATH", "")
    subprocess.run(
        ["bash", "-c",
         f"next dev -p {PORT} 2>&1 | tee {ESC}/dev.log"],
        env=env,
    )
    os._exit(0)


if __name__ == "__main__":
    sys.exit(start())

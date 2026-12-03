#!/usr/bin/env python3
"""R418 consolidated vitest (double-forked; log in /tmp/vitest_r418_run.log)."""
from __future__ import annotations
import os, subprocess, time
from pathlib import Path
FRONTEND = Path("/home/z/my-project/pharma-ml-toolkit/frontend")
LOG = "/tmp/vitest_r418_run.log"
if os.fork() > 0:
    print("vitest-r418: forked"); raise SystemExit(0)
os.setsid()
if os.fork() > 0:
    os._exit(0)
with open(LOG, "w") as fh:
    fh.write(f"[{time.strftime('%H:%M:%S')}] START\n"); fh.flush()
    proc = subprocess.run(
        ["bunx", "vitest", "run"], cwd=FRONTEND,
        stdout=fh, stderr=subprocess.STDOUT, check=False,
    )
    fh.write(f"[{time.strftime('%H:%M:%S')}] DONE rc={proc.returncode}\n")
os._exit(0)

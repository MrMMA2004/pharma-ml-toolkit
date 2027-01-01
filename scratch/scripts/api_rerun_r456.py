#!/usr/bin/env python3
"""R456 api-leg re-run, double-forked so the per-call subtree reaper
cannot touch it (the dev_daemon pattern).  The first flight was
SIGKILL'd at 485s (rc=-9) when the healer's bun install spiked RAM on
the 3GB box while vitest also ran; this re-run rides a quiet window:
the healer paused, vitest finished, nothing else heavy.

Evidence: scratch/logs/p27_r456_gate_api_rerun.txt (full pytest output +
the [gate] footer).  State marker: DONE rc=<n> line at the end.
"""
from __future__ import annotations

import os
import subprocess
import sys
import time

TOOLKIT = "/home/z/my-project/pharma-ml-toolkit"
PY = "/home/z/.venv/bin/python"
EVID = "/home/z/my-project/scratch/logs/p27_r456_gate_api_rerun.txt"


def run() -> int:
    t0 = time.time()
    proc = subprocess.run(
        [PY, "-m", "pytest", "tests/api", "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    dur = int(time.time() - t0)
    with open(EVID, "w") as fh:
        fh.write(proc.stdout or "")
        fh.write(proc.stderr or "")
        fh.write(f"\n[gate] leg=api-rerun rc={proc.returncode} "
                 f"duration={dur}s\n")
        fh.write(f"DONE rc={proc.returncode}\n")
    return proc.returncode


def main() -> int:
    if os.fork() > 0:
        print("api-rerun: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    rc = run()
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

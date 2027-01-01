#!/usr/bin/env python3
"""R411 quiet-window chunk re-runs (the r410 ledger ride): the chunk-m-p
and chunk-r-z legs that ground 10-20x nominal under the lead's concurrent
legs at r410, re-run now in a quiet window. chunk-m-p's glob is FIXED
(r410's runner had test_-p]*.py -- the m was missing from the char class,
so the leg silently matched the wrong files; honestly recorded).
Double-forked; state to /tmp/chunkre411_state.txt with a DONE marker.
"""
from __future__ import annotations

import glob
import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkre411_state.txt"


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def run_leg(name: str, args: list[str]) -> None:
    t0 = time.time()
    log(f"LEG {name} START ({len(args)} files)")
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    tail = (proc.stdout or "").strip().splitlines()[-1:] or ["(no output)"]
    dt = int(time.time() - t0)
    log(f"LEG {name} rc={proc.returncode} {dt}s :: {tail[0][:200]}")


def main() -> int:
    if os.fork() > 0:
        print("chunk-re-runner-r411: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log("RERUN r411 START (quiet window: m-p glob-fixed + r-z)")
    m_p = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[m-p]*.py")))
    r_z = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[r-z]*.py")))
    run_leg("chunk-m-p", [p[len(str(TOOLKIT)) + 1:] for p in m_p])
    run_leg("chunk-r-z", [p[len(str(TOOLKIT)) + 1:] for p in r_z])
    log("DONE")
    os._exit(0)


if __name__ == "__main__":
    sys.exit(main())

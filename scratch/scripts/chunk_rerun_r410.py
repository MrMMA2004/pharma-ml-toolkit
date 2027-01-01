#!/usr/bin/env python3
"""R410 chunk re-runs (the honest re-run ledger): the three legs that
rc=1'd on exactly one known-class failure each, re-run at the terminal
tree (counter trued, notebooks re-executed at 1.2.279, root
node_modules installed). Double-forked; state to
/tmp/chunkre410_state.txt with a DONE marker.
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
STATE = "/tmp/chunkre410_state.txt"


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def run_leg(name: str, args: list[str]) -> None:
    t0 = time.time()
    log(f"LEG {name} START")
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    tail = (proc.stdout or "").strip().splitlines()[-1:] or ["(no output)"]
    dt = int(time.time() - t0)
    log(f"LEG {name} rc={proc.returncode} {dt}s :: {tail[0][:160]}")


def main() -> int:
    if os.fork() > 0:
        print("chunk-re-runner: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log("RERUN r410 START (the three single-failure legs at the terminal tree)")
    a_l = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[a-l]*.py")))
    m_p = sorted(glob.glob(str(TOOLKIT / "tests" / "test_-p]*.py")))
    r_z = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[r-z]*.py")))
    run_leg("chunk-a-l", [p[len(str(TOOLKIT)) + 1:] for p in a_l])
    run_leg("chunk-m-p", [p[len(str(TOOLKIT)) + 1:] for p in m_p])
    run_leg("chunk-r-z", [p[len(str(TOOLKIT)) + 1:] for p in r_z])
    log("DONE")
    os._exit(0)


if __name__ == "__main__":
    sys.exit(main())

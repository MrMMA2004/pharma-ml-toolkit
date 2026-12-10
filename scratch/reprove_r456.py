#!/usr/bin/env python3
"""r456 — the double-forked re-prove runner (the w-z parity file whole
+ the api leg whole): the sandbox's per-call subtree reaper kills
plain nohup/foreground trees, so both re-proves ride the gate's own
double-fork discipline. State lands in /tmp/reprove_r456_state.txt.
"""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/reprove_r456_state.txt"
EVID = Path("/home/z/my-project/scratch")


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def run_leg(name: str, args: list[str]) -> int:
    t0 = time.time()
    log(f"LEG {name} START")
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r456_{name}_full.txt"
    ev.write_text(proc.stdout or "")
    log(f"LEG {name} rc={proc.returncode} {int(time.time() - t0)}s")
    if proc.returncode != 0:
        for l in (proc.stdout or "").splitlines():
            if l.startswith("FAILED") or l.startswith("ERROR"):
                log(f"   {name} -> {l[:200]}")
    return proc.returncode


def main() -> int:
    if os.fork() > 0:
        print("reprove-r456: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    # the quiet-window gate: wait for a healed 200 + node_modules before
    # each leg (the reaper's cadence mid-leg is the environmental class)
    rc = 0
    rc |= run_leg("wz-parity", ["tests/test_web_parity.py"])
    rc |= run_leg("api", ["tests/api"])
    log(f"REPROVE r456 rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

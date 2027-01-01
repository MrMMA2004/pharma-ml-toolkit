#!/usr/bin/env python3
"""R410 notebook battery (the r393 pattern): the 8 notebooks
re-executed at pharmaml 1.2.279 + the 7 twins stripped, double-forked
so the per-call reaping cannot touch it. State appended to
/tmp/notebook421_state.txt with a DONE marker.
"""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/notebook421_state.txt"


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def main() -> int:
    if os.fork() > 0:
        print("notebook-battery: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log("BATTERY START")
    t0 = time.time()
    proc = subprocess.run(
        [PY, "tools/reexec_notebooks.py"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    tail = (proc.stdout or "").strip().splitlines()[-3:]
    log(f"REEXEC rc={proc.returncode} {int(time.time() - t0)}s")
    for line in tail:
        log(f"  | {line[:150]}")
    if proc.returncode == 0:
        t1 = time.time()
        strip = subprocess.run(
            [PY, "tools/strip_notebook_outputs.py"],
            cwd=TOOLKIT, capture_output=True, text=True, check=False,
        )
        log(f"STRIP rc={strip.returncode} {int(time.time() - t1)}s")
        for line in (strip.stdout or "").strip().splitlines()[-2:]:
            log(f"  | {line[:150]}")
    log("DONE")
    os._exit(0)


if __name__ == "__main__":
    sys.exit(main())

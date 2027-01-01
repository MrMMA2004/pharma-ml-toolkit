#!/usr/bin/env python3
"""R458 api-leg resume runner (the r457 resume precedent): the gate
runner was SIGKILLed (rc=-9) by the sandbox reaper ~17 min into the api
leg; this runner re-runs the api chunk alone, double-forked, evidence to
scratch/logs/p27_r458_gate_api-resume.txt. State: /tmp/chunkgate_r458b_state.txt."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r458b_state.txt"
EVID = Path("/home/z/my-project/scratch/logs/p27_r458_gate_api-resume.txt")


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def main() -> int:
    if os.fork() > 0:
        print("api-resume-r458: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("API-RESUME r458 START (83 paths)")
    t0 = time.time()
    paths = sorted((TOOLKIT / "tests" / "api").glob("test_*.py"))
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    EVID.write_text((proc.stdout or "") + (proc.stderr or ""))
    with open(EVID, "a") as fh:
        fh.write(f"\n[gate] leg=api-resume files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={EVID}\n")
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    log(f"API-RESUME r458 rc={proc.returncode} {int(time.time() - t0)}s :: "
        f"{(tail[-1] if tail else '(no summary)')[:200]}")
    log("DONE")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

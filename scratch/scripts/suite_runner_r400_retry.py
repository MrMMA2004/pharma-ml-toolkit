#!/usr/bin/env python3
"""Round 400 gate RETRY runner -- re-runs exactly the three legs that
failed in the 18:33 r400 full run (a-l rc=1, m-p rc=4, r-z rc=1), all
three now expected green at the final fixed point:

* a-l + r-z failed on the version-carrier lockstep because the
  concurrent writer bumped frontend/package.json 1.2.270 -> 1.2.271
  at 18:49:23, i.e. DURING the legs (a-l ended 18:46:40, r-z's
  windows-pipeline test read the pre-bump value) -- the carriers are
  in lockstep now, the re-run decides.
* m-p rc=4 4s (no output) -- cause undiagnosed at the code level (the
  runner's glob was correct); the re-run decides whether it was the
  mid-flight-edit transient class.

Sequential pytest legs; per-leg summaries append to
/tmp/suite400_retry_state.txt, a DONE marker closes the file.
Usage: python3 scratch/scripts/suite_runner_r400_retry.py start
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
STATE = "/tmp/suite400_retry_state.txt"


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
        print("retry-runner: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log("RETRY r400 START (the three 18:33-run failed legs)")
    a_l = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[a-l]*.py")))
    m_p = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[m-p]*.py")))
    r_z = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[r-z]*.py")))
    run_leg("chunk-a-l", [p[len(str(TOOLKIT)) + 1:] for p in a_l])
    run_leg("chunk-m-p", [p[len(str(TOOLKIT)) + 1:] for p in m_p])
    run_leg("chunk-r-z", [p[len(str(TOOLKIT)) + 1:] for p in r_z])
    log("DONE")
    os._exit(0)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "start":
        raise SystemExit(main())
    print("usage: suite_runner_r400_retry.py start")
    raise SystemExit(2)

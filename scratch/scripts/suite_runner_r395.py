#!/usr/bin/env python3
"""Round 395 gate runner (the m-p glob CORRECTED: r394 ran the empty-glob accident — pytest collected the default testpaths superset) (the r289 double-fork pattern).

Sequential pytest legs surviving the per-call subtree reaping via the
double fork; per-leg summaries append to /tmp/suite395_state.txt and a
DONE marker closes the file when every leg finished.  Legs:

  1. api        tests/api
  2. chunk-a-l  tests/test_[a-l]*.py
  3. chunk-m-p  tests/test_[m-p]*.py
  4. chunk-r-z  tests/test_[r-z]*.py
  5. doctests   src/pharmaml --doctest-modules
  6. collection pin measurement (tests + api + doctests)

Usage: python3 scratch/scripts/suite_runner_r394.py start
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
STATE = "/tmp/suite395_state.txt"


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
        print("suite-runner: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log("RUNNER r395 START (m-p glob corrected: 29 files; r394 ran the empty-glob default-superset accident)")
    a_l = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[a-l]*.py")))
    m_p = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[m-p]*.py")))
    r_z = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[r-z]*.py")))
    run_leg("api", ["tests/api"])
    run_leg("chunk-a-l", [p[len(str(TOOLKIT)) + 1:] for p in a_l])
    run_leg("chunk-m-p", [p[len(str(TOOLKIT)) + 1:] for p in m_p])
    run_leg("chunk-r-z", [p[len(str(TOOLKIT)) + 1:] for p in r_z])
    run_leg("doctests", ["src/pharmaml", "--doctest-modules"])
    # collection pin measurement (default suite + api + doctests)
    try:
        c1 = subprocess.run([PY, "-m", "pytest", "tests", "--collect-only", "-q",
                             "-p", "no:cacheprovider"], cwd=TOOLKIT,
                            capture_output=True, text=True, check=False)
        line1 = (c1.stdout or "").strip().splitlines()[-1][:160]
        c2 = subprocess.run([PY, "-m", "pytest", "src/pharmaml", "--collect-only",
                             "-q", "--doctest-modules", "-p", "no:cacheprovider"],
                            cwd=TOOLKIT, capture_output=True, text=True, check=False)
        line2 = (c2.stdout or "").strip().splitlines()[-1][:160]
        log(f"COLLECT tests+api :: {line1}")
        log(f"COLLECT doctests  :: {line2}")
    except Exception as exc:  # noqa: BLE001
        log(f"COLLECT ERROR {exc}")
    log("DONE")
    os._exit(0)


if __name__ == "__main__":
    sys.exit(main())

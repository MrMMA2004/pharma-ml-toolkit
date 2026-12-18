#!/usr/bin/env python3
"""Round 400 gate RE-RUN (the three legs that carried pre-fix failures:
a-l + r-z ran before the frontend/package.json ninth-carrier realign;
m-p ran before the notebook battery re-executed at 1.2.271). The api +
doctests legs stand green from the first pass. Double-forked; state at
/tmp/suite400_rerun_state.txt.
"""
from __future__ import annotations

import glob, os, subprocess, time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = "/home/z/.venv/bin/python"
STATE = "/tmp/suite400_rerun_state.txt"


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
    log(f"LEG {name} rc={proc.returncode} {int(time.time() - t0)}s :: {tail[0][:160]}")


def main() -> int:
    if os.fork() > 0:
        print("rerun-runner: forked")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log("RERUN r400 START (a-l, m-p, r-z after the carrier fix + battery)")
    a_l = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[a-l]*.py")))
    m_p = sorted(glob.glob(str(TOOLKIT / "tests" / ("test_" + chr(91) + "m-p]*.py"))))
    r_z = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[r-z]*.py")))
    run_leg("chunk-a-l", [p[len(str(TOOLKIT)) + 1:] for p in a_l])
    run_leg("chunk-m-p", [p[len(str(TOOLKIT)) + 1:] for p in m_p])
    run_leg("chunk-r-z", [p[len(str(TOOLKIT)) + 1:] for p in r_z])
    log("RERUN DONE")
    os._exit(0)


if __name__ == "__main__":
    raise SystemExit(main())

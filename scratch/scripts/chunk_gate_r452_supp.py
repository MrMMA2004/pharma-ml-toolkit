#!/usr/bin/env python3
"""R452 supplemental gate legs: h-l + m-o re-run with the FIXED bracket
patterns (the r452 round's own catch: the tracked chunk_gate_r450.py
template carries `test_-l]*.py` / `test_-o]*.py` -- the `[h` and `[m`
range-openers lost -- so both legs FATAL'd zero-match in the main r452
run; the r446 supp precedent covers the two-leg finish).  Appends to the
same /tmp/chunkgate_r452_state.txt with a SUPP marker; rc mirrors the
two legs only.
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
STATE = "/tmp/chunkgate_r452_state.txt"

SUPP_LEGS = [
    ("h-l", "test_[h-l]*.py"),
    ("m-o", "test_[m-o]*.py"),
]


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def run_leg(name: str, args: list[str]) -> tuple[int, str]:
    t0 = time.time()
    log(f"LEG {name} START ({len(args)} paths)")
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    tail = [l for l in (proc.stdout or "").strip().splitlines() if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    log(f"LEG {name} rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    if proc.returncode != 0:
        fails = [l for l in (proc.stdout or "").splitlines() if l.startswith("FAILED") or l.startswith("ERROR")]
        for f in fails[:8]:
            log(f"   {name} -> {f[:200]}")
    return proc.returncode, summary


def main() -> int:
    if os.fork() > 0:
        print("chunk-gate-r452-supp: forked")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log("SUPP r452 START (h-l + m-o re-run with the FIXED [h-l]/[m-o] patterns -- the r450 template's lost range-openers caught this round)")
    rc = 0
    for name, pattern in SUPP_LEGS:
        files = sorted(glob.glob(str(TOOLKIT / "tests" / pattern)))
        if not files:
            log(f"LEG {name} FATAL: pattern {pattern!r} matched zero test files")
            rc = 1
            continue
        leg_rc, _ = run_leg(name, [p[len(str(TOOLKIT)) + 1:] for p in files])
        rc |= leg_rc
    log(f"SUPP r452 rc={rc}")
    log("SUPP DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

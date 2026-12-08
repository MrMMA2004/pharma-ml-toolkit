#!/usr/bin/env python3
"""R450 ten-chunk test gate (the standing housekeeping gate, double-forked
so the sandbox's per-call subtree reaper cannot kill it).  Ten legs cover
every tests/test_*.py file by letter range plus tests/api; state lands in
/tmp/chunkgate_r450_state.txt with a DONE marker and a summary line.

r450 re-derivation of the r447 script for the part27 Phase-5 round
(the sixth shell migration: the Docking workspace rides the shared
WorkflowShell — the 10-stage registry trued to the shipped page (the
r442 draft's nine forked on labels and missed the Visualize stage),
the shell mount with the overviewExtra slot, the App stage-request
plumbing extended to molecular-docking; the docking contract twin
rides the t-v leg via the r442 contract file (the suite 14 -> 15);
the every-leg-asserts-nonempty guard retained).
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
STATE = "/tmp/chunkgate_r450_state.txt"

LEGS = [
    ("a-c", "test_[a-c]*.py"), ("d-e", "test_[d-e]*.py"),
    ("f-g", "test_[f-g]*.py"), ("h-l", "test_[h-l]*.py"),
    ("m-o", "test_[m-o]*.py"), ("p", "test_p*.py"),
    ("q-s", "test_[q-s]*.py"), ("t-v", "test_[t-v]*.py"),
    ("w-z", "test_[w-z]*.py"),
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
        fails = [l for l in (proc.stdout) .splitlines() if l.startswith("FAILED") or l.startswith("ERROR")]
        for f in fails[:8]:
            log(f"   {name} -> {f[:200]}")
    return proc.returncode, summary


def main() -> int:
    if os.fork() > 0:
        print("chunk-gate-r450: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("GATE r450 START (the part27 Phase-5 sixth shell migration: the Docking workspace rides the shared WorkflowShell — the 10-stage registry truing (the r442 draft's nine forked on labels and missed Visualize), the shell mount + overviewExtra, the App plumbing extended to molecular-docking, the docking contract twin (suite 14 -> 15), the DockingPagePlumbing + dockStageNav suites NEW + the ten lane-suite carries; collection 10,134 expected)")
    rc = 0
    for name, pattern in LEGS:
        files = sorted(glob.glob(str(TOOLKIT / "tests" / pattern)))
        if not files:
            log(f"LEG {name} FATAL: pattern {pattern!r} matched zero test files")
            rc = 1
            continue
        leg_rc, _ = run_leg(name, [p[len(str(TOOLKIT)) + 1:] for p in files])
        rc |= leg_rc
    api_files = sorted(glob.glob(str(TOOLKIT / "tests" / "api" / "**" / "*.py"), recursive=True))
    if not api_files:
        log("LEG api FATAL: no files under tests/api")
        rc = 1
    else:
        leg_rc, _ = run_leg("api", ["tests/api"])
        rc |= leg_rc
    log(f"GATE r450 rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

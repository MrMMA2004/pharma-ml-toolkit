#!/usr/bin/env python3
"""R757 ten-chunk gate (the r754/r756 pattern): the nine letter legs
(the api chunk rides the concurrent /tmp/api_suite2.log re-run).
Double-forked so the terminal never blocks; state in
/tmp/chunkgate_r757_state.txt with DONE.
Evidence: scratch/p27_r757_gate_*.txt (the five-branch absorption tree,
the v1.2.307 pump, the ZAP mpo stage true-up)."""
from __future__ import annotations

import os
import string
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r757_state.txt"
EVID = Path("/home/z/my-project/scratch")


def letter_leg(lo: str, hi: str) -> list[Path]:
    letters = set(string.ascii_lowercase[
        string.ascii_lowercase.index(lo):string.ascii_lowercase.index(hi) + 1])
    out = []
    for p in sorted((TOOLKIT / "tests").glob("test_*.py")):
        stem = p.stem[len("test_"):]
        if stem and stem[0] in letters:
            out.append(p)
    return out


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def run_leg(name: str, paths: list[Path]) -> int:
    t0 = time.time()
    log(f"LEG {name} START ({len(paths)} paths)")
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths
            if p.name != "test_playground.py"]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r757_gate_{name}.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    with open(ev, "a") as fh:
        fh.write(f"\n[gate] leg={name} files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={ev}\n")
    log(f"LEG {name} rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    return proc.returncode


def main() -> int:
    if os.fork() > 0:
        print("chunk-gate-r757: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("GATE START (nine letter legs; api family rides /tmp/api_suite2.log)")
    legs = [("a-c", "a", "c"), ("d-e", "d", "e"), ("f-g", "f", "g"),
            ("h-l", "h", "l"), ("m-o", "m", "o"), ("p", "p", "p"),
            ("q-s", "q", "s"), ("t-v", "t", "v"), ("w-z", "w", "z")]
    failures = 0
    for name, lo, hi in legs:
        rc = run_leg(name, letter_leg(lo, hi))
        if rc != 0:
            failures += 1
    log(f"GATE DONE failures={failures}")
    log("DONE")
    os._exit(1 if failures else 0)


if __name__ == "__main__":
    sys.exit(main())

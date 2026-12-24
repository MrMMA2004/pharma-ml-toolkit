#!/usr/bin/env python3
"""R754 ten-chunk gate (the r481/r749/r751 pattern): the nine letter legs plus
the api chunk in three thirds (the r749 chunking), double-forked so the
terminal never blocks, state in /tmp/chunkgate_r754_state.txt with DONE.
Evidence: scratch/p27_r754_gate_*.txt (the sixth-recycle venv re-proof,
the absorbed r752/r753/part33/chart-gui advances in the tree)."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")  # the host venv: the in-project .venv is reaped by the platform janitor (the r754 finding)
STATE = "/tmp/chunkgate_r754_state.txt"
EVID = Path("/home/z/my-project/scratch")


def letter_leg(lo: str, hi: str) -> list[Path]:
    import string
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
    ev = EVID / f"p27_r754_gate_{name}.txt"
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
        print("gate-r754: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("GATE r754 START (nine letter legs + api in three thirds)")
    rc = 0
    rc |= run_leg("a-c", letter_leg("a", "c"))
    rc |= run_leg("d-e", letter_leg("d", "e"))
    rc |= run_leg("f-g", letter_leg("f", "g"))
    rc |= run_leg("h-l", letter_leg("h", "l"))
    rc |= run_leg("m-o", letter_leg("m", "o"))
    rc |= run_leg("p", letter_leg("p", "p"))
    rc |= run_leg("q-s", letter_leg("q", "s"))
    rc |= run_leg("t-v", letter_leg("t", "v"))
    rc |= run_leg("w-z", letter_leg("w", "z"))
    # the api chunk in three thirds (the r749 pattern)
    api_files = sorted((TOOLKIT / "tests" / "api").glob("test_*.py"))
    thirds = [api_files[i::3] for i in range(3)]
    for i, third in enumerate(thirds, 1):
        rc |= run_leg(f"api{i}", third)
    log(f"GATE r754 ALL rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

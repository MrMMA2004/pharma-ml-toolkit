#!/usr/bin/env python3
"""R474 gate completion runner: the two superseded legs re-run whole on the
post-fix tree (a-c ran before the 16:29 registry-pointer edit, f-g ran
pre-fix rc=1 -- the four test_ga_checkpoint_identity failures and the
resumability assertion failures all share the one root cause the 16:29
OPERATION_REGISTRY implementation-pointer edit cures), plus the three
first-flight legs t-v / w-z / api.  Same double-fork pattern as
chunk_gate_r474.py; evidence files named per the house supersede pattern.
"""
from __future__ import annotations

import os
import string
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r474b_state.txt"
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
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r474_gate_{name}.txt"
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
        print("gate-r474b: forked")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("GATE r474b START (a-c rerun + f-g rerun + t-v/w-z/api first flight)")
    rc = 0
    rc |= run_leg("f-g_rerun", letter_leg("f", "g"))
    rc |= run_leg("a-c_rerun", letter_leg("a", "c"))
    rc |= run_leg("t-v", letter_leg("t", "v"))
    rc |= run_leg("w-z", letter_leg("w", "z"))
    rc |= run_leg("api", sorted((TOOLKIT / "tests" / "api").glob("test_*.py")))
    log(f"GATE r474b rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

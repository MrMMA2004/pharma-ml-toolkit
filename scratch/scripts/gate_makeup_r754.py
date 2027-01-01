#!/usr/bin/env python3
"""R754 makeup legs: a-c + f-g + m-o (the measurement-last pin trues
after the three-branch absorption: the contract 238->245 pins, the
api.d.ts regen, the md-correlation surface, the vitest clause
reword, the connection/contract + architecture metrics + capability
regen). Double-forked, state in /tmp."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r754_makeup_state.txt"
EVID = Path("/home/z/my-project/scratch")


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def run_leg(name: str, paths: list[Path]) -> int:
    t0 = time.time()
    log(f"MAKEUP {name} START ({len(paths)} paths)")
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths
             if p.name != "test_playground.py"]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r754_gate_{name}-makeup.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    with open(ev, "a") as fh:
        fh.write(f"\n[gate] makeup leg={name} files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={ev}\n")
    log(f"MAKEUP {name} rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    return proc.returncode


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


def main() -> int:
    if os.fork() > 0:
        print("makeup-r751: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    # the w-z leg needs node_modules alive (the zustand-reap class):
    # restore BOTH trees before any leg runs
    subprocess.run(["bash", "/home/z/my-project/scratch/shell/nm_restore.sh"],
                   capture_output=True)
    log("nm_restore done (both trees hardlinked in place)")
    rc = 0
    rc |= run_leg("a-c", letter_leg("a", "c"))
    rc |= run_leg("f-g", letter_leg("f", "g"))
    rc |= run_leg("m-o", letter_leg("m", "o"))
    rc |= run_leg("f-g", letter_leg("f", "g"))
    rc |= run_leg("h-l", letter_leg("h", "l"))
    rc |= run_leg("p", letter_leg("p", "p"))
    rc |= run_leg("w-z", letter_leg("w", "z"))
    log(f"MAKEUP r751 ALL rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

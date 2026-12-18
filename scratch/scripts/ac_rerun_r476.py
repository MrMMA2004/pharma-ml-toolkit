#!/usr/bin/env python3
"""R476 a-c makeup leg (the first flight was the -15 load casualty at
110s when the concurrent collection census tipped the machine over --
the r436 double-session class).  Same 58 paths, in-tree, quiet machine.
State /tmp/ac_r476_state.txt with DONE, evidence
scratch/logs/p27_r476_gate_a-c_rerun.txt."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/ac_r476_state.txt"
EVID = Path("/home/z/my-project/scratch/logs/p27_r476_gate_a-c_rerun.txt")

import string
letters = set(string.ascii_lowercase[
    string.ascii_lowercase.index("a"):string.ascii_lowercase.index("c") + 1])
PATHS = sorted(
    p.relative_to(TOOLKIT).as_posix()
    for p in (TOOLKIT / "tests").glob("test_*.py")
    if p.stem[len("test_"):] and p.stem[len("test_"):][0] in letters
)


def main() -> int:
    if os.fork() > 0:
        print("ac-r476: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    t0 = time.time()
    Path(STATE).write_text(
        f"[{time.strftime('%H:%M:%S')}] a-c makeup START ({len(PATHS)} paths)\n")
    proc = subprocess.run(
        [PY, "-m", "pytest", *PATHS, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    EVID.write_text((proc.stdout or "") + (proc.stderr or ""))
    with open(EVID, "a") as fh:
        fh.write(f"\n[gate] leg=a-c_rerun files={len(PATHS)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s (the first flight's -15 was "
                 "the load casualty, the r436 class -- this is the quiet-machine "
                 "makeup)\n")
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] a-c makeup rc={proc.returncode} "
                 f"{int(time.time() - t0)}s\nDONE\n")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

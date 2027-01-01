#!/usr/bin/env python3
"""R476 d-e makeup leg (the first flight caught the expected carrier
class: the documentation-consistency guard wanting the worklog's newest
round == the counter -- the r476 entry + the 272 bump ARE the repair).
The 35 d-e paths, in-tree, quiet machine.  State /tmp/de_r476_state.txt
with DONE, evidence scratch/logs/p27_r476_gate_d-e_rerun.txt."""
from __future__ import annotations

import os
import string
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/de_r476_state.txt"
EVID = Path("/home/z/my-project/scratch/logs/p27_r476_gate_d-e_rerun.txt")

letters = set(string.ascii_lowercase[
    string.ascii_lowercase.index("d"):string.ascii_lowercase.index("e") + 1])
PATHS = sorted(
    p.relative_to(TOOLKIT).as_posix()
    for p in (TOOLKIT / "tests").glob("test_*.py")
    if p.stem[len("test_"):] and p.stem[len("test_"):][0] in letters
)


def main() -> int:
    if os.fork() > 0:
        print("de-r476: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    t0 = time.time()
    Path(STATE).write_text(
        f"[{time.strftime('%H:%M:%S')}] d-e makeup START ({len(PATHS)} paths)\n")
    proc = subprocess.run(
        [PY, "-m", "pytest", *PATHS, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    EVID.write_text((proc.stdout or "") + (proc.stderr or ""))
    with open(EVID, "a") as fh:
        fh.write(f"\n[gate] leg=d-e_rerun files={len(PATHS)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s (the first flight's lone "
                 "FAILED was the documentation-consistency guard's carrier class "
                 "-- the worklog r476 entry + the counter 272 bump are the repair; "
                 "this is the quiet-machine makeup)\n")
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] d-e makeup rc={proc.returncode} "
                 f"{int(time.time() - t0)}s\nDONE\n")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

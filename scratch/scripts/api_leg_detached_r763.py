#!/usr/bin/env python3
"""r763 detached api-gate leg runner (the dev_daemon double-fork recipe
applied to the oversized api batches: reparented to PID 1 so it survives
between tool calls; writes evidence + a DONE marker)."""
from __future__ import annotations

import os
import subprocess
import sys

TOOLKIT = "/home/z/my-project/pharma-ml-toolkit"
PY = "/home/z/pml-venv/bin/python"
EVID = "/home/z/my-project/scratch"
MARK = "/tmp/api_leg_r763_done.txt"


def main() -> int:
    lo, hi = int(sys.argv[1]), int(sys.argv[2])
    name = sys.argv[3] if len(sys.argv) > 3 else f"api_{lo}_{hi}"
    import glob
    files = sorted(glob.glob(f"{TOOLKIT}/tests/api/test_*.py"))[lo - 1:hi]
    out = f"{EVID}/r763_gate_{name}.txt"
    with open(out, "w") as ev:
        proc = subprocess.run(
            [PY, "-m", "pytest", *files, "-q", "-p", "no:cacheprovider",
             "--no-header", "-rfE"],
            cwd=TOOLKIT, stdout=ev, stderr=subprocess.STDOUT, check=False,
        )
    with open(MARK, "a") as m:
        m.write(f"{name} rc={proc.returncode} files={len(files)}\n")
    return proc.returncode


if __name__ == "__main__":
    if os.fork() > 0:
        print(f"api-leg {sys.argv[3]}: forked (detached)")
        sys.exit(0)
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    devnull = os.open(os.devnull, os.O_RDWR)
    os.dup2(devnull, 0), os.dup2(devnull, 1), os.dup2(devnull, 2)
    sys.exit(main())

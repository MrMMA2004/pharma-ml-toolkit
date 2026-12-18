#!/usr/bin/env python3
"""R485 api leg (the r471/r473/r484 green-by-evidence class): the api
chunk alone, detached, evidence to the standard gate filename."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
EVID = Path("/home/z/my-project/scratch/logs/p27_r485_gate_api.txt")
STATE = "/tmp/api_leg_r485_state.txt"


def main() -> int:
    if os.fork() > 0:
        print("api-leg-r485: forked")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    t0 = time.time()
    Path(STATE).write_text(
        f"[{time.strftime('%H:%M:%S')}] api flight START (84 files)\n")
    paths = sorted((TOOLKIT / "tests" / "api").glob("test_*.py"))
    proc = subprocess.run(
        [PY, "-m", "pytest", *[p.relative_to(TOOLKIT).as_posix() for p in paths],
         "-q", "-p", "no:cacheprovider", "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    EVID.write_text((proc.stdout or "") + (proc.stderr or ""))
    with open(EVID, "a") as fh:
        fh.write(f"\n[gate] leg=api files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={EVID}\n")
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] api flight rc={proc.returncode} "
                 f"{int(time.time() - t0)}s\n")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

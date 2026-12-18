#!/usr/bin/env python3
"""R476 api chunk, DETACHED (the r474 authoritative pattern): pytest
tests/api in one foreground-within-the-daemon run, state in
/tmp/apigate_r476_state.txt with DONE, evidence
scratch/logs/p27_r476_gate_api.txt."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/apigate_r476_state.txt"
EVID = Path("/home/z/my-project/scratch/logs") / "p27_r476_gate_api.txt"


def main() -> int:
    if os.fork() > 0:
        print("apigate-r476: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    t0 = time.time()
    Path(STATE).write_text(f"[{time.strftime('%H:%M:%S')}] API leg START\n")
    proc = subprocess.run(
        [PY, "-m", "pytest", "tests/api", "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    EVID.write_text((proc.stdout or "") + (proc.stderr or ""))
    with open(EVID, "a") as fh:
        fh.write(f"\n[gate] leg=api rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={EVID}\n")
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] API leg rc={proc.returncode} "
                 f"{int(time.time() - t0)}s\nDONE\n")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

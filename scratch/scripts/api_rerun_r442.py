#!/usr/bin/env python3
"""R442 api-leg isolation re-run (double-forked, the gate pattern).

The main gate's api leg was SIGKILLed at 17:15:56 with two recorded
TestMLExplain failures; this re-run decides real-vs-kill at the same
collection, quietly (the double-session load class precedent).
"""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
LOG = Path("/tmp/api_r442_rerun.log")

if os.fork() > 0:
    print("api-rerun: forked (grandchild reparents to PID 1)")
    sys.exit(0)
os.setsid()
if os.fork() > 0:
    os._exit(0)

LOG.write_text("")
t0 = time.time()
proc = subprocess.run(
    [PY, "-m", "pytest", "tests/api", "-q", "-p", "no:cacheprovider",
     "--no-header", "-rfE"],
    cwd=TOOLKIT, capture_output=True, text=True, check=False,
)
out = proc.stdout or ""
tail = "\n".join(out.strip().splitlines()[-6:])
LOG.write_text(
    f"rc={proc.returncode} {int(time.time() - t0)}s\n{tail}\n"
    f"FAILURES:\n"
    + "\n".join(l for l in out.splitlines() if l.startswith("FAILED"))
)
os._exit(proc.returncode)

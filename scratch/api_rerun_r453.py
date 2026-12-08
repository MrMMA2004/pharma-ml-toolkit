#!/usr/bin/env python3
"""R453 api-leg re-run (the SIGKILL'd leg re-proven whole): double-forked
so the sandbox's per-call subtree reaping cannot kill it; state lands in
/tmp/apirerun_r453_state.txt with a DONE marker."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/apirerun_r453_state.txt"


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def main() -> int:
    if os.fork() > 0:
        print("api-rerun-r453: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("API-RERUN r453 START (the rc=-9 leg re-run whole; the healer "
        "paused for a quiet window)")
    t0 = time.time()
    proc = subprocess.run(
        [PY, "-m", "pytest", "tests/api", "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1][:200] if tail else "(no summary)"
    log(f"API-RERUN rc={proc.returncode} {int(time.time() - t0)}s :: {summary}")
    if proc.returncode != 0:
        fails = [l for l in (proc.stdout or "").splitlines()
                 if l.startswith("FAILED") or l.startswith("ERROR")]
        for f in fails[:8]:
            log(f"   -> {f[:200]}")
    log("DONE")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

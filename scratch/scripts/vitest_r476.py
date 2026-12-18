#!/usr/bin/env python3
"""R476 vitest lane, DETACHED, from the escape home's frontend (the
r475 precedent -- the mirror frontend carries the node_modules).  State
in /tmp/vitest_r476_state.txt with DONE, evidence
scratch/logs/p27_r476_vitest.txt."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

FRONTEND = "/home/z/.fe-r466/pharma-ml-toolkit/frontend"
STATE = "/tmp/vitest_r476_state.txt"
EVID = Path("/home/z/my-project/scratch/logs/p27_r476_vitest.txt")


def main() -> int:
    if os.fork() > 0:
        print("vitest-r476: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    t0 = time.time()
    Path(STATE).write_text(f"[{time.strftime('%H:%M:%S')}] vitest START\n")
    env = dict(os.environ, CI="1")
    proc = subprocess.run(
        ["npx", "vitest", "run", "--testTimeout=30000", "--hookTimeout=30000"],
        cwd=FRONTEND, capture_output=True, text=True, check=False, env=env,
    )
    EVID.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l]
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] vitest rc={proc.returncode} "
                 f"{int(time.time() - t0)}s :: {tail[-1][:160] if tail else '(none)'}\n"
                 "DONE\n")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

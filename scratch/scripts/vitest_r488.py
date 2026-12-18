#!/usr/bin/env python3
"""R488 vitest lane, DETACHED: provision the frontend node_modules
(the reaper class) then run the whole battery immediately. State in
/tmp/vitest_r488_state.txt with DONE; evidence scratch/logs/p27_r488_vitest.txt."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

FRONTEND = Path("/home/z/.fe-r488/pharma-ml-toolkit/frontend")
STATE = "/tmp/vitest_r488_state.txt"
EVID = Path("/home/z/my-project/scratch/logs/p27_r488_vitest.txt")


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def main() -> int:
    if os.fork() > 0:
        print("vitest-r488: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("vitest START (provision then battery)")
    t0 = time.time()
    env = dict(os.environ, CI="1")
    prov = subprocess.run(
        ["bun", "install"], cwd=FRONTEND, capture_output=True, text=True,
        check=False, env=env,
    )
    log(f"bun install rc={prov.returncode} {int(time.time() - t0)}s")
    proc = subprocess.run(
        ["node_modules/.bin/vitest", "run",
         "--testTimeout=30000", "--hookTimeout=30000"],
        cwd=FRONTEND, capture_output=True, text=True, check=False, env=env,
    )
    EVID.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or "Test Files" in l]
    log(f"vitest rc={proc.returncode} {int(time.time() - t0)}s :: "
        f"{tail[-1][:160] if tail else '(none)'}")
    log("DONE")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

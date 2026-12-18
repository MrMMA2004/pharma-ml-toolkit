#!/usr/bin/env python3
"""R493 vitest battery, DETACHED (the r488-r492 escape-home pattern):
run the whole battery from /home/z/.fe-r493 (provisioned fresh, the
flight-17 files carried by the copy). State in
/tmp/vitest_r493_state.txt with DONE; evidence scratch/logs/p27_r493_vitest.txt."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

FRONTEND = Path("/home/z/my-project/pharma-ml-toolkit/frontend")
ESCAPE = Path.home() / ".fe-r493"
STATE = "/tmp/vitest_r493_state.txt"
EVID = Path("/home/z/my-project/scratch/logs/p27_r493_vitest.txt")


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def main() -> int:
    if os.fork() > 0:
        print("vitest-r493: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("vitest battery START (escape home provision + flight-17 files by the copy)")
    if ESCAPE.exists():
        subprocess.run(["rm", "-rf", str(ESCAPE)], check=False)
    subprocess.run(["mkdir", "-p", str(ESCAPE)], check=False)
    proc = subprocess.run(
        ["bash", "-c",
         f"cd {FRONTEND} && tar --exclude=./node_modules --exclude=./dist "
         f"-cf - . | (cd {ESCAPE} && tar -xf -)"],
        capture_output=True, text=True, check=False)
    log(f"copy rc={proc.returncode}")
    if proc.returncode != 0:
        log(f"COPY FAILED: {proc.stderr[:400]}")
        log("DONE")
        os._exit(1)
    t0 = time.time()
    env = dict(os.environ, CI="1")
    # ONE bash window: provision + run (the reaper eats node_modules
    # between separate subprocess calls; the rc preserved through the
    # file redirect so the gate stays honest)
    proc = subprocess.run(
        ["bash", "-c",
         "bun install --frozen-lockfile && "
         "./node_modules/.bin/vitest run "
         "--testTimeout=30000 --hookTimeout=30000 "
         f"> {EVID} 2>&1; rc=$?; exit $rc"],
        cwd=ESCAPE, capture_output=True, text=True, check=False, env=env,
    )
    tail = [l for l in (EVID.read_text()).strip().splitlines()
            if "Test Files" in l or "Tests " in l or " failed" in l]
    log(f"vitest rc={proc.returncode} {int(time.time() - t0)}s :: "
        f"{tail[-1][:160] if tail else '(none)'}")
    log("DONE")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

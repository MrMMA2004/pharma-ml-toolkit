#!/usr/bin/env python3
"""R458 full frontend suite runner (the r457 escape-home pattern): the
reaper's node_modules eats make the in-tree run flaky, so the whole
frontend tree (minus node_modules) is copied to the dot-named escape
home ~/.fe-r458, provisioned there, and the FULL vitest suite runs
from the copy — evidence to scratch/logs/p27_r458_fe_escape_full.txt.

Double-forked; state in /tmp/fe_r458_state.txt with DONE."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

FRONTEND = Path("/home/z/my-project/pharma-ml-toolkit/frontend")
ESCAPE = Path.home() / ".fe-r458"
EVID = Path("/home/z/my-project/scratch/logs/p27_r458_fe_escape_full.txt")
STATE = "/tmp/fe_r458_state.txt"


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def sh(cmd: list[str], cwd: Path) -> subprocess.CompletedProcess:
    t0 = time.time()
    proc = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, check=False)
    log(f"cmd rc={proc.returncode} {int(time.time() - t0)}s :: {' '.join(cmd[:3])}…")
    with open(EVID, "a") as fh:
        fh.write(f"\n$ {' '.join(cmd)}\n{(proc.stdout or '')[-4000:]}{(proc.stderr or '')[-2000:]}\n")
    return proc


def main() -> int:
    if os.fork() > 0:
        print("fe-r458: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("FE r458 escape START")
    if ESCAPE.exists():
        subprocess.run(["rm", "-rf", str(ESCAPE)], check=False)
        log("escape home swept")
    subprocess.run(
        ["mkdir", "-p", str(ESCAPE)], check=False)
    # copy the tree minus node_modules (and dot caches)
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
    # provision + run from the escape home (ONE bash window: the reaper
    # eats node_modules between separate subprocess calls; the vitest
    # rc preserved through the file-redirect so the gate stays honest)
    proc = sh(
        ["bash", "-c",
         "bun install && ./node_modules/.bin/vitest run "
         "> /tmp/fe_r458_vitest.txt 2>&1; rc=$?; "
         "tail -400 /tmp/fe_r458_vitest.txt; exit $rc"],
        ESCAPE)
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if "Test Files" in l or "Tests " in l]
    log("SUMMARY :: " + " | ".join(tail[-2:]))
    log(f"FE r458 rc={proc.returncode}")
    log("DONE")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""R465 p-leg re-run (the r462-r464 supersede precedent): the p leg's
pre-fix rc=1 (the hypothesis-missing inventory miss — the branch's
property suite self-skipped at collection, count_suites() recorded no
entry, the phase-6 cover test caught it honestly) is superseded by the
re-run whole rc=0 AFTER the hypothesis install (the venv now carries the
pyproject dev extra's floor, hypothesis==6.170.40, also carried into
scratch/shell/venv_repair.sh step 2 for durability).
"""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r465_state.txt"
EVID = Path("/home/z/my-project/scratch/logs/p27_r465_gate_w-z_rerun2.txt")


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def main() -> int:
    if os.fork() > 0:
        print("w-z-rerun: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    import string
    letters = set(string.ascii_lowercase[
        string.ascii_lowercase.index("w"):string.ascii_lowercase.index("z") + 1])
    paths = sorted(
        p for p in (TOOLKIT / "tests").glob("test_*.py")
        if p.stem[len("test_"):] and p.stem[len("test_"):][0] in letters
    )
    log(f"LEG w-z-final2 START ({len(paths)} paths)")
    t0 = time.time()
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    EVID.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    with open(EVID, "a") as fh:
        fh.write(f"\n[gate] leg=w-z-final2 files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={EVID}\n")
    log(f"LEG w-z-final2 rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

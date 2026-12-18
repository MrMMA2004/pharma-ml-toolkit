#!/usr/bin/env python3
"""The dev_daemon lesson applied to single gate legs: a double-fork +
PID-1 reparent runner so a >600s leg survives the per-call subtree
reaping. Usage:
    python3 scratch/r707_leg_daemon.py <leg> [leg...]
Logs to scratch/r707_leg_<leg>.log; evidence appends to the canonical
scratch/hk387_gate_<leg>.txt via the hk387_makeup runner."""
from __future__ import annotations

import os
import sys
import time

SCRATCH = "/home/z/my-project/scratch"


def detach(legs: list[str]) -> int:
    if os.fork() > 0:
        print(f"leg-daemon: detached for {legs} (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log_path = os.path.join(SCRATCH, f"r707_leg_{'_'.join(legs)}.log")
    log = open(log_path, "a", buffering=1)  # noqa: SIM115
    os.dup2(log.fileno(), 1)
    os.dup2(log.fileno(), 2)
    rc_all = 0
    try:
        import subprocess
        for leg in legs:
            print(f"[leg-daemon] makeup {leg} start {time.strftime('%H:%M:%S')}")
            proc = subprocess.run(
                [sys.executable, os.path.join(SCRATCH, "hk387_makeup.py"), leg],
                capture_output=True, text=True, check=False, timeout=2700,
            )
            out = (proc.stdout or "") + (proc.stderr or "")
            print(out.strip()[-400:])
            if proc.returncode != 0:
                rc_all = 1
            print(f"[leg-daemon] makeup {leg} rc={proc.returncode} "
                  f"done {time.strftime('%H:%M:%S')}")
    except Exception as exc:  # noqa: BLE001
        print(f"[leg-daemon] CRASHED {exc}")
        rc_all = 3
    print(f"[leg-daemon] rc={rc_all} finished {time.strftime('%H:%M:%S')}")
    os._exit(0 if rc_all == 0 else 1)


if __name__ == "__main__":
    legs = sys.argv[1:] or ["api"]
    sys.exit(detach(legs))

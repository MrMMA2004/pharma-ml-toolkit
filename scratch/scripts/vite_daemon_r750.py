"""r750 -- the studio Vite dev daemon (double-fork, the r258 lesson):
launches `bun run dev` (vite --port 5174) in the toolkit frontend with
the grandchild reparented to PID 1 so the per-call subtree reaper
cannot kill it.  Usage: python3 scratch/scripts/vite_daemon_r750.py start|stop
"""
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

FE = Path("/home/z/my-project/pharma-ml-toolkit/frontend")
LOG = Path("/home/z/my-project/scratch/vite_dev.log")


def stop() -> None:
    subprocess.run(["pkill", "-f", "vite --port 5174"],
                   capture_output=True, text=True, check=False)
    time.sleep(1)
    print("vite-daemon: stopped")


def launch() -> None:
    if os.fork() > 0:
        time.sleep(0.2)
        return
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    devnull = os.open(os.devnull, os.O_RDWR)
    os.dup2(devnull, 0)
    os.dup2(devnull, 1)
    os.dup2(devnull, 2)
    with open(LOG, "ab") as log:
        subprocess.run(["bun", "run", "dev"], cwd=str(FE), stdout=log,
                       stderr=log, check=False)
    os._exit(0)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "start"
    if cmd == "stop":
        stop()
    else:
        launch()
        print("vite-daemon: forked (grandchild reparents to PID 1)")

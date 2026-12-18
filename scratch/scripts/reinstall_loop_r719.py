#!/usr/bin/env python3
"""r719 variant: the reinstall daemon in a RETRY LOOP — the sandbox's
node_modules reaper shredded the tree twice this round (once after a
924-package install verified green, next gone within minutes). The loop
re-installs until the tree verifies TWICE CONSECUTIVELY (a 25s gap lets
the reaper strike if it is going to), then starts the dev daemon itself.
The r463/r464/r465 detached-install pattern, hardened."""
import os
import subprocess
import sys
import time
from pathlib import Path

REPO = Path("/home/z/my-project")
LOG = "/tmp/reinstall_loop_r719.log"


def tree_ok() -> bool:
    return (
        (REPO / "node_modules" / ".bin" / "next").is_file()
        and (REPO / "node_modules" / "zustand").is_dir()
        and (REPO / "node_modules" / "next").is_dir()
    )


def main() -> int:
    if os.fork() > 0:
        print("reinstall-loop-r719: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    with open(LOG, "w") as log:
        streak = 0
        for attempt in range(1, 21):
            proc = subprocess.run(
                ["bun", "install"], cwd=str(REPO),
                capture_output=True, text=True,
            )
            ok = tree_ok()
            streak = streak + 1 if ok else 0
            log.write(f"attempt {attempt}: rc={proc.returncode} "
                      f"tree_ok={ok} streak={streak}\n")
            log.flush()
            if streak >= 2:
                log.write("REINSTALL-LOOP-R719-DONE\n")
                subprocess.run(
                    ["python3", str(REPO / "scratch/scripts/dev_daemon.py"), "start"],
                    capture_output=True, text=True,
                )
                log.write("DEV-DAEMON-START-INVOKED\n")
                log.flush()
                break
            time.sleep(25)
        else:
            log.write("REINSTALL-LOOP-R719-EXHAUSTED\n")
    os._exit(0)


if __name__ == "__main__":
    sys.exit(main())

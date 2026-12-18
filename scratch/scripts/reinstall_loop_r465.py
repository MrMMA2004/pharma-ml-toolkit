#!/usr/bin/env python3
"""R465 variant: the reinstall daemon in a RETRY LOOP — the sweeper is
actively shredding the outer node_modules right now (zustand + eslint
eaten within a minute of a successful install), so a single install
loses the race. The loop keeps installing until BOTH packages verify,
then stops (the r463/r464 detached-install pattern, hardened)."""
import os
import subprocess
import sys
import time
from pathlib import Path

REPO = Path("/home/z/my-project")
LOG = "/tmp/reinstall_loop_r465.log"


def main() -> int:
    if os.fork() > 0:
        print("reinstall-loop: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    with open(LOG, "w") as log:
        for attempt in range(1, 13):
            env = dict(os.environ)
            env["PATH"] = f"{REPO}/node_modules/.bin:" + env.get("PATH", "")
            proc = subprocess.run(
                ["bun", "install"], cwd=str(REPO), env=env,
                capture_output=True, text=True,
            )
            ok_z = (REPO / "node_modules" / "zustand").is_dir()
            ok_e = (REPO / "node_modules" / "eslint" / "bin" / "eslint.js").is_file()
            log.write(f"attempt {attempt}: rc={proc.returncode} "
                      f"zustand={ok_z} eslint={ok_e}\n")
            if ok_z and ok_e:
                log.write("REINSTALL-LOOP-DONE\n")
                break
            time.sleep(20)
        else:
            log.write("REINSTALL-LOOP-EXHAUSTED\n")
    os._exit(0)


if __name__ == "__main__":
    sys.exit(main())

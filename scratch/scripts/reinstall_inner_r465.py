#!/usr/bin/env python3
"""R465 variant of the r463 reinstall daemon: the INNER frontend's
node_modules (pharma-ml-toolkit/frontend) — the same per-call-subtree
reaping class, the same double-fork cure. The branch absorbed this round
added the playwright dev dep to the inner package.json, so the install
must run before the vitest suite can re-prove the 1,207-test pin.
"""
import os
import subprocess
import sys
from pathlib import Path

FRONTEND = Path("/home/z/my-project/pharma-ml-toolkit/frontend")
LOG = "/tmp/reinstall_inner_r465.log"


def main() -> int:
    if os.fork() > 0:
        print("reinstall-inner: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    with open(LOG, "w") as log:
        env = dict(os.environ)
        env["PATH"] = f"{FRONTEND}/node_modules/.bin:" + env.get("PATH", "")
        proc = subprocess.run(
            ["bun", "install"], cwd=str(FRONTEND), env=env,
            capture_output=True, text=True,
        )
        log.write(f"bun install rc={proc.returncode}\n")
        log.write((proc.stdout or "")[-500:] + "\n" + (proc.stderr or "")[-500:] + "\n")
        ok = (FRONTEND / "node_modules" / ".bin" / "vitest").exists()
        log.write(f"bin/vitest={ok}\nREINSTALL-DONE\n")
    os._exit(0)


if __name__ == "__main__":
    sys.exit(main())

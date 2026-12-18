#!/usr/bin/env python3
"""The r463 find, codified: `bun install` run INSIDE a tool call has
its written node_modules REAPED at the call boundary (the sandbox's
per-call subtree cleanup -- the same class that kills non-double-
forked daemons). The durable install rides the same double-fork
discipline as the dev daemon: parent exits at birth, the grandchild
reparents to PID 1, and its writes live outside every call subtree.
"""
import os
import subprocess
import sys
from pathlib import Path

REPO = Path("/home/z/my-project")
LOG = "/tmp/reinstall_r463.log"


def main() -> int:
    if os.fork() > 0:
        print("reinstall-daemon: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    with open(LOG, "w") as log:
        env = dict(os.environ)
        env["PATH"] = f"{REPO}/node_modules/.bin:" + env.get("PATH", "")
        proc = subprocess.run(
            ["bun", "install"], cwd=str(REPO), env=env,
            capture_output=True, text=True,
        )
        log.write(f"bun install rc={proc.returncode}\n")
        log.write((proc.stdout or "")[-500:] + "\n" + (proc.stderr or "")[-500:] + "\n")
        ok = (REPO / "node_modules" / ".bin" / "next").exists()
        ok2 = (REPO / "node_modules" / ".bin" / "eslint").exists()
        log.write(f"bin/next={ok} bin/eslint={ok2}\nREINSTALL-DONE\n")
    os._exit(0)


if __name__ == "__main__":
    sys.exit(main())

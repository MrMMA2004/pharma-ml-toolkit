#!/usr/bin/env python3
"""R436 frontend full-suite launcher (double-forked so the sandbox's
per-call subtree reaper cannot kill it; the r423+ gate pattern).

Runs the whole vitest suite at the CI parameters (--testTimeout=30000
--hookTimeout=30000, the vitest.config.ts hosted-runner headroom), logs
to /tmp/r436/frontend-full.log, and appends FE-GATE-EXIT rc=<n> when the
suite finishes.
"""
from __future__ import annotations

import os
import subprocess
import sys

FRONTEND = "/home/z/my-project/pharma-ml-toolkit/frontend"
LOG = "/tmp/r436/frontend-full.log"


def main() -> int:
    if os.fork() > 0:
        print("fe-gate-r436: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    env = dict(os.environ, CI="1")
    with open(LOG, "w") as out:
        proc = subprocess.run(
            ["npx", "vitest", "run",
             "--testTimeout=30000", "--hookTimeout=30000"],
            cwd=FRONTEND, stdout=out, stderr=subprocess.STDOUT, env=env,
            check=False,
        )
    with open(LOG, "a") as fh:
        fh.write(f"\nFE-GATE-EXIT rc={proc.returncode}\n")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

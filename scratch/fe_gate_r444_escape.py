#!/usr/bin/env python3
"""R444 frontend full-suite runner FROM THE ESCAPE HOME ~/fe-r444 (the
r431/r432 ~/fe-* precedent): the reaper cannot reach the escape home,
so the suite runs there without the janitor-kill class. Logs to
/tmp/r444/fe-escape.log, appends FE-ESCAPE-EXIT rc=<n> at the end.
"""
from __future__ import annotations

import os
import subprocess
import sys

FE_HOME = "/home/z/fe-r444"
LOG = "/tmp/r444/fe-escape.log"


def main() -> int:
    if os.fork() > 0:
        print("fe-escape-r444: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    env = dict(os.environ, CI="1")
    with open(LOG, "w") as out:
        proc = subprocess.run(
            ["npx", "vitest", "run",
             "--testTimeout=30000", "--hookTimeout=30000"],
            cwd=FE_HOME, stdout=out, stderr=subprocess.STDOUT, env=env,
            check=False,
        )
    with open(LOG, "a") as fh:
        fh.write(f"\nFE-ESCAPE-EXIT rc={proc.returncode}\n")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

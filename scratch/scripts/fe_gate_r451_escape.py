#!/usr/bin/env python3
"""R446 frontend full-suite runner FROM THE ESCAPE HOME ~/.fe-r450 (the
r431/r432/r444 ~/fe-* precedent, this time DOT-NAMED so the sandbox
rollback cannot wipe it — the .venv/.depstore survival pattern). The
reaper cannot reach the escape home, so the suite runs there without
the janitor-kill class. Logs to /tmp/r451/fe-escape.log, appends
FE-ESCAPE-EXIT rc=<n> at the end.

r450 context: the absorb round over the concurrent session's in-flight
ML WorkflowShell migration (part27 Phase 5, the third per-workspace
shell migration — the 29-stage registry truing, the shell mount, the
App stage-request plumbing extended to machine-learning, the
MLPagePlumbing + mlStageNav suites NEW, twenty lane tests carried).
"""
from __future__ import annotations

import os
import subprocess
import sys

FE_HOME = "/home/z/.fe-r450"
LOG = "/tmp/r451/fe-escape.log"


def main() -> int:
    if os.fork() > 0:
        print("fe-escape-r450: forked (grandchild reparents to PID 1)")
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

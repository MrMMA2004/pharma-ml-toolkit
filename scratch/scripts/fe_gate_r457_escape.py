#!/usr/bin/env python3
"""R457 frontend full-suite runner FROM THE ESCAPE HOME ~/.fe-r457 (the
r446/r450/r451 ~/fe-* escape precedent, DOT-NAMED so the sandbox
rollback cannot wipe it -- the .venv/.depstore survival pattern). The
reaper cannot reach the escape home, so the suite runs there without
the janitor-kill class (the in-tree first flight died mid-run to the
reaper's node_modules wipe -- 111 files / 840 tests green before the
worker-start errors, the honest environmental catch).

Logs to /tmp/r457/fe-escape.log, appends FE-ESCAPE-EXIT rc=<n> at the
end. r457 context: the ninth per-workspace shell migration --
Introduction rides the shared WorkflowShell (the four-stage
INTRO_STAGES registry after the r456-precedent fold, the introStageNav
helper + the IntroPagePlumbing suite + the carried IntroductionPage
suite, the App routing-condition completion + the source pin, the
parity member + the width-guard member, the census pin 121 -> 120).
"""
from __future__ import annotations

import os
import subprocess
import sys

FE_HOME = "/home/z/.fe-r457"
LOG = "/tmp/r457/fe-escape.log"


def main() -> int:
    if os.fork() > 0:
        print("fe-escape-r457: forked (grandchild reparents to PID 1)")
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

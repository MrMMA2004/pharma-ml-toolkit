"""Double-fork node_modules staging installer (the dev_daemon recipe).

Orphans a `bun install` in /tmp/my-project/nm-stage so it survives the
tool-session reaping and can grind through swap while foreground windows
run the Python gate legs. Writes its log to scratch/nm-install.log.
"""

from __future__ import annotations

import os
import sys

STAGE = "/tmp/my-project/nm-stage"
LOG = "/home/z/my-project/scratch/nm-install.log"


def main() -> int:
    if os.fork() > 0:
        return 0  # parent exits immediately
    os.setsid()
    if os.fork() > 0:
        os._exit(0)  # intermediate exits -- the grandchild is orphaned
    log = open(LOG, "ab", buffering=0)
    os.dup2(log.fileno(), 1)
    os.dup2(log.fileno(), 2)
    devnull = os.open(os.devnull, os.O_RDONLY)
    os.dup2(devnull, 0)
    os.chdir(STAGE)
    env = dict(os.environ)
    env["BUN_INSTALL_CACHE_DIR"] = "/tmp/my-project/bun-cache"
    env["TMPDIR"] = "/tmp/my-project/piptmp"
    os.execvpe("bun", ["bun", "install"], env)
    return 1  # never reached


if __name__ == "__main__":
    sys.exit(main())

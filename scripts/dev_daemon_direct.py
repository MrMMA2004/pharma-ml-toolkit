#!/usr/bin/env python3
"""Direct next-dev launcher (double-fork, same recipe as scratch/dev_daemon.py
but execs node_modules/.bin/next explicitly -- the bun script runner drops
PATH injection in this sandbox's cron environment)."""
import os
import sys

PROJECT = "/home/z/my-project"
LOG = os.path.join(PROJECT, "dev.log")
NEXT_BIN = os.path.join(PROJECT, "node_modules", ".bin", "next")


def main() -> int:
    if os.fork() > 0:
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log = open(LOG, "ab", buffering=0)
    os.dup2(log.fileno(), 1)
    os.dup2(log.fileno(), 2)
    devnull = os.open(os.devnull, os.O_RDONLY)
    os.dup2(devnull, 0)
    os.chdir(PROJECT)
    os.environ["PATH"] = os.path.join(PROJECT, "node_modules", ".bin") + ":" + os.environ.get("PATH", "")
    os.execvp("node", ["node", NEXT_BIN, "dev", "-p", "3000"])
    return 1


if __name__ == "__main__":
    sys.exit(main())

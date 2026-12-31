"""Generic double-fork background runner (the dev_daemon pattern).

Usage: python3 scratch/fg_daemon.py <logfile> <command> [args...]
The grandchild is fully orphaned (two forks + setsid) and its output
goes to <logfile>; the parent exits 0 immediately so the tool window
closes while the work continues.
"""
from __future__ import annotations

import os
import sys


def main() -> int:
    if len(sys.argv) < 3:
        print("usage: fg_daemon.py <logfile> <command> [args...]", file=sys.stderr)
        return 2
    logfile, command = sys.argv[1], sys.argv[2:]
    log = open(logfile, "ab", buffering=0)
    log.write(f"[fg-daemon] launch: {' '.join(command)}\n".encode())
    if os.fork() > 0:
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    os.dup2(log.fileno(), 1)
    os.dup2(log.fileno(), 2)
    devnull = os.open(os.devnull, os.O_RDONLY)
    os.dup2(devnull, 0)
    os.chdir("/home/z/my-project")
    os.execvp(command[0], command)
    return 1


if __name__ == "__main__":
    sys.exit(main())

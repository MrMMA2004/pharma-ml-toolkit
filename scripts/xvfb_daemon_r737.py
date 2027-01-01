"""Double-fork Xvfb launcher (the dev_daemon standing recipe).

The sandbox reaps session-attached processes between commands; two forks +
setsid fully orphan Xvfb so the Qt UI gate chunks have their display.
"""
from __future__ import annotations

import os
import sys


def main() -> int:
    if os.fork() > 0:
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    devnull = os.open(os.devnull, os.O_RDWR)
    os.dup2(devnull, 0)
    os.dup2(devnull, 1)
    os.dup2(devnull, 2)
    os.execvp("Xvfb", ["Xvfb", ":99", "-screen", "0", "1280x800x24", "-nolisten", "tcp"])
    return 1


if __name__ == "__main__":
    sys.exit(main())

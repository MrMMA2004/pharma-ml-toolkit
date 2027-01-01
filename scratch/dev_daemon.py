"""Double-fork dev-server launcher (the standing recipe).

The sandbox reaps every process still attached to the tool command's
session; a plain `nohup ... &` dies between commands.  Two forks +
setsid fully orphan the server so it survives -- the ONLY launch that
does (see the worklog's standing traps).

r782 — the disk-space guard (brainstorm item 12): the daemon refuses
to launch when the filesystem that holds the project has less than
MIN_FREE_BYTES free, and warns (without refusing) below WARN_FREE_BYTES.
A dev server that fills the last megabytes corrupts .next builds,
SQLite journals and the zip ritual mid-write; the guard fails the
launch EARLY, loudly, and with the remedy in the message, instead.
"""

from __future__ import annotations

import os
import shutil
import sys

PROJECT = "/home/z/my-project"
LOG = os.path.join(PROJECT, "dev.log")

# The guard thresholds (brainstorm item 12). Next.js dev writes
# hundreds of MB into .next; the toolchain needs real headroom.
MIN_FREE_BYTES = 512 * 1024 * 1024   # refuse below 512 MiB
WARN_FREE_BYTES = 2 * 1024 * 1024 * 1024  # warn below 2 GiB


def disk_guard(project: str = PROJECT) -> tuple[bool, str]:
    """Return (allowed, message). Allowed is False only below MIN."""
    usage = shutil.disk_usage(os.path.dirname(project) or "/")
    free = usage.free
    gib = free / (1024 ** 3)
    if free < MIN_FREE_BYTES:
        return False, (
            f"disk guard: only {free / (1024 ** 2):.0f} MiB free "
            f"({gib:.2f} GiB) under the project; the dev server needs at "
            f"least {MIN_FREE_BYTES // (1024 * 1024)} MiB of headroom for "
            ".next writes. Free space (e.g. remove old dist-archive zips "
            "or ~/.cache) and launch again."
        )
    if free < WARN_FREE_BYTES:
        return True, (
            f"disk guard warning: {gib:.2f} GiB free under the project; "
            "large builds may fail. Consider clearing space."
        )
    return True, f"disk guard: {gib:.2f} GiB free"


def main() -> int:
    allowed, message = disk_guard()
    with open(LOG, "ab", buffering=0) as log:
        log.write((message + "\n").encode("utf-8"))
    if not allowed:
        print(message, file=sys.stderr)
        return 1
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
    os.chdir(PROJECT)
    os.execvp("bun", ["bun", "run", "dev"])
    return 1  # never reached


if __name__ == "__main__":
    sys.exit(main())

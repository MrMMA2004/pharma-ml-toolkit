#!/usr/bin/env python3
"""R473 pre-reset check: zero-deliberate-loss proof before `git reset --hard origin/main`.

Walks every path tracked in origin/main and compares the on-disk content's
blob sha1 against the committed blob sha. Mismatches = disk content that
differs from the remote truth (candidate deliberate unpushed work -- must be
inspected before reset). Missing files = reset will repair them (no loss).
Files on disk but not in origin/main survive reset untouched (untracked).
"""
import hashlib
import os
import subprocess
import sys

ROOT = "/home/z/my-project"


def main() -> int:
    out = subprocess.run(
        ["git", "-C", ROOT, "ls-tree", "-r", "-z", "origin/main"],
        capture_output=True, check=True).stdout
    entries = out.split(b"\0")
    total = mismatch = missing = 0
    mismatches: list[str] = []
    missings: list[str] = []
    for e in entries:
        if not e:
            continue
        meta, _, path = e.partition(b"\t")
        sha = meta.split()[2].decode()
        p = os.path.join(ROOT, path.decode("utf-8", "surrogateescape"))
        total += 1
        if not os.path.isfile(p):
            missing += 1
            missings.append(path.decode("utf-8", "replace"))
            continue
        size = os.path.getsize(p)
        h = hashlib.sha1(("blob %d\0" % size).encode())
        with open(p, "rb") as fh:
            for chunk in iter(lambda: fh.read(1 << 20), b""):
                h.update(chunk)
        if h.hexdigest() != sha:
            mismatch += 1
            mismatches.append(path.decode("utf-8", "replace"))
    print(f"origin/main files walked: {total}")
    print(f"mismatched (disk != origin blob): {mismatch}")
    for m in mismatches:
        print("  MISMATCH", m)
    print(f"missing on disk (reset repairs): {missing}")
    for m in missings[:15]:
        print("  missing", m)
    if missings and len(missings) > 15:
        print(f"  ... and {len(missings) - 15} more")
    return 1 if mismatches else 0


if __name__ == "__main__":
    sys.exit(main())

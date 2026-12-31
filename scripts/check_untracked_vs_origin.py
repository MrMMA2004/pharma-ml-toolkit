#!/usr/bin/env python3
"""Enumerate untracked FILES (expanding untracked dirs) and compare with origin/main.

Prints counts and differing paths only.
"""
import os
import subprocess

REPO = "/home/z/my-project"


def blob_map(ref: str) -> dict:
    out = subprocess.run(
        ["git", "-C", REPO, "ls-tree", "-r", ref],
        capture_output=True, text=True, check=True,
    ).stdout
    blobs = {}
    for line in out.splitlines():
        meta, path = line.split("\t", 1)
        blobs[path] = meta.split()[2]
    return blobs


def main() -> int:
    blobs = blob_map("origin/main")
    status = subprocess.run(
        ["git", "-C", REPO, "status", "--porcelain", "-z"],
        capture_output=True, text=True, check=True,
    ).stdout
    files = []
    for entry in status.split("\0"):
        if not entry.startswith("?? "):
            continue
        path = entry[3:].rstrip("/")
        if os.path.isdir(os.path.join(REPO, path)):
            for root, _dirs, names in os.walk(os.path.join(REPO, path)):
                for name in names:
                    files.append(os.path.relpath(os.path.join(root, name), REPO))
        else:
            files.append(path)

    same = diff = not_in_origin = 0
    differing = []
    for path in files:
        if path not in blobs:
            not_in_origin += 1
            continue
        got = subprocess.run(
            ["git", "-C", REPO, "hash-object", "--", path],
            capture_output=True, text=True,
        ).stdout.strip()
        if got == blobs[path]:
            same += 1
        else:
            diff += 1
            differing.append(path)
    print(f"untracked FILES: {len(files)}  same-as-origin: {same}  differing: {diff}  not-in-origin: {not_in_origin}")
    if differing:
        print("--- differing paths (origin is newer) ---")
        for path in differing:
            print(path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

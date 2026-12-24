#!/usr/bin/env python3
"""Compare working tree against origin/main: find real local-only deltas.
Untracked + modified files are hash-compared against origin/main blobs.
Never runs destructive ops; prints a report and saves preserve-list."""
import os
import subprocess
import sys

ROOT = os.path.expanduser("~/my-project")
os.chdir(ROOT)


def git(*args):
    return subprocess.run(["git"] + list(args), capture_output=True, text=True)


def blob_sha(path):
    r = git("hash-object", path)
    return r.stdout.strip() if r.returncode == 0 else None


origin_paths = {}
r = git("ls-tree", "-r", "origin/main")
for line in r.stdout.splitlines():
    meta, path = line.split("\t", 1)
    sha = meta.split()[2]
    origin_paths[path] = sha

# untracked files (respect .gitignore)
r = git("ls-files", "--others", "--exclude-standard")
untracked = [p for p in r.stdout.splitlines() if p]

# modified tracked files
r = git("diff", "--name-only")
modified = [p for p in r.stdout.splitlines() if p]

same, differ, local_only, missing = 0, [], [], []
for p in untracked:
    if p in origin_paths:
        s = blob_sha(p)
        if s == origin_paths[p]:
            same += 1
        else:
            differ.append(p)
    else:
        local_only.append(p)

mod_differ, mod_same = [], 0
for p in modified:
    if p in origin_paths:
        s = blob_sha(p)
        if s == origin_paths[p]:
            mod_same += 1
        else:
            mod_differ.append(p)
    else:
        local_only.append(p)

# tracked-at-HEAD paths missing from disk but present on origin (checkout restores)
print(f"origin/main paths: {len(origin_paths)}")
print(f"untracked: {len(untracked)}  (identical to origin: {same})")
print(f"untracked DIFFERING from origin: {len(differ)}")
for p in differ[:40]:
    print("  DIFF", p)
print(f"modified tracked: {len(modified)} (identical to origin: {mod_same})")
for p in mod_differ[:40]:
    print("  MODDIFF", p)
print(f"true local-only (not on origin/main): {len(local_only)}")

with open("/tmp/hk_preserve_local_only.txt", "w") as f:
    f.write("\n".join(sorted(local_only)) + "\n")
with open("/tmp/hk_preserve_differ.txt", "w") as f:
    f.write("\n".join(sorted(differ + mod_differ)) + "\n")
print("preserve lists written to /tmp")

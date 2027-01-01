#!/usr/bin/env python3
"""r723 collision audit, PASS 2 (file-level, the r722 second-script precedent):
walk the working tree file-by-file; for every REAL FILE compare bytes against
the origin/main blob at the same path when one exists. Directories and
non-existent blobs are excluded. Quarantine divergent real files whole to
scratch/quarantine_r723/ before the reset. Never prints contents."""
import hashlib
import os
import subprocess
import sys

REPO = "/home/z/my-project"
QMAGIC = os.path.join(REPO, "scratch", "quarantine_r723")

def git_bin(*args):
    return subprocess.run(["git", "-C", REPO, *args], capture_output=True)

def blob_bytes(path):
    r = git_bin("cat-file", "blob", f"origin/main:{path}")
    return r.stdout if r.returncode == 0 else None

def is_blob_at_origin(path):
    r = git_bin("cat-file", "-t", f"origin/main:{path}")
    return r.stdout.strip() == b"blob"

SKIP_PREFIXES = (".git/", "node_modules/", ".next/")
identical, divergent, only_local = [], [], []

for root, dirs, files in os.walk(REPO):
    dirs[:] = [d for d in dirs if d not in ("node_modules", ".next", ".git")]
    rel_root = os.path.relpath(root, REPO)
    for f in files:
        relp = os.path.normpath(os.path.join(rel_root, f))
        if relp.startswith(SKIP_PREFIXES):
            continue
        if not is_blob_at_origin(relp):
            continue  # not tracked at origin/main -> no collision possible
        ob = blob_bytes(relp)
        if ob is None:
            continue
        try:
            with open(os.path.join(REPO, relp), "rb") as fh:
                wb = fh.read()
        except OSError:
            continue
        if ob == wb:
            identical.append(relp)
        else:
            divergent.append(relp)

# quarantine divergent real files (idempotent)
os.makedirs(QMAGIC, exist_ok=True)
for p in divergent:
    with open(os.path.join(REPO, p), "rb") as fh:
        wb = fh.read()
    dest = os.path.join(QMAGIC, p.replace("/", "__"))
    with open(dest, "wb") as fh:
        fh.write(wb)
    print(f"QUARANTINED: {p} sha256:{hashlib.sha256(wb).hexdigest()[:16]}")

print(f"file-level pass: identical-to-origin {len(identical)}, divergent {len(divergent)}")
for p in divergent:
    print(f"  DIVERGENT: {p}")
sys.exit(0)

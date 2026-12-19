#!/usr/bin/env python3
"""r723 collision audit (the r722 precedent re-run): BEFORE reset --hard onto
origin/main, prove every dirty tracked file and every colliding untracked file
is byte-identical to the origin/main blob. Divergent files are quarantined
whole (copied) to scratch/quarantine_r723/ -- none deleted, none overwritten
without proof. Reports only counts and booleans; never file contents."""
import os
import subprocess
import sys

REPO = "/home/z/my-project"
QMAGIC = os.path.join(REPO, "scratch", "quarantine_r723")

def git(*args):
    return subprocess.run(["git", "-C", REPO, *args], capture_output=True)

def blob_bytes(path, rev):
    r = git("show", f"{rev}:{path}")
    return r.stdout if r.returncode == 0 else None

def wt_bytes(path):
    try:
        with open(os.path.join(REPO, path), "rb") as f:
            return f.read()
    except OSError:
        return None

# 1. dirty tracked files (status != ??)
st = git("status", "--porcelain").stdout.decode("utf-8", "surrogateescape").splitlines()
dirty = [ln[3:] for ln in st if not ln.startswith("??")]
untracked = [ln[3:] for ln in st if ln.startswith("??")]

# normalize quotes
def norm(p):
    return p.strip('"')

dirty = [norm(p) for p in dirty]
untracked = [norm(p) for p in untracked]

identical_t, divergent_t, missing_t = [], [], []
for p in dirty:
    ob = blob_bytes(p, "origin/main")
    wb = wt_bytes(p)
    if ob is None:
        missing_t.append(p)   # file not tracked at origin/main (deleted upstream?)
        continue
    if ob == wb:
        identical_t.append(p)
    else:
        divergent_t.append(p)

# 2. untracked files that exist as tracked blobs at origin/main
collide_i, collide_d = [], []
for p in untracked:
    ob = blob_bytes(p, "origin/main")
    if ob is None:
        continue
    wb = wt_bytes(p)
    if wb is not None and ob == wb:
        collide_i.append(p)
    else:
        collide_d.append(p)

# 3. quarantine divergent ones whole
if divergent_t or collide_d:
    os.makedirs(QMAGIC, exist_ok=True)
    import hashlib
    for p in divergent_t + collide_d:
        wb = wt_bytes(p)
        if wb is None:
            continue
        dest = os.path.join(QMAGIC, p.replace("/", "__"))
        with open(dest, "wb") as f:
            f.write(wb)
        h = hashlib.sha256(wb).hexdigest()[:16]
        print(f"QUARANTINED: {p} sha256:{h}")

print(f"dirty tracked: {len(dirty)} total -> identical-to-origin: {len(identical_t)}, divergent: {len(divergent_t)}, not-at-origin: {len(missing_t)}")
print(f"colliding untracked: {len(collide_i)} identical, {len(collide_d)} divergent")
print(f"quarantine dir: {QMAGIC} (exists={os.path.exists(QMAGIC)})")
for p in divergent_t:
    print(f"  DIVERGENT-TRACKED: {p}")
for p in missing_t[:20]:
    print(f"  NOT-AT-ORIGIN(dirty): {p}")
for p in collide_d:
    print(f"  DIVERGENT-UNTRACKED: {p}")

sys.exit(0)

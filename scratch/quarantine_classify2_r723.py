#!/usr/bin/env python3
"""r723 quarantine classification v2: resolve the mangled flat names against
git ls-files (the forward mangling is unambiguous from the tracked set),
then classify each quarantined file:
  STALE  = bytes == ghost-base (2eb0ede) -> rollback residue
  R723   = bytes == neither ghost nor origin -> the lost session's work (RESTORE)
  IDENT  = bytes == origin/main
Emits the restore manifest to scratch/r723_restore_manifest.tsv."""
import os
import subprocess

REPO = "/home/z/my-project"
Q = os.path.join(REPO, "scratch", "quarantine_r723")
GHOST = "2eb0ede"

def git_bin(*args):
    return subprocess.run(["git", "-C", REPO, *args], capture_output=True)

def blob(path, rev):
    r = git_bin("cat-file", "blob", f"{rev}:{path}")
    return r.stdout if r.returncode == 0 else None

# forward-map every tracked path (origin/main == HEAD now)
tracked = git_bin("ls-files").stdout.decode("utf-8", "surrogateescape").splitlines()
fwd = {}
for p in tracked:
    fwd[p.replace("/", "__")] = p

stale, r723, ident, unresolved = [], [], [], []
for name in sorted(os.listdir(Q)):
    src = os.path.join(Q, name)
    if not os.path.isfile(src):
        continue
    relp = fwd.get(name)
    if relp is None:
        unresolved.append(name)
        continue
    with open(src, "rb") as f:
        wb = f.read()
    ob = blob(relp, "origin/main")
    gb = blob(relp, GHOST)
    if ob is not None and ob == wb:
        ident.append(relp)
    elif gb is not None and gb == wb:
        stale.append(relp)
    else:
        r723.append(relp)

print(f"total files {len(stale)+len(r723)+len(ident)+len(unresolved)}: stale {len(stale)}, R723-RESTORE {len(r723)}, origin-equal {len(ident)}, unresolved {len(unresolved)}")

with open(os.path.join(REPO, "scratch", "r723_restore_manifest.tsv"), "w") as mf:
    for p in sorted(r723):
        qname = p.replace("/", "__")
        mf.write(f"{qname}\t{p}\n")
        print(f"  RESTORE: {p}")

for n in unresolved:
    print(f"  UNRESOLVED: {n}")

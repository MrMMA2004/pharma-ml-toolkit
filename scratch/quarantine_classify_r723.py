#!/usr/bin/env python3
"""r723 quarantine classification: for each quarantined file decide
  STALE  = bytes == the ghost-base (2eb0ede) blob -> rollback residue, junk
  R723   = bytes == neither ghost nor origin/main -> the lost session's work
  IDENTICAL-ORIGIN = bytes == origin/main (reset already restored it)
Prints the restore list (R723 class) as shell-quoted source->dest pairs."""
import os
import subprocess
import shlex

REPO = "/home/z/my-project"
Q = os.path.join(REPO, "scratch", "quarantine_r723")

def git_bin(*args):
    return subprocess.run(["git", "-C", REPO, *args], capture_output=True)

def blob(path, rev):
    r = git_bin("cat-file", "blob", f"{rev}:{path}")
    return r.stdout if r.returncode == 0 else None

stale, r723, ident, gone = [], [], [], []
for name in sorted(os.listdir(Q)):
    src = os.path.join(Q, name)
    if not os.path.isfile(src):
        continue
    relp = name.replace("__", "/")
    # reverse the flat-name mangling: it was p.replace("/", "__")
    with open(src, "rb") as f:
        wb = f.read()
    ob = blob(relp, "origin/main")
    gb = blob(relp, "2eb0ede")
    if ob is not None and ob == wb:
        ident.append(relp)
    elif gb is not None and gb == wb:
        stale.append(relp)
    elif ob is None and gb is None:
        gone.append(relp)  # not tracked at either rev -- maybe path mangled
    else:
        r723.append(relp)

print(f"total {len(stale)+len(r723)+len(ident)+len(gone)}: stale(ghost-equal) {len(stale)}, r723-work {len(r723)}, origin-equal {len(ident)}, untracked-both {len(gone)}")
print("=== R723 RESTORE LIST ===")
for p in r723:
    print(shlex.quote(p))
print("=== UNRESOLVED (not a blob at either rev) ===")
for p in gone:
    print(shlex.quote(p))

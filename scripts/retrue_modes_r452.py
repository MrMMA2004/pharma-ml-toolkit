#!/usr/bin/env python3
"""Re-true tracked-file exec modes from the git index (the r448 recipe,
fired after the twenty-second sandbox rollback restored files with
spurious +x).  Excludes scratch/shell/askpass.sh (stays +x on disk via
core.fileMode=false -- the d3abc39c-documented class)."""
import subprocess
import os
import sys

root = "/home/z/my-project"
os.chdir(root)

out = subprocess.run(["git", "ls-files", "-s"], capture_output=True,
                     text=True, check=True).stdout

fixed = 0
seen = 0
for line in out.splitlines():
    parts = line.split()
    if len(parts) < 4:
        continue
    mode, _sha, _stage, path = parts[0], parts[1], parts[2], " ".join(parts[3:])
    if mode not in ("100644", "100755"):
        continue
    if path == "scratch/shell/askpass.sh":
        continue  # the standing +x-on-disk exception
    target = 0o755 if mode == "100755" else 0o644
    full = os.path.join(root, path)
    if not os.path.exists(full) or os.path.islink(full):
        continue
    seen += 1
    cur = os.stat(full).st_mode & 0o777
    if cur != target:
        os.chmod(full, target)
        fixed += 1

print(f"walked={seen} mode-fixed={fixed}")
sys.exit(0)

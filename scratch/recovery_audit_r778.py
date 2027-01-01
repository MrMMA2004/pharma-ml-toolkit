#!/usr/bin/env python3
"""r778 recovery audit -- the rolled-back sandbox ritual (the r722/r776 pattern).

The sandbox rolled back to the round-186-era ghost (0874e89, the auto-capture
of the owner's strays; NOT on origin). This script audits the tree against
origin/main before the hard reset: every origin-tracked path that collides
with a disk file is byte-compared (git hash-object); divergent files are
quarantined whole to scratch/quarantine_r778/ (none deleted, none lost -- the
ghost remains reachable via reflog). Evidence: scratch/recovery_audit_r778.txt
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project")
EVID = ROOT / "scratch" / "recovery_audit_r778.txt"
QUAR = ROOT / "scratch" / "quarantine_r778"


def git(*args: str) -> str:
    r = subprocess.run(["git", "-C", str(ROOT), *args],
                       capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"git {args} failed: {r.stderr[:200]}")
    return r.stdout


def main() -> int:
    origin = git("rev-parse", "origin/main").strip()
    head = git("rev-parse", "HEAD").strip()
    tracked = git("ls-tree", "-r", origin, "--name-only").splitlines()
    lines = [
        f"origin/main={origin[:8]} head={head[:8]} origin-tracked={len(tracked)}",
    ]
    identical = divergent = missing = 0
    divergent_paths: list[str] = []
    for p in tracked:
        disk = ROOT / p
        if not disk.exists():
            missing += 1
            continue
        origin_blob = git("rev-parse", f"{origin}:{p}").strip()
        disk_blob = subprocess.run(
            ["git", "-C", str(ROOT), "hash-object", p],
            capture_output=True, text=True).stdout.strip()
        if disk_blob == origin_blob:
            identical += 1
        else:
            divergent += 1
            divergent_paths.append(p)
            target = QUAR / p
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(disk.read_bytes())
    lines.append(f"collisions: identical={identical} divergent={divergent} "
                 f"missing-on-disk={missing}")
    lines.append("divergent paths quarantined whole to scratch/quarantine_r778/:")
    for p in divergent_paths:
        lines.append(f"  {p}")
    # untracked strays that origin does not know: the top-level census
    known = set(tracked)
    strays = [f.name for f in ROOT.iterdir()
              if f.name not in known and f.name not in {".git"} and not f.is_dir()]
    lines.append(f"top-level untracked non-dir strays preserved: {strays}")
    EVID.write_text("\n".join(lines) + "\n")
    print("\n".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())

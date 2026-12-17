#!/usr/bin/env python3
"""r713 — the scratch sweep continuation (part28 Phase 5, the audit's §6
'next round's sweep'). Two classes:
1. the 32 ghost resurrections of the r709-deleted duplicate set (untracked on
   disk after the thirteenth rollback) — re-verify each against its retained
   tracked twin (content hash + twin tracked + reference sweep) before removal;
2. the 5 named r705/r707 stragglers — reference sweep to decide their class.
Prints counts and per-file verdicts; never prints file contents."""
import hashlib
import subprocess
import sys
from pathlib import Path

REPO = Path("/home/z/my-project")
SCRATCH = REPO / "scratch"

def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()

tracked = set(subprocess.run(
    ["git", "ls-files", "scratch/"], cwd=REPO, capture_output=True,
    text=True, check=True).stdout.splitlines())

untracked = [line[3:] for line in subprocess.run(
    ["git", "status", "--porcelain", "scratch/"], cwd=REPO,
    capture_output=True, text=True, check=True).stdout.splitlines()
    if line.startswith("??")]

# content hash of every tracked scratch file (the twin pool)
twin_hash = {}
for rel in tracked:
    p = REPO / rel
    if p.is_file():
        twin_hash.setdefault(sha(p), []).append(rel)

GHOSTS, STRAGGLERS = [], []
for rel in untracked:
    name = Path(rel).name
    if name == ".pat_credential":
        continue  # KEEP_ACTIVE, untracked by design
    if name in {"census_diff_r705.py", "pat_recover_r705.py",
                "r707_leg_daemon.py", "r707_runs_verify.py", "r707_verify.py"}:
        STRAGGLERS.append(rel)
    else:
        GHOSTS.append(rel)

print(f"untracked={len(untracked)} ghosts={len(GHOSTS)} "
      f"stragglers={len(STRAGGLERS)} (credential excluded)")

def ref_sweep(path_rel: str) -> int:
    """count references to the basename outside scratch/ itself"""
    base = Path(path_rel).name
    proc = subprocess.run(
        ["git", "grep", "-l", "-F", base, "--", ":!scratch/"],
        cwd=REPO, capture_output=True, text=True, check=False)
    return len(proc.stdout.splitlines())

# --- class 1: ghosts ---
ok_remove, blocked = [], []
for rel in sorted(GHOSTS):
    p = REPO / rel
    h = sha(p)
    twins = [t for t in twin_hash.get(h, [])]
    refs = ref_sweep(rel)
    if twins and refs == 0:
        ok_remove.append((rel, twins[0]))
    else:
        blocked.append((rel, twins, refs))

print(f"\nGHOSTS re-verified: {len(ok_remove)} removable "
      f"(twin retained + zero outside-scratch refs), {len(blocked)} blocked")
for rel, twin in ok_remove[:6]:
    print(f"  RM {rel}  == {twin}")
if len(ok_remove) > 6:
    print(f"  ... +{len(ok_remove) - 6} more")
for rel, twins, refs in blocked:
    print(f"  BLOCKED {rel} twins={len(twins)} refs={refs}")

# --- class 2: stragglers ---
print("\nSTRAGGLER reference sweep (outside scratch/):")
for rel in sorted(STRAGGLERS):
    print(f"  {rel}: refs={ref_sweep(rel)}")

if "--apply" in sys.argv:
    removed = 0
    for rel, _twin in ok_remove:
        (REPO / rel).unlink()
        removed += 1
    print(f"\nAPPLIED: {removed} ghost files removed from disk (untracked; "
          f"no git operation)")

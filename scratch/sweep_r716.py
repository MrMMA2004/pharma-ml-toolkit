#!/usr/bin/env python3
"""r716 — the ghost-resurrection sweep (the r715 drill re-run on the sixteenth
rollback). Classes, all verified before removal, nothing printed but verdicts:
1. scratch/ untracked ghosts of the r709-deleted set (deletion-commit evidence
   or retained tracked twin) + zero live references outside scratch/;
2. the quarantine_r455 v1.2.295 zip extra copies (the r713 disposition: keep
   the tracked root-download copy, sweep byte-identical extras);
3. scripts/ ghosts whose disk content equals the deleted git blob.
KEEPS: scratch/.pat_credential (the 600-mode credential, untracked by design),
upload/MASTER_PROMPT part29.md (the owner's directive upload, secret-free,
committed this round per the tracked-MASTER_PROMPT convention)."""
import hashlib
import subprocess
import sys
from pathlib import Path

REPO = Path("/home/z/my-project")


def sha_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def sha(p: Path) -> str:
    return sha_bytes(p.read_bytes())


tracked = set(subprocess.run(
    ["git", "ls-files", "scratch/"], cwd=REPO, capture_output=True,
    text=True, check=True).stdout.splitlines())

untracked = [line[3:].strip().strip('"') for line in subprocess.run(
    ["git", "status", "--porcelain=v1"], cwd=REPO, capture_output=True,
    text=True, check=True).stdout.splitlines() if line.startswith("??")]

twin_hash = {}
for rel in tracked:
    p = REPO / rel
    if p.is_file():
        twin_hash.setdefault(sha(p), []).append(rel)


def ref_sweep(rel: str) -> int:
    base = Path(rel).name
    proc = subprocess.run(
        ["git", "grep", "-l", "-F", base, "--", ":!scratch/"],
        cwd=REPO, capture_output=True, text=True, check=False)
    return len(proc.stdout.splitlines())


def deletion_commit(rel: str):
    proc = subprocess.run(
        ["git", "log", "--all", "--diff-filter=D", "--format=%H", "--", rel],
        cwd=REPO, capture_output=True, text=True, check=False)
    out = proc.stdout.split()
    return out[0] if out else None


R709 = "b8a79c69"
removable, blocked = [], []

for rel in sorted(untracked):
    if rel == "scratch/.pat_credential":
        print(f"KEEP {rel} (the 600-mode credential, untracked by design)")
        continue
    if rel == "scratch/.git_askpass_r716.sh":
        print(f"KEEP {rel} (the r716 askpass wrapper, 600-mode, token kept off argv/URL)")
        continue
    if rel == "scripts/pat_recover_r716.py":
        print(f"KEEP {rel} (this round's recovery tool, KEEP_EVIDENCE like r333/r308)")
        continue
    if rel == "upload/MASTER_PROMPT part29.md":
        print(f"KEEP {rel} (the owner's part29 directive upload, secret-free)")
        continue
    p = REPO / rel
    if not p.is_file():
        print(f"SKIP {rel} (not a regular file)")
        continue
    refs = ref_sweep(rel)
    twins = twin_hash.get(sha(p), [])
    if rel.startswith("scratch/"):
        # the r713-codified exception: a sole outside reference that is the
        # cleanup audit's own deletion record is the deletion's evidence,
        # not a live citation (§3/§8 recorded both files verbatim).
        # r716 extension: the r715 close also recorded the sweep verbatim in
        # the worklog entry and scripts/update_counter_r715.py — all three
        # are round-ledger records of the sweep itself, the same class.
        LEDGER = {"pharma-ml-toolkit/docs/QA/SCRATCH_CLEANUP_AUDIT.md",
                  "scripts/update_counter_r715.py", "worklog.md"}
        refs_ok = refs == 0
        if not refs_ok:
            citing = subprocess.run(
                ["git", "grep", "-l", "-F", Path(rel).name, "--",
                 ":!scratch/"], cwd=REPO, capture_output=True,
                text=True, check=False).stdout.splitlines()
            refs_ok = set(citing) <= LEDGER
        if refs_ok and (twins or (deletion_commit(rel) or "").startswith(R709)):
            removable.append(rel)
        else:
            blocked.append((rel, len(twins), refs, deletion_commit(rel)))
    elif rel.startswith("scratch/quarantine_r455/"):
        # r713 disposition: byte-identical extras of the triplicate
        if refs == 0 and twins:
            removable.append(rel)
        else:
            blocked.append((rel, len(twins), refs, None))
    elif rel.startswith("scripts/"):
        d = deletion_commit(rel)
        if d and refs == 0:
            parent = subprocess.run(
                ["git", "show", f"{d}~1:{rel}"], cwd=REPO,
                capture_output=True, check=False).stdout
            if parent and sha_bytes(parent) == sha(p):
                removable.append(rel)
            else:
                blocked.append((rel, len(twins), refs, d))
        else:
            blocked.append((rel, len(twins), refs, d))
    else:
        blocked.append((rel, len(twins), refs, None))

print(f"\nremovable={len(removable)} blocked={len(blocked)}")
for rel in removable:
    print(f"  RM {rel}")
for rel, twins, refs, d in blocked:
    print(f"  BLOCKED {rel} twins={twins} refs={refs} del={str(d)[:8]}")

if "--apply" in sys.argv:
    n = 0
    for rel in removable:
        (REPO / rel).unlink()
        n += 1
    # prune now-empty resurrected dirs
    for d in ["scratch/quarantine_r455/toolkit-dist-archive",
              "scratch/quarantine_r455/toolkit-download"]:
        q = REPO / d
        if q.is_dir() and not any(q.iterdir()):
            q.rmdir()
            print(f"  RMDIR {d}")
    print(f"APPLIED: {n} ghost files removed from disk (untracked; no git op)")

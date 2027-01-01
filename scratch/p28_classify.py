#!/usr/bin/env python3
"""Classify each working-tree modification: does it match the old rollback checkpoint
(2eb0ede), the merge base (acc67cea), or is it genuine new work (matches neither)?"""
import hashlib
import subprocess
import sys
from pathlib import Path

REPO = Path("/home/z/my-project")
OLD = "2eb0ede"   # round-186-era rollback checkpoint
BASE = "acc67cea"  # origin/main + r709 merge (the durable truth)

def blob(rev: str, path: str) -> str | None:
    r = subprocess.run(["git", "-C", str(REPO), "show", f"{rev}:{path}"],
                       capture_output=True, text=True)
    if r.returncode != 0:
        return None
    return r.stdout

def h(s: str | None) -> str:
    return hashlib.md5((s or "").encode()).hexdigest()

def main() -> int:
    files = [l.strip() for l in sys.stdin if l.strip()]
    print(f"{'file':58} {'vsOLD':>6} {'vsBASE':>7}  verdict")
    for f in files:
        try:
            work = (REPO / f).read_text()
        except Exception as e:
            print(f"{f:58} {'ERR':>6} {'ERR':>7}  unreadable ({e})")
            continue
        old = blob(OLD, f)
        base = blob(BASE, f)
        same_old = old is not None and old == work
        same_base = base is not None and base == work
        if same_base:
            v = "clean(=base)"
        elif same_old:
            v = "ROLLBACK-RESURRECTION(=old186)"
        else:
            v = "genuine-new-work"
        print(f"{f:58} {str(same_old):>6} {str(same_base):>7}  {v}")
    return 0

if __name__ == "__main__":
    sys.exit(main())

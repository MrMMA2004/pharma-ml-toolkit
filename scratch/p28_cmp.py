#!/usr/bin/env python3
"""Compare working-tree files against the merge base acc67cea. Prints unified diffs (truncated)."""
import subprocess
import sys
from pathlib import Path

BASE = "acc67cea"
REPO = Path("/home/z/my-project")

def show(path: str) -> str:
    r = subprocess.run(["git", "-C", str(REPO), "show", f"{BASE}:{path}"],
                       capture_output=True, text=True)
    return r.stdout

def main() -> int:
    for wf in sys.argv[1:]:
        p = REPO / wf
        if not p.is_file():
            print(f"=== {wf}: MISSING IN WORKING TREE ===")
            continue
        base = show(wf)
        work = p.read_text()
        if base == work:
            print(f"=== {wf}: IDENTICAL ===")
            continue
        import difflib
        d = list(difflib.unified_diff(base.splitlines(), work.splitlines(),
                                      fromfile=f"a/{wf}", tofile=f"b/{wf}", lineterm="", n=2))
        print(f"=== {wf}: CHANGED ({len(d)} diff lines) ===")
        for ln in d:
            print(ln[:400] + (" …[TRUNC]" if len(ln) > 400 else ""))
        print()
    return 0

if __name__ == "__main__":
    sys.exit(main())

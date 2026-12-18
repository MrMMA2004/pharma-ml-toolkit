#!/usr/bin/env python3
"""Re-derive the part28 scratch dedup (32 proven-redundant deletions).

Blob shas from ls-tree ARE content hashes: identical content -> identical sha.
1. group tracked scratch paths by sha at acc67cea
2. retained twin = first (sorted) path per duplicate group; extras = rest
3. reference sweep per extra: git grep -F basename over the whole tree
   (non-scratch hits; scratch cross-hits excluding the file itself)
4. deletion set = extras with zero references (expect exactly 32)
"""
import subprocess
from pathlib import Path

REPO = Path("/home/z/my-project")
BASE = "acc67cea"

def run(args):
    return subprocess.run(["git", "-C", str(REPO)] + args, capture_output=True, text=True)

def main():
    r = run(["ls-tree", "-r", BASE, "--", "scratch/"])
    entries = []
    for line in r.stdout.splitlines():
        meta, path = line.split("\t", 1)
        sha = meta.split()[2]
        entries.append((path, sha))
    groups = {}
    for path, sha in entries:
        groups.setdefault(sha, []).append(path)
    dup = {sha: sorted(ps) for sha, ps in groups.items() if len(ps) > 1}
    print(f"tracked scratch: {len(entries)}; distinct contents: {len(groups)}; "
          f"dup groups: {len(dup)}; extra copies: {sum(len(p)-1 for p in dup.values())}")

    deletion, deferred = [], []
    for sha, ps in dup.items():
        twin = ps[0]
        for extra in ps[1:]:
            base = Path(extra).name
            r1 = run(["grep", "-l", "-F", base, BASE, "--", ":!scratch"])
            non_scratch = [h for h in r1.stdout.splitlines()]
            r2 = run(["grep", "-l", "-F", base, BASE, "--", "scratch"])
            scratch_hits = [h for h in r2.stdout.splitlines()
                           if h != f"{BASE}:{extra}" and h != f"{BASE}:{twin}"]
            refs = non_scratch + scratch_hits
            if refs:
                deferred.append((extra, refs[:2]))
            else:
                deletion.append(extra)

    print(f"\nzero-reference extras (DELETION SET): {len(deletion)}")
    for d in sorted(deletion):
        print("  DELETE", d)
    print(f"\nreferenced (deferred): {len(deferred)}")
    for d, why in sorted(deferred):
        print("  DEFER ", d, why)
    Path("/tmp/p28_dedup_delete.txt").write_text("\n".join(sorted(deletion)))
    print("\nwrote /tmp/p28_dedup_delete.txt")

if __name__ == "__main__":
    main()

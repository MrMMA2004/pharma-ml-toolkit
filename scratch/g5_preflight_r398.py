#!/usr/bin/env python3
"""r398 G-5 pre-flight: verify every tracked file under scratch/ml-codes-extract
is content-identical (sha256) to at least one canonical copy elsewhere in the
tracked tree (extracted/ or upload/ or anywhere outside the mirror). Report any
mirror-ONLY content that would be lost by the removal. Never modifies anything."""
import hashlib
import subprocess
import sys
from pathlib import Path

REPO = Path("/home/z/my-project")


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


# tracked files
out = subprocess.run(
    ["git", "ls-files", "-z"], cwd=REPO, capture_output=True, text=True
).stdout
tracked = [t for t in out.split("\0") if t]
mirror = sorted(t for t in tracked if t.startswith("scratch/ml-codes-extract/"))
print(f"tracked mirror files: {len(mirror)}")

# canonical corpus: every tracked file OUTSIDE the mirror
canon_paths = [t for t in tracked if not t.startswith("scratch/ml-codes-extract/")]
canon_by_hash: dict[str, list[str]] = {}
for rel in canon_paths:
    p = REPO / rel
    if not p.is_file():
        continue  # tracked but missing on disk (sandbox recycle) — still counts via index? no; skip
    try:
        canon_by_hash.setdefault(sha256(p), []).append(rel)
    except OSError:
        pass
print(f"canonical corpus files hashed: {sum(len(v) for v in canon_by_hash.values())}")

orphan = []
missing_on_disk = []
for rel in mirror:
    p = REPO / rel
    if not p.is_file():
        missing_on_disk.append(rel)
        continue
    if sha256(p) not in canon_by_hash:
        orphan.append(rel)

print(f"mirror files missing on disk (already reaped): {len(missing_on_disk)}")
print(f"MIRROR-ONLY content (no canonical copy anywhere): {len(orphan)}")
for rel in orphan[:20]:
    print(f"  ORPHAN: {rel}")
for rel in missing_on_disk[:10]:
    print(f"  MISSING-ON-DISK: {rel}")
if orphan:
    sys.exit(1)
print("SAFE: every on-disk mirror file is content-identical to a canonical copy outside the mirror")

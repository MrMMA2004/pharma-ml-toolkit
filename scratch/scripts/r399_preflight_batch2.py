#!/usr/bin/env python3
"""r399 G-5 batch-2 pre-flight: the scratch/r315-wip WIP snapshot removal.

Unlike batch 1 (the ml-codes-extract mirror, where every file was
sha256-identical to a canonical owner home), the r315-wip snapshot is a
POINT-IN-TIME WIP copy: 54 of its 95 files are still byte-identical to
live-tree counterparts, 41 carry r315-era content that has since evolved
in the canonical live tree. The content-duplication argument therefore
does NOT apply. The safety argument is GIT-HISTORY RECOVERABILITY:

  every snapshot file is a tracked blob at HEAD (the pre-removal
  commit), so `git checkout <pre-removal-sha> -- scratch/r315-wip`
  restores the entire 95-file snapshot byte-for-byte if ever needed.

This script proves that argument, plus the §8.4 reference sweep and the
shipped-surface neutrality, and never modifies anything.
"""
import hashlib
import re
import subprocess
import sys
from pathlib import Path

REPO = Path("/home/z/my-project")
SNAP_PREFIX = "scratch/r315-wip/"

# The historical/documentary homes allowed to mention the snapshot
# (all preserved verbatim; the QA docs are trued in the same round).
HISTORICAL_REFS = {
    "worklog.md",
    "scratch/scripts/prereset_315.py",
    "pharma-ml-toolkit/CHANGELOG.md",
    "pharma-ml-toolkit/docs/QA/REPOSITORY_REORGANIZATION_REPORT.md",
    "pharma-ml-toolkit/docs/QA/FEATURE_GAP_AND_IMPROVEMENT_REPORT.md",
    "pharma-ml-toolkit/docs/ARCHITECTURE/REPOSITORY_FILE_INVENTORY.md",
}


def git(*args: str) -> str:
    return subprocess.run(
        ["git", *args], cwd=REPO, capture_output=True, text=True, check=True
    ).stdout


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    head = git("rev-parse", "HEAD").strip()
    print(f"pre-removal commit (the lossless restore point): {head}")

    # 1. enumerate the tracked snapshot files
    out = git("ls-files", "-z", "--", "scratch/r315-wip")
    snap = [p for p in out.split("\0") if p]
    print(f"tracked snapshot files: {len(snap)}")
    assert snap, "snapshot not found -- already removed?"

    # 2. git-history recoverability: index blob == HEAD blob for every file
    idx = {}
    for rec in git("ls-files", "-s", "-z", "--", "scratch/r315-wip").split("\0"):
        if rec:
            meta, path = rec.split("\t", 1)
            idx[path] = meta.split()[1]
    head_tree = {}
    for line in git("ls-tree", "-r", "HEAD", "--", "scratch/r315-wip").splitlines():
        meta, path = line.split("\t", 1)
        head_tree[path] = meta.split()[2]
    mismatches = [p for p in snap if idx.get(p) != head_tree.get(p)]
    missing_at_head = [p for p in snap if p not in head_tree]
    disk_mismatch = []
    for p in snap:
        fp = REPO / p
        if not fp.is_file():
            disk_mismatch.append((p, "missing on disk"))
            continue
        disk_blob = subprocess.run(
            ["git", "hash-object", "--stdin"],
            cwd=REPO, input=fp.read_bytes(), capture_output=True, check=True,
        ).stdout.decode().strip()
        if disk_blob != idx.get(p):
            disk_mismatch.append((p, "working tree differs from index"))
    print(f"index-vs-HEAD blob mismatches: {len(mismatches)}")
    print(f"files absent from HEAD tree: {len(missing_at_head)}")
    print(f"working-tree-vs-index mismatches: {len(disk_mismatch)}")
    for p, why in disk_mismatch[:10]:
        print(f"  {why}: {p}")
    recoverable = not mismatches and not missing_at_head and not disk_mismatch
    print(
        f"RECOVERABILITY: {'PROVEN -- every one of the ' + str(len(snap)) + ' files' if recoverable else 'BROKEN'}"
        " is a tracked blob at HEAD; `git checkout " + head[:12]
        + " -- scratch/r315-wip` restores the snapshot byte-for-byte"
    )

    # 3. informational: identical vs diverged split (NOT the safety argument)
    tracked = [t for t in git("ls-files", "-z").split("\0") if t]
    live_hashes = set()
    for rel in tracked:
        if rel.startswith("scratch/"):
            continue
        fp = REPO / rel
        if fp.is_file():
            try:
                live_hashes.add(sha256(fp))
            except OSError:
                pass
    identical = sum(1 for p in snap if (REPO / p).is_file() and sha256(REPO / p) in live_hashes)
    print(
        f"informational split: {identical} byte-identical to a live counterpart, "
        f"{len(snap) - identical} carrying r315-era content (the divergence is why "
        "the batch-1 content-duplication argument does not apply here)"
    )

    # 4. reference sweep: no tracked references outside the historical homes
    ref_hits = set()
    for rel in tracked:
        if rel.startswith("scratch/r315-wip/") or rel not in {
            *HISTORICAL_REFS,
        }:
            fp = REPO / rel
            if not rel.startswith("scratch/") and fp.is_file():
                try:
                    if "r315-wip" in fp.read_text(encoding="utf-8", errors="replace"):
                        ref_hits.add(rel)
                except OSError:
                    pass
    unexpected = sorted(ref_hits - HISTORICAL_REFS)
    historical_hits = sorted(
        rel for rel in HISTORICAL_REFS
        if (REPO / rel).is_file() and "r315-wip" in (REPO / rel).read_text(
            encoding="utf-8", errors="replace")
    )
    print(f"reference sweep: mentions outside the historical homes: "
          f"{len(unexpected)} unexpected (the {len(historical_hits)} historical"
          f"/documentary homes are preserved verbatim: "
          + "; ".join(historical_hits) + ")")
    for rel in unexpected:
        print(f"  UNEXPECTED REF: {rel}")

    # 5. shipped-surface neutrality: builder + web walk exclusions
    builder = (REPO / "pharma-ml-toolkit/tools/build_zip.py").read_text(encoding="utf-8", errors="replace")
    builder_ok = bool(re.search(r"EXCLUDE_DIRS\s*=", builder)) and '"scratch"' in builder
    walker = (REPO / "src/lib/toolkit-fs.ts").read_text(encoding="utf-8", errors="replace")
    walker_ok = "scratch" in walker
    print(f"zip builder excludes scratch/: {builder_ok}")
    print(f"web tree walk excludes scratch/: {walker_ok}")

    ok = recoverable and not unexpected and builder_ok and walker_ok
    print("VERDICT:", "SAFE -- the batch-2 removal may proceed" if ok else "BLOCKED")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

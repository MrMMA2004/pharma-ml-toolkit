#!/usr/bin/env python3
"""R391 offsite rebuild (fifth rollback drill), v3: per-path add-commit lookup.
The wildcard A-log listing is unreliable for the tip commit (and slow on this
disk), so candidates = (wildcard A-log names) UNION (HEAD tracked zips), and
each path's ADD commit comes from a dedicated path-limited
`git log --all --diff-filter=A -1 -- <path>` query (verified to find the tip).
Blob is read from that add commit. Newest 34 distinct versions -> offsite.
"""
import re
import subprocess
from pathlib import Path

REPO = Path("/home/z/my-project")
OFFSITE = Path.home() / "pharma-ml-toolkit-zips"
ROOT_DIST = REPO / "dist-archive"

def run(args):
    return subprocess.run(args, cwd=REPO, capture_output=True, text=True)

# candidates: wildcard A-log names + HEAD tracked zips
listing = run(["git", "log", "--all", "--diff-filter=A", "--name-only",
               "--pretty=format:", "--", "*.zip"]).stdout
tracked = run(["git", "ls-files", "--", "*.zip"]).stdout
cands = set()
for src in (listing, tracked):
    for line in src.splitlines():
        p = line.strip().strip('"')
        if p.endswith(".zip"):
            cands.add(p)

versioned = {}
for p in sorted(cands):
    m = re.search(r"pharma-ml-toolkit-v(\d+\.\d+\.\d+)\.zip$", p)
    if not m:
        continue
    v = tuple(int(x) for x in m.group(1).split("."))
    prio = (0 if p.startswith("download/") else
            1 if p.startswith("pharma-ml-toolkit/download/") else
            2 if p.startswith("pharma-ml-toolkit/dist-archive/") else 3)
    sha = run(["git", "log", "--all", "--diff-filter=A", "--format=%H",
                "-1", "--", p]).stdout.strip()
    if sha:
        versioned.setdefault(v, []).append((prio, p, sha))

versions = sorted(versioned)
newest34 = versions[-34:]
print(f"{len(cands)} candidate paths -> {len(versions)} distinct versions; "
      f"writing the newest {len(newest34)} to the offsite")

OFFSITE.mkdir(parents=True, exist_ok=True)
written, skipped = [], []
for v in newest34:
    best = sorted(versioned[v])[0]
    _, p, s = best
    name = f"pharma-ml-toolkit-v{'.'.join(map(str, v))}.zip"
    dest = OFFSITE / name
    if dest.exists() and dest.stat().st_size > 0:
        written.append((name, dest.stat().st_size, "kept"))
        continue
    blob = subprocess.run(["git", "cat-file", "blob", f"{s}:{p}"],
                          cwd=REPO, capture_output=True)
    if blob.returncode != 0 or blob.stdout[:2] != b"PK":
        skipped.append(v)
        continue
    dest.write_bytes(blob.stdout)
    written.append((name, dest.stat().st_size, "wrote"))

for name, size, state in written:
    print(f"{state:5s} {size:>12,} B  {name}")
print(f"skipped (no blob): {[ '.'.join(map(str,v)) for v in skipped ]}")
total = sum(w[1] for w in written)
print(f"offsite now {len(written)} zips, {total:,} bytes")

ROOT_DIST.mkdir(exist_ok=True)
dl = sorted((REPO / "download").glob("pharma-ml-toolkit-v*.zip"))
for z in dl[-8:]:
    dest = ROOT_DIST / z.name
    if not dest.exists():
        dest.write_bytes(z.read_bytes())
        print(f"dist-archive refill: {z.name} {dest.stat().st_size:,} B")
print(f"root dist-archive holds {len(list(ROOT_DIST.glob('*.zip')))} zips")

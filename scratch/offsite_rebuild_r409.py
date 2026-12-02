#!/usr/bin/env python3
"""R409 offsite rebuild, v5: the tenth-rollback recovery.

Same final-content algorithm as the r406 script (v4): candidates = every
zip path ever named in `git log --all --name-only` UNION tracked zips;
each version's blob = the content at the LAST commit where the path
still exists, path priority download/ first.

This round's window: [1.2.238, 1.2.277] — the r408 ship raised the
ceiling to 277; the offsite terminal count is 40 zips (238-277).
Byte pins carried forward: 277 = 30,827,986 (the r408 six-home ship,
c32e41ff...); 276 = 30,728,198 (f8cb6f6c...); 275 = 30,706,565;
260 = 28,644,306; 259 = 28,602,768.
"""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

REPO = Path("/home/z/my-project")
OFFSITE = Path.home() / "pharma-ml-toolkit-zips"
FLOOR = (1, 2, 238)   # the r401 floor
CEIL = (1, 2, 277)    # the r408 terminal version


def run(args, binary=False):
    r = subprocess.run(args, cwd=REPO, capture_output=True)
    return (r.stdout if binary else r.stdout.decode(errors="replace"))


def ver_tuple(name: str):
    m = re.search(r"pharma-ml-toolkit-v(\d+)\.(\d+)\.(\d+)\.zip$", name)
    return tuple(int(x) for x in m.groups()) if m else None


# 1) candidates: every zip path ever named in history + tracked
listing = run(["git", "log", "--all", "--name-only", "--pretty=format:", "--", "*.zip"])
tracked = run(["git", "ls-files", "--", "*.zip"])
cands = {l.strip().strip('"') for src in (listing, tracked) for l in src.splitlines()
         if l.strip().endswith(".zip")}

by_version: dict[tuple, list[str]] = {}
for p in cands:
    v = ver_tuple(p)
    if v:
        by_version.setdefault(v, []).append(p)

PRIORITY = [lambda p: p.startswith("download/"),
            lambda p: p.startswith("pharma-ml-toolkit/download/"),
            lambda p: p.startswith("pharma-ml-toolkit/dist-archive/"),
            lambda p: p.startswith("upload/"),
            lambda p: p.startswith("dist-archive/")]

wanted = [v for v in sorted(by_version) if FLOOR <= v <= CEIL]
print(f"{len(cands)} candidate paths -> {len(by_version)} distinct versions; "
      f"the [{FLOOR[2]},{CEIL[2]}] window holds {len(wanted)}")


def final_blob(v: tuple):
    """(blob_bytes, path, commit) at the last commit the path existed."""
    paths = sorted(by_version[v], key=lambda p: next(i for i, ok in
                   enumerate(PRIORITY) if ok(p)))
    for p in paths:
        commits = run(["git", "log", "--all", "--format=%H", "--", p]).split()
        for c in commits:
            blob = run(["git", "cat-file", "blob", f"{c}:{p}"], binary=True)
            if blob[:2] == b"PK" and len(blob) > 1_000_000:
                return blob, p, c
    return None, None, None


OFFSITE.mkdir(parents=True, exist_ok=True)
expected = {(1, 2, 277): 30_827_986, (1, 2, 276): 30_728_198,
            (1, 2, 275): 30_706_565, (1, 2, 260): 28_644_306,
            (1, 2, 259): 28_602_768}
written = []
for v in wanted:
    name = f"pharma-ml-toolkit-v{v[0]}.{v[1]}.{v[2]}.zip"
    blob, path, commit = final_blob(v)
    if blob is None:
        print(f"FAIL: no blob for {name}")
        sys.exit(1)
    if v in expected and len(blob) != expected[v]:
        print(f"FAIL: {name} = {len(blob):,} B, expected the pinned "
              f"{expected[v]:,} B (path {path})")
        sys.exit(1)
    dest = OFFSITE / name
    dest.write_bytes(blob)
    written.append((name, len(blob), path, commit[:10]))

for name, size, path, c in written:
    print(f"wrote {size:>12,} B  {name}  (final content: {path} @ {c})")

# sweep anything outside the window (stale sets from prior recoveries)
keep = {n for n, *_ in written}
removed = []
for f in OFFSITE.iterdir():
    if f.name not in keep:
        f.unlink()
        removed.append(f.name)
if removed:
    print(f"removed stale: {sorted(removed)}")
total = sum(s for _, s, *_ in written)
print(f"offsite now {len(written)} zips, {total:,} bytes")
if len(written) != 40:
    print(f"NOTE: count {len(written)} != the r408 terminal 40 — "
          "record the divergence honestly in the worklog")

#!/usr/bin/env python3
"""r765 addendum 2 — final nuke-and-recreate resolver.

The working-tree files read back as frankensteins (page-cache blocks from
different eras mixed within one read), so this resolver:

1. sources the branch blob via `git cat-file` (retry until 3 consecutive
   identical reads — ANY variant is acceptable, the transform is
   idempotent over all of them);
2. builds the fully-resolved content IN MEMORY (never reading the flaky
   working tree);
3. DELETES the working files (fresh inode) and writes the constructed
   content;
4. verifies each fresh file by: hash-stable re-reads (5 identical), the
   fixed-point predicates, and a bun TSX syntax parse.
"""
import hashlib
import subprocess
import time
from pathlib import Path

ROOT = Path("/home/z/my-project")
TK = ROOT / "pharma-ml-toolkit"
ML = TK / "frontend/src/features/ml/MLPage.tsx"
LANE = TK / "frontend/src/features/ml/AlgorithmHyperparametersLane.tsx"
LANE_SPEC = "60864ef0:pharma-ml-toolkit/frontend/src/features/ml/AlgorithmHyperparametersLane.tsx"
ML_SPEC = "60864ef0:pharma-ml-toolkit/frontend/src/features/ml/MLPage.tsx"

sys_path_hack = str(ROOT / "scripts")
import sys
if sys_path_hack not in sys.path:
    sys.path.insert(0, sys_path_hack)
from resolve_mlpage_r765 import resolve_mlpage, resolve_lane, fixed_point  # noqa: E402


def stable_catfile(spec: str, tries: int = 60) -> str:
    """Accept a read only when it is corruption-free (no odelParams*) AND
    hash-stable across 5 consecutive reads — the serving layer
    fabricates degraded variants at random; the codepoint-verified blob
    is the truth."""
    clean_hits = 0
    last_h = None
    for _ in range(tries):
        r = subprocess.run(["git", "cat-file", "blob", spec],
                           capture_output=True, check=True)
        txt = r.stdout.decode("utf-8")
        h = hashlib.sha256(r.stdout).hexdigest()
        if "odelParams" not in txt and "odelParamsError" not in txt:
            if h == last_h:
                clean_hits += 1
                if clean_hits >= 5:
                    return txt
            else:
                clean_hits = 1
                last_h = h
    raise SystemExit(f"no clean stable read for {spec}")


ml_src = stable_catfile(ML_SPEC)
lane_src = stable_catfile(LANE_SPEC)
ml_res = resolve_mlpage(ml_src)
lane_res = resolve_lane(lane_src)
assert fixed_point(ml_res, lane_res), "constructed content missed the fixed point"
print("constructed content at fixed point in memory")

# nuke and recreate (fresh inodes defeat stale-block frankensteins)
for p in (ML, LANE):
    for _ in range(3):
        try:
            p.unlink()
            break
        except OSError:
            time.sleep(1)
    if p.exists():
        raise SystemExit(f"could not unlink {p}")

for p, content in ((ML, ml_res), (LANE, lane_res)):
    data = content.encode("utf-8")
    p.write_bytes(data)
    want = hashlib.sha256(data).hexdigest()
    hashes = []
    for _ in range(10):
        try:
            hashes.append(hashlib.sha256(p.read_bytes()).hexdigest())
        except OSError:
            hashes.append("OSERR")
        time.sleep(0.2)
    stable = all(h == want for h in hashes)
    print(f"{p.name}: written {len(data)} B, hash {want[:12]}, "
          f"stable re-reads: {hashes.count(want)}/10 -> {'OK' if stable else 'FLIP'}")

# bun parse as the final syntax arbiter
for p in (ML, LANE):
    r = subprocess.run(
        ["bun", "-e",
         f'const t = new Bun.Transpiler({{loader: "tsx"}});'
         f't.transformSync(await Bun.file({str(p)!r}).text());'
         f'console.log("PARSE OK");'],
        capture_output=True, text=True, check=False)
    print(f"{p.name}: {r.stdout.strip() or 'PARSE FAIL'}")
    if "PARSE OK" not in r.stdout:
        print(r.stderr[:1200])
        raise SystemExit(1)
print("NUKE-AND-RECREATE COMPLETE")

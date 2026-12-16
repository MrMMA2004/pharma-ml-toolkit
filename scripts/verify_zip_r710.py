#!/usr/bin/env python3
"""r710 housekeeping — the four-home zip honesty check (content-level).

The homes hold the r709 same-version ship. This round changed only
repo-root ledger files (worklog/counter/upload sources) which are
OUTSIDE the zip's toolkit-only scope, so the honest check is: rebuild
the zip fresh from the current pharma-ml-toolkit/ tree with the same
excludes and compare the name->CRC map against each home artifact
(mtime-free, byte-content equivalence).
"""
import zipfile
from pathlib import Path

REPO = Path("/home/z/my-project")
TOOLKIT = REPO / "pharma-ml-toolkit"
NAME = f"pharma-ml-toolkit-v{(TOOLKIT / 'VERSION').read_text().strip()}.zip"
HOMES = [
    REPO / "download" / NAME,
    TOOLKIT / "dist-archive" / NAME,
    TOOLKIT / "download" / NAME,
    REPO / "upload" / NAME,
    REPO / "dist-archive" / NAME,
    Path.home() / "pharma-ml-toolkit-zips" / NAME,
]

sys_path = None
import sys
sys_path = sys.path
sys.path.insert(0, str(REPO / "scratch"))
from build_zip_r709 import EXCLUDES  # the exact r709 exclusion set

import subprocess
tmp = Path("/tmp/r710_fresh.zip")
if tmp.exists():
    tmp.unlink()
proc = subprocess.run(
    ["zip", "-r", "-q", str(tmp), ".", "-x", *EXCLUDES],
    cwd=TOOLKIT,
)
assert proc.returncode == 0, "fresh zip build failed"


def crc_map(path: Path) -> dict:
    with zipfile.ZipFile(path) as zf:
        return {i.filename: i.CRC for i in zf.infolist() if not i.filename.endswith("/")}


fresh = crc_map(tmp)
print(f"fresh build: {len(fresh)} files, {tmp.stat().st_size} B")
for home in HOMES:
    if not home.exists():
        print(f"MISSING HOME: {home}")
        continue
    m = crc_map(home)
    size = home.stat().st_size
    if m == fresh:
        print(f"CONTENT-IDENTICAL {size} B  {home}")
    else:
        only_fresh = set(fresh) - set(m)
        only_home = set(m) - set(fresh)
        diff = {k for k in set(fresh) & set(m) if fresh[k] != m[k]}
        print(f"DRIFT {size} B  {home}  new={len(only_fresh)} gone={len(only_home)} changed={len(diff)}")
        for k in sorted(only_fresh)[:5]:
            print("   fresh-only:", k)
        for k in sorted(only_home)[:5]:
            print("   home-only:", k)
        for k in sorted(diff)[:5]:
            print("   content-diff:", k)

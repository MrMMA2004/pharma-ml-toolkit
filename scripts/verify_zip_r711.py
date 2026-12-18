#!/usr/bin/env python3
"""r711 housekeeping — the six-home zip honesty check (content-level).

The eleventh sandbox rollback restored the five tracked homes from the
r710 close (origin/main 6bc04720) and wiped the offsite mirror. The
r710 close changed no toolkit-scope files after the same-version
re-ship, so the honest check is: rebuild the zip fresh from the
current pharma-ml-toolkit/ tree with the exact r709 exclusion set and
compare the name->CRC map against each home artifact (mtime-free,
byte-content equivalence). The missing offsite home is reported, then
rebuilt from a verified artifact.
"""
import subprocess
import sys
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

sys.path.insert(0, str(REPO / "scratch"))
from build_zip_r709 import EXCLUDES  # the exact r709 exclusion set

tmp = Path("/tmp/r711_fresh.zip")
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
missing = []
for home in HOMES:
    if not home.exists():
        print(f"MISSING HOME: {home}")
        missing.append(home)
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

# rebuild any missing home from the verified fresh artifact (byte copy)
import shutil
for home in missing:
    home.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(tmp, home)
    if crc_map(home) == fresh:
        print(f"REBUILT+VERIFIED {home.stat().st_size} B  {home}")
    else:
        print(f"REBUILD FAILED CONTENT CHECK: {home}")
        sys.exit(1)

#!/usr/bin/env python3
"""2026-12-23 cron offsite rebuild: ~/pharma-ml-toolkit-zips was wiped by the
sandbox recycle. Rebuild the rolling window (v1.2.298-304) from git history
blobs + the tracked v1.2.304 home copy. Prints sizes/sha256 prefixes only."""
import hashlib
import subprocess
from pathlib import Path

HOME_PREFIXES = [
    "upload",
    "download",
    "pharma-ml-toolkit/download",
    "pharma-ml-toolkit/dist-archive",
    "pharma-ml-toolkit/upload",
]
VERSIONS = ["298", "299", "300", "301", "302", "303", "304"]
OFF = Path.home() / "pharma-ml-toolkit-zips"
OFF.mkdir(parents=True, exist_ok=True)
REPO = Path("/home/z/my-project")


def find_blob(version: str):
    """Locate a blob for the version's zip across history (any home prefix)."""
    name = f"pharma-ml-toolkit-v1.2.{version}.zip"
    for pref in HOME_PREFIXES:
        r = subprocess.run(
            ["git", "log", "--all", "--format=%H", "--diff-filter=A", "-n", "1",
             "--", f"{pref}/{name}"],
            cwd=REPO, capture_output=True, text=True)
        commit = r.stdout.strip()
        if not commit:
            continue
        r2 = subprocess.run(["git", "rev-parse", f"{commit}:{pref}/{name}"],
                            cwd=REPO, capture_output=True, text=True)
        blob = r2.stdout.strip()
        if blob and not blob.startswith("fatal"):
            return blob, name
    return None, name


restored, missing = [], []
for v in VERSIONS:
    blob, name = find_blob(v)
    out = OFF / name
    if out.exists() and out.stat().st_size > 10_000_000:
        restored.append((name, out.stat().st_size, "already-present"))
        continue
    if blob is None:
        missing.append(name)
        continue
    r = subprocess.run(["git", "cat-file", "blob", blob],
                       cwd=REPO, capture_output=True)
    if r.returncode == 0 and len(r.stdout) > 10_000_000:
        out.write_bytes(r.stdout)
        restored.append((name, len(r.stdout), "from-history"))
    else:
        missing.append(name)

print(f"offsite vault: {OFF}")
ok = 0
for name, size, how in sorted(restored):
    h = hashlib.sha256((OFF / name).read_bytes()).hexdigest()
    print(f"  {name}: {size:,} B sha {h[:16]} ({how})")
    ok += 1
for name in missing:
    print(f"  MISSING (no recoverable blob): {name}")
print(f"restored={ok} missing={len(missing)} files-in-vault="
      f"{len(list(OFF.glob('*.zip')))}")

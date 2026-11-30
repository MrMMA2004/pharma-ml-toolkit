#!/usr/bin/env python3
"""round-400 part22 Stage D batch-3 preflight -- the evidence screenshot
consolidation: every one of the 10 retirement candidates verified (a)
sha256-identical to its keep-side twin, (b) a tracked blob, (c)
recoverable at the pre-removal commit 62bd6136 (the r399-addendum
terminal). Run from the repo root; prints the evidence table. The 8
duplicate groups (16 files, content-hash classed by the r399 census
`round evidence screenshots copied between evidence homes/docs
assets`): one canonical copy kept per group, the round-artifact twin
retired -- keep-side = the docs/assets copy where one exists
(web-console-v1.2.161.png over download/home-r249.png), else the
sibling-consistent home (the toolkit download/ pg-evidence home) or
the base-name/terminal-round copy of same-home round pairs.
"""
import subprocess, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BATCH = [
    ("download/pg121-web-ml.png", "pharma-ml-toolkit/download/pg121-web-ml.png", "0bec8c8f35aa1179"),
    ("download/playground-r84-rescore-mobile.png", "download/playground-r84-final-mobile.png", "19f0eb1d279ecc14"),
    ("download/home-r84-verify-download.png", "download/home-r83-download.png", "54700eb23fa3b419"),
    ("pharma-ml-toolkit/download/pg131-web-session-report-toggles-all-on.png", "pharma-ml-toolkit/download/pg131-web-session-report-toggles.png", "560cf805fe31170e"),
    ("download/home-r76-download.png", "download/home-r76.png", "5794808110cdc04f"),
    ("pharma-ml-toolkit/docs/gui/screenshots/r314-pins-mobile.png", "pharma-ml-toolkit/docs/gui/screenshots/r318-pins-mobile.png", "7f9d07623162f126"),
    ("pharma-ml-toolkit/docs/gui/screenshots/r316-pins-mobile.png", "pharma-ml-toolkit/docs/gui/screenshots/r318-pins-mobile.png", "7f9d07623162f126"),
    ("pharma-ml-toolkit/docs/gui/screenshots/r317-pins-mobile.png", "pharma-ml-toolkit/docs/gui/screenshots/r318-pins-mobile.png", "7f9d07623162f126"),
    ("download/home-r84-verify-mobile.png", "download/home-r83-mobile.png", "c4359ae7564b7c4f"),
    ("download/home-r249.png", "pharma-ml-toolkit/docs/assets/web-console-v1.2.161.png", "dcac2c1900148493"),
]

def main() -> int:
    tracked = set(subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0"))
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT).decode().strip()
    ok = True
    for retire, keep, gsha in BATCH:
        rh = hashlib.sha256((ROOT / retire).read_bytes()).hexdigest()
        kh = hashlib.sha256((ROOT / keep).read_bytes()).hexdigest()
        rec = subprocess.run(["git", "cat-file", "-e", f"HEAD:{retire}"], cwd=ROOT, capture_output=True).returncode == 0
        row_ok = rh == kh and rh.startswith(gsha) and retire in tracked and keep in tracked and rec
        ok = ok and row_ok
        print(f"{'OK ' if row_ok else 'FAIL'} {retire} sha={rh[:16]} twin={rh==kh} recoverable@{head[:8]}={rec}")
    print(f"\nPREFLIGHT {'GREEN' if ok else 'RED'} -- pre-removal commit {head[:12]}")
    return 0 if ok else 1

if __name__ == "__main__":
    raise SystemExit(main())

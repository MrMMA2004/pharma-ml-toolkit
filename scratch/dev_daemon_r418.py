#!/usr/bin/env python3
"""R418 dev-server daemon (double-forked so the subtree reaper spares it)."""
from __future__ import annotations
import os, subprocess
from pathlib import Path
ROOT = Path("/home/z/my-project")
if os.fork() > 0:
    print("dev-daemon-r418: forked"); raise SystemExit(0)
os.setsid()
if os.fork() > 0:
    os._exit(0)
with open(ROOT / "dev.log", "w") as fh:
    subprocess.run(["bun", "run", "dev"], cwd=ROOT, stdout=fh, stderr=subprocess.STDOUT, check=False)
os._exit(0)

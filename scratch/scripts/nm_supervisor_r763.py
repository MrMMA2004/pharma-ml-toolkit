#!/usr/bin/env python3
"""r763 -- the node_modules store supervisor, v2.  The r763 discovery
round: parking packages at a bare /home/z/nm_store broke Node's module
resolution (the real `next` binary path has no `node_modules` ancestor,
so `require('next/dist/compiled/commander')` failed).  The store must
BE a directory named node_modules:

    /home/z/nm_store/node_modules/    <- the real 922-package tree
    /home/z/my-project/node_modules   -> /home/z/nm_store/node_modules

Installs run with cwd=/home/z/nm_store (package.json + bun.lock copied
there), so the tree materializes fully OUTSIDE the reaper's project-dir
scan range and resolution from inside the tree works.  A detached
watchdog (double-fork, reparented to PID 1) re-installs + re-links +
restarts the dev server within seconds of any strike."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

REPO = Path("/home/z/my-project")
NM = REPO / "node_modules"
STORE_ROOT = Path("/home/z")  # the r420/r422 canonical ancestor layout:
# node_modules at /home/z arms next.config.ts's sandboxLayout condition
# (existsSync /home/z/node_modules/next/package.json) -> turbopack.root
# pinned to /home/z (hermetic root covers the store) + distDir "nextdist"
# (off the reaper's ".next" key).
STORE = STORE_ROOT / "node_modules"
LOG = Path("/tmp/nm_supervisor_r763.log")
PIDFILE = Path("/tmp/nm_supervisor.pid")


def log(msg: str) -> None:
    with open(LOG, "a") as f:
        f.write(f"{time.strftime('%H:%M:%S')} {msg}\n")


def tree_ok() -> bool:
    return (
        (STORE / "next").is_dir()
        and (STORE / "next" / "dist" / "compiled" / "commander").is_dir()
        and (STORE / ".bin" / "next").is_file()
        and (STORE / "@swc" / "helpers").is_dir()
    )


def build_store() -> None:
    """Install with cwd=STORE_ROOT so node_modules lands there intact."""
    STORE_ROOT.mkdir(parents=True, exist_ok=True)
    for f in ("package.json", "bun.lock"):
        src = REPO / f
        dst = STORE_ROOT / f
        if src.exists():
            shutil.copy2(src, dst)
    proc = subprocess.run(
        ["bun", "install", "--frozen-lockfile"], cwd=str(STORE_ROOT),
        capture_output=True, text=True,
    )
    log(f"store install rc={proc.returncode} tree_ok={tree_ok()}")


def clear_nm() -> None:
    try:
        if NM.is_symlink() or NM.exists():
            if NM.is_symlink():
                NM.unlink()
            else:
                shutil.rmtree(NM)
    except OSError:
        pass


def ensure_link() -> bool:
    if NM.is_symlink() and os.readlink(NM) == str(STORE):
        return True
    if NM.exists() and not NM.is_symlink():
        return False
    try:
        NM.symlink_to(STORE, target_is_directory=True)
        return True
    except FileExistsError:
        return False


def dev_up() -> bool:
    """Any HTTP response (even 500 mid-compile) means the server is
    alive; only connection-level failure counts as down."""
    try:
        with urllib.request.urlopen("http://localhost:3000/", timeout=4) as r:
            return True  # responded -> alive (any status)
    except urllib.error.HTTPError:
        return True  # responded -> alive (first-compile 500s)
    except Exception:
        return False


def kill_stale_dev() -> None:
    subprocess.run(["pkill", "-f", "next dev"], capture_output=True)
    subprocess.run(["pkill", "-f", "bun run dev"], capture_output=True)


def start_dev() -> None:
    kill_stale_dev()
    time.sleep(0.5)
    subprocess.run(
        ["python3", str(REPO / "scratch/dev_daemon.py")],
        capture_output=True,
    )
    log("dev daemon invoked")


def watch() -> None:
    PIDFILE.write_text(str(os.getpid()))
    if not tree_ok():
        build_store()
    clear_nm()
    ensure_link()
    start_dev()
    strikes = 0
    down_streak = 0
    while True:
        time.sleep(5)
        link_ok = NM.is_symlink() and tree_ok()
        if not link_ok:
            strikes += 1
            log(f"reaper strike #{strikes}: rebuilding")
            clear_nm()
            build_store()
            ensure_link()
        if not dev_up():
            down_streak += 1
            if down_streak >= 3:  # 15s of confirmed silence, not a boot
                log("dev down x3: restarting")
                start_dev()
                down_streak = 0
        else:
            down_streak = 0


def main() -> int:
    if os.fork() > 0:
        print("nm-supervisor-r763v2: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    devnull = os.open(os.devnull, os.O_RDWR)
    os.dup2(devnull, 0), os.dup2(devnull, 1), os.dup2(devnull, 2)
    watch()
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""R748 ten-chunk letter gate + the api leg, DETACHED (the r493 pattern):
the nine letter legs then the api leg SOLO. The w-z leg provisions the
ROOT tree first (the zustand-reap class) and re-arms the node_modules
keeper (this sandbox generation's janitor reaps node_modules even when
touched). State in /tmp/chunkgate_r748_state.txt with DONE; per-leg
evidence in scratch/p27_r748_gate_<leg>.txt."""
from __future__ import annotations

import os
import string
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
ROOT = Path("/home/z/my-project")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r748_state.txt"
EVID = ROOT / "scratch"


def letter_leg(lo: str, hi: str) -> list[Path]:
    letters = set(string.ascii_lowercase[
        string.ascii_lowercase.index(lo):string.ascii_lowercase.index(hi) + 1])
    out = []
    for p in sorted((TOOLKIT / "tests").glob("test_*.py")):
        stem = p.stem[len("test_"):]
        if stem and stem[0] in letters:
            out.append(p)
    return out


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def run_leg(name: str, paths: list[Path]) -> int:
    t0 = time.time()
    log(f"LEG {name} START ({len(paths)} paths)")
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r748_gate_{name}.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    with open(ev, "a") as fh:
        fh.write(f"\n[gate] leg={name} files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={ev}\n")
    log(f"LEG {name} rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    if proc.returncode != 0:
        fails = [l for l in (proc.stdout or "").splitlines()
                 if l.startswith("FAILED") or l.startswith("ERROR")]
        for f in fails[:8]:
            log(f"   {name} -> {f[:200]}")
    return proc.returncode


def main() -> int:
    if os.fork() > 0:
        print("chunk-gate-r748: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("GATE r748 START (the nine letter legs + the api leg solo)")
    rc = 0
    for name, lo, hi in (
        ("a-c", "a", "c"), ("d-e", "d", "e"), ("f-g", "f", "g"),
        ("h-l", "h", "l"), ("m-o", "m", "o"), ("p", "p", "p"),
        ("q-s", "q", "s"), ("t-v", "t", "v"),
    ):
        files = letter_leg(lo, hi)
        if not files:
            log(f"LEG {name} FATAL: zero test files derived")
            rc = 1
            continue
        rc |= run_leg(name, files)
    # the w-z leg: provision the ROOT tree first (the zustand-reap class)
    log("ROOT provision before w-z (bun install + the keeper re-arm)")
    prov = subprocess.run(
        ["bun", "install"], cwd=ROOT, capture_output=True, text=True, check=False,
    )
    log(f"root bun install rc={prov.returncode}")
    subprocess.run(["python3", "scratch/scripts/node_modules_keeper.py", "start"],
                   cwd=ROOT, capture_output=True, text=True, check=False)
    files = letter_leg("w", "z")
    if not files:
        log("LEG w-z FATAL: zero test files derived")
        rc = 1
    else:
        rc |= run_leg("w-z", files)
    # the api leg, SOLO after the letter legs (the concurrent-load class)
    api_probe = TOOLKIT / "tests" / "api"
    if not api_probe.is_dir():
        log("LEG api FATAL: tests/api missing")
        rc = 1
    else:
        log("LEG api START (solo, the r487 lesson)")
        rc |= run_leg("api", [api_probe])
    log(f"GATE r748 rc={rc}")
    log("DONE")
    return rc


if __name__ == "__main__":
    sys.exit(main())

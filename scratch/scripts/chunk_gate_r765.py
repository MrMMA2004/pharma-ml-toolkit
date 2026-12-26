#!/usr/bin/env python3
"""r765 gate runner — the r719 leg plan run FOREGROUND per leg (the
r712-r714 reaper lesson: detached gate legs died mid-flight; foreground
batches inside one tool-call window are the honest shape).
Leg evidence: scratch/r765_gate_<leg>.txt; state: /tmp/chunkgate_r765_state.txt.
Usage: python3 scratch/chunk_gate_r765.py <leg> [<leg> ...]
Legs: a-c d-e f-g h-l m-o p q-s t-v w-z api api1 api1a api1b api2  (w-z runs
nm_restore first; api runs tests/api solo; api1/api2 run it as two foreground
halves — the r717 lesson: the whole api leg outgrew the tool window)."""
from __future__ import annotations

import string
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
ROOT = Path("/home/z/my-project")
PY = str(Path("/home/z/pml-venv/bin/python"))
STATE = "/tmp/chunkgate_r765_state.txt"
EVID = ROOT / "scratch"

LEGS = {
    "a-c": ("a", "c"), "d-e": ("d", "e"), "f-g": ("f", "g"),
    "h-l": ("h", "l"), "m-o": ("m", "o"), "p": ("p", "p"),
    "q-s": ("q", "s"), "t-v": ("t", "v"), "w-z": ("w", "z"),
}


def letter_leg(lo: str, hi: str) -> list[Path]:
    letters = set(string.ascii_lowercase[
        string.ascii_lowercase.index(lo):string.ascii_lowercase.index(hi) + 1])
    out = []
    for p in sorted((TOOLKIT / "tests").glob("test_*.py")):
        stem = p.stem[len("test_"):]
        if stem and stem[0] in letters:
            out.append(p)
    return out


def api_files() -> list[Path]:
    return sorted((TOOLKIT / "tests" / "api").glob("test_*.py"))


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def run_leg(name: str, paths: list[Path]) -> int:
    t0 = time.time()
    log(f"LEG {name} START ({len(paths)} paths)")
    args = [str(p) for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE",
         # r765: the near-full rootfs (99%) refuses pytest's numbered-dir
         # creation (min-free guard) — the tmp basetemp rides PolarFS
         # (/tmp/my-project, 29P free) which is metadata-cheap for the
         # per-test mkdir/rmdir pattern.
         "--basetemp=/tmp/my-project/r765-pt"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"r765_gate_{name}.txt"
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
    legs = sys.argv[1:]
    if not legs:
        print("usage: chunk_gate_r765.py <leg> ...")
        return 2
    rc = 0
    for leg in legs:
        if leg in ("api", "api1", "api1a", "api1b", "api2"):
            if leg == "api1":
                files = api_files()
                files = files[: (len(files) * 2) // 3]
            elif leg == "api1a":
                files = api_files()[:29]
            elif leg == "api1b":
                files = api_files()[29: (len(api_files()) * 2) // 3]
            elif leg == "api2":
                files = api_files()
                files = files[(len(files) * 2) // 3:]
            else:
                files = api_files()
            if not files:
                log("LEG api FATAL: tests/api empty")
                rc = 1
                continue
            rc |= run_leg(leg, files)
            continue
        if leg not in LEGS:
            print(f"unknown leg {leg}")
            return 2
        lo, hi = LEGS[leg]
        files = letter_leg(lo, hi)
        if not files:
            log(f"LEG {leg} FATAL: zero test files derived")
            rc = 1
            continue
        if leg == "w-z":
            log("ROOT provision before w-z (the zustand-reap class)")
            prov = subprocess.run(
                ["bash", str(ROOT / "scratch/shell/nm_restore.sh")],
                cwd=ROOT, capture_output=True, text=True, check=False)
            log(f"nm_restore rc={prov.returncode}")
        rc |= run_leg(leg, files)
    log(f"GATE r765 BATCH {legs} rc={rc}")
    return rc


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""r771 gate runner — the r771 leg plan (the r770 pattern) with the r767 honest api chunks (114 files on disk).

The api1b half outgrew the tool window twice this round (550s + 590s kills,
the r765 600s-wall precedent), so the api middle is split into three honest
chunks. Evidence: scratch/r771_gate_<leg>.txt; state: /tmp/chunkgate_r771_state.txt.
Usage: python3 scratch/chunk_gate_r771.py <leg> [<leg> ...]
Legs: a-c d-e f-g h-l m-o p q-s t-v w-z api1a api1b1 api1b2 api1b3 api2 root
"""
from __future__ import annotations

import string
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
ROOT = Path("/home/z/my-project")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r771_state.txt"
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


def run_leg(name: str, paths: list[Path], cwd: Path = TOOLKIT) -> int:
    t0 = time.time()
    log(f"LEG {name} START ({len(paths)} paths)")
    args = [str(p) for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=cwd, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"r771_gate_{name}.txt"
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
        print("usage: chunk_gate_r771.py <leg> ...")
        return 2
    rc = 0
    for leg in legs:
        if leg == "root":
            files = sorted((ROOT / "tests").glob("test_*.py"))
            rc |= run_leg(leg, files, cwd=ROOT)
            continue
        if leg.startswith("api"):
            files = api_files()
            if leg == "api1a":
                files = files[:29]
            elif leg == "api1b1":
                files = files[29:44]
            elif leg == "api1b2":
                files = files[44:58]
            elif leg == "api1b3":
                files = files[58:72]
            elif leg == "api1b3a":
                files = files[58:65]
            elif leg == "api1b3b1":
                files = files[65:68]
            elif leg == "api1b3b2":
                files = files[68:72]
            elif leg == "api1b3b":
                files = files[65:72]
            elif leg == "api2":
                files = files[72:]
            else:
                print(f"unknown api leg {leg}")
                return 2
            if not files:
                log(f"LEG {leg} FATAL: empty file range")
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
        rc |= run_leg(leg, files)
    log(f"GATE r771 BATCH {legs} rc={rc}")
    return rc


if __name__ == "__main__":
    sys.exit(main())

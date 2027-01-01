#!/usr/bin/env python3
"""R497-R500 makeup flight: the legs that failed the first flight
re-run SOLO and SEQUENTIAL after the catch repairs (the r493b
pattern): the venv re-pin (torch/PySide6/pyinstaller/mordred/the
editable pharmaml), the restored-mirror + playground sweeps, the
stale-git re-sync (remote re-added, terminal fetched), the counter
note's round-annotation repair, and the three trued tests. State in
/tmp/makeup_r497_500_state.txt with DONE; per-leg evidence in
scratch/p27_r497-500_makeup_<leg>.txt."""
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
STATE = "/tmp/makeup_r497_500_state.txt"
EVID = ROOT / "scratch"


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def letter_leg(lo: str, hi: str) -> list[Path]:
    letters = set(string.ascii_lowercase[
        string.ascii_lowercase.index(lo):string.ascii_lowercase.index(hi) + 1])
    out = []
    for p in sorted((TOOLKIT / "tests").glob("test_*.py")):
        stem = p.stem[len("test_"):]
        if stem and stem[0] in letters:
            out.append(p)
    return out


def run_leg(name: str, paths: list[Path]) -> int:
    t0 = time.time()
    log(f"MAKEUP {name} START ({len(paths)} paths)")
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r497-500_makeup_{name}.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    with ev.open("a") as fh:
        fh.write(f"\n[makeup] leg={name} files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={ev}\n")
    log(f"MAKEUP {name} rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    if proc.returncode != 0:
        fails = [l for l in (proc.stdout or "").splitlines()
                 if l.startswith("FAILED") or l.startswith("ERROR")]
        for f in fails[:8]:
            log(f"   {name} -> {f[:200]}")
    return proc.returncode


def collection_census() -> int:
    import re
    t0 = time.time()
    log("COLLECTION census START (the makeup's own count)")
    proc = subprocess.run(
        [PY, "-m", "pytest", "tests", "src", "--collect-only", "-q",
         "-p", "no:cacheprovider", "--no-header"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    out = (proc.stdout or "") + (proc.stderr or "")
    counts: dict[str, int] = {}
    errors = 0
    for line in out.splitlines():
        m = re.match(r"^(\S+): (\d+)$", line)
        if m:
            counts[m.group(1)] = counts.get(m.group(1), 0) + int(m.group(2))
            continue
        if "ERROR" in line:
            errors += 1
    files_sorted = sorted(counts)
    ev = EVID / "p27_r497-500_makeup_collection.txt"
    with ev.open("w") as fh:
        fh.write(f"per-file files: {len(files_sorted)}  summed: {sum(counts.values())}\n")
        fh.write(f"errors: {errors}  rc={proc.returncode}  {time.time() - t0:.0f}s\n")
    log(f"COLLECTION rc={proc.returncode} {int(time.time() - t0)}s :: "
        f"files={len(files_sorted)} summed={sum(counts.values())} errors={errors}")
    return proc.returncode


def main() -> int:
    if os.fork() > 0:
        print("makeup-r497-500: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("MAKEUP r497-500 START (the catch-repair legs, solo + sequential)")
    rc = 0
    for name, lo, hi in (
        ("a-c", "a", "c"), ("d-e", "d", "e"), ("f-g", "f", "g"),
        ("h-l", "h", "l"), ("p", "p", "p"), ("q-s", "q", "s"),
        ("t-v", "t", "v"), ("w-z", "w", "z"),
    ):
        files = letter_leg(lo, hi)
        if not files:
            log(f"MAKEUP {name} FATAL: zero test files derived")
            rc = 1
            continue
        rc |= run_leg(name, files)
    api_probe = TOOLKIT / "tests" / "api"
    rc |= run_leg("api", [api_probe])
    rc |= collection_census()
    log(f"MAKEUP r497-500 rc={rc}")
    log("DONE")
    return rc


if __name__ == "__main__":
    sys.exit(main())

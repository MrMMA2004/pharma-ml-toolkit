#!/usr/bin/env python3
"""R496+R497+R498+R499 gate window (the four-rounds firing's one-window
flight, SEQUENTIAL to avoid the r493 double-gate OOM class): the vitest
battery (in-tree, capped workers -- the r493 third-flight method), then
the ten-chunk letter gate + the api leg solo, then the collection census.
State in /tmp/gate_r496_499_state.txt with DONE; per-leg evidence in
scratch/p27_r496-499_*.txt."""
from __future__ import annotations

import os
import re
import string
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
FRONTEND = TOOLKIT / "frontend"
ROOT = Path("/home/z/my-project")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/gate_r496_499_state.txt"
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
    log(f"LEG {name} START ({len(paths)} paths)")
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r496-499_gate_{name}.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    with ev.open("a") as fh:
        fh.write(f"\n[gate] leg={name} files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={ev}\n")
    log(f"LEG {name} rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    if proc.returncode != 0:
        fails = [l for l in (proc.stdout or "").splitlines()
                 if l.startswith("FAILED") or l.startswith("ERROR")]
        for f in fails[:8]:
            log(f"   {name} -> {f[:200]}")
    return proc.returncode


def vitest_battery() -> int:
    t0 = time.time()
    log("VITEST battery START (in-tree one-window, capped workers -- the r493 third-flight method)")
    ev = EVID / "p27_r496-499_vitest.txt"
    proc = subprocess.run(
        ["bash", "-c",
         "cd /home/z/my-project/pharma-ml-toolkit/frontend && "
         "./node_modules/.bin/vitest run --maxWorkers=6 "
         "--testTimeout=30000 --hookTimeout=30000 "
         f"> {ev} 2>&1; rc=$?; exit $rc"],
        cwd=FRONTEND, capture_output=True, text=True, check=False,
    )
    try:
        lines = ev.read_text().strip().splitlines()
        tail = [l for l in lines if "Test Files" in l or "Tests " in l or " failed" in l]
        summary = tail[-1][:200] if tail else "(no summary)"
    except OSError:
        summary = "(evidence unreadable)"
    log(f"VITEST rc={proc.returncode} {int(time.time() - t0)}s :: {summary}")
    return proc.returncode


def collection_census() -> int:
    t0 = time.time()
    log("COLLECTION census START (the r478 format: pytest --collect-only over tests+src)")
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
        m2 = re.match(r"^(\S+): no tests collected$", line)
        if m2:
            counts[m2.group(1)] = counts.get(m2.group(1), 0)
        if "ERROR" in line:
            errors += 1
    total_line = ""
    for line in out.splitlines():
        if "tests collected" in line or "no tests collected" in line:
            total_line = line.strip()
    files_sorted = sorted(counts)
    ev = EVID / "p27_r496-499_collection.txt"
    with ev.open("w") as fh:
        for path in files_sorted:
            fh.write(f"{path}: {counts[path]}\n")
        fh.write(f"\nsummary: {total_line}\n")
        fh.write(f"per-file files: {len(files_sorted)}  summed: {sum(counts.values())}\n")
        fh.write(f"errors: {errors}  rc={proc.returncode}  {time.time() - t0:.0f}s\n")
    log(f"COLLECTION rc={proc.returncode} {int(time.time() - t0)}s :: "
        f"files={len(files_sorted)} summed={sum(counts.values())} errors={errors}")
    return proc.returncode


def main() -> int:
    if os.fork() > 0:
        print("gate-r496-499: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("GATE r496-499 START (the four-rounds firing's one-window flight, sequential legs)")
    rc = 0
    rc |= vitest_battery()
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
    # the w-z leg: the ROOT tree's node_modules stands as the
    # reaper-counter (zustand/react/clsx/tailwind-merge verified live
    # -- the r493b root-provision method, no /home/z shim this window)
    shim_ok = all(
        (ROOT / "node_modules" / dep).is_dir()
        for dep in ("zustand", "react", "clsx", "tailwind-merge")
    )
    log(f"root-tree provision check (the r493b method): {'OK' if shim_ok else 'MISSING'}")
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
    rc |= collection_census()
    log(f"GATE r496-499 rc={rc}")
    log("DONE")
    return rc


if __name__ == "__main__":
    sys.exit(main())

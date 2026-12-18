#!/usr/bin/env python3
"""R492 w-z MAKEUP (the r489/r490 zustand-reap precedent): the first
flight rc=1 (the root tree reaped mid-leg — 'Cannot find package
zustand', the evidence preserved as p27_r492_gate_w-z.first.txt). The
makeup provisions the ROOT tree and runs the w-z leg in ONE window so
the reaper cannot interleave. Evidence p27_r492_gate_w-z_makeup.txt.
State /tmp/chunkgate_r492c_state.txt with DONE."""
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
STATE = "/tmp/chunkgate_r492c_state.txt"
EVID = ROOT / "scratch" / "logs" / "p27_r492_gate_w-z_makeup.txt"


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


def main() -> int:
    if os.fork() > 0:
        print("chunk-gate-r492c: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("w-z MAKEUP START (root provision + the leg in ONE window)")
    files = letter_leg("w", "z")
    args = [p.relative_to(TOOLKIT).as_posix() for p in files]
    t0 = time.time()
    # ONE bash window: provision the root tree, then the leg (the r490
    # makeup discipline — the reaper eats between separate windows)
    proc = subprocess.run(
        ["bash", "-c",
         f"cd {ROOT} && bun install > /tmp/rootbun_wz_makeup.log 2>&1 && "
         f"cd {TOOLKIT} && {PY} -m pytest {' '.join(args)} -q "
         f"-p no:cacheprovider --no-header -rfE"],
        capture_output=True, text=True, check=False,
    )
    EVID.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    with open(EVID, "a") as fh:
        fh.write(f"\n[gate] leg=w-z-makeup files={len(files)} "
                 f"rc={proc.returncode} duration={int(time.time() - t0)}s "
                 f"log={EVID}\n")
    log(f"LEG w-z-makeup rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    if proc.returncode != 0:
        for f in [l for l in (proc.stdout or "").splitlines()
                  if l.startswith("FAILED") or l.startswith("ERROR")][:8]:
            log(f"   w-z-makeup -> {f[:200]}")
    log("DONE")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

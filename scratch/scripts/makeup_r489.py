#!/usr/bin/env python3
"""R489 makeup leg, DETACHED: the w-z leg only (the api leg rides the
main chunk gate solo — never concurrent, the r487 lesson). The w-z
first flight hit the zustand-reap class mid-leg (the evidence
preserved as p27_r489_gate_w-z_first.txt). Root provision first with a
VERIFY retry loop, then the w-z leg whole."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
ROOT = Path("/home/z/my-project")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/makeup_r489_state.txt"
EVID = ROOT / "scratch"


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def letter_leg(lo: str, hi: str) -> list[Path]:
    import string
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
    ev = EVID / f"p27_r489_gate_{name}.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    with open(ev, "a") as fh:
        fh.write(f"\n[gate] leg={name} files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={ev}\n")
    log(f"LEG {name} rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    return proc.returncode


def main() -> int:
    if os.fork() > 0:
        print("makeup-r489: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("MAKEUP r489 START (the w-z leg solo, after the api leg settles)")
    rc = 0
    # the root provision with a verify-retry loop (the reap class)
    for attempt in range(1, 4):
        prov = subprocess.run(
            ["bun", "install"], cwd=ROOT, capture_output=True, text=True,
            check=False,
        )
        ok = prov.returncode == 0 and (ROOT / "node_modules" / "zustand").is_dir()
        log(f"root bun install attempt {attempt}: rc={prov.returncode} "
            f"zustand={'present' if (ROOT / 'node_modules' / 'zustand').is_dir() else 'MISSING'}")
        if ok:
            break
        time.sleep(5)
    files = letter_leg("w", "z")
    if not files:
        log("LEG w-z FATAL: zero test files derived")
        rc = 1
    else:
        rc |= run_leg("w-z", files)
    log(f"MAKEUP r489 rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

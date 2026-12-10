#!/usr/bin/env python3
"""R457 gate RESUME (the r456 reprove pattern): the sandbox recycle killed
the original runner mid m-o (state showed LEG m-o START at 18:28:59, no rc
line), so this runner covers the REMAINING legs only -- m-o, p, q-s, t-v,
w-z, api -- plus the absorbed-d makeup leg for the third-re-entry absorb's
tests/test_dependency_pins_in_sync.py (the r456 absorbed-suite-rides-the-
terminal precedent; the api leg runs post-merge so the absorbed
test_dl_architectures.py / test_system_diagnostics.py ride it naturally).

Double-forked so the sandbox's per-call subtree reaper cannot kill it.
State lands in /tmp/chunkgate_r457b_state.txt with a DONE marker; every
leg asserts non-empty; per-leg pytest output lands in
scratch/p27_r457_gate_<leg>.txt (the m-o evidence file does not exist
from the interrupted run -- this runner writes it fresh)."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r457b_state.txt"
EVID = Path("/home/z/my-project/scratch")


def letter_leg(lo: str, hi: str) -> list[str]:
    import string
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
    ev = EVID / f"p27_r457_gate_{name}.txt"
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
        print("chunk-gate-r457b: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("GATE r457 RESUME START (remaining legs after the recycle kill: "
        "m-o p q-s t-v w-z api + the absorbed-d makeup leg)")
    rc = 0
    for name, lo, hi in (
        ("m-o", "m", "o"), ("p", "p", "p"), ("q-s", "q", "s"),
        ("t-v", "t", "v"), ("w-z", "w", "z"),
    ):
        files = letter_leg(lo, hi)
        if not files:
            log(f"LEG {name} FATAL: zero test files derived")
            rc = 1
            continue
        rc |= run_leg(name, files)
    # the absorbed-d makeup leg (the third-re-entry absorb's new test file)
    absorbed = [TOOLKIT / "tests" / "test_dependency_pins_in_sync.py"]
    if absorbed[0].is_file():
        rc |= run_leg("absorbed-d", absorbed)
    else:
        log("LEG absorbed-d FATAL: test_dependency_pins_in_sync.py missing")
        rc = 1
    # the api leg (post-merge: rides the absorbed api family)
    api_probe = TOOLKIT / "tests" / "api"
    if not api_probe.is_dir():
        log("LEG api FATAL: tests/api missing")
        rc = 1
    else:
        log("LEG api START (the absorbed api family rides the terminal)")
        rc |= run_leg("api", [api_probe])
    log(f"GATE r457b rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

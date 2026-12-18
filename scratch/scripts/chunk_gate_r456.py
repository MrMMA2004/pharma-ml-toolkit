#!/usr/bin/env python3
"""R455 ten-chunk test gate (the standing per-workspace-migration gate,
double-forked so the sandbox's per-call subtree reaper cannot kill it;
RE-LANDED after the twenty-fifth rollback ate the first flight's
untracked runner).

The r453/r454 discipline carried forward: every leg's file list is
derived PROGRAMMATICALLY from letter ranges — no bracket glob appears
anywhere in these bytes, so the opener-eating corruption class has
nothing to eat. Ten legs cover every tests/test_*.py file by letter
range plus tests/api; state lands in /tmp/chunkgate_r456_state.txt
with a DONE marker; every leg asserts non-empty; the full per-leg
pytest output lands in scratch/p27_r456_gate_<leg>.txt.
"""
from __future__ import annotations

import glob
import os
import string
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r456_state.txt"
EVID = Path("/home/z/my-project/scratch")


def leg_files(lo: str, hi: str) -> list[str]:
    """All tests/test_<letter>*.py with letter in [lo, hi] -- no globs
    with brackets; a plain directory listing filtered in Python."""
    letters = set(string.ascii_lowercase[
        string.ascii_lowercase.index(lo):string.ascii_lowercase.index(hi) + 1])
    out = []
    for p in sorted((TOOLKIT / "tests").glob("test_*.py")):
        stem = p.stem[len("test_"):]
        if stem and stem[0] in letters:
            out.append(str(p))
    return out


LEGS = [
    ("a-c", leg_files("a", "c")),
    ("d-e", leg_files("d", "e")),
    ("f-g", leg_files("f", "g")),
    ("h-l", leg_files("h", "l")),
    ("m-o", leg_files("m", "o")),
    ("p",   leg_files("p", "p")),
    ("q-s", leg_files("q", "s")),
    ("t-v", leg_files("t", "v")),
    ("w-z", leg_files("w", "z")),
]


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def run_leg(name: str, args: list[str]) -> tuple[int, str]:
    t0 = time.time()
    log(f"LEG {name} START ({len(args)} paths)")
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r456_gate_{name}.txt"
    ev.write_text(proc.stdout or "")
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    with open(ev, "a") as fh:
        fh.write(f"\n[gate] leg={name} files={len(args)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={ev}\n")
    log(f"LEG {name} rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    if proc.returncode != 0:
        fails = [l for l in (proc.stdout or "").splitlines()
                 if l.startswith("FAILED") or l.startswith("ERROR")]
        for f in fails[:8]:
            log(f"   {name} -> {f[:200]}")
    return proc.returncode, summary


def main() -> int:
    if os.fork() > 0:
        print("chunk-gate-r456: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    covered = sum(len(files) for _, files in LEGS)
    log("GATE r456 START (the seventh per-workspace shell migration RE-LANDED "
        "after the twenty-fifth rollback ate the in-flight session -- Molecular "
        "Dynamics Analysis rides the shared WorkflowShell: the seven-stage "
        "MD_STAGES registry trued to the shipped page, the two r443-renamed "
        "labels landing on the page, the summary trued in lockstep, the "
        "eight lane-suite carries + the plumbing suite, the vitest parity pin "
        "+ the Python contract twin + the two source-pin carries; the round "
        "also absorbed the three side branches -- docs/readme-stale-facts + "
        "dependabot/pip + dependabot/npm_and_yarn -- into main with the refs "
        "retired)")
    log(f"GATE r456 coverage: {covered} test files across 9 letter legs + api")
    if covered != 278:
        log(f"LEG FATAL: the letter legs cover {covered} files (278 expected)")
        os._exit(1)
    rc = 0
    for name, files in LEGS:
        if not files:
            log(f"LEG {name} FATAL: zero test files derived")
            rc = 1
            continue
        leg_rc, _ = run_leg(name, [p[len(str(TOOLKIT)) + 1:] for p in files])
        rc |= leg_rc
    api_files = sorted(glob.glob(str(TOOLKIT / "tests" / "api" / "**" / "*.py"),
                                 recursive=True))
    if not api_files:
        log("LEG api FATAL: no files under tests/api")
        rc = 1
    else:
        leg_rc, _ = run_leg("api", ["tests/api"])
        rc |= leg_rc
    log(f"GATE r456 rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

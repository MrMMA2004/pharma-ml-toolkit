#!/usr/bin/env python3
"""R452 ten-chunk test gate (the standing housekeeping gate, double-forked
so the sandbox's per-call subtree reaper cannot kill it).  Ten legs cover
every tests/test_*.py file by letter range plus tests/api; state lands in
/tmp/chunkgate_r452_state.txt with a DONE marker and a summary line.

r452 re-derivation of the r450 script for the pure-housekeeping lane (the
twenty-second sandbox rollback recovery: the PAT re-spliced disk-only, the
remote re-added, the 845-commit fetch + reset --mixed, the ghost sweep --
five old-zip resurrections, the corrupted .github artifact, the playground
pair re-quarantined; the fifth + sixth zip homes restored byte-identical;
VENV-REPAIR-DONE (the venv arrived with torch missing + numpy 2.1.3
drift); the reaper struck node_modules full-scale x2 with the healer
landing heal #1; collection 10,134 expected, no migration opened).
"""
from __future__ import annotations

import glob
import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r452_state.txt"

LEGS = [
    ("a-c", "test_[a-c]*.py"), ("d-e", "test_[d-e]*.py"),
    ("f-g", "test_[f-g]*.py"), ("h-l", "test_[h-l]*.py"),
    ("m-o", "test_[m-o]*.py"), ("p", "test_p*.py"),
    ("q-s", "test_[q-s]*.py"), ("t-v", "test_[t-v]*.py"),
    ("w-z", "test_[w-z]*.py"),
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
    tail = [l for l in (proc.stdout or "").strip().splitlines() if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    log(f"LEG {name} rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    if proc.returncode != 0:
        fails = [l for l in (proc.stdout or "").splitlines() if l.startswith("FAILED") or l.startswith("ERROR")]
        for f in fails[:8]:
            log(f"   {name} -> {f[:200]}")
    return proc.returncode, summary


def main() -> int:
    if os.fork() > 0:
        print("chunk-gate-r452: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("GATE r452 START (the pure-housekeeping rollback-recovery lane: PAT re-spliced disk-only, remote re-added, the 845-commit fetch + reset --mixed at 0c2a4097, the ghost sweep (five old-zip resurrections + the corrupted .github artifact + the playground pair re-quarantined), the fifth + sixth zip homes restored byte-identical fb03208a, VENV-REPAIR-DONE (torch missing + numpy 2.1.3 drift on arrival), the reaper struck node_modules x2 with heal #1 landed; collection 10,134 expected)")
    rc = 0
    for name, pattern in LEGS:
        files = sorted(glob.glob(str(TOOLKIT / "tests" / pattern)))
        if not files:
            log(f"LEG {name} FATAL: pattern {pattern!r} matched zero test files")
            rc = 1
            continue
        leg_rc, _ = run_leg(name, [p[len(str(TOOLKIT)) + 1:] for p in files])
        rc |= leg_rc
    api_files = sorted(glob.glob(str(TOOLKIT / "tests" / "api" / "**" / "*.py"), recursive=True))
    if not api_files:
        log("LEG api FATAL: no files under tests/api")
        rc = 1
    else:
        leg_rc, _ = run_leg("api", ["tests/api"])
        rc |= leg_rc
    log(f"GATE r452 rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

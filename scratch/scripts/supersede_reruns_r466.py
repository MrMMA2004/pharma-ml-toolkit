#!/usr/bin/env python3
"""R466 supersede re-runs (the r465 precedent): the a-c / f-g / t-v legs'
rc=1s were the round's own fixes landing mid-gate (the facade pins trued,
the api.d.ts regeneration, the measurement re-commit, the two compat pins
trued to the post-split owners, the drift local restored) and the w-z
leg's rc=1 was the sweeper's reaping of the root node_modules (the r465
catch class) — all four legs re-run whole in the no-dev-server window
over the hardlink-restored node_modules."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r466_state.txt"
EVID = Path("/home/z/my-project/scratch")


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


def log(msg: str) -> None:
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")


def run_leg(name: str, paths: list[Path]) -> int:
    t0 = time.time()
    log(f"LEG {name}-rerun START ({len(paths)} paths)")
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r466_gate_{name}_rerun.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    summary = tail[-1] if tail else "(no summary)"
    with open(ev, "a") as fh:
        fh.write(f"\n[gate] leg={name}-rerun files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={ev}\n")
    log(f"LEG {name}-rerun rc={proc.returncode} {int(time.time() - t0)}s :: {summary[:200]}")
    return proc.returncode


def main() -> int:
    if os.fork() > 0:
        print("supersede-r466: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log("SUPERSEDE r466 START (a-c / f-g / t-v / w-z re-runs whole)")
    rc = 0
    rc |= run_leg("a-c", letter_leg("a", "c"))
    rc |= run_leg("f-g", letter_leg("f", "g"))
    rc |= run_leg("t-v", letter_leg("t", "v"))
    rc |= run_leg("w-z", letter_leg("w", "z"))
    log(f"SUPERSEDE r466 rc={rc}")
    log("SUPERSEDE-DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

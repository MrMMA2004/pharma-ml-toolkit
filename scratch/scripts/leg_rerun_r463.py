#!/usr/bin/env python3
"""R463 leg re-runs: the f-g / w-z / api legs re-run whole after the
round's catches were trued (f-g: the gridbox spacing pin; api: the
system route's function-local _ENGINES import; w-z: the reaper
casualty — node_modules wiped mid-leg while a dev-server subtree
existed; the re-run rides the no-dev-server window where node_modules
is stable)."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/legrerun_r463_state.txt"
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
    log(f"LEG {name} START ({len(paths)} paths)")
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r463_gate_{name}_rerun.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    fails = [l for l in (proc.stdout or "").splitlines() if l.startswith("FAILED")]
    log(f"LEG {name} rc={proc.returncode} {time.time()-t0:.0f}s :: "
        + ("; ".join(fails[:3]) if fails else "(clean)"))
    return proc.returncode


def main() -> int:
    if os.fork() > 0:
        print("leg-rerun-r463: forked")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    rc = 0
    rc |= run_leg("f-g", letter_leg("f", "g"))
    rc |= run_leg("w-z", letter_leg("w", "z"))
    rc |= run_leg("api", sorted((TOOLKIT / "tests" / "api").glob("test_*.py")))
    log(f"LEGS rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

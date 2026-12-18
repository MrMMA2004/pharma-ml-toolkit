#!/usr/bin/env python3
"""R467 ten-chunk gate runner (the r464 pattern): the full letter-range
frontend-facing backend family + the api chunk, double-forked so the
terminal never blocks, state in /tmp/chunkgate_r467_state.txt with DONE.

The round's tree change (the docs/readme-stale-facts branch absorption --
CI workflows + README stale-fact fixes + the optional-import guard
alignment ported to the post-r463 docking owners) is backend-centric:
the api leg (the new optional-import guard suite) + the a-c legs (admet/
amr_plots guards + test_ci_local_mirrors_workflow) + the d-e legs (the
docking route + application lazy gates) + the p leg (test_property_smiles)
carry the round's own parity, the rest re-prove the standing collection
unchanged."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/chunkgate_r467_state.txt"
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
    ev = EVID / f"p27_r467_gate_{name}.txt"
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
        print("gate-r467: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    log("GATE r467 START (the ten-chunk letter runner + the api chunk)")
    rc = 0
    rc |= run_leg("a-c", letter_leg("a", "c"))
    rc |= run_leg("d-e", letter_leg("d", "e"))
    rc |= run_leg("f-g", letter_leg("f", "g"))
    rc |= run_leg("h-l", letter_leg("h", "l"))
    rc |= run_leg("m-o", letter_leg("m", "o"))
    rc |= run_leg("p", letter_leg("p", "p"))
    rc |= run_leg("q-s", letter_leg("q", "s"))
    rc |= run_leg("t-v", letter_leg("t", "v"))
    rc |= run_leg("w-z", letter_leg("w", "z"))
    rc |= run_leg("api", sorted((TOOLKIT / "tests" / "api").glob("test_*.py")))
    log(f"GATE r467 rc={rc}")
    log("DONE")
    os._exit(rc)


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""r562_591 gate leg runner (foreground, the close-out window's re-flight
of the ten-chunk gate on the FINAL tree after the truing pass). The
r532-561 precedent: every leg must come back rc=0 or the gate fails and
the honest ledger records it. Usage: gate_leg_runner_r562_591.py <leg>
where <leg> is one of a-c d-e f-g h-l m-o p q-s t-v w-z api."""
from __future__ import annotations

import string
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
ROOT = Path("/home/z/my-project")
PY = str(Path.home() / ".venv" / "bin" / "python")
EVID = ROOT / "scratch"


def letter_leg(lo: str, hi: str) -> list[Path]:
    letters = set(string.ascii_lowercase[
        string.ascii_lowercase.index(lo):string.ascii_lowercase.index(hi) + 1])
    out = []
    for p in sorted((TOOLKIT / "tests").glob("test_*.py")):
        stem = p.stem[len("test_"):]
        if stem and stem[0] in letters:
            out.append(p)
    return out


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: gate_leg_runner_r562_591.py <leg>")
        return 2
    name = sys.argv[1]
    if name == "api":
        paths = [TOOLKIT / "tests" / "api"]
    elif "-" in name:
        lo, hi = name.split("-")
        paths = letter_leg(lo, hi)
    else:
        paths = letter_leg(name, name)
    if not paths:
        print(f"leg {name}: zero test files derived")
        return 1
    t0 = time.time()
    args = [p.relative_to(TOOLKIT).as_posix() for p in paths]
    proc = subprocess.run(
        [PY, "-m", "pytest", *args, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"p27_r562_591_gate_{name}.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    with open(ev, "a") as fh:
        fh.write(f"\n[gate] leg={name} files={len(paths)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s log={ev}\n")
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    print(f"leg={name} files={len(paths)} rc={proc.returncode} "
          f"duration={int(time.time() - t0)}s")
    if tail:
        print(tail[-1][:200])
    return proc.returncode


if __name__ == "__main__":
    sys.exit(main())

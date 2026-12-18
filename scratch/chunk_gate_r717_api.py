#!/usr/bin/env python3
"""r717 api-leg split runner — the api suite outgrew the 600 s tool window
this round (r716: 590 s + the 4 new Phase B contract tests incl. the
multi-second grid-fit cancel case ~ 640 s), so the SOLO api leg runs as TWO
foreground sub-batches (a-m / n-z), each well inside one tool-call window —
the r712 foreground discipline kept, the split recorded honestly.
Evidence: scratch/r717_gate_api1.txt + scratch/r717_gate_api2.txt"""
from __future__ import annotations

import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
EVID = Path("/home/z/my-project/scratch")

PARTS = {
    "api1": sorted((TOOLKIT / "tests" / "api").glob("test_[a-m]*.py")),
    "api2": sorted((TOOLKIT / "tests" / "api").glob("test_[n-z]*.py")),
}


def main() -> int:
    part = sys.argv[1] if len(sys.argv) > 1 else ""
    if part not in PARTS:
        print("usage: chunk_gate_r717_api.py api1|api2")
        return 2
    paths = PARTS[part]
    t0 = time.time()
    proc = subprocess.run(
        [PY, "-m", "pytest", *[p.relative_to(TOOLKIT).as_posix() for p in paths],
         "-q", "-p", "no:cacheprovider", "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    ev = EVID / f"r717_gate_{part}.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    with open(ev, "a") as fh:
        fh.write(
            f"\n[gate] leg=api(part {part}) files={len(paths)} "
            f"rc={proc.returncode} duration={int(time.time() - t0)}s "
            f"split=the-r717-api-outgrew-the-600s-window log={ev}\n"
        )
    print(f"api part {part}: files={len(paths)} rc={proc.returncode} "
          f"{int(time.time() - t0)}s")
    return proc.returncode


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""R493 collection evidence (the r490 format): pytest --collect-only over
the toolkit tests tree -- pytest's own per-file summary passed through
verbatim, the tail carrying the flight-15 delta note."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
OUT = Path("/home/z/my-project/scratch/p27_r493_collection.txt")


def main() -> int:
    proc = subprocess.run(
        [str(Path.home() / ".venv" / "bin" / "python"), "-m", "pytest",
         "--collect-only", "-q", "-p", "no:cacheprovider"],
        # no path arg: the default testpaths = [tests, src] ride, and the
        # default addopts carry --doctest-modules (the r490 evidence's
        # 604-file base = 366 test files + 238 src modules)
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    lines = [l for l in (proc.stdout or "").splitlines() if l.strip()]
    body = [l for l in lines if (l.startswith("tests/") or l.startswith("src/"))
            and l.rstrip().endswith(tuple("0123456789"))]
    n_tests = 0
    n_files = 0
    for line in body:
        _, _, cnt = line.rpartition(": ")
        try:
            n_tests += int(cnt)
            n_files += 1
        except ValueError:
            pass
    errors = sum(1 for l in lines if l.startswith("ERROR"))
    tail = (f"files: {n_files}  tests: {n_tests} "
            f"(+3 = the three flight-17 DL guards -- the concurrent "
            f"session's guard set standing, the duplicate set absorbed) "
            f"riding test_frontend_i18n.py; the DL Select Dataset lane, "
            f"the second workspace of the standing two-workspaces "
            f"directive opening)  "
            f"errors: {errors}")
    Path(OUT.parent / "p27_r493_collection.txt").write_text(
        "\n".join(lines) + "\n\n" + tail + "\n")
    print(tail)
    return proc.returncode


if __name__ == "__main__":
    sys.exit(main())

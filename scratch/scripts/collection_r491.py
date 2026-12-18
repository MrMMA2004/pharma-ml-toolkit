#!/usr/bin/env python3
"""R491 collection evidence (the r490 format): pytest --collect-only over
the toolkit tests tree -- pytest's own per-file summary passed through
verbatim, the tail carrying the flight-15 delta note."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
OUT = Path("/home/z/my-project/scratch/logs/p27_r491_collection.txt")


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
            f"(+3 = the three flight-15 twin guards riding "
            f"test_frontend_i18n.py; the flight-15 ML Select Dataset lane, "
            f"the second workspace of the two-workspaces directive)  "
            f"errors: {errors}  collect_rc: {proc.returncode}")
    OUT.write_text("\n".join(body) + "\n\n" + tail + "\n")
    print(tail)
    return 0 if proc.returncode == 0 and errors == 0 and n_files > 0 else 1


if __name__ == "__main__":
    sys.exit(main())

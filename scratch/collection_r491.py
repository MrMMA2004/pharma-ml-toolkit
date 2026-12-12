#!/usr/bin/env python3
"""R491 collection evidence (the r490 format): pytest --collect-only over
the toolkit tests tree, grouped per file, the tail carrying the flight-15
delta note."""
from __future__ import annotations

import subprocess
import sys
from collections import OrderedDict
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
OUT = Path("/home/z/my-project/scratch/p27_r491_collection.txt")


def main() -> int:
    proc = subprocess.run(
        [str(Path.home() / ".venv" / "bin" / "python"), "-m", "pytest",
         "--collect-only", "-q", "-p", "no:cacheprovider", "tests"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    lines = (proc.stdout or "").splitlines()
    counts: "OrderedDict[str, int]" = OrderedDict()
    errors = 0
    for line in lines:
        if line.startswith("ERROR") or line.startswith("error"):
            errors += 1
            continue
        if "::" in line and not line.startswith("=") and not line.startswith("_"):
            path = line.split("::", 1)[0]
            counts[path] = counts.get(path, 0) + 1
    body = [f"{p}: {c}" for p, c in sorted(counts.items())]
    n_tests = sum(counts.values())
    tail = (f"files: {len(counts)}  tests: {n_tests} "
            f"(+3 = the three flight-15 twin guards riding "
            f"test_frontend_i18n.py; the flight-15 ML Select Dataset lane, "
            f"the second workspace of the two-workspaces directive)  "
            f"errors: {errors}  collect_rc: {proc.returncode}")
    OUT.write_text("\n".join(body) + "\n\n" + tail + "\n")
    print(tail)
    return 0 if proc.returncode == 0 and errors == 0 else 1


if __name__ == "__main__":
    sys.exit(main())

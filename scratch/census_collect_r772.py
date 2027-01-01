#!/usr/bin/env python3
"""r772 collection census — the per-test-file collection count, summed over
the same honest leg partition the gate runner uses (the nine letter legs +
the api family chunks). Prints the per-leg collected totals, the file count,
and the final SHIPPED_TEST_COUNT candidate. Collection errors abort (the
count must be exact, never approximate)."""
from __future__ import annotations

import re
import string
import subprocess
import sys
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")

LEGS = {
    "a-c": ("a", "c"), "d-e": ("d", "e"), "f-g": ("f", "g"),
    "h-l": ("h", "l"), "m-o": ("m", "o"), "p": ("p", "p"),
    "q-s": ("q", "s"), "t-v": ("t", "v"), "w-z": ("w", "z"),
}


def letter_leg(lo: str, hi: str) -> list[Path]:
    letters = set(string.ascii_lowercase[
        string.ascii_lowercase.index(lo):string.ascii_lowercase.index(hi) + 1])
    return [p for p in sorted((TOOLKIT / "tests").glob("test_*.py"))
            if p.stem[len("test_"):][0] in letters]


def api_files() -> list[Path]:
    return sorted((TOOLKIT / "tests" / "api").glob("test_*.py"))


def collect(paths: list[Path]) -> tuple[int, int]:
    proc = subprocess.run(
        [PY, "-m", "pytest", "--collect-only", "-q",
         *[str(p) for p in paths]],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    # a real collection error shows as "ERROR <path>" lines or a nonzero rc
    if proc.returncode != 0 or re.search(r"^ERROR ", proc.stdout, re.M):
        print(proc.stdout[-2000:], file=sys.stderr)
        raise SystemExit(f"collection failed rc={proc.returncode}")
    # pytest 9 quiet collect format: one "path: N" line per file
    counts = [int(m.group(2)) for m in
              re.finditer(r"^(\S+\.py): (\d+)$", proc.stdout, re.M)]
    if not counts:
        raise SystemExit(f"no collected counts in output tail: {proc.stdout[-400:]}")
    return sum(counts), len(counts)


def main() -> int:
    total = files = 0
    for name, (lo, hi) in LEGS.items():
        n, f = collect(letter_leg(lo, hi))
        total += n
        files += f
        print(f"  leg {name}: {n} collected over {f} files")
    api = api_files()
    half = len(api) // 2
    for name, chunk in (("api1", api[:half]), ("api2", api[half:])):
        n, f = collect(chunk)
        total += n
        files += f
        print(f"  leg {name}: {n} collected over {f} files")
    print(f"CENSUS-TOTAL: {total} over {files} test files")
    return 0


if __name__ == "__main__":
    sys.exit(main())

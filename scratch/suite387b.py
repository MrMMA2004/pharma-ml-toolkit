#!/usr/bin/env python3
"""round-387 — the ten-chunk test gate over the seventh 3-item set.

The INT-3/INT-4/DS-4 round: the delta touches routes (glossary +
system/presets + datasets upload), the frontend (HelpTerm + the
presets picker + the Datasets import labels), and adds 33 tests.
Foreground (background pytest dies in this sandbox); log
/tmp/suite387b.txt. Chunks are invoked incrementally across tool
calls: `suite387_chunks.py FIRST LAST` runs chunks FIRST..LAST.

The API suite (883 passed + 1 skipped) and the nine-card UI suite run
as their own legs; this script runs the chunked remainder exactly as
the r307 pattern did (8 size-balanced chunks over tests/ minus api,
minus the nine-card suite).
"""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

REPO = Path("/home/z/my-project")
TOOLKIT = REPO / "pharma-ml-toolkit"
OUT = Path("/tmp/suite387b.txt")
PY = "/home/z/.venv/bin/python"

for _k, _v in (("LOKY_MAX_CPU_COUNT", "1"), ("OMP_NUM_THREADS", "1"),
               ("OPENBLAS_NUM_THREADS", "1"), ("MKL_NUM_THREADS", "1"),
               ("NUMEXPR_NUM_THREADS", "1"), ("NUMBA_NUM_THREADS", "1")):
    os.environ.setdefault(_k, _v)

CHUNKS = 8
PYTEST = [PY, "-m", "pytest", "-q", "-W", "ignore", "--tb=short",
          "-p", "no:cacheprovider"]


def balance(files: list[Path], groups: int) -> list[list[Path]]:
    """Greedy size-balanced grouping (largest first) — the r300 layout."""
    weighted = sorted(((f.stat().st_size, f) for f in files), key=lambda t: -t[0])
    bins: list[list[Path]] = [[] for _ in range(groups)]
    sizes = [0] * groups
    for size, f in weighted:
        i = sizes.index(min(sizes))
        bins[i].append(f)
        sizes[i] += size
    return [sorted(b) for b in bins]


def run(cmd: list[str], cwd: Path = TOOLKIT) -> tuple[int, str]:
    started = time.monotonic()
    proc = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True,
                          timeout=3400, env=dict(os.environ))
    tail = proc.stdout + proc.stderr
    t = "\n".join(tail.strip().splitlines()[-4:]) if tail.strip() else "(no output)"
    return proc.returncode, f"{time.monotonic() - started:.0f}s rc={proc.returncode}\n{t}"


def main() -> int:
    first = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    last = int(sys.argv[2]) if len(sys.argv) > 2 else CHUNKS
    log = OUT.open("a")
    files = sorted((TOOLKIT / "tests").rglob("test_*.py"))
    files = [f for f in files if "tests/api" not in str(f)]
    groups = balance(files, CHUNKS)
    log.write(f"gate open: {len(files)} chunked files\n")
    failures = 0
    for idx in range(first, last + 1):
        if idx == 9:
            rc, detail = run([PY, "-m", "pytest", "src/pharmaml",
                              "--doctest-modules", "-q", "-W", "ignore",
                              "--tb=short", "-p", "no:cacheprovider"])
            log.write(f"=== chunk-9 (src doctests): {detail}\n")
            log.flush()
            failures += 0 if rc == 0 else 1
            continue
        group = groups[idx - 1]
        log.write(f"=== chunk-{idx}: start ({len(group)} files)\n")
        log.flush()
        rc, detail = run(PYTEST + list(map(str, group)))
        log.write(f"=== chunk-{idx}: {detail}\n")
        log.flush()
        failures += 0 if rc == 0 else 1
    log.write(f"failures={failures}\nSUITE387 CHUNKS {first}-{last} DONE\n")
    log.close()
    print(OUT.read_text())
    return failures


if __name__ == "__main__":
    raise SystemExit(main())

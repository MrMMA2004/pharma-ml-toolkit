#!/usr/bin/env python3
"""r780 collection census (the r478 canonical one-flight form): one pytest
--collect-only flight over tests/ + src/ (the --doctest-modules config rides
the pyproject), parsed into the per-file "path: count" evidence and the
numbers the ledger pins (files / tests / errors). Evidence ->
scratch/logs/r780_collection.txt."""
from __future__ import annotations

import re
import subprocess
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
EVID = Path("/home/z/my-project/scratch/logs/r780_collection.txt")

t0 = time.time()
proc = subprocess.run(
    [PY, "-m", "pytest", "tests", "src", "--collect-only", "-q",
     "-p", "no:cacheprovider", "--no-header"],
    cwd=TOOLKIT, capture_output=True, text=True, check=False,
)
out = (proc.stdout or "") + (proc.stderr or "")

counts: dict[str, int] = {}
errors = 0
for line in out.splitlines():
    m = re.match(r"^(\S+): (\d+)$", line)
    if m:
        counts[m.group(1)] = counts.get(m.group(1), 0) + int(m.group(2))
        continue
    m2 = re.match(r"^(\S+): no tests collected$", line)
    if m2:
        counts[m2.group(1)] = counts.get(m2.group(1), 0)
    if "ERROR" in line and "errors" not in line.lower() or "error" in line and "0 errors" not in line:
        if "ERROR" in line:
            errors += 1

total_line = ""
for line in out.splitlines():
    if "tests collected" in line or "no tests collected" in line:
        total_line = line.strip()

files_sorted = sorted(counts)
with EVID.open("w") as fh:
    for path in files_sorted:
        fh.write(f"{path}: {counts[path]}\n")
    fh.write(f"\nsummary: {total_line}\n")
    fh.write(f"per-file files: {len(files_sorted)}  summed: {sum(counts.values())}\n")
    fh.write(f"collection error lines: {errors}\n")
    fh.write(f"duration: {time.time() - t0:.1f}s\n")
print(f"census: files={len(files_sorted)} summed={sum(counts.values())} "
      f"errors={errors} total_line='{total_line}' {time.time()-t0:.1f}s")
print(f"evidence -> {EVID}")

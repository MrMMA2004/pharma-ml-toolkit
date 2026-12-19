#!/usr/bin/env python3
"""r729 — detached chunk-1 gate re-run (the foreground windows exceeded:
chunks 1-2 combined terminated at ~5.5 min, chunk 1 alone at the 420 s cap).
Writes the receipt to scratch/r729_chunk1_gate.txt; poll from the session."""
import os
import subprocess
import sys

TOOLKIT = "/home/z/my-project/pharma-ml-toolkit"
os.chdir(TOOLKIT)
sys.path.insert(0, os.path.join(TOOLKIT, "tools"))
os.environ["PYTHONPATH"] = os.path.join(TOOLKIT, "src")
os.environ["QT_QPA_PLATFORM"] = "offscreen"

import run_suite_chunks as R  # noqa: E402

label, patterns = R.CHUNKS[0]
cmd = R.BASE + R.expand(patterns)
r = subprocess.run(cmd, cwd=TOOLKIT, capture_output=True, text=True)
lines = [l for l in r.stdout.strip().splitlines() if l.strip()]
receipt = f"CHUNK {label} exit={r.returncode}: {(lines[-1] if lines else '')[:220]}\n"
with open("/home/z/my-project/scratch/r729_chunk1_gate.txt", "w") as f:
    f.write(receipt)
    f.write("R729-CHUNK1-GATE-CLOSED\n")
print(receipt.strip())

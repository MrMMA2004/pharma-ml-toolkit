#!/usr/bin/env python3
"""R423 notebook-freshness ship-gate: re-exec the 8 notebooks at 1.2.290,
strip the 7 twins, run the variants guard. Double-forked; state in
/tmp/notebooks_r423_state.txt."""
from __future__ import annotations
import os, subprocess, sys, time
from pathlib import Path
TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/notebooks_r423_state.txt"
def log(m):
    with open(STATE, "a") as fh: fh.write(f"[{time.strftime('%H:%M:%S')}] {m}\n")
def run(name, args):
    t0 = time.time()
    proc = subprocess.run([PY, *args], cwd=TOOLKIT, capture_output=True, text=True, check=False)
    tail = (proc.stdout or "").strip().splitlines()[-1:] or ["(no output)"]
    log(f"{name} rc={proc.returncode} {int(time.time()-t0)}s :: {tail[0][:200]}")
    if proc.returncode != 0:
        log(f"   stderr tail: {(proc.stderr or '')[-600:]}")
    return proc.returncode
if os.fork() > 0:
    print("notebooks-r423: forked"); sys.exit(0)
os.setsid()
if os.fork() > 0: os._exit(0)
Path(STATE).write_text("")
log("START")
rc = run("reexec", ["tools/reexec_notebooks.py"])
rc |= run("strip", ["tools/strip_notebook_outputs.py"])
rc |= run("variants", ["-m", "pytest", "tests/test_notebook_variants.py", "-q", "-p", "no:cacheprovider"])
log(f"DONE rc={rc}")
os._exit(rc)

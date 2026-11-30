#!/usr/bin/env python3
"""Round 400 FINAL r-z leg (the web-parity recycle class re-ride: the
dev server restored memory-resident in the one-call window before this
leg). State: /tmp/suite400_rz_final.txt."""
import glob, os, subprocess, time
from pathlib import Path
TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = "/home/z/.venv/bin/python"
STATE = "/tmp/suite400_rz_final.txt"

def log(m):
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {m}\n")

def main():
    if os.fork() > 0:
        print("rz-final: forked")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    log("RZ-FINAL START")
    t0 = time.time()
    r_z = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[r-z]*.py")))
    rel = [p[len(str(TOOLKIT)) + 1:] for p in r_z]
    proc = subprocess.run([PY, "-m", "pytest", *rel, "-q", "-p", "no:cacheprovider"],
                          cwd=str(TOOLKIT), capture_output=True, text=True, check=False)
    tail = (proc.stdout or "").strip().splitlines()[-1:] or ["(none)"]
    log(f"RZ-FINAL rc={proc.returncode} {int(time.time()-t0)}s :: {tail[0][:200]}")
    log("DONE")
    os._exit(0)

if __name__ == "__main__":
    raise SystemExit(main())

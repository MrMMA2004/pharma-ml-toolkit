#!/usr/bin/env python3
"""R433 w-z re-verification (double-forked; the standing reaper-proof pattern)."""
import glob, os, subprocess, sys, time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/wzgate_r433_state.txt"

def log(msg):
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")

def main():
    if os.fork() > 0:
        print("wz-gate-r433: forked")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    Path(STATE).write_text("")
    files = sorted(glob.glob(str(TOOLKIT / "tests" / "test_[w-z]*.py")))
    log(f"WZ START ({len(files)} paths)")
    t0 = time.time()
    proc = subprocess.run(
        [PY, "-m", "pytest", *[p[len(str(TOOLKIT)) + 1:] for p in files],
         "-q", "-p", "no:cacheprovider", "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    tail = [l for l in (proc.stdout or "").strip().splitlines()
            if " passed" in l or " failed" in l or " error" in l]
    log(f"WZ rc={proc.returncode} {int(time.time() - t0)}s :: {(tail[-1] if tail else '(no summary)')[:300]}")
    if proc.returncode != 0:
        for f in [l for l in proc.stdout.splitlines()
                  if l.startswith("FAILED") or l.startswith("ERROR")][:10]:
            log(f"   {f[:200]}")
    log("DONE")
    os._exit(proc.returncode)

if __name__ == "__main__":
    sys.exit(main())

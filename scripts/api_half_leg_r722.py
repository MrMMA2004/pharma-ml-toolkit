#!/usr/bin/env python3
"""r722 api half-leg runner: pytest on an explicit file list, honest rc."""
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = "/home/z/.venv/bin/python"
EVID = Path("/home/z/my-project/scratch")

def run(name: str, listfile: str) -> int:
    paths = [p.strip() for p in Path(listfile).read_text().splitlines() if p.strip()]
    t0 = time.time()
    proc = subprocess.run(
        [PY, "-m", "pytest", *paths, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
        timeout=540,
    )
    out = (proc.stdout or "") + (proc.stderr or "")
    ev = EVID / f"r722_gate_{name}.txt"
    with ev.open("a") as fh:
        fh.write(out + f"\n[gate] leg={name} files={len(paths)} rc={proc.returncode} "
                     f"duration={int(time.time() - t0)}s log={ev}\n")
    tail = [l for l in out.strip().splitlines() if " passed" in l or " failed" in l]
    print(f"leg={name} rc={proc.returncode} {int(time.time()-t0)}s :: {tail[-1][:120] if tail else '(no summary)'}")
    return proc.returncode

if __name__ == "__main__":
    sys.exit(run(sys.argv[1], sys.argv[2]))

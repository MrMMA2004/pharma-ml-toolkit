#!/usr/bin/env python3
"""hk387 makeup legs — re-run specific gate legs on the repaired tree and
append to the same hk387 evidence files (the first flight stays recorded,
the makeup trailer rides below it). Usage:
  python3 scratch/scripts/hk387_makeup.py q-s w-z"""
from __future__ import annotations

import subprocess
import sys
import time

sys.path.insert(0, "/home/z/my-project/scratch")
import hk387_flight as F


def main() -> int:
    rc_all = 0
    for name in sys.argv[1:]:
        paths = F.leg_paths(name)
        t0 = time.time()
        proc = subprocess.run(
            [F.PY, "-m", "pytest", *paths, "-q", "-p", "no:cacheprovider",
             "--no-header", "-rfE"],
            cwd=F.TOOLKIT, capture_output=True, text=True, check=False,
            timeout=2700,
        )
        ev = F.SCRATCH / f"hk387_gate_{name}.txt"
        with open(ev, "a") as fh:
            fh.write((proc.stdout or "") + (proc.stderr or ""))
            fh.write(f"\n[gate] leg={name} MAKEUP files={len(paths)} "
                     f"rc={proc.returncode} "
                     f"duration={int(time.time() - t0)}s\n")
        tail = [l for l in (proc.stdout or "").strip().splitlines()
                if " passed" in l or " failed" in l]
        print(f"MAKEUP leg={name} rc={proc.returncode} "
              f"duration={int(time.time() - t0)}s :: "
              f"{tail[-1][:150] if tail else ''}")
        if proc.returncode != 0:
            rc_all = 1
    return rc_all


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""r727 — solo re-run of the suite250 chunks the shared-memory window
OOM-killed (exit=-9).  The dev server is stopped for the window; each
chunk runs FOREGROUND, one at a time, in the runner's exact envelope
(BASE + PYTHONPATH=src + DISPLAY=:99 + QT_QPA_PLATFORM=offscreen).
The gate verdict is the union of chunk 1 (passed in the daemon run) and
these solo exits."""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
sys.path.insert(0, str(TOOLKIT / "tools"))
import run_suite_chunks as R  # noqa: E402

FAILED = ["2 (m-p)", "3 (r-z + q + x + the api family)", "4a (ui bestof..docking)",
          "4b (ui export..generative)", "4c (ui chart..legend)",
          "4d (ui imagelab..responsive)", "4e (ui mlworkbench..utilities)",
          "4f (ui nine-cards)", "5 (playground Tk)", "6 (src doctests)"]


def main() -> int:
    os.chdir(TOOLKIT)
    os.environ["DISPLAY"] = ":99"
    os.environ["PYTHONPATH"] = str(TOOLKIT / "src")
    os.environ["QT_QPA_PLATFORM"] = "offscreen"

    failures = 0
    for label, patterns in R.CHUNKS:
        if not any(label.startswith(f.split(" ")[0] + " ") for f in FAILED):
            continue
        command = R.BASE + R.expand(patterns)
        done = subprocess.run(command, cwd=str(TOOLKIT), capture_output=True,
                              text=True, check=False)
        tail = "\n".join(done.stdout.strip().splitlines()[-1:])
        print(f"CHUNK {label} exit={done.returncode}: {tail[-180:]}", flush=True)
        failures += done.returncode != 0
    print(f"SOLO RERUN DONE: {failures} failing chunk(s) of "
          f"{len([c for c in R.CHUNKS if any(c[0].startswith(f.split(' ')[0] + ' ') for f in FAILED)])}",
          flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

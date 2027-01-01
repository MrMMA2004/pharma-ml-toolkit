#!/usr/bin/env python3
"""R476 w-z makeup leg FROM THE ESCAPE HOME (the r474 rerun pattern:
the repo-root node_modules reap superseded -- the mirror carries the
gate).  The seven w-z test files, cwd = the mirror toolkit so the bun
probes resolve REPO_ROOT into ~/.fe-r466 (node_modules present).
State /tmp/wz_r476_state.txt with DONE, evidence
scratch/logs/p27_r476_gate_w-z_rerun.txt."""
from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

ESC_TOOLKIT = Path("/home/z/.fe-r466/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
STATE = "/tmp/wz_r476_state.txt"
EVID = Path("/home/z/my-project/scratch/logs/p27_r476_gate_w-z_rerun.txt")

PATHS = [
    "tests/test_web_parity.py",
    "tests/test_windows_pipeline.py",
    "tests/test_workflow_contract_r442.py",
    "tests/test_workflow_engine.py",
    "tests/test_workflow_pipelines.py",
    "tests/test_workspace_gaps.py",
    "tests/test_xai_registry.py",
]


def main() -> int:
    if os.fork() > 0:
        print("wz-r476: forked (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    t0 = time.time()
    Path(STATE).write_text(f"[{time.strftime('%H:%M:%S')}] w-z rerun START (escape-home cwd)\n")
    proc = subprocess.run(
        [PY, "-m", "pytest", *PATHS, "-q", "-p", "no:cacheprovider",
         "--no-header", "-rfE"],
        cwd=ESC_TOOLKIT, capture_output=True, text=True, check=False,
    )
    EVID.write_text((proc.stdout or "") + (proc.stderr or ""))
    with open(EVID, "a") as fh:
        fh.write(f"\n[gate] leg=w-z_rerun files={len(PATHS)} rc={proc.returncode} "
                 f"duration={int(time.time() - t0)}s (escape-home cwd -- the root "
                 "node_modules reap superseded, the r473 class)\n")
    with open(STATE, "a") as fh:
        fh.write(f"[{time.strftime('%H:%M:%S')}] w-z rerun rc={proc.returncode} "
                 f"{int(time.time() - t0)}s\nDONE\n")
    os._exit(proc.returncode)


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""hk387 housekeeping flight runner (the double-fork detach per the
dev_daemon lesson — the sandbox reaps per-call subtrees at every tool
boundary, so the long vitest/gate flights must reparent to PID 1).

Usage:
  python3 scratch/scripts/hk387_flight.py measure   # vitest battery + registry verify
  python3 scratch/scripts/hk387_flight.py gate      # the ten-chunk gate, sequential legs

Evidence: scratch/logs/hk387_vitest.txt + scratch/hk387_gate_<leg>.txt with
[flight]/[gate] trailer lines; the stage log scratch/hk387_<stage>.log
carries one line per finished step (the polling surface)."""
from __future__ import annotations

import os
import string
import subprocess
import sys
import time
from pathlib import Path

REPO = Path("/home/z/my-project")
TOOLKIT = REPO / "pharma-ml-toolkit"
SCRATCH = REPO / "scratch"
PY = "/home/z/.venv/bin/python"
LEGS = ["a-c", "d-e", "f-g", "h-l", "m-o", "p", "q-s", "t-v", "w-z", "api"]
# the evidence-name prefix (arg 2, default the r592 housekeeping class)
PREFIX = sys.argv[2] if len(sys.argv) > 2 else "hk387"


def letter_leg(lo: str, hi: str) -> list[str]:
    letters = set(string.ascii_lowercase[
        string.ascii_lowercase.index(lo):string.ascii_lowercase.index(hi) + 1])
    out = []
    for p in sorted((TOOLKIT / "tests").glob("test_*.py")):
        stem = p.stem[len("test_"):]
        if stem and stem[0] in letters:
            out.append(p.relative_to(TOOLKIT).as_posix())
    return out


def leg_paths(name: str) -> list[str]:
    if name == "api":
        return ["tests/api"]
    if "-" in name:
        lo, hi = name.split("-")
        return letter_leg(lo, hi)
    return letter_leg(name, name)


def trailer(ev: Path, tag: str, **kw) -> None:
    fields = " ".join(f"{k}={v}" for k, v in kw.items())
    with open(ev, "a") as fh:
        fh.write(f"\n[{tag}] {fields}\n")


def run_measure() -> int:
    rc_all = 0
    # 1. the full vitest battery (the CI-parameter invocation)
    t0 = time.time()
    proc = subprocess.run(
        ["bash", "-c",
         "./node_modules/.bin/vitest run --maxWorkers=6 2>&1"],
        cwd=REPO / "pharma-ml-toolkit" / "frontend",
        capture_output=True, text=True, check=False, timeout=2700,
    )
    ev = SCRATCH / "hk387_vitest.txt"
    ev.write_text((proc.stdout or "") + (proc.stderr or ""))
    trailer(ev, "flight", step="vitest", rc=proc.returncode,
            duration=f"{int(time.time() - t0)}s")
    summary = [l for l in (proc.stdout or "").splitlines()
               if "Test Files" in l or "Tests " in l]
    print(f"vitest rc={proc.returncode} "
          f"duration={int(time.time() - t0)}s :: "
          f"{' | '.join(s.strip() for s in summary[-2:])}")
    if proc.returncode != 0:
        rc_all = 1
    # 2. the model-registry import verify (the two stats pins)
    t0 = time.time()
    reg = subprocess.run(
        [PY, "-c",
         ("import sys; sys.path.insert(0, '.'); "
          "from pharmaml.ml.models import MODEL_REGISTRY; "
          "print('registry_size', len(MODEL_REGISTRY))")],
        cwd=TOOLKIT, capture_output=True, text=True, check=False,
    )
    print(f"registry rc={reg.returncode} "
          f"duration={int(time.time() - t0)}s :: "
          f"{(reg.stdout or reg.stderr).strip()[-120:]}")
    if reg.returncode != 0:
        rc_all = 1
    return rc_all


def run_gate() -> int:
    rc_all = 0
    for name in LEGS:
        paths = leg_paths(name)
        if not paths:
            print(f"leg={name} ZERO-FILES")
            rc_all = 1
            continue
        t0 = time.time()
        proc = subprocess.run(
            [PY, "-m", "pytest", *paths, "-q", "-p", "no:cacheprovider",
             "--no-header", "-rfE"],
            cwd=TOOLKIT, capture_output=True, text=True, check=False,
            timeout=2700,
        )
        ev = SCRATCH / f"{PREFIX}_gate_{name}.txt"
        ev.write_text((proc.stdout or "") + (proc.stderr or ""))
        trailer(ev, "gate", leg=name, files=len(paths), rc=proc.returncode,
                duration=f"{int(time.time() - t0)}s", log=str(ev))
        tail = [l for l in (proc.stdout or "").strip().splitlines()
                if " passed" in l or " failed" in l or " error" in l]
        print(f"leg={name} files={len(paths)} rc={proc.returncode} "
              f"duration={int(time.time() - t0)}s")
        if tail:
            print("  " + tail[-1][:180])
        if proc.returncode != 0:
            rc_all = 1
    print(f"[gate] ALL-LEGS rc={rc_all}")
    return rc_all


def detach(stage: str) -> int:
    if os.fork() > 0:
        print(f"flight: {stage} detached (grandchild reparents to PID 1)")
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    # the daemon-style log handle is intentionally long-lived (dup2 target)
    log = open(SCRATCH / f"hk387_{stage}.log", "a", buffering=1)  # noqa: SIM115
    os.dup2(log.fileno(), 1)
    os.dup2(log.fileno(), 2)
    try:
        if stage == "measure":
            rc = run_measure()
        elif stage == "gate":
            rc = run_gate()
        else:
            rc = 2
    except Exception as exc:  # noqa: BLE001
        print(f"[flight] stage={stage} CRASHED {exc}")
        rc = 3
    print(f"[flight] stage={stage} rc={rc} done={time.strftime('%H:%M:%S')}")
    os._exit(0 if rc == 0 else 1)


if __name__ == "__main__":
    stage = sys.argv[1] if len(sys.argv) > 1 else "measure"
    sys.exit(detach(stage))

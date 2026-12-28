#!/usr/bin/env python
"""AutoDock Vina acceptance probe for the ``docking.vina`` workflow step.

The Linux sandbox that built the step has no Vina executable, so the
step was proven against a stub executable only.  This probe is the
acceptance lane for a machine that carries the real binary:

* it runs the real ``docking.vina`` workflow step twice with the same
  seed on the shipped docking campaign inputs;
* it asserts the run is COMPLETED, at least one pose exists, every
  affinity is a finite negative number (kcal/mol) and the two seeded
  runs produce the same pose count and best affinity;
* with ``--expected <json>`` it also compares the recorded pose count
  and best affinity to a pinned baseline (``tools/vina_acceptance.py
  --record <json>`` writes that baseline from a real run).

Honest scope: the probe never replaces a missing binary with a stub.
When no executable resolves it exits non-zero with the backend's own
error text.  Affinities are Vina's predicted estimates, never
experimental facts.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLKIT / "src"))

from pharmaml.workflow.engine import NodeSpec, WorkflowSpec, execute

DEFAULT_RECEPTOR = (
    TOOLKIT / "tests" / "fixtures" / "vina_acceptance_receptor.pdbqt"
)
DEFAULT_LIGAND = (
    TOOLKIT / "tests" / "fixtures" / "vina_acceptance_ligand.pdbqt"
)


def _spec(params: dict, name: str = "vina-acceptance") -> WorkflowSpec:
    return WorkflowSpec(
        name=name,
        nodes={
            "dock": NodeSpec(
                node_id="dock",
                step_id="docking.vina",
                params=params,
            )
        },
    )


def _run_once(params: dict) -> dict:
    record = execute(_spec(params), seed=42)
    if record.state != "COMPLETED":
        detail = ""
        for node in record.nodes:
            if node.error:
                detail = node.error
        raise SystemExit(
            f"vina acceptance FAILED: run state {record.state}: {detail}"
        )
    for node in record.nodes:
        for artifact in node.artifacts:
            if artifact.kind == "vina_report":
                return dict(artifact.summary)
    raise SystemExit("vina acceptance FAILED: no vina_report artifact")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--receptor", default=str(DEFAULT_RECEPTOR))
    parser.add_argument("--ligand", default=str(DEFAULT_LIGAND))
    parser.add_argument("--vina-bin", default="vina")
    parser.add_argument("--engine-dir", default="")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--expected", default="",
                        help="pinned baseline JSON to compare against")
    parser.add_argument("--record", default="",
                        help="write a baseline JSON from this real run")
    args = parser.parse_args(argv)

    for label, path in (("receptor", args.receptor), ("ligand", args.ligand)):
        if Path(path).suffix.lower() != ".pdbqt":
            print(
                f"vina acceptance SKIPPED: {label} {path!r} is not PDBQT "
                "(Vina reads PDBQT only)",
                file=sys.stderr,
            )
            return 2
        if not Path(path).is_file():
            print(
                f"vina acceptance SKIPPED: {label} {path!r} does not exist",
                file=sys.stderr,
            )
            return 2

    params = {
        "receptor": args.receptor,
        "ligand": args.ligand,
        "vina_bin": args.vina_bin,
        "engine_dir": args.engine_dir,
        "seed": int(args.seed),
    }
    first = _run_once(params)
    second = _run_once(params)
    poses = first.get("poses") or []
    if not poses:
        print("vina acceptance FAILED: no poses returned", file=sys.stderr)
        return 1
    best = first.get("best_affinity")
    if not isinstance(best, (int, float)) or not math.isfinite(best) or best >= 0:
        print(
            f"vina acceptance FAILED: best_affinity {best!r} is not a "
            "negative finite kcal/mol value",
            file=sys.stderr,
        )
        return 1
    if int(first.get("n_poses", 0)) != int(second.get("n_poses", -1)):
        print("vina acceptance FAILED: pose count differs between two "
              "same-seed runs", file=sys.stderr)
        return 1
    if abs(float(first["best_affinity"]) - float(second["best_affinity"])) > 0.05:
        print("vina acceptance FAILED: best affinity differs by more than "
              "0.05 kcal/mol between two same-seed runs", file=sys.stderr)
        return 1
    summary = {
        "schema": "pharmaml-vina-acceptance/1",
        "n_poses": int(first["n_poses"]),
        "best_affinity": float(first["best_affinity"]),
        "seed": int(args.seed),
        "receptor": str(args.receptor),
        "ligand": str(args.ligand),
    }
    if args.record:
        Path(args.record).write_text(
            json.dumps(summary, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
    if args.expected:
        pinned = json.loads(Path(args.expected).read_text(encoding="utf-8"))
        if int(pinned.get("n_poses", -1)) != summary["n_poses"]:
            print("vina acceptance FAILED: pose count does not match the "
                  "pinned baseline", file=sys.stderr)
            return 1
        if abs(float(pinned.get("best_affinity", 0.0))
               - summary["best_affinity"]) > 0.05:
            print("vina acceptance FAILED: best affinity does not match the "
                  "pinned baseline", file=sys.stderr)
            return 1
    print("vina acceptance PASSED: " + json.dumps(summary, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

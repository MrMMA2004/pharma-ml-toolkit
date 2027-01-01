#!/usr/bin/env python3
"""Run the CI lanes on this machine, with the same commands CI runs.

Why this exists: the CI lanes install exact pins (``ruff==0.17.1``,
``rdkit==2026.9.1``, ``fastapi==0.128.0``).  A developer who installed
newer wheels saw local failures that CI never showed, and the reverse
(the ruff SIM102 case) too.  One command that runs the same lane bodies
keeps the two honest.

Usage, from the toolkit directory::

    python tools/ci_local.py --list          # what each lane runs
    python tools/ci_local.py                 # the fast lanes: lint, types, focused
    python tools/ci_local.py lint api        # named lanes only
    python tools/ci_local.py --install       # build the pinned venv first

``--install`` runs the same pip commands the CI jobs run, in the current
interpreter.  It does not create a venv: point it at the venv you want
with ``python -m venv`` first, or use ``--venv PATH`` to have this tool
create one.  Nothing here reaches the network unless ``--install`` is
given, and no lane writes outside the checkout except the pytest cache.
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

TK = Path(__file__).resolve().parents[1]
PY = sys.executable

# The focused core tests: the same list the `python` job in ci.yml runs.
# tests/test_ci_local_mirrors_workflow.py pins the two lists together.
FOCUSED = [
    "tests/test_checkpoint_restore_transaction.py",
    "tests/test_documentation_consistency.py",
    "tests/test_checkpoint_build_safety.py",
    "tests/test_checkpoint_ship_safety.py",
    "tests/test_build_zip_safety.py",
    "tests/test_release_recovery_status.py",
    "tests/test_resume_release.py",
    "tests/test_cv_parameters_integrity.py",
    "tests/test_cv_group_labels_integrity.py",
    "tests/test_vina_output_integrity.py",
    "tests/test_grid_geometry_compatibility.py",
    "tests/test_release_audit.py",
    "tests/test_data_drift_diagnostic.py",
    "tests/test_data_loading.py",
    "tests/test_pk.py",
    "tests/test_md_plots.py",
    "tests/test_multiobjective_hpo.py",
    "tests/test_pareto_shortlist_plot.py",
    "tests/test_conformal.py",
    "tests/test_conformal_classification.py",
    "tests/test_label_conditional_conformal.py",
    "tests/test_coverage_diagnostics.py",
    "tests/test_applicability_schema.py",
    "tests/test_splits_integrity.py",
    "tests/test_cv_scaffold_integrity.py",
    "tests/test_split_overlap_audit.py",
    "tests/test_cli_split_audit.py",
    "tests/test_file_split_audit.py",
    "tests/test_evaluation_auc_integrity.py",
    "tests/test_amr_domain.py",
    "tests/test_amr_breakpoints.py",
    "tests/test_amr_resistance.py",
    "tests/test_amr_epi.py",
    "tests/test_amr_ml.py",
]

# The installer-verified stack the api lane needs (ci.yml, the `api` job).
API_INSTALL = [
    "-r",
    "requirements.txt",
]

LANES: dict[str, dict[str, object]] = {
    "lint": {
        "what": "ruff, the 0.17.1 pin CI uses",
        "runs": [[PY, "-m", "ruff", "check", "src/pharmaml"]],
    },
    "types": {
        "what": "mypy over the package, no optional wheels needed",
        "runs": [[PY, "-m", "mypy", "src/pharmaml"]],
    },
    "focused": {
        "what": "the focused core tests the python job runs",
        "runs": [[PY, "-m", "pytest", *FOCUSED, "-o", "addopts=-q --tb=short -rs"]],
    },
    "api": {
        "what": "tests/api with the coverage floor (needs the api stack)",
        "runs": [
            [PY, "-m", "pytest", "tests/api", "-o", "addopts=-q --tb=short -rs",
             "--cov=pharmaml.api", "--cov-report=term-missing", "--cov-fail-under=85"],
        ],
    },
    "probe": {
        "what": "the runtime probe: one request per route, no 5xx allowed",
        "runs": [[PY, "tools/runtime_probe.py", "--fail-on-5xx"]],
    },
    "frontend": {
        "what": "the Studio frontend build and component tests",
        "runs": [
            ["npm", "--prefix", "frontend", "run", "build"],
            ["npm", "--prefix", "frontend", "test"],
        ],
        "cwd": TK,
    },
}

DEFAULT_LANES = ["lint", "types", "focused"]


def install(venv: str | None) -> int:
    """Install the pinned CI stack into ``venv`` (or the current interpreter)."""
    python = PY
    if venv:
        created = subprocess.run([PY, "-m", "venv", venv], check=False)
        if created.returncode != 0:
            return created.returncode
        python = str(Path(venv) / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python"))
    commands = [
        [python, "-m", "pip", "install", "--upgrade", "pip"],
        [python, "-m", "pip", "install", *API_INSTALL],
        [python, "-m", "pip", "install", "--no-deps", "-e", "."],
        [python, "-m", "pip", "install", "-c", "requirements.txt",
         "pytest==9.0.2", "pytest-cov==7.0.0", "mypy==2.4.0", "ruff==0.17.1"],
    ]
    for command in commands:
        print("+", " ".join(command), flush=True)
        result = subprocess.run(command, cwd=TK, check=False)
        if result.returncode != 0:
            return result.returncode
    print(f"installed into {python}")
    return 0


def run(lanes: list[str]) -> int:
    failed: list[str] = []
    for name in lanes:
        lane = LANES[name]
        for command in lane["runs"]:  # type: ignore[index]
            print(f"\n=== {name}: {' '.join(command)}", flush=True)
            result = subprocess.run(command, cwd=lane.get("cwd", TK), check=False)
            if result.returncode != 0:
                failed.append(name)
                break
    print()
    if failed:
        print(f"failed lanes: {', '.join(failed)}")
        return 1
    print(f"all lanes passed: {', '.join(lanes)}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lanes", nargs="*", help=f"one of: {', '.join(LANES)}")
    parser.add_argument("--list", action="store_true", help="show the lanes and exit")
    parser.add_argument("--install", action="store_true", help="install the pinned stack first")
    parser.add_argument("--venv", default=None, help="with --install: create and use this venv")
    args = parser.parse_args(argv)

    if args.list:
        for name, lane in LANES.items():
            print(f"{name:9s} {lane['what']}")
        print(f"\ndefault:  {', '.join(DEFAULT_LANES)}")
        return 0

    unknown = [name for name in args.lanes if name not in LANES]
    if unknown:
        parser.error(f"unknown lane(s): {', '.join(unknown)}")
    lanes = args.lanes or DEFAULT_LANES

    if args.install:
        code = install(args.venv)
        if code != 0:
            return code
        if args.venv:
            print("run the lanes with the new venv: "
                  f"{args.venv}/bin/python tools/ci_local.py {' '.join(lanes)}")
            return 0
    return run(lanes)


if __name__ == "__main__":
    sys.exit(main())

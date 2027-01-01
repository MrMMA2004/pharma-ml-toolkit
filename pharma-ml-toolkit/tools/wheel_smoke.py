"""Smoke-test the built wheel in a clean virtual environment.

Builds the sdist/wheel from the current checkout, creates a fresh
virtual environment, installs the wheel, and imports the package.  The
test answers one question: does a clean `pip install pharmaml` produce a
working package, or did a packaging regression slip past the source tree
tests?

Usage::

    python tools/wheel_smoke.py [--python /path/to/python]

Exit status is 0 on success and non-zero on any failure.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import tempfile
from pathlib import Path


def _run(cmd: list[str], cwd: Path | None = None) -> None:
    print("+ " + " ".join(cmd), flush=True)
    subprocess.run(cmd, cwd=cwd, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--python", default=sys.executable, help="Python to use")
    args = parser.parse_args()
    python = args.python

    repo = Path(__file__).resolve().parents[1]
    with tempfile.TemporaryDirectory() as tmp:
        tmpdir = Path(tmp)
        dist = tmpdir / "dist"
        dist.mkdir()
        venv = tmpdir / "venv"

        # Build the wheel from a clean source tree.
        _run([python, "-m", "pip", "install", "--quiet", "build"], cwd=repo)
        _run([python, "-m", "build", "--outdir", str(dist)], cwd=repo)

        wheels = sorted(dist.glob("*.whl"))
        if not wheels:
            print("no wheel was produced", file=sys.stderr)
            return 1

        # Fresh environment: no source tree on sys.path.
        _run([python, "-m", "venv", str(venv)])
        venv_python = venv / ("Scripts" if os.name == "nt" else "bin") / "python"
        _run([str(venv_python), "-m", "pip", "install", "--quiet", str(wheels[-1])])

        # Import must work without the checkout on sys.path.
        _run([str(venv_python), "-c", "import pharmaml; print('pharmaml', pharmaml.__version__ if hasattr(pharmaml, '__version__') else 'ok')"])

    print("wheel smoke: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

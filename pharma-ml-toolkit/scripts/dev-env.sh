#!/usr/bin/env bash
# Build a test environment for this repository from the pins.
#
# Two rounds lost time to missing packages (fastapi, httpx, rdkit), so
# this script makes the environment one command:
#
#   bash scripts/dev-env.sh            # into ./.venv
#   PYTHON=/usr/bin/python3.12 bash scripts/dev-env.sh
#
# It installs the package with the chemistry and docking extras, so the
# ligand and receptor lanes run for real instead of being skipped.
set -euo pipefail

cd "$(dirname "$0")/.."

PYTHON="${PYTHON:-python3}"
VENV="${VENV:-.venv}"

if [ ! -x "$VENV/bin/python" ]; then
    "$PYTHON" -m venv "$VENV"
fi

"$VENV/bin/python" -m pip install --quiet --upgrade pip
"$VENV/bin/python" -m pip install --quiet -e ".[chem,docking]" pytest httpx

"$VENV/bin/python" -c "import rdkit; print('rdkit', rdkit.__version__)"
echo "ready: $VENV/bin/python -m pytest tests -q"

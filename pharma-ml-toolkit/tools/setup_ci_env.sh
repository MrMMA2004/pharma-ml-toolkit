#!/usr/bin/env bash
# Build a local copy of the CI `api` job environment.
#
# The `api` job installs a wider stack than `requirements.txt` alone, so a
# difference between a machine and CI stays invisible until a run goes red
# (a newer fastapi alone changes the OpenAPI schema).  This script mirrors
# the job's install steps.  Use it before you trust a local result:
#
#     bash tools/setup_ci_env.sh            # -> /tmp/pharmaml-ci-env
#     bash tools/setup_ci_env.sh .venv      # -> ./.venv
#
# Then run the same commands the job runs:
#
#     PYTHONPATH=src /tmp/pharmaml-ci-env/bin/python -m pytest tests/api \
#         -o addopts="-q --tb=short" --cov=pharmaml.api --cov-fail-under=85
#
# The versions are the ones in .github/workflows/ci.yml.  Change them here
# only when that file changes.
set -euo pipefail

VENV="${1:-/tmp/pharmaml-ci-env}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$HERE"

if [ ! -x "$VENV/bin/python" ]; then
  python3 -m venv "$VENV"
fi
PY="$VENV/bin/python"

"$PY" -m pip install --upgrade pip
"$PY" -m pip install -r requirements.txt
"$PY" -m pip install -c requirements.txt -e ".[api]" \
  pytest==9.0.2 pytest-cov==7.0.0 psutil==7.2.2 httpx==0.28.1 \
  fastapi==0.128.0 uvicorn==0.44.0 python-multipart==0.0.24 \
  websockets==16.0

"$PY" -m pip install -c requirements.txt \
  rdkit==2026.9.1 mordred==1.2.0 meeko==0.8.0 gemmi==0.7.5 \
  selfies==2.1.1 MDAnalysis==2.11.0 \
  matplotlib==3.10.9 seaborn==0.13.2 fpdf2==2.8.5 \
  python-docx==1.2.0 Pillow==11.3.0
# shap's metadata asks for numpy>=2; the pinned release keeps numpy 1.26.
"$PY" -m pip install -c requirements.txt shap==0.49.1

"$PY" -m pip install -c requirements.txt filelock sympy networkx jinja2 fsspec
"$PY" -m pip install -c requirements.txt --no-deps \
  --index-url https://download.pytorch.org/whl/cpu torch==2.14.1

"$PY" -c "import fastapi, httpx, psutil, rdkit, torch; print('ready:', fastapi.__version__, torch.__version__)"
echo "environment ready at $VENV"

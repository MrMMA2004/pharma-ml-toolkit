#!/usr/bin/env bash
# scratch/venv_repair_host.sh — the HOST-venv variant (r754).
#
# The r754 finding: the toolkit .venv inside /home/z/my-project is reaped
# by the platform's project-sync/janitor class (the /tmp/my-project
# hardlink-farm mirror, the 1-3min cadence the r751 worklog recorded) —
# the freshly built in-project venv vanished within ~5 minutes. The
# r751 gate already ran on the HOST venv (~/.venv, outside the project
# dir — the reaper never touches it). This variant installs the same
# requirements.txt pins there.
#
# Usage: bash scratch/venv_repair_host.sh FOREGROUND
set -uo pipefail
ROOT=/home/z/my-project
TK=$ROOT/pharma-ml-toolkit
HOSTV=/home/z/.venv
PIP="$HOSTV/bin/pip -q"
CORE="$TK/requirements.txt"

echo "[venv-host-repair] python: $("$HOSTV/bin/python" --version 2>&1)"
"$HOSTV/bin/pip" install -q -U pip setuptools wheel

echo "[venv-host-repair] 1/6 core pins"
$PIP install -r "$CORE" || exit 1

echo "[venv-host-repair] 2/6 chem/docking/boosting/selfies"
$PIP install -c "$CORE" rdkit==2026.9.3 mordred==1.2.0 \
  meeko==0.9.0 gemmi==0.7.5 \
  xgboost==2.1.4 lightgbm==4.7.0 catboost==1.2.10 \
  selfies==2.1.1 || exit 1

echo "[venv-host-repair] 2b/6 shap (--no-deps; numpy>=2 metadata class)"
$PIP install --no-deps shap==0.54.1 || exit 1
$PIP install -c "$CORE" slicer numba==0.61.0 llvmlite || exit 1

echo "[venv-host-repair] 3/6 MD rides (the r751 import-chain set)"
$PIP install -c "$CORE" MDAnalysis==2.11.0 gridData mda_xdrlib \
  mmtf-python biopython || exit 1

echo "[venv-host-repair] 4/6 api + reports + QA extras"
$PIP install -c "$CORE" fastapi==0.168.3 uvicorn==0.58.0 \
  python-multipart==0.0.37 websockets==16.1.1 httpx==0.28.1 \
  matplotlib==3.10.9 seaborn==0.13.2 fpdf2==2.8.5 python-docx==1.2.0 \
  Pillow==11.3.0 uharfbuzz==0.57.0 \
  pytest==9.0.2 pytest-cov==7.0.0 mypy==2.4.0 ruff==0.17.1 \
  psutil==7.2.2 hypothesis==6.170.40 || exit 1

echo "[venv-host-repair] 5/6 torch 2.14.1 CPU (single chain)"
$PIP install -c "$CORE" torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu || exit 1

echo "[venv-host-repair] 6/6 editable toolkit install"
$PIP install -e "$TK" --no-deps --no-build-isolation || exit 1

echo "[venv-host-repair] import probes"
"$HOSTV/bin/python" - <<'PYEOF' || exit 1
import importlib
for mod in ("numpy", "pandas", "sklearn", "scipy", "rdkit", "mordred",
            "MDAnalysis", "gridData", "torch", "fastapi", "matplotlib",
            "shap", "selfies", "xgboost", "lightgbm", "catboost",
            "fpdf", "docx", "PIL"):
    m = importlib.import_module(mod)
    print(f"  {mod}: {getattr(m, '__version__', 'ok')}")
import pharmaml
print("  pharmaml: importable")
PYEOF

"$HOSTV/bin/pip" cache purge >/dev/null 2>&1 || true
echo "VENV-HOST-REPAIR-DONE"

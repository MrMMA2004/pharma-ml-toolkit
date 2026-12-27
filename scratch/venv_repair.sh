#!/usr/bin/env bash
# scratch/venv_repair.sh — the canonical venv rebuild, codified (r754).
#
# The class: the sandbox recycle wipes pharma-ml-toolkit/.venv wholesale;
# the r748/r751 windows rebuilt it inline and the script itself was a
# recycle casualty (never committed). This file makes the rebuild one
# command and rides in git so future firings always have it.
#
# Protocol (the r748/r751 documented drill, the r766/r768 home):
#   1. the canonical venv at ~/.venv (the current gate-runner convention:
#      scratch/chunk_gate_r76*.py's PY = ~/.venv/bin/python) — the
#      platform base stack already stands there; the toolkit stack is
#      ADDED on top, NEVER rm -rf'd (that home also carries the
#      platform's own packages; a fresh venv is created only when the
#      home is absent)
#   2. the core pins  (requirements.txt, the active block)
#   3. the feature extras as commented pins (chem/docking/boosting/
#      explain/selfies/api/reports/QA) — installed WITH the core as
#      constraints (-c requirements.txt) so ranges cannot drift
#   4. the MD rides: MDAnalysis 2.11.0 + gridData + mda_xdrlib +
#      mmtf-python + biopython (the r751 import-chain discovery)
#   5. torch 2.14.1 from the CPU index — the survived PolarFS wheel
#      at /tmp/my-project/wheels/ preferred when present (the r766
#      precedent: the 196 MB wheel never touches the rootfs)
#   6. the editable toolkit install (--no-deps --no-build-isolation)
#   7. import probes (rdkit/torch/MDAnalysis/gridData/fastapi/pharmaml)
#   8. VENV-REPAIR-DONE
#
# r768 additions to the codified text: PIP_CACHE_DIR + TMPDIR parked on
# PolarFS (/tmp/my-project) so neither the http cache nor the unpack
# temp ever burns rootfs, and the pip steps stay foreground (the
# background-process death class never strikes pip when it runs
# foreground — stage the steps across tool windows if the wall bites).
#
# Usage: bash scratch/venv_repair.sh FOREGROUND   (FOREGROUND = run pip
#        in the calling shell, the background-process death class never
#        strikes git/pip when they run foreground)
set -uo pipefail
ROOT=/home/z/my-project
TK=$ROOT/pharma-ml-toolkit
VENV=/home/z/.venv
PIP="$VENV/bin/pip -q"
CORE="$TK/requirements.txt"

export PIP_CACHE_DIR=/tmp/my-project/pip-http-cache
export TMPDIR=/tmp/my-project/piptmp

echo "[venv-repair] python: $(python3 --version 2>&1)"
if [ ! -x "$VENV/bin/pip" ]; then
  python3 -m venv "$VENV" || { echo '[venv-repair] venv create FAILED'; exit 1; }
fi
"$VENV/bin/pip" install -q -U pip setuptools wheel

echo "[venv-repair] 1/6 core pins"
$PIP install -r "$CORE" || exit 1

echo "[venv-repair] 2/6 chem/docking/boosting/selfies"
$PIP install -c "$CORE" rdkit==2026.9.3 mordred==1.2.0 \
  meeko==0.9.0 gemmi==0.7.5 \
  xgboost==2.1.4 lightgbm==4.7.0 catboost==1.2.10 \
  selfies==2.1.1 || exit 1

echo "[venv-repair] 2b/6 shap (the numpy>=2 metadata conflict class —"
echo "  its runtime deps ride the core; --no-deps keeps numpy 1.26.4)"
$PIP install --no-deps shap==0.54.1 || exit 1
$PIP install -c "$CORE" slicer numba==0.61.0 llvmlite || exit 1  # shap runtime deps the core lacks

echo "[venv-repair] 3/6 MD rides (the r751 import-chain set)"
$PIP install -c "$CORE" MDAnalysis==2.11.0 gridData mda_xdrlib \
  mmtf-python biopython || exit 1

echo "[venv-repair] 4/6 api + reports + QA extras"
$PIP install -c "$CORE" fastapi==0.168.3 uvicorn==0.58.0 \
  python-multipart==0.0.37 websockets==16.1.1 httpx==0.28.1 \
  matplotlib==3.10.9 seaborn==0.13.2 fpdf2==2.8.5 python-docx==1.2.0 \
  Pillow==11.3.0 uharfbuzz==0.57.0 \
  pytest==9.0.2 pytest-cov==7.0.0 mypy==2.4.0 ruff==0.17.1 \
  psutil==7.2.2 hypothesis==6.170.40 || exit 1

# r762: the notebook + legacy-GUI + freeze-smoke lanes the r754 recipe
# missed on the rebuilt venv (nbformat/nbclient/ipykernel for the
# notebook freshness lane; PySide6 + pyqtgraph + qdarkstyle + qt-material
# for the legacy census and the freeze-smoke qt_offscreen flow;
# PyInstaller for the freeze-equivalent spec guards)
echo "[venv-repair] 4b/6 notebook + legacy-GUI + freeze lanes"
$PIP install -c "$CORE" nbformat nbclient ipykernel \
  PySide6 pyqtgraph qdarkstyle qt-material pyinstaller || exit 1

echo "[venv-repair] 5/6 torch 2.14.1 CPU (the survived PolarFS wheel
  preferred, the r766 precedent)"
TORCH_WHEEL=$(ls /tmp/my-project/wheels/torch-2.14.1+cpu-cp312-*.whl 2>/dev/null | head -1)
if [ -n "$TORCH_WHEEL" ]; then
  $PIP install -c "$CORE" "$TORCH_WHEEL" || exit 1
else
  $PIP install -c "$CORE" torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu || exit 1
fi

echo "[venv-repair] 6/6 editable toolkit install"
$PIP install -e "$TK" --no-deps --no-build-isolation || exit 1

echo "[venv-repair] import probes"
"$VENV/bin/python" - <<'PYEOF' || exit 1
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

echo "VENV-REPAIR-DONE"

#!/usr/bin/env bash
# Targeted payload repair: force-reinstall torch (broken .so payload) + shiboken6 (missing), then re-verify.
set -x
P=/home/z/.venv/bin/pip

# 1. torch: the metadata wheel survived but the payload is broken — force a clean reinstall
$P uninstall -y torch 2>&1 | tail -1
$P install --no-deps torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu 2>&1 | tail -2

# 2. shiboken6: missing entirely (PySide6 meta wheel present but its runtime dep gone)
$P install --no-deps shiboken6==6.8.3 2>&1 | tail -1
# ensure the Essentials payload (r712 lesson)
if [ ! -f /home/z/.venv/lib/python3.12/site-packages/PySide6/Qt/lib/libQt6Widgets.so.6 ]; then
  echo "[payload-repair] Qt payload MISSING — restoring PySide6_Essentials==6.8.3"
  $P install --no-deps PySide6_Essentials==6.8.3 2>&1 | tail -1
fi
cp /home/z/my-project/pharma-ml-toolkit/legacy/ui/native/libEGL.so.1 \
   /home/z/.venv/lib/python3.12/site-packages/PySide6/Qt/lib/libEGL.so.1

# 3. re-verify the full import surface
/home/z/.venv/bin/python -c "import numpy, rdkit, selfies, shap, meeko, gemmi, matplotlib, torch, mordred, xgboost, lightgbm, catboost, seaborn, fpdf, docx, openpyxl, pandas, pharmaml, fastapi, uvicorn, pydantic; print('VENV-REPAIR-DONE numpy', numpy.__version__, 'torch', torch.__version__, 'matplotlib', matplotlib.__version__, 'openpyxl', openpyxl.__version__, 'pharmaml', pharmaml.__version__, 'fastapi', fastapi.__version__, 'uvicorn', uvicorn.__version__)"

# 4. re-verify the Studio GUI stack offscreen
cd /home/z/my-project/pharma-ml-toolkit && /home/z/.venv/bin/python -c "
import sys; sys.path.insert(0, '.'); sys.path.insert(0, 'legacy')
from ui.headless import ensure_headless
ensure_headless()
from PySide6.QtWidgets import QApplication
import pyqtgraph, qt_material, qdarkstyle
app = QApplication([])
print('STUDIO-REPAIR-DONE PySide6 OK pyqtgraph', pyqtgraph.__version__)"

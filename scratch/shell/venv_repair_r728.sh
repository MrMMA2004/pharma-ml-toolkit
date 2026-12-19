#!/usr/bin/env bash
# r728 targeted venv completion: the interrupted full repair left known gaps.
# Idempotent; foreground-only (background pip dies in this sandbox).
set -x
P=/home/z/.venv/bin/pip
printf 'numpy==1.26.4\n' > /tmp/constraint.txt

# A. torch CPU (the heavy wheel)
$P install torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu 2>&1 | tail -1

# B. the FastAPI service stack (installer-set pins)
$P install fastapi==0.168.1 uvicorn==0.57.0 python-multipart==0.0.34 pydantic==2.12.5 httpx==0.28.1 -c /tmp/constraint.txt 2>&1 | tail -1

# C. freeze stack
$P install pyinstaller==6.22.3 2>&1 | tail -1

# D. the Studio GUI stack completion (shiboken6 + payload + extras)
$P install shiboken6==6.8.3 -c /tmp/constraint.txt 2>&1 | tail -1
if [ ! -f /home/z/.venv/lib/python3.12/site-packages/PySide6/Qt/lib/libQt6Widgets.so.6 ]; then
  echo "[r728] Qt payload MISSING — restoring PySide6_Essentials==6.8.3"
  $P install --no-deps PySide6_Essentials==6.8.3 2>&1 | tail -1
fi
$P install pyqtgraph==0.13.7 pytest-qt==4.5.0 qt-material==2.17 qdarkstyle==3.2.3 -c /tmp/constraint.txt 2>&1 | tail -1

# E. the EGL stub copy (payload restore may have wiped it)
cp /home/z/my-project/pharma-ml-toolkit/legacy/ui/native/libEGL.so.1 \
   /home/z/.venv/lib/python3.12/site-packages/PySide6/Qt/lib/libEGL.so.1

# F. the editable toolkit itself
cd /home/z/my-project/pharma-ml-toolkit && $P install --no-deps -e . 2>&1 | tail -1

# G. verify the full import surface
/home/z/.venv/bin/python -c "import numpy, rdkit, selfies, shap, meeko, gemmi, matplotlib, torch, mordred, xgboost, lightgbm, catboost, seaborn, fpdf, docx, openpyxl, pandas, pharmaml, fastapi, uvicorn, pydantic; print('VENV-REPAIR-DONE numpy', numpy.__version__, 'torch', torch.__version__, 'matplotlib', matplotlib.__version__, 'openpyxl', openpyxl.__version__, 'pharmaml', pharmaml.__version__, 'fastapi', fastapi.__version__, 'uvicorn', uvicorn.__version__)"

# H. verify the Studio GUI stack offscreen
cd /home/z/my-project/pharma-ml-toolkit && /home/z/.venv/bin/python -c "
import sys; sys.path.insert(0, '.'); sys.path.insert(0, 'legacy')
from ui.headless import ensure_headless
ensure_headless()
from PySide6.QtWidgets import QApplication
import pyqtgraph, qt_material, qdarkstyle
app = QApplication([])
print('STUDIO-REPAIR-DONE PySide6 OK pyqtgraph', pyqtgraph.__version__)"

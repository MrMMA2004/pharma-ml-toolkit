#!/usr/bin/env bash
# venv repair r424 -- the 12th-rollback drill, R423-exact pins.
#
# The recycle restored ~/.venv to a stale snapshot (numpy 2.1.3,
# matplotlib 3.9.2, no rdkit/torch/shap/mordred/meeko/gemmi/selfies/
# MDAnalysis/ruff/mypy/PySide6/pyinstaller, no editable pharmaml).
# This script restores the exact pinned stack the r423 terminal venv
# carried (per the R423 worklog ledger): shap rides the numpy-1.x line
# (0.46.0 -- its metadata accepts numpy 1.26.4, no --no-deps trick
# needed), MDAnalysis 2.11.0 joins the chem batch (the /api/v1/md/load
# lane + readers), torch rides the CPU index.
#
# Idempotent; run FOREGROUND (background pip dies in this sandbox).
set -x
P=/home/z/.venv/bin/pip
printf 'numpy==1.26.4\n' > /tmp/constraint.txt

# 1. the numpy pin first (the constraint anchor; downgrades 2.x survivors)
$P install "numpy==1.26.4" 2>&1 | tail -1

# 2. the core numeric stack (requirements.txt required block)
$P install pandas==2.2.3 scikit-learn==1.5.2 scipy==1.14.1 joblib==1.5.3 \
    tqdm==4.67.1 -c /tmp/constraint.txt 2>&1 | tail -1

# 3. the chem + QA batch (+ MDAnalysis, the r423 addition)
$P install rdkit==2026.9.1 meeko==0.8.0 gemmi==0.7.5 selfies==2.1.1 \
    MDAnalysis==2.11.0 \
    ruff==0.17.1 mypy==2.4.0 pytest==9.0.2 pytest-cov==7.0.0 \
    -c /tmp/constraint.txt 2>&1 | tail -1

# 4. shap 0.46.0 (the numpy-1.x line -- R423's verified choice; plain
#    install under the constraint, its companions resolve cleanly)
$P install shap==0.46.0 -c /tmp/constraint.txt 2>&1 | tail -1

# 5. the GUI/report/ML layer (matplotlib 3.10.9 pin; openpyxl 3.1.5
#    rides per the v1.2.116 Excel guarantee; Pillow 11.3.0 per r222)
$P install matplotlib==3.10.9 seaborn==0.13.2 fpdf2==2.8.5 python-docx==1.2.0 \
    openpyxl==3.1.5 Pillow==11.3.0 \
    mordred==1.2.0 xgboost==2.1.3 lightgbm==4.5.0 catboost==1.2.8 \
    -c /tmp/constraint.txt 2>&1 | tail -1

# 6. torch CPU (the heavy wheel -- foreground, ~2-5 min)
$P install torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu 2>&1 | tail -1

# 6a. pytest-xdist (the parallel chunk runner)
$P install pytest-xdist 2>&1 | tail -1

# 6b. the Studio GUI stack (PySide6 6.8.3 + pyqtgraph 0.13.7 numpy-1.26
#     pin; the EGL stub copy; the r403 metapackage restore)
$P install PySide6==6.8.3 pyqtgraph==0.13.7 qt-material==2.17 \
    qdarkstyle==3.2.3 pytest-qt==4.5.0 \
    -c /tmp/constraint.txt 2>&1 | tail -1
$P install --no-deps PySide6==6.8.3 2>&1 | tail -1
cp /home/z/my-project/pharma-ml-toolkit/legacy/ui/native/libEGL.so.1 \
   /home/z/.venv/lib/python3.12/site-packages/PySide6/Qt/lib/libEGL.so.1

# 6c. the FastAPI service stack (tests/api + src/pharmaml/api deps)
$P install fastapi==0.128.0 uvicorn==0.44.0 pydantic==2.12.5 \
    httpx==0.28.1 \
    -c /tmp/constraint.txt 2>&1 | tail -1

# 6d. the freeze stack (PyInstaller 6.22.3 -- the Windows-spec policy pin)
$P install pyinstaller==6.22.3 2>&1 | tail -1

# 6e. the rdkit-stub syntax patch (r276: two None-named enum members in
#     rdRGroupDecomposition.pyi are illegal stub syntax; mypy dies there)
/home/z/.venv/bin/python - <<'STUBPATCH'
p = '/home/z/.venv/lib/python3.12/site-packages/rdkit-stubs/Chem/rdRGroupDecomposition.pyi'
try:
    src = open(p).read()
    fixed = src.replace(
        "    None: typing.ClassVar[RGroupCoreAlignment]\n",
        "    # None member (enum name None is not expressible in stub syntax)\n",
    ).replace(
        "None: RGroupCoreAlignment\n",
        "# None member (enum name None is not expressible in stub syntax)\n",
    )
    if fixed != src:
        open(p, 'w').write(fixed)
    import ast
    ast.parse(open(p).read())
    print('rdkit-stub patch applied + parses OK')
except FileNotFoundError:
    print('rdkit-stubs absent -- nothing to patch')
STUBPATCH

# 7. the editable toolkit itself (its version tracks the checkout)
cd /home/z/my-project/pharma-ml-toolkit && $P install --no-deps -e . 2>&1 | tail -1

# 8. verify the full import surface
/home/z/.venv/bin/python -c "import numpy, rdkit, selfies, shap, meeko, gemmi, matplotlib, torch, mordred, xgboost, lightgbm, catboost, seaborn, fpdf, docx, openpyxl, pandas, MDAnalysis, pharmaml, fastapi, uvicorn, pydantic, PySide6; print('VENV-REPAIR-DONE numpy', numpy.__version__, 'torch', torch.__version__, 'matplotlib', matplotlib.__version__, 'shap', shap.__version__, 'MDAnalysis', MDAnalysis.__version__, 'PySide6', __import__('importlib.metadata', fromlist=['version']).version('PySide6'), 'pharmaml', pharmaml.__version__, 'fastapi', fastapi.__version__)"

# 8b. verify the Studio GUI stack offscreen (the EGL stub ride)
cd /home/z/my-project/pharma-ml-toolkit && /home/z/.venv/bin/python -c "
import sys; sys.path.insert(0, '.'); sys.path.insert(0, 'legacy')
from ui.headless import ensure_headless
ensure_headless()
from PySide6.QtWidgets import QApplication
import pyqtgraph, qt_material, qdarkstyle
app = QApplication([])
print('STUDIO-REPAIR-DONE PySide6 OK pyqtgraph', pyqtgraph.__version__)"

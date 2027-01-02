# -*- mode: python ; coding: utf-8 -*-
"""
PharmaML Studio — the BACKEND SIDECAR PyInstaller "onedir" spec
(part11/part11_2 §5, §6 and §31.1).

The part11 architecture splits the deployment into:

* the React + TypeScript frontend (static assets, built by Vite — no
  Python, no Node on the end-user machine);
* the Tauri 2 host (Rust + WebView2 — the Windows runner builds it);
* THIS spec's artifact: the standalone Python backend sidecar —
  FastAPI + Uvicorn + the complete scientific stack, frozen as a
  onedir bundle the Tauri installer ships under ``resources/backend``.

The entry is ``backend_entry.py`` (NOT ``studio.py``): part11_2 §5 is
explicit — the production installer must not bundle the retired-era
PySide6 production GUI.  Until the part11 §23 feature-parity gate
retires PySide6, ``studio.py`` remains the legacy entry for the
frozen-equivalent tier only; this sidecar excludes the whole Qt
stack while preserving every Qt-independent scientific dependency
(matplotlib figure generation keeps its Agg/SVG/PDF backends — part11
§23's "Preserve Qt-independent scientific libraries" rule).

Paths resolve from this spec's directory (packaging/windows inside
the toolkit root) — reproducible from any checkout, no
developer-specific absolute paths.
"""

import sys
from pathlib import Path

from PyInstaller.utils.hooks import (
    collect_data_files,
    collect_dynamic_libs,
    collect_submodules,
)

SPEC_DIR = Path(SPECPATH).resolve()
TOOLKIT = SPEC_DIR.parents[1]  # packaging/windows -> toolkit root

# part35 from-scratch backend-presence audit: collect EVERY pharmaml
# submodule up front so the hiddenimports list (below) can reference it.
sys.path.insert(0, str(TOOLKIT / "src"))
_pharmaml_submodules = collect_submodules("pharmaml")

# the r-wave inventory lane: the dynamic-import backend census (its
# discover_backend_modules extends hiddenimports below) and the asset
# catalog both resolve through the packaging/windows directory.
sys.path.insert(0, str(SPEC_DIR))
from backend_inventory import discover_backend_assets, discover_backend_modules  # noqa: E402

APP_NAME = "pharmaml-backend"
ICON_FILE = str(SPEC_DIR / "assets" / "pharmaml.ico")

# The dynamic-import inventory (part9 §3.1's rule, preserved for the
# backend sidecar — "do not omit modules simply because they are
# loaded dynamically"):
# r297: a LIST literal, not a tuple — PyInstaller 6.22's Analysis
# extends the passed hiddenimports in place (self.hiddenimports.extend),
# and the tuple form dies with AttributeError on the very first real
# freeze (run 44512065289, the spec's authored-era latent bug: the file
# had never executed anywhere before the Windows runner unblocked).
hiddenimports = [
    # part35 from-scratch backend-presence audit: ship EVERY pharmaml
    # backend submodule, so lazy/dynamically-loaded code is present in
    # the installable Windows GUI.
    *_pharmaml_submodules,
    # part23 §1.3 / RC-3: the resource monitor's rich source. The route
    # imports psutil lazily inside functions — collected explicitly so
    # the onedir tree always resolves it (the installer dependency set
    # pins it since the same fix; this entry is the belt to that
    # braces: a lazy import the static scan misses would silently
    # reproduce the disk-only installed app).
    "psutil",
    # part30 Phase 6 — the CPU-temperature Windows fallback lane: the
    # wmi/pythoncom bridge is imported LAZILLY inside
    # runtime/cpu_temperature.py's probe, exactly the class the static
    # scan misses; without these entries the frozen sidecar's import
    # dies with ImportError and the WMI lane can never produce a
    # reading (the reported "no value is estimated" root cause).
    "wmi",
    "pythoncom",
    "win32com",
    "win32timezone",
    # mordred's descriptor registry is discovered dynamically.
    *collect_submodules("mordred"),
    # r785 heal (the frozen feature-matrix probe): mordred imports
    # distutils.version at module level; the shim module rides the
    # _frozen_shims pathex entry and backend_entry aliases it into
    # sys.modules before any pharmaml import.
    "pharmaml_frozen_distutils_version",
    # matplotlib figure-export backends the backend figure routes
    # serve (PNG/JPEG/TIFF via Agg+Pillow, SVG, PDF).  The Qt canvas
    # backend is deliberately NOT here — no Qt in the sidecar.
    "matplotlib.backends.backend_agg",
    "matplotlib.backends.backend_svg",
    "matplotlib.backends.backend_pdf",
    # seaborn's style/matplotlib registration is import-side-effect.
    "seaborn",
    # SHAP's numba/llvmlite JIT layer needs the explicit entry.
    "shap",
    "numba",
    "llvmlite",
    # the boosting estimators' sklearn-facing shims.  r746 (the first
    # real frozen-probe run's catch): the wheels carry their native
    # compute DLLs as package data (xgboost's lib/xgboost.dll,
    # lightgbm's and catboost's equivalents) -- the module import
    # succeeds without them but the estimator fit dies at library load
    # (XGBoostLibraryNotFound), so the DLLs ride the binaries list
    # below (collect_dynamic_libs answers (src, dest) tuples -- the
    # hiddenimports lane takes module names only, the tuple form dies
    # in Analysis' re.search).
    "xgboost",
    "lightgbm",
    "catboost",
    # r746 (the first real frozen-probe run's catch, same class): three
    # viz engines are imported LAZILY inside their owning routes' plot
    # handlers -- the static analysis never sees them, so the frozen
    # runtime answered ModuleNotFoundError for each.  The probe's own
    # declared import lanes now ride the hiddenimports list (the
    # belt-and-braces rule the psutil/wmi/MDAnalysis entries set).
    "pharmaml.viz.generative_plots",
    "pharmaml.viz.multiobjective_plots",
    "pharmaml.viz.diagnostics",
    # SELFIES codec (generative routes).
    "selfies",
    # part33 MD-01: the REAL trajectory lane (md/readers.py imports
    # MDAnalysis LAZILY -- exactly the class the static scan misses;
    # the same belt-and-braces rule as psutil/wmi above).  The package
    # ships no PyInstaller hook, so the submodule sweep + the data /
    # dynamic-lib rows below are all explicit.  The import-time
    # companion modules ride by their REAL wheel surfaces, verified
    # against the pinned wheels (round 9 of the v1.2.305 lane): the
    # GridDataFormats distribution ships the package `gridData` (the
    # round 4-8-era distribution-name hidden import answered "not
    # found" on the runner's own PyInstaller log), and mda-xdrlib
    # ships `mda_xdrlib` (the XDR trajectory readers' module).
    "MDAnalysis",
    *collect_submodules("MDAnalysis"),
    "gridData",
    "mda_xdrlib",
    # uvicorn's standard worker/loop implementations load lazily.
    "uvicorn.logging",
    "uvicorn.loops.auto",
    "uvicorn.loops.asyncio",
    "uvicorn.protocols.http.auto",
    "uvicorn.protocols.http.h11_impl",
    "uvicorn.protocols.websockets.auto",
    "uvicorn.lifespan.on",
]

# Full-source inventory: every Python module under src/pharmaml is frozen,
# including modules reached only through lazy/dynamic imports.
hiddenimports.extend(discover_backend_modules(TOOLKIT / "src" / "pharmaml"))
hiddenimports = list(dict.fromkeys(hiddenimports))

# part25 Phase 4 -- the official RDKit Contrib SA_Score fragment database
# (fpscores.pkl.gz).  PyInstaller ships NO rdkit hook that collects
# Contrib/, so without this row the frozen app's SA scoring dies with
# DependencyError.  build_guard() FAILS THE BUILD when the file is absent
# or is not the official bytes (a silent complexity-only fallback is
# forbidden); the row lands the file under rdkit/Contrib/SA_Score so
# pharmaml.chem.sa_score_data's rdkit.__file__-relative resolver finds it
# in the frozen tree exactly as in source -- no hardcoded _internal path.
sys.path.insert(0, str(TOOLKIT / "src"))
from pharmaml.chem.sa_score_data import build_guard  # noqa: E402

_sa_score_datas = build_guard()

# part35 from-scratch backend-presence audit: PyInstaller's static scan
# cannot see modules reached only through PEP 562 lazy ``__getattr__``
# (importlib.import_module on a string) or other dynamic dispatch, so
# they would silently be absent from the onedir tree.  Collecting every
# pharmaml submodule guarantees the WHOLE backend ships in the
# installable Windows GUI (409 modules), matching the "do not omit
# modules simply because they are loaded dynamically" rule (part9 §3.1).
_pharmaml_submodules = collect_submodules("pharmaml")

datas = [
    # the engines' pinned AutoDock trio (docking routes locate them
    # through Path(__file__).parents[1] / "engines" — the datas
    # target keeps that math aligned in the frozen tree).
    (str(TOOLKIT / "engines"), "pharmaml/engines"),
    # part23 §1.1 / RC-1a: the demo-data catalog's REAL files — the
    # frozen sidecar resolves examples/data under sys._MEIPASS
    # (routes/samples._samples_root), so the catalog answers
    # available:true in the installed app instead of the all-
    # unavailable state the users reported (the manifest rides next
    # to the data dir exactly as the source tree ships it).
    (str(TOOLKIT / "examples" / "data"), "examples/data"),
    (str(TOOLKIT / "examples" / "samples_manifest.json"), "examples"),
    (str(TOOLKIT / "LICENSE"), "."),
    (str(TOOLKIT / "VERSION"), "."),
    # meeko's forcefield/verification data (docking preparation).
    *collect_data_files("pharmaml"),
    *collect_data_files("meeko"),
    # r785 heal (the frozen feature-matrix probe): mordred's package
    # data -- _version.txt is read by `from mordred import __version__`
    # and collect_submodules carries modules only, so the frozen probe
    # died on FileNotFoundError: _internal/mordred/_version.txt.
    *collect_data_files("mordred"),
    # part33 MD-01: MDAnalysis package data (topology tables and the
    # bundled tests-data the readers' own loaders reference) + the
    # native XDR reader binaries -- MDAnalysis ships no PyInstaller
    # hook, so both rows are explicit here.
    *collect_data_files("MDAnalysis"),
    # r746 (the frozen probe's second boosting catch): the xgboost
    # package reads its own VERSION file at import -- the module
    # import survived the DLL fix but the probe then died on the
    # missing package-data file, so the wheel's package data rides
    # the datas lane explicitly.
    *collect_data_files("xgboost"),
    # part25 Phase 4: the official SA Score database (guarded above).
    *_sa_score_datas,
]

binaries = [
    # llvmlite ships its compiled core as a package DLL.
    *collect_dynamic_libs("llvmlite"),
    # r746 (the first real frozen-probe run's catch): the boosting
    # estimators' native compute DLLs (xgboost's lib/xgboost.dll,
    # lightgbm's and catboost's equivalents) -- the wheel installs
    # them as package data, the module import succeeds without them,
    # but the estimator fit died at XGBoostLibraryNotFound in the
    # frozen runtime.
    *collect_dynamic_libs("xgboost"),
    *collect_dynamic_libs("lightgbm"),
    *collect_dynamic_libs("catboost"),
    # part33 MD-01: MDAnalysis' native trajectory readers (the XDR
    # C extensions inside MDAnalysis/lib -- .xtc/.trr decoding dies
    # without them in the frozen tree).
    *collect_dynamic_libs("MDAnalysis"),
]

excludes = [
    # ---- the Qt stack (part11_2 §5: no PySide6 GUI in the sidecar) ----
    "PySide6",
    "shiboken6",
    "pyqtgraph",
    "qt_material",
    "qdarkstyle",
    "matplotlib.backends.backend_qtagg",
    # ---- dev/test-only deps ----
    "pytest",
    "_pytest",
    "pytestqt",
    "pytest_cov",
    "pytest_xdist",
    "mypy",
    "ruff",
    # tkinter is not imported anywhere in the backend.
    "tkinter",
    # keep dev tooling out of the frozen bundle:
    "pip",
    "setuptools",
    "wheel",
    "IPython",
    "jupyter",
]

a = Analysis(
    [str(SPEC_DIR / "backend_entry.py")],
    # r785: the _frozen_shims dir joins pathex so the alias module
    # (pharmaml_frozen_distutils_version, installed under the
    # distutils.version spelling by backend_entry's bootstrap) is
    # collectable -- the literal "distutils" name stays OUT of
    # hiddenimports because PyInstaller's own pre-safe-import hook
    # hijacks it and redirects the analysis to setuptools' internals
    # (absent on 3.12 runners).
    pathex=[str(SPEC_DIR / "_frozen_shims"), str(TOOLKIT), str(TOOLKIT / "src")],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    runtime_hooks=[],
    excludes=excludes,
    noarchive=False,
    # r785 heal (the frozen feature-matrix probe): mordred's descriptor
    # registry is discovered by WALKING the package's own files
    # (pkgutil/inspect over __path__) -- from the PYZ archive the walk
    # answers empty and the mordred_3d family ships an honest
    # DependencyError instead of its 213 descriptors. Source-mode
    # collection keeps the real .py files on disk inside the onedir.
    module_collection_mode={"mordred": "py"},
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name=APP_NAME,
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,  # never strip scientific DLLs (part9 §12)
    upx=False,   # UPX on scientific DLLs is a known AV/compat hazard
    console=True,  # the sidecar IS a console subprocess: stdout carries
    #               the PHARMAML-READY handshake line the Tauri host
    #               parses (part11 §14.1 — machine-readable stdout).
    icon=ICON_FILE if Path(ICON_FILE).is_file() else None,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name=APP_NAME,
)

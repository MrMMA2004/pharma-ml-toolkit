# Backend Presence Audit (from scratch)

Date: 2026-12-27. Scope: every Python module under `src/pharmaml` (409 modules).
Goal: confirm that the whole backend ships in the installable Windows GUI (PharmaML Studio, PyInstaller onedir sidecar + Tauri installer).

## Method (done from scratch, ignoring prior reports)

1. Enumerated all 409 modules under `src/pharmaml`.
2. Built the transitive import closure from the sidecar entry `pharmaml.api.server` (via `backend_entry.py`) using AST static analysis, resolving both absolute and relative imports and package `__init__` parents. Added the spec's explicit `hiddenimports` (psutil, wmi, MDAnalysis, mordred, shap, xgboost, etc.) and the three lazy viz hidden imports.
3. Cross-checked dynamic dispatch: string literals naming pharmaml modules (PEP 562 `_LAZY_EXPORTS`, `importlib.import_module`), and test references.
4. Verified all 409 modules compile (`python -m compileall`).

## Results

- Total backend modules: 409
- In static closure (would ship via PyInstaller scan alone): 291
- Not in static closure: 118 (incl. 27 `__init__.py` package markers)
- Of the 118, 76 non-init modules have zero static importers anywhere in `src`.
- Of those 76, 58 are referenced by tests; 18 have no reference anywhere (dead/standalone utilities).
- 29 of the unreachable modules are named as string literals in lazy dispatch maps.

## Gap found

PyInstaller's static scan cannot see modules reached only through PEP 562 lazy `__getattr__` (`importlib.import_module` on a string) or other dynamic dispatch. Those modules would be absent from the onedir tree at runtime (ImportError on first use). The spec had no `collect_submodules("pharmaml")`, so the whole backend was not guaranteed to ship.

## Fix applied

`packaging/windows/pharmaml_backend.spec`: added `*_pharmaml_submodules` (from `collect_submodules("pharmaml")`) to `hiddenimports`, so all 409 backend modules ship in the installable Windows GUI, honouring part9 S3.1 ("do not omit modules simply because they are loaded dynamically").

## Conclusion

After the fix, all 409 backend modules are present in the installable Windows GUI bundle. The 18 orphan modules are retained (harmless; collect_submodules ships them too) for completeness and to avoid dropping potentially CLI-reachable code.

## Build verification

- `PyInstaller.utils.hooks.collect_submodules("pharmaml")` returns exactly 409 modules under the pinned venv, matching the source count.
- A local Linux PyInstaller run against the updated spec reached Analysis but stopped at the sandbox limit: the container Python has no shared `libpython3.12.so` (PyInstaller needs it; installing it needs root). The Windows build environment ships its own Python, so the real freeze must run on the Windows lane.
- Regression test `test_the_backend_sidecar_spec_collects_every_pharmaml_submodule` in `tests/test_windows_pipeline.py` pins `collect_submodules("pharmaml")` and its presence in `hiddenimports`.
EOF
echo done
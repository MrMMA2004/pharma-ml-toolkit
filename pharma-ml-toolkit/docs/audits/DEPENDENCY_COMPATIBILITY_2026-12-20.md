# Dependency Compatibility and Version Decisions — Phase 9 Audit (part30)

**Date:** 2026-12-20 · **Round:** r732 window · **Checkout:** v1.2.299 tree.
**Method:** the live venv (`/home/z/.venv`, Python 3.12.15) — imports
verified at the pins, `pip check` triaged per package against the
toolkit's declared surface, requirements.txt↔pyproject consistency
pinned by the standing gates (`tests/test_requirements.py`,
`tests/test_dependency_policy.py` — 42 passed this window, including
the new `persian-reports` extra coverage).

## 1. The version decision table (toolkit-declared surface)

| Component | Pinned (QA venv / requirements) | Declared range (pyproject) | Python / OS | Decision basis | Packaging impact | Test result |
|---|---|---|---|---|---|---|
| numpy | 1.26.4 | >=1.24 | 3.10–3.12, all OS | the mordred 1.2.0 ABI floor; the whole chem stack verified at 1.x | rides core wheel | import + full-suite green |
| pandas | 2.3.3 | >=2.0 | 3.10–3.12 | the table/CSV contract; 2.3.x the last 3.10-compatible line class | core | green |
| scikit-learn | **marker split**: 1.10.0 (py≥3.12) / 1.7.2 (py<3.12) | >=1.3 | 3.10–3.12 | r720 CI catch: 1.10.0 declares Requires-Python ≥3.12; the split keeps the QA stack and gives portability lanes their best release | core | CI matrix green at the pins |
| scipy | 1.15.3 | >=1.11 | 3.10–3.12 | the last 1.15.x on the numpy 1.26 ABI | core | green |
| rdkit | 2026.9.3 | >=2023.9,<2026.9.4 | all | the 2026.9.3 descriptor-stability verified; the upper bound holds unvalidated patches out | chem extra | green |
| torch | 2.14.1 **+cpu wheel** (official CPU index) | >=2.0 | all | the CPU-first distribution decision (Phase 7 audit §4); the index URL is requirements-documented and gate-pinned | DL extra; the installer set installs the CPU wheel | green |
| shap | 0.54.1 (`--no-deps` + real runtime deps) | >=0.45,<0.60 | all | the documented **metadata lie**: 0.54.1's metadata asks numpy>=2 but runtime is verified on 1.26.4 (resolver-vs-runtime note in requirements.txt) | explain extra | `pip check` flags it (see §2); runtime green |
| fastapi / uvicorn / pydantic | 0.168.1 / 0.57.0 / 2.12.5 | api extra ranges | 3.10–3.12 | the sidecar service stack verified live (r457 absorb terminal) | api extra + installer set | API suites green |
| matplotlib | 3.10.9 | >=3.7 | all | the live-TkAgg pin; 3.10.9 the verified headless-Agg pair | reports extra | green |
| fpdf2 | 2.8.5 | reports extra | all | the PDF lane incl. `set_text_shaping` (≥2.7.9) — the Persian lane rides it | reports extra | green |
| **uharfbuzz (NEW, phase 8)** | 0.57.0 | `persian-reports` extra `>=0.50` | all | the harfbuzz engine behind fpdf2's shaping — the fa-IR PDF lane; honest unshaped fallback when absent | persian-reports extra only | fa-IR PDF verified (glyphs real, no `?`) |
| xgboost / lightgbm / catboost | 2.1.4 / 4.7.0 / 1.2.10 | boosting extra | all | the boosting trio verified at the pins (thread policy tests hold) | boosting extra | green |
| ruff | **0.17.1 — TRUED this round** | dev extra exact pin | n/a | **the phase-9 catch:** pyproject carried `ruff==0.17.7` while its own comment, the CI install lane (ci.yml line 285), requirements.txt, and the QA venv all carry 0.17.1 — the pin now matches the lane it was meant to equal | dev extra | lint clean at 0.17.1 |
| mypy | 2.4.0 | dev | n/a | the CI's type-check lane pin | dev | `mypy src/pharmaml` SUCCESS (399 files) |
| pytest family | pytest 9.0.2 / cov 7.0.0 / hypothesis 6.170.40 / xdist | dev | 3.10–3.12 | the chunk-parallel QA discipline | dev | green |

**The newly discovered dependencies lane:** Arabic-script shaping
(Phase 8) resolved as **bundled-font + one engine**: the Vazirmatn
v33.003 OFL faces ship inside the package (`viz/fonts/`, package-data,
sha256-pinned in requirements.txt — no PyPI dependency), uharfbuzz is
the only new PyPI requirement, and arabic-reshaper/python-bidi were
evaluated but **not adopted** (fpdf2's harfbuzz shaping covers
contextual forms + bidi in-cell; the two classic helpers were installed
in the QA venv for cross-checking only and stay undeclared).

## 2. `pip check` triage (the 7 conflicts, classified)

| Flag | Class | Verdict |
|---|---|---|
| shap 0.54.1 → numpy>=2 | **the documented metadata lie** | accepted, documented in requirements.txt + pyproject comment; runtime verified on 1.26.4 — the resolver warning is not a runtime break |
| pyside6 6.8.3 → pyside6-addons missing | deliberate split-wheel install | the r728 lane: PySide6_Essentials==6.8.3 payload + the metapackage; addons/addons-Qt not needed by the Studio GUI surface — known, honest |
| nashpy, rasterio, gradio, opencv-headless, nlopt (5 conflicts) | **NOT toolkit-declared** (zero pyproject/requirements matches) | sandbox cohabitants of the shared venv, outside the toolkit's dependency surface — recorded here so the flag is never mistaken for a toolkit conflict |

## 3. Python / Windows targets

- Python 3.10/3.11/3.12 in the CI matrix (3.13 not declared — the
  pyproject floor stays `>=3.10`; 3.13 remains experimental per the
  part30 §9 note, unproven here).
- Windows 10/11 x64 via the installer set
  (`packaging/windows/installer-requirements.txt` — the frozen sidecar's
  own pins, incl. the r731 WMI/pywin32 bridge) — clean-machine
  acceptance is the Windows CI lanes + the owner's physical item.

## 4. The consistency gates (standing + this round's true-ups)

1. `tests/test_requirements.py` — requirements.txt ↔ pyproject never
   drift: exact pins, single occurrences, marker-split legality, extras
   coverage (incl. `persian-reports`), the torch CPU index documented.
2. `tests/test_dependency_policy.py` — no duplicate installs, lazy
   imports → typed `DependencyError` with the exact install command,
   the FORBIDDEN_CORE scanner, gated extras.
3. **This round's repair (red-first at the pushed tip):** the r731
   commit shipped with `ruff` pinned 0.17.7-in-pyproject vs
   0.17.1-everywhere-else AND an I001 import-sort defect in
   `ml/applicability.py` that made the CI lint lanes RED (run
   50643551328 at `02d54922`: Python 3.10/3.11/3.12 + Generative SA
   all red; GitHub page lane red on the stale README release link; 10
   latent mypy union-attr errors in `ml/ad_space.py` sat behind the
   lint failure). All repaired this window: I001 fixed, the ruff pin
   trued, the ad_space guards added (mypy SUCCESS 399 files), the
   README release link policy resolved via the source-only release
   record lane (no exe/MSI per the directive).

## 5. Honest boundaries

- `pip check` cannot be made "clean" without either lying about shap's
  metadata or uninstalling sandbox cohabitants unrelated to the
  toolkit — the honest state is the triage table above.
- Clean Windows 10/11 install reproduction and the frozen-sidecar
  import set ride the CI Windows lanes + the owner's physical
  acceptance (standing item) — not re-proven in this sandbox.
- The lockfile reproducibility evidence: the CI's `pip install -r
  requirements.txt` lanes resolve the exact pins on every run (green
  at the final CI verdict of this round — collected post-push per the
  never-predict rule).

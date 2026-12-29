# Legacy, Web GUI and Upload-to-Windows GUI Parity Review

**Review date:** 2026-12-29  
**Target:** Installable Windows Studio (`pharma-ml-toolkit/frontend` + local FastAPI backend)  
**Scope rule:** Preserve the modular-monolith/local-first architecture. Do not revive the retired PySide6 entry point, add a new top-level workflow, or modify the separate Next.js Web Console as part of this migration.

## 1. Sources inspected

| Source | Location | Review result |
|---|---|---|
| Tkinter Playground | `scratch/r337-wip/playground.py`, `scratch/quarantine_r450/playground.py`, `scratch/quarantine_r480/playground.py` | All three are byte-identical Git blobs (SHA `012181a99c825140e0bcad6ffe1479397703a473`), each 30,027 lines / 1,343,948 characters. The notebook builder exposes 13 tabs: Home, Chemistry, PK, Cell Line, Docking, ML, Unsupervised, DL, Foundations, Best of ML, Response AI, Generative AI and Utilities. |
| Retired PySide6 Studio | `pharma-ml-toolkit/legacy/studio.py`, `pharma-ml-toolkit/legacy/ui/pages/` | The launcher is not the complete UI. The archived page modules contain Table Tools, Biology Workbench, ResponseAI, Model Analysis, Validation, Manifest/Reproducibility, Uncertainty, Docking, PK/PD, Molecular Dynamics, Image Lab, Deep Learning, Generative AI and Utilities surfaces. |
| Web GUI | Root `src/app/` and `src/components/explorer/playground/`; card registry `src/components/explorer/playground/card-directory.ts` | Separate Next.js surface with 64 registered cards. Used as a capability reference; its code was not copied into the Windows application and was not modified. |
| Existing web gap review | `docs/WEB_CONSOLE_GUI_GAP_REVIEW.md` | Used as a secondary inventory for Data & Tables, Chem Lab, Diagnostics, Docking and other card families. |
| Installable GUI | `pharma-ml-toolkit/frontend/src/features/`, `frontend/src/services/`, `src/pharmaml/api/routes/` | Compared actual page components, API clients, route contracts and tests rather than relying on roadmap statements alone. |
| Uploaded design / execution materials | `upload/Design System part2 prompt.txt`, `upload/MASTER_PROMPT part31.txt`, `upload/MASTER_PROMPT part32.txt` | Reviewed for workspace constraints, English-only UI, local-first behavior, stage-owned visualizations/downloads and avoidance of redundant navigation. |
| Uploaded scientific code | `upload/MD_analysis.py`, `upload/Applicability_domain_analysis.py`, `upload/fak_ml.ipynb`, `upload/look.ipynb`, `upload/xxx.ipynb` | Reviewed as implementation references; see the scientific-safety decisions below. |
| Uploaded legacy scripts | `upload/extracted_ali_code/`, `upload/extracted_newfolder/Vina_contol/` | Reviewed the Python entry points and docking helpers; no legacy executable or script was run. |

## 2. Feature parity findings

Status meanings:
- **Present:** the installable GUI already exposes the capability through its current workflow.
- **Partial:** a narrower or synthetic/demo form exists, but it is not equivalent to the old workflow.
- **Added in this branch:** a new installable-UI surface is included in this change set.
- **Gap:** the capability is not exposed in the installable UI and needs a dedicated API/UI contract.
- **Intentionally not copied:** legacy behavior is unsafe, obsolete, educational-only, or unsuitable for the current desktop architecture.

| Capability family | Current Windows evidence | Status / decision |
|---|---|---|
| Core Data & ML | Datasets workflow, descriptor/fingerprint feature-frame factory, similarity, SAR, scaffold and split-leakage lanes; ML model registry, CV, explainability, conformal evaluation and model/run artifacts | **Present.** Do not recreate the old ML cards as a second model workflow. |
| CSV row append and chunk split | New `DatasetTableUtilitiesLane` in Datasets → Import | **Added in this branch.** Multi-file row append uses first-seen union columns and blanks for absent values; CSV/TSV split preserves header and row order. This is explicitly *not* a relational key join. |
| Full Table Tools | Legacy `table_tools.py` calls the existing `pharmaml.utils.reshape` engines for combine, relational merge, groupby, pivot, string cleanup, time-series resampling/rolling and filtering | **Gap.** The engines exist, but the installable GUI does not expose the full set. The new CSV utility covers only row append and chunk split. Next step: a typed reshape API with operation-specific validation and a derived-dataset registration path; do not disguise row append as key-based merge. |
| Nested validation | Existing backend engines `nested_ridge_validation` and `nested_logistic_validation` were not exposed in the installable ML page | **Added in this branch, deliberately limited.** The new ML lane supports Ridge regression and logistic classification, fixed alpha/C grids, optional group-disjoint folds, at most 200 features and 10,000 rows. It is not a generic nested-CV engine for all estimators or DL. |
| Conformal / held-out uncertainty | Shared `ConformalEvaluationLane` mounted in ML Explainability and DL Evaluate | **Present.** It uses separate calibration/test partitions and independence checks; do not port a second uncertainty panel. |
| Run / manifest comparison | Existing RunStore comparison is compatibility-gated and compares actual run records | **Present in a stronger form for actual runs.** The old free-form declared-manifest dialog is not a separate Windows surface; only add one if users need comparison of external, unregistered manifests. |
| Reproducibility / environment | Run provenance plus the system Performance Monitoring panel | **Partial.** Runtime/resource monitoring is present; a dedicated user-facing environment/package snapshot and comparison of external environment manifests are not equivalent to the old reproducibility dialog. |
| Chemistry descriptors | Datasets feature-frame family selector includes `shape_3d` and `rism`; chemistry API exposes the feature-family registry | **Present.** RISM is expensive and already flagged as such in the UI. Keep it opt-in and retain per-family failure accounting. |
| Fingerprints / MACCS | Chemistry feature-family registry includes `maccs`, ECFP/Morgan, Avalon, RDKit, topological, EState and related families | **Present.** Do not add a second fingerprint implementation. |
| Standardization / tautomer | Datasets standardization service includes canonical tautomer and REINVENT operations | **Present.** |
| SELFIES robustness | Generative workflow has the registered-dataset SELFIES robustness lane | **Present.** |
| REINVENT score transforms | Backend `pharmaml.generative.scoring_transforms` contains the eight transform implementations; the installable Generative page does not expose the standalone transform-preview card | **Gap.** Add a small transform-preview panel to the existing Generative workflow, not a new workspace. |
| Cell-line screen / biology | Legacy Biology Workbench contains screen audit, replicate variability/collapse, response matrix, sensitive/resistant calls, MAD gene ranking and FDR-controlled expression/response biomarkers. The installable GUI currently has no equivalent real-data Biology lane. | **Gap.** The backend `pharmaml.biology` functions and tests exist, but there is no corresponding registered-dataset API route and Windows lane. Do not confuse this with the existing synthetic DrugResponse demo. |
| Drug-response modeling | Installable ML has `DrugResponseLane`, whose documented input is a synthetic seeded screen; it reports model metrics, rankings and biomarkers | **Partial.** It is not the full legacy ResponseAI surface or a real uploaded multi-omics workflow. |
| Full ResponseAI | Legacy page has distinct Hill, metrics, correlations, informative regression, ResponseVAE and multi-omics fusion surfaces | **Gap / partial backend coverage.** The current synthetic lane is not equivalent. Each model needs a documented data contract, evaluation protocol and provenance before UI migration. |
| Docking | Current Docking page has engine selection, Vina/AutoDock4 log parsing, receptor preparation, pocket extraction, campaign execution/resume, contacts, PLIF, pose RMSD and export | **Present for the core docking path.** Uploaded fixed-path scripts are not a better implementation. Verify installed Windows engine availability in the MSI acceptance run. |
| PK/PD quick calculators | PKPD workflow exposes renal-dose adjustment, IV infusion/distribution and TDM trough adjustment | **Present.** Retain their explicit assumptions and dose-floor notes; do not add duplicate calculators. |
| Molecular Dynamics | Current MD workflow uses the package MD analysis layer | **Present.** The uploaded MD script is not a reason to create a second MD workflow. |
| Heatmap / ROI analysis | Installable `HeatmapMatrixExplorer` supports matrix inspection and ROI selection | **Present.** Keep it in the appropriate analysis context; do not create a second visualization page for the same matrix tools. |
| Foundations / Best of ML | Legacy Playground reference and educational catalogs | **Intentionally not copied as compute workflows.** They are reference/learning surfaces, not reproducible scientific calculations. |
| Folder operations / Word reports | Legacy Utilities includes local folder operations and approved-drug Word reports; Web GUI includes plan-only file utilities and Word-table export | **Gap / deferred.** Native folder operations require explicit scoped-path and preview/confirmation semantics. DOCX export needs a verified dependency and MSI packaging test; do not generate fake `.docx` files from HTML. |

## 3. Uploaded-code decisions

- **`MD_analysis.py`:** its GROMACS/XVG analysis role is already represented by `pharmaml.md.study` and the current MD workflow. The package implementation is the maintained integration point; do not fork the old script into the GUI.
- **`Applicability_domain_analysis.py`:** treat as a reference, not as a replacement. The current ML Applicability Domain lane already owns the supported API and model-aware flow. Any methodological changes must be tested against the package AD implementation, not copied from a standalone notebook/script.
- **`fak_ml.ipynb`:** its descriptor/fingerprint exploration overlaps the current Feature Factory family registry. Keep the typed package factory as the single source of truth.
- **`xxx.ipynb`:** its feature selection/scaling sequence is performed before the train/test split. Do not port this ordering; it can leak held-out information. Keep selection and preprocessing fold-local.
- **`D2.py`:** the legacy training script hard-codes a high `N_JOBS` value and suppresses warnings. Do not port its resource policy into the Windows installer.
- **`pred.py`:** its pickle inference path is tied to a manually maintained feature ordering. Prefer the current model-bundle and feature-manifest contracts.
- **`pdbfromsmile.py` / `pdbqtgeneration.py`:** fixed paths, legacy MGLTools assumptions and Python-2-era tooling make them unsuitable as the installed ligand-preparation path.
- **`niggavinamulti.py` and the Vina-control scripts:** hard-coded folders and unconstrained thread selection are inferior to the current docking API and resource-aware JobManager. Do not restore them.
- **AutoDock4 binaries:** never executed during this review. Their redistribution, provenance, Windows launch behavior and MSI inclusion must be checked through the existing engine inventory and installer acceptance tests.

## 4. Changes made in this branch

1. **Datasets → Import:** added `DatasetTableUtilitiesLane` and pure CSV/TSV parsing/transform helpers. The parser preserves quoted commas, escaped quotes, embedded newlines and text identifiers; rejects malformed quotes, duplicate/empty headers and inconsistent row widths; caps the selection at 20 files, 10 MB per file and 50 MB total. It previews results, offers an explicit merged-file download, and can hand the appended file to the existing dataset upload flow.
2. **ML → Configure Split / CV:** exposed the existing nested Ridge/logistic engines through `POST /api/v1/ml/nested-validation`; added Pydantic request validation, group-column guards, 200-feature / 10,000-row bounds, a single-worker workload profile, progress/cancellation integration and a typed frontend lane. The output is relayed to the ML stage result so the outer-fold table and score chart are downloadable with the stage.
3. **Contracts and tests:** updated `contracts/openapi.json`, generated frontend API declarations, backend API tests, workload-profile tests, frontend response-parser tests and lane tests.
4. **Design alignment:** changed the English system-panel title to **Performance Monitoring**. The Settings entry already has a visible label at desktop widths; no duplicate settings surface was added.
5. **Navigation:** no new top-level workspace was introduced. The new utilities live in Datasets and nested validation lives in ML.

## 5. Verification boundary and remaining work

- This is a capability-level and architecture-level comparison, not a semantic line-by-line audit of all 921 Playground functions or every archived PySide callback. The legacy sources are large and include UI glue, data transformations and scientific routines; any future attempt to revive a specific legacy algorithm must still review that routine and its tests individually.
- Source changes and regression tests were authored, but this review environment did not execute the repository's full Vitest/Pytest suites or regenerate `api.d.ts` with the project's pinned `openapi-typescript` binary. The generated-contract CI check must still confirm byte-for-byte type output.
- The installed MSI was not rebuilt or exercised after these changes. The previous Windows acceptance artifact predates this branch and cannot prove that the new lanes work in the installed app.
- A fresh Windows run must verify: Datasets CSV append/split and re-import; ML nested regression and classification jobs, progress, cancellation and result downloads; no API 4xx/5xx; and no memory/CPU regression.
- The next highest-value migrations are the full Table Tools API/UI, real-data Cell-line Biology analysis, REINVENT score-transform preview and the broader ResponseAI model family. These are explicitly not claimed as completed by this branch.
- Keep the root Next.js Web Console separate. It was a reference inventory, not the installable Windows target.

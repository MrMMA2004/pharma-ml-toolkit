# Windows Studio visualization ownership and migration

**Date:** 2026-12-31  
**Target:** Installable Windows Studio under `pharma-ml-toolkit/frontend` with its local FastAPI backend  
**Branch:** `feat/visualization-workflow-migration-2026-12-31`  
**Base:** `main` at `3e0952d43a803a4b0bb5cab7098611c533017e06`

## Executive decision

The generic Visualization workspace is **not retired in this change**. Its seven-stage shell still owns shared capabilities for which there is no verified replacement: the unowned Artifact Registry, cross-workflow artifact comparison, interactive figure authoring/offline HTML, report assembly with managed-job cancellation, and digest-verified export. Removing the page before those destinations and parity tests exist would violate the no-capability-loss requirement.

The actual duplication found and corrected was narrower: two different freeform matrix/ROI panels were exposed in two workflows. The more capable `HeatmapMatrixExplorer` is now owned by Datasets and feeds that workflow's shared result/download pipeline. The older duplicate `HeatmapExplorerPanel` was retired after its file-load, colormap, ROI-statistic and histogram behavior was carried into the Datasets version.

Workflow-specific scientific figures in ML, DL, Generative AI, Docking, PK/PD, Molecular Dynamics, and Bacteriology & AMR remain with their producing workflows. The pages already expose their domain-owned result figures and downloads; duplicating those charts inside ML/DL or the general Visualization page would create competing state and artifact ownership.

## 1. Seven-stage Visualization inventory

The current generic page has the following registered stages. This inventory is based on the frontend implementation and the detailed earlier inventory in `docs/QA/PART36_PHASE0_BASELINE.md`.

| Stage | Capabilities still present | Current ownership / disposition |
|---|---|---|
| 1 — Select Dataset/Analysis Result | Unowned Artifact Registry gallery; search/list, record view, delete confirmation, digest metadata; registered dataset bridge; raw values, x/y, pair and matrix paste/sample lanes | Registry and external-artifact intake remain centralized. Dataset exploration belongs in Datasets. |
| 2 — Choose Visualization | Backend catalog and family selection for statistical, interactive, table and report families | Generic statplots remain available here pending a verified full Datasets migration; interactive/report builder remains shared. |
| 3 — Variables | Statistical settings (histogram, box, ECDF, regression, pairgrid, clustermap, bins, whiskers, bootstrap, seed, color and image format); interactive trace/layout and dataset-expression settings; table output format/filename; report title/theme/section settings and sync/job mode | Data-bound stats are Datasets-oriented. Interactive composition and report configuration have no complete second owner yet. |
| 4 — Generate | Real backend calls for stat, interactive figure, table and report; structured validation diagnostics; managed report job, bounded progress, cancellation and authoritative REST result | Retain the general-purpose generation entry point until the shared builder has a verified destination. |
| 5 — Inspect | Statistical results and Plotly output, interactive trace summary and digest, table/report result metadata, artifact details and empty-state handling | Producer workflows own their scientific result figures. General interactive/report inspection remains centralized. |
| 6 — Compare | Artifact-kind filters; pairwise comparison of generated artifacts; cross-workflow inventory and comparison gated on at least two distinct workflow IDs, with provenance and compatibility verdicts | Keep centralized. Comparisons must only use available source artifacts and must not infer scientific equivalence. |
| 7 — Export | Artifact downloads, digest verification, tabular export formats and workflow artifact download surfaces | Keep centralized for unowned artifacts; producer workflows retain their own result downloads. |

### Shared capabilities that must not be dropped

- `artifactsApi.list/view/delete/download` and refresh-after-job behavior.
- Cross-workflow inventory and comparison, including the distinct-workflow gate, source/run IDs, provenance, digest and units/metric compatibility disclosures.
- Interactive figure JSON plus self-contained offline HTML output.
- Report assembly, sync/job modes, managed progress/cancel and the completed job's authoritative REST response.
- Table export, registry download, SHA-256/digest checks and explicit delete confirmation.

The generic page is retained until each shared capability has a tested owner and the required backend routes are no longer relied upon. No artifact registry service, backend route, workflow or top-level navigation entry was removed here.

## 2. Workflow ownership audit

| Workflow | Visualization already owned by the workflow | Decision |
|---|---|---|
| Datasets | Dataset column statistics, chemistry figures, Image Lab assay/matrix output, freeform numeric matrix heatmap and ROI analysis | Matrix/ROI editing is consolidated here; generated rows and both figures now feed the Datasets stage result/download component. |
| Machine Learning | Model evaluation, cross-validation, calibration/learning/ROC/PR diagnostics, feature/model explainability and applicability-domain plots | Keep with model run/results. Do not copy the same evaluation charts into Visualization. |
| Deep Learning | Training/loss history, evaluation and explainability figures, with live telemetry bounds | Keep with training/evaluation results. |
| Generative AI | Generation/property landscapes, optimization history and molecule/property figures | Keep with the generation run and its provenance. |
| Molecular Docking | Pose/score/quality figures, contact/PLIF and campaign outputs | Keep with docking analysis and campaign results; Windows engine execution remains an installer acceptance check. |
| PK/PD | Exposure/response, dose accumulation, NCA and sensitivity figures | Keep beside the corresponding PK/PD calculation, with its assumptions and result artifacts. |
| Molecular Dynamics | Trajectory/time-series, RMSD/RMSF/energy-style outputs and series analysis | Keep with the MD study; the workflow remains analysis-first and must not imply a simulation engine that is not configured. |
| Bacteriology & AMR | Workflow-specific resistance/assay figures and heatmaps | Keep with the bacteriology result and source dataset. |

This is an ownership decision, not a claim that every workflow-specific scientific method has been independently revalidated in this change. Existing page-level tests and owner-specific result lanes remain the verification boundary.

## 3. Matrix and ROI consolidation implemented

### Before

- Datasets had `HeatmapMatrixExplorer` for freeform matrices and `ImageLabMatrixPanel` for registered-dataset assay/matrix operations.
- Visualization separately mounted `HeatmapExplorerPanel`, implementing a second pasted/uploaded matrix, colormap, ROI, statistics, histogram and CSV-download surface.
- The Datasets freeform-matrix callback discarded its `StageResultPayload`, because the former panel handled its own CSV download. That meant its newly transferred Plotly figures and ROI rows were not part of the Datasets stage result.

### After

- `Datasets → Visualize → Dataset matrix tools` is the single UI owner for both registered-dataset Image Lab and freeform heatmap/ROI tools.
- `ImageLabMatrixPanel` is imported and mounted exactly once.
- `HeatmapMatrixExplorer` is imported and mounted exactly once, and its result callback is wired to Datasets state.
- The stage result aggregates matrix ROI rows, both generated figures, Image Lab rows/figures/artifacts, statistical metrics, chemistry artifacts and similarity outputs. The existing stage-level download component remains the export path.
- The duplicate `HeatmapExplorerPanel` and its standalone component test were removed after parity features were added to `HeatmapMatrixExplorer`.

### Preserved and improved matrix behavior

- Paste or load CSV/TSV/TXT locally in the webview; file size is capped at 1 MB and parsed text remains subject to the 1,000,000-character guard.
- Bounded matrix shape: 100 rows, 100 columns and 5,000 cells.
- Viridis, Plasma, Magma, Inferno and Grayscale maps, with a visible value-range scale legend.
- Hover cell readout; rectangular mouse-drag ROI; keyboard cell selection; manually editable ROI bounds.
- ROI statistics include count, missing cells, mean, median, min, max and population standard deviation.
- Ten-bin histogram over non-missing numeric values.
- No missing value is silently converted to zero. The source dataset is not modified and freeform matrix content is not uploaded to the backend.
- ROI rows and the heatmap/histogram figures are sent through the Datasets stage result, so the common download controls—not a second panel-specific export path—own output.

No backend/API calculation contract was changed by this migration.

## 4. Legacy Playground, Qt Studio and Web Console audit

The prior parity audit remains the source record:
`docs/QA/WINDOWS_GUI_PARITY_REVIEW_2026-12-29.md`.

It compared the old Tkinter Playground (13 tabs), retired PySide6 Studio page modules, Next.js Web Console card catalog, installable React/Tauri UI and files under `upload/`. It also recorded why fixed-path legacy docking scripts, pre-split feature-selection notebooks, hard-coded high `N_JOBS`, manually ordered pickle inference and standalone MD/AD scripts must not be copied as-is.

The following are intentionally outside this Visualization-only change and remain explicit parity backlog items rather than being presented as completed by it:

- Full legacy Table Tools equivalence (relational merge, groupby, pivot, resampling and other operations beyond current row-append/split/cleaning utilities).
- Real registered-dataset Cell-line/Biology screen, replicate and biomarker workflow parity; a synthetic drug-response demo is not equivalent.
- Broader ResponseAI model family parity.
- REINVENT score-transform preview.
- Scoped local folder operations and verified DOCX reporting/packaging.

The Next.js Web Console remains a separate product surface and was used as a capability reference only. No Next.js UI or backend API was copied or modified here.

## 5. Regression coverage added or updated

- `frontend/src/features/datasets/__tests__/DatasetsPage.test.tsx`: asserts matrix tools render exactly once and that freeform heatmap output reaches the Datasets stage result with its figures.
- `frontend/src/features/visualization/__tests__/HeatmapMatrixExplorer.test.tsx`: adds file-load, 1 MB rejection and colormap-scale coverage alongside existing parse, selection, ROI and figure-result tests.
- `frontend/src/features/visualization/__tests__/heatmapMatrix.test.ts`: pins median in the pure ROI statistics contract.
- `tests/test_visualization_workspace.py`: asserts single-owner Image Lab/freeform matrix mounting and the absence of the duplicate panel from Visualization.

**Execution status:** these new/updated tests and frontend typecheck were authored but not executed in this connector-only environment. No local repository checkout, Bun/Vitest runtime or Python test environment was available. GitHub Actions status must be checked on the PR before merge; no passing CI is claimed in this file.

## 6. Installable Windows validation boundary

The target is the installable Windows Studio (Tauri/WebView2 plus the packaged local FastAPI/Python backend), not just the browser development server. This environment cannot build or launch the Windows MSI/EXE, install WebView2, run Windows WMI temperature checks, or exercise a real docking engine/CUDA device.

Required acceptance evidence before release:
1. Build the Windows installer using the repository's pinned packaging workflow.
2. Clean-install on a supported Windows host and launch the installed executable without a separately installed Python.
3. Navigate Datasets → Visualize; verify matrix file upload, parsing errors, all ROI interactions, result plots, row export and no unintended backend upload.
4. Verify the registered Image Lab matrix panel once only, with the selected dataset and expected stage result.
5. Verify one representative output each from ML, DL, PK/PD, Docking and MD still renders and downloads within its owner workflow.
6. Verify Artifact Registry list/view/delete confirmation, cross-workflow comparison and digest-verified downloads in the generic Visualization workspace.
7. Run a bounded repeated-use/soak check and inspect WebView2/backend logs for renderer freezes, stale WebSocket subscriptions, API 4xx/5xx and memory growth.

Until that Windows run is recorded, installed-application acceptance remains **BLOCKED / NOT VERIFIED**.

## 7. Workstream disposition

| Requested workstream | Result in this branch |
|---|---|
| 1. Inventory all seven Visualization stages and remaining capabilities | Completed and recorded above; detailed prior source inventory retained by reference. |
| 2. Audit/transfer statistical and plotting tools into ML/DL where appropriate | Audited. The relevant model/training/evaluation charts are already owned by ML and DL; no duplicate chart implementation was added. General dataset/statistical plotting remains centralized until a complete Datasets destination is verified. |
| 3. Audit/transfer domain figures into PK/PD, Docking and MD | Audited. Their domain-specific figures and download lanes already exist in their owning workflows; no duplicate surface added. |
| 4. Preserve Artifact Registry, cross-workflow comparison and export | Preserved in the generic Visualization workspace. No service or backend route was deleted. |
| 5. Audit Playground, retired Qt Studio, Web Console and upload materials | Previously audited in `WINDOWS_GUI_PARITY_REVIEW_2026-12-29.md`; outstanding parity gaps remain explicit above. |
| 6. Regression tests and TypeScript/UI fixes | Duplicate matrix ownership, missing matrix result forwarding, file upload, median, legend and associated test guards were implemented. Test execution is pending CI. |
| 7. Validate the packaged Windows application | Not possible in this environment; explicitly blocked pending a Windows/Tauri installer run. |

**Retirement gate:** Do not remove the Visualization workspace or its routes until the generic report/interactive builder, unowned Artifact Registry, cross-workflow comparison, table export and digest-verification surfaces have verified destinations and parity tests.

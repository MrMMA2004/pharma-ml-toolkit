# Windows GUI parity review — legacy GUIs, web console, upload folder

Date: 2026-12-29. Target: the installable Windows GUI
(`pharma-ml-toolkit/frontend/` React + TypeScript SPA hosted by Tauri 2,
with the frozen FastAPI sidecar in `src/pharmaml/`).

## 1. Sources reviewed

| Source | What was read | Shape |
| --- | --- | --- |
| Legacy Tkinter GUI | `scratch/quarantine_r450/playground.py` (identical copies in `quarantine_r480` / `r337-wip`) | 30,026 lines; `PlaygroundApp` with 13 tabs (Home, Chemistry, PK/PD, Cell Lines, Docking, Data & ML, Unsupervised, Deep Learning, Generative, Foundations, Best-of ML, Response AI, Utilities); 74 top-level functions; 502 methods |
| Retired PySide6 Studio | `pharma-ml-toolkit/legacy/studio.py` (retired launcher, 66 lines) and `legacy/ui/pages/` | 18 page modules + 11 dialogs: ml_workbench, deep_learning, model_analysis, utilities, bestofml, generative, responseai, image_lab, docking, unsupervised, biology, pkpd, foundations, table_tools, chemistry, data_explorer, molecular_dynamics, dashboard, campaign_wizard, settings_page + dialogs |
| Web console (Next.js) | root `src/` — `src/app/page.tsx`, `src/components/explorer/playground/*`, `src/lib/table-tools.ts`; plus the prior reviews `docs/WEB_CONSOLE_GUI_GAP_REVIEW.md`, `pharma-ml-toolkit/docs/audits/GUI_PARITY_SOURCE_AUDIT_2026-12-19.md`, `docs/gui/GUI_AUDIT.md` | Playground cards for Data & Tables (merge/split/clean/audit/pIC50/split-overlap/heatmap explorer), Chem Lab, Diagnostics, docking extras, generative extras, DL trainer |
| Upload folder | `upload/` — `Applicability_domain_analysis.py`, `MD_analysis.py`, `extracted_ali_code/` (Vina, PDB-from-SMILES, PDBQT, mismatch check), `extracted_newfolder/` (Vina control, ligand generation), notebooks, `Design System part1/part2`, `MASTER_PROMPT part31/32/34/35`, `ظظظ.txt` (owner bug/feature list) | 54 entries; the Python scripts are the GROMACS `.xvg`/`.ndx` post-processing, AD bootstrap analysis, and Vina batch/ligand-generation automation |
| Installable Windows GUI | `frontend/src/app/` (10 workspaces), `frontend/src/features/*`, `frontend/src/components/*`, `frontend/src/services/*`, backend `src/pharmaml/api/routes/` (39 route modules) | React lanes over the FastAPI sidecar |

## 2. Components missing from the Windows GUI (closed in this change)

| # | Component | Source evidence | Windows GUI before | Change |
|---:|---|---|---|---|
| 1 | **Table tools workbench** — CSV data audit, row-wise merge, row-chunk split, drop non-numeric columns / missing rows / duplicate rows, IC50↔pIC50 append, exact split-overlap audit | Playground `Utilities` tab (CSV merge, split, non-numeric remover, pIC50 column); Studio `table_tools.py` + `data_explorer.py`; web console "Data & Tables" (`src/lib/table-tools.ts` + `data-tools.tsx`) | Missing — the Datasets Clean stage only carried backend dataset cleaning/standardization; no general CSV utility lane | New `frontend/src/lib/tableTools.ts` (pure functions) + `frontend/src/features/datasets/TableToolsPanel.tsx`, mounted in the Datasets Clean stage. Six tools, client-side only (no backend request; source text untouched), per-table preview and CSV download |
| 2 | **Matrix heatmap explorer / Image Lab** — colormap grid over a numeric matrix, hover readout, draggable region of interest with statistics, 10-bin histogram, ROI CSV export | Studio `image_lab.py` + `ui/widgets/image_panel.py` (ImageItem + HistogramLUT + live-ROI statistics); web console "Heatmap explorer" (`src/components/explorer/playground/heatmap-explorer.tsx`) | Missing — no generic numeric-matrix ROI inspector in the desktop frontend | New `frontend/src/features/visualization/HeatmapExplorerPanel.tsx` with the shared `parseNumericGrid`/colormap helpers, mounted in the Visualization Inspect stage. Five colormaps, hover readout, ROI drag + 0-based numeric bounds, region stats (count/mean/min/median/max), histogram, `pharmaml-roi.csv` download |

Both panels carry English and Persian (fa-IR) dictionary keys
(`datasetsTableTools` and `vizHeatmap` in `frontend/src/services/i18n/en.ts`
and `fa.ts`), matching the existing locale contract.

## 3. Components already present in the Windows GUI (no change needed)

| Source capability | Where it already lives in the desktop GUI |
| --- | --- |
| Applicability-domain kNN distance + bootstrap uncertainty + reliability table (`upload/Applicability_domain_analysis.py`) | ML workspace → Applicability Domain (`CompareApplicabilityLane.tsx`, `mlApi.adAnalyze` over `POST /api/v1/applicability-domain/analyze`; kNN, leverage/Williams, domain box, uncertainty toggle, reliability frame) |
| GROMACS `.xvg`/`.ndx` parsing, unit conversion, per-series plots, correlation heatmap (`upload/MD_analysis.py`) | Molecular Dynamics workspace (`/api/v1/md/xvg`, `/api/v1/md/correlation`, `/api/v1/md/study`, the md-series visualization lane in `MDPage.tsx`) plus `pharmaml.md.study` / `pharmaml.md.xvg` on the backend |
| Vina batch docking, PDBQT/3D ligand generation, log parsing to CSV (`upload/extracted_ali_code/*`, `upload/extracted_newfolder/Vina_contol/*`, ligand generation scripts) | Molecular Docking workspace (`/api/v1/docking/campaign`, `/ligand/pdbqt`, `/parse/vina`, `/pose-rmsd`, `/receptor/prepare`, `/grid-site/preview`) and the docking service client |
| Deep-learning trainer (web console `deep-learning-card.tsx`) | Deep Learning workspace (`DLPage.tsx`; `/api/v1/dl/train`, `/gnn-train`, `/cnn-train`, `/autoencoder-train`, `/mpnn-train`, cross-validation, efficiency) |
| SELFIES codec / robustness, GAN, diffusion, RL/MCTS objectives | Generative AI workspace (`GenerativePage.tsx`; `/api/v1/generative/*`) |
| Nested validation, conformal uncertainty, environment card, diagnostics bundle | Model Evaluation lanes (`MLCrossValidationLane`, `DLCrossValidationLane`, `ConformalEvaluationLane`), run environment card (`/api/v1/runs/{id}/environment-card`), Introduction diagnostics |
| Legacy Studio ML Workbench (hyperparameter search, family benchmark, stacking, applicability domain, model persistence) and Best-of ML / Response AI / Unsupervised / PK-PD / Docking / Biology pages | ML workspace lanes (algorithm/catalog/hyperparameters/unsupervised/ADMET/DTA/repurposing/drug response/pharmacogenomics/multi-objective/semi-supervised/experimental design), PK/PD workspace, Docking workspace, Bacteriology & AMR workspace; the retired pages are not re-introduced as entry points |
| Upload owner list items (model save/import for ML/DL, trained-model reuse on a new dataset) | Model Registry (`components/registry/ModelRegistry.tsx` model-card export, model-bundle import) + ML `/api/v1/ml/import` lane; the registry is shared by ML/DL |

## 4. Gaps that stay open (honest)

- The Table tools merge takes Table A + optional Table B (two tables); the web
  console's multi-file folder merge is not ported (the desktop file picker
  would need a multi-file reader or a backend upload lane).
- The legacy campaign file planner (collect/distribute/delete/cleanup dry-run)
  and Word `.docx` export are not ported; they are filesystem/report utilities
  and the desktop side has the backend report pipeline instead.
- `upload/MD_analysis.py`'s multi-ligand global multi-panel figures
  (`Global_plots/*.jpeg`, global summary CSV) are not a dedicated desktop
  lane; the MD workspace covers per-series analysis, correlation, and the
  md-series figure lane, but not the multi-folder batch figure writer (it
  would need a folder upload contract).
- No live browser screenshot was taken for the two new panels; they are
  verified by focused component tests and the shared typecheck/i18n gates.
- Windows EXE/MSI install acceptance remains an owner/CI-runner lane (no
  native Windows hardware in this sandbox).

## 5. Verification recorded

- `bun run typecheck` — exit 0.
- `bunx vitest run src/lib/__tests__/tableTools.test.ts
  src/features/datasets/__tests__/TableToolsPanel.test.tsx
  src/features/visualization/__tests__/HeatmapExplorerPanel.test.tsx
  src/services/i18n/__tests__/locales.test.ts` — 4 files / 31 tests passed.
- `bunx vitest run src/features/datasets/__tests__
  src/features/visualization/__tests__` — 35 files / 280 tests passed
  (including `DatasetsClean.i18n`, `DatasetsPage`, `VizInspect.i18n`,
  `VisualizationPage` suites).
- `python3 -m pytest tests/test_frontend_i18n.py tests/test_frontend_similarity.py
  tests/test_stage_coverage.py -q` — passed (i18n dictionary parity, similarity
  source pins, stage-coverage guard unchanged).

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
| 3 | **Multi-file CSV merge** — merge a whole folder or several selected tables, not only A + B | Studio `merge_tables` / `merge_table_folder`; web console multi-file merge | Two tables only (Table A + optional Table B) | `TableToolsPanel.tsx` merge mode now accepts a multiple-file CSV/TSV picker (fills A, B and one extra table per further file, in order) and an **Add table** button for arbitrary extra tables C…N; `mergeTables` already unions columns first-seen |
| 4 | **Dry-run campaign file planner** — list / collect / distribute / delete named / cleanup with reviewable plans | Studio `utilities.py` Campaign file tools; web console Campaign file planner | Missing | `campaignFilePlan` added to `frontend/src/lib/tableTools.ts` and exposed as the **Campaign file planner (dry run)** tool in `TableToolsPanel.tsx`: file-list textarea, operation selector, extension/pattern/prefix/subfolder/named fields, plan preview table, CSV and JSON plan downloads; never touches local files |
| 5 | **Word `.docx` table report** — bordered Word table with bold header row | Studio `utilities.py` `export_docx` (python-docx) | Missing | New dependency-free `frontend/src/lib/docx.ts` (`buildDocxTable`) writes a real OpenXML ZIP package client-side; every Table tools result now has **Download Word (.docx)** beside **Download CSV** |
| 6 | **Multi-ligand global MD figures** — group per-ligand `.xvg`/`.ndx` folders, convert binding energy/time, per-series Mean/Stdev/CV, per-ligand correlations, global summaries and multi-panel figures | `upload/MD_analysis.py` (`Global_plots/*`, `global_summary_stats.csv`, `Figure_1..3`, global heatmaps) | No multi-folder batch lane | New `frontend/src/features/md/mdBatch.ts` (parsers, grouping, stats, correlation, summary CSV, SVG figure builders) + `MdBatchPanel.tsx`, mounted in the MD Visualize stage: folder upload (`webkitdirectory`), sample batch, summary table + `global_summary_stats.csv`, three multi-panel SVG figures, global correlation heatmap SVG, ten per-metric overlay SVG downloads |

Both panels and the new additions carry English and Persian (fa-IR)
dictionary keys (`datasetsTableTools`, `vizHeatmap`, `mdBatch` in
`frontend/src/services/i18n/en.ts` and `fa.ts`), matching the existing
locale contract.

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

## 4. Remaining open item (honest)

- Windows EXE/MSI install acceptance remains an owner/CI-runner lane (no
  native Windows hardware in this sandbox; not runtime tested).
- The multi-ligand MD global figures are written as browser-side SVG
  documents (`.svg`, lossless) rather than the legacy matplotlib JPEG writer;
  the summary CSV header and the three multi-panel groupings match the script.
- The campaign file planner and multi-file merge are browser-side; the
  planner is a dry-run only and never reads, copies, renames, or deletes local
  files (the plan CSV/JSON is for the toolkit CLI or the file manager).

## 5. Verification recorded

- `bun run typecheck` — exit 0.
- `bunx vitest run src/lib/__tests__ src/features/datasets/__tests__
  src/features/visualization/__tests__ src/features/md/__tests__
  src/services/i18n/__tests__` — 55 files / 422 tests passed (includes the new
  `docx.test.ts`, `mdBatch.test.ts`, `MdBatchPanel.test.tsx`, extended
  `tableTools.test.ts`, `TableToolsPanel.test.tsx`, and the locale suite).
- `python3 -m pytest tests/test_frontend_i18n.py tests/test_frontend_similarity.py
  tests/test_stage_coverage.py tests/test_documentation_consistency.py
  tests/test_docs_index.py -q` — passed (i18n dictionary parity, similarity
  source pins, stage-coverage guard, docs consistency/index).
- One-off `.docx` package check: generated `/tmp/pharmaml-table.docx` from
  `buildDocxTable`, `zipfile.ZipFile(...).testzip()` returned `None`, the
  archive listed `[Content_Types].xml`, `_rels/.rels` and `word/document.xml`,
  and the document XML parsed as well-formed XML.
- Live browser verification (cloud Chromium against the Vite dev server and a
  local FastAPI sidecar, English and Persian fa-IR RTL UI):
  - Table tools audit returned `3 rows × 4 columns · 1 numeric · 3 categorical ·
    2 missing cells · 1 duplicate rows`; the CSV download produced
    `table-audit-columns.csv` with the expected header and rows.
  - Multi-file merge via the file input filled Tables A/B/C from three selected
    CSV files and returned `3 table(s) merged · 3 rows · 4 columns · added
    columns: b, c`; the **Add table** extra-table path also merged three tables.
  - Campaign planner (Persian labels) returned `2 matched · 2 planned step(s) ·
    5 input file(s)`, Persian plan headers, and captured downloads
    `campaign-file-plan.csv`, `campaign-file-plan.json` (`dryRun: true`),
    `campaign-file-plan.docx` (PK\x03\x04 signature, 3,710 bytes).
  - Heatmap explorer (Persian labels, `dir=rtl`, `lang=fa-IR`): dragging from
    cell (4,3) to (5,5) updated ROI bounds to rows 4–5, columns 3–5, outlined 6
    cells, reported cells `6`, mean `0.466667`, min `0.25`, median `0.485`,
    max `0.71`; ROI CSV downloaded as `pharmaml-roi.csv` with header
    `row,A4,A5,A6` and the matching rows.
  - Multi-ligand MD panel (Persian labels): sample batch reported `2 ligand
    folder(s) · 20 metric series · 0 skipped file(s)`; summary CSV download
    started with `Folder,File,Mean,Stdev,Coefficient_of_Variation`; figure
    downloads produced `Figure_1_protein_rmsd_rmsf.svg`,
    `global_ligand_rmsd.svg` and `Global_correlation_heatmaps.svg`; all four
    embedded figure previews decoded in the browser (natural sizes 1280×360,
    1280×720, 1280×360, 1040×460) and rendered correctly in a screenshot.
  - Browser console showed no new errors from the added panels; the only
    startup notice was the expected optional-dependency banner (MDAnalysis,
    docking engines).

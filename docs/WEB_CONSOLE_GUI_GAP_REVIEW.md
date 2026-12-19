# Web-console GUI gap review (R723, from scratch; R724 follow-up)

This review compares the current Next.js web console (`src/`) with the
two retired GUIs:

- `scratch/r337-wip/playground.py` (the Tkinter Playground; 30k lines);
- `pharma-ml-toolkit/legacy/studio.py` plus its `legacy/ui/pages/*.py`
  pages (the retired PySide6 Studio).

It was written from a fresh code read of those sources and the current
Next.js app. It does not rely on earlier audit or gap reports. The web
console is a separate product surface, so this is not a demand for
feature parity with the desktop Studio; it records concrete gaps that
can be closed in the browser and gaps that stay out of browser scope.

## 1. Gaps found and closed in R723

| Area | Previous GUI evidence | Next.js console before | Change |
| --- | --- | --- | --- |
| Data audit / table utilities | Playground.py **Utilities** tab (CSV merge, split, non-numeric remover, pIC50 column); Studio.py Data Explorer + Table Tools pages | Only ML upload/preview; no general table tools | New **Data & Tables** sub-tab with six browser-side cards and pure core in `src/lib/table-tools.ts` |
| CSV merge | `CSV_merger` / `filemerger` row-wise concat | Missing | **Merge CSV tables** unions columns in first-seen order, pads missing cells, previews and downloads the result |
| CSV split | `Split CSV file` / `split_table_into_chunks` | Missing | **Split a CSV** chunks by maximum rows per part and downloads each part with the header kept |
| Clean columns/rows | `Non-numerical data remover`; Studio Data Explorer audit | Missing | **Clean columns & rows** drops non-numeric columns, missing-cell rows and exact duplicate rows |
| Data quality summary | Studio DatasetAudit / Data Explorer (rows, columns, missing, duplicates, types) | Missing | **CSV data audit** reports rows, columns, numeric/categorical counts, missing cells, duplicate rows and per-column min/median/mean/max |
| IC50 ↔ pIC50 append | Playground.py Chemistry card `Convert IC50(nM) to pIC50` / `add_pic50_column` | Missing | **Activity → pIC50** appends a converted column, accepts censored `<`/`>` values and unit tokens, refuses column collisions, and reports invalid cells |
| Exact split overlap | Studio.py File Split Audit dialog and `pharmaml.ml.split_audit` / CLI `audit-splits` | Missing | **Exact split-overlap audit** compares two tables' identifier columns, refuses blank keys, reports duplicate keys and shared keys with the exact-only limit stated |
| IV infusion / distribution | Playground.py PK/PD **IV infusion & distribution** card | Missing | New calculator card: rate = CL·Css, Css = R/CL, Vd = CL/k(e), optional absolute bioavailability F |
| TDM trough adjustment | Playground.py PK/PD **TDM trough adjustment** card and `tdm_trough_adjustment` | Missing | New calculator card: proportional dose change, factor-5 ratio refusal, optional minimum-dose floor |
| Renal dose adjustment | Playground.py Cockcroft–Gault + renal dose adjustment; `renal_dose_adjustment` | Missing | New calculator card: linear CrCl scaling with the 25% floor and bidirectional above-normal scaling |
| Card finder coverage | Playground.py `Ctrl+F` card finder | Catalog had 35 entries and no Data tab | Added 9 entries (total 44), the `data` tab label, and updated the static drift probe and parity test |
| Python bridge portability | Not a GUI feature; found during architecture review | `src/lib/python-bridge.ts` preferred a hard-coded `/home/z/.venv/bin/python` | Resolver now uses `PHARMAML_PYTHON`, then repo-local `.venv` (POSIX and Windows layouts), then the legacy sandbox path, then `python`/`python3` |

The browser tools run on pasted or uploaded CSV text capped at 256 KB.
They are separate implementations of the toolkit contracts, not a
Python port. Their limits and assumptions are shown in each card.

## 2. Gaps closed in the R724 follow-up

The open gaps listed in the R723 review are now wired into the web
console through one Python bridge (`scripts/studio_bridge.py`), one
zod-validated route (`/api/studio`), and one browser client
(`src/lib/studio-bridge.ts`). Two new Playground sub-tabs (**Chem Lab**
and **Diagnostics**) and new cards on the existing ML, Docking,
Generative and Data tabs close the remaining browser-surface gaps.

| Gap from R723 §2 | Where it lives now | What the card does | Backing code |
| --- | --- | --- | --- |
| PyTorch Deep Learning trainer | ML tab → **Deep Learning trainer** (`ml-deep`) | Feed-forward MLP or residual network, Adam/AdamW/SGD/etc., dropout, optional batch norm, early stopping on a validation split, per-epoch loss history SVG, metrics, predictions table and history CSV download. Uses torch when installed; returns a dependency error if torch is missing rather than silently changing engines. | `studio_bridge.py` `dl_train`; `deep-learning-card.tsx` |
| RDKit structure converter, tautomer and 3D writer | Chem Lab → **Structure converter & 3D writer** (`chem-structures`) | SDF, SMILES list or CSV input; canonical SMILES output, canonical tautomer enumeration, or ETKDGv3 3D multi-conformer SDF download. | `studio_bridge.py` `structures`; `chem-lab.tsx` |
| Full descriptor table and MACCS | Chem Lab → **Descriptor & fingerprint table** (`chem-descriptors`) | Per-molecule RDKit 2D descriptor matrix or 167-bit MACCS keys, shown as a table and downloadable as CSV. | `studio_bridge.py` `descriptors`; `chem-lab.tsx` |
| Tanimoto similarity matrix and threshold scan | Chem Lab → **Similarity matrix & threshold scan** (`chem-similarity`) | All-vs-all Morgan Tanimoto matrix, high-similarity pairs above a threshold, matrix CSV download. | `studio_bridge.py` `similarity`; `chem-lab.tsx` |
| SELFIES codec and round-trip audit | Chem Lab → **SELFIES codec & round-trip audit** (`chem-selfies`) | SMILES → SELFIES and SELFIES → SMILES decode/encode plus canonical round-trip fidelity audit per row. | `studio_bridge.py` `selfies`; `chem-lab.tsx` |
| REINVENT score transforms and custom-alerts standardization | Chem Lab → **REINVENT score transforms & standardization** (`chem-scoring`) | Sigmoid/step/log transforms, matched custom alerts and standardized SMILES with a per-row audit table. | `studio_bridge.py` `scoring`; `chem-lab.tsx` |
| Symmetry-corrected pose RMSD and clustering | Docking tab → **Pose RMSD & clustering** (`dock-pose-rmsd`) | Symmetry-corrected RMSD between a reference and poses (PDBQT/SDF), success thresholds, clash flags and simple clusters. | `studio_bridge.py` `pose_rmsd`; `docking-extras.tsx` |
| Pocket extraction (MOAD rule) | Docking tab → **Pocket extraction (MOAD rule)** (`dock-pocket`) | Carve residues near the ligand from a protein PDB and report the residue list plus pocket PDB download. | `studio_bridge.py` `pocket`; `docking-extras.tsx` |
| Receptor preparation | Docking tab → **Receptor preparation** (`dock-receptor`) | Clean a protein PDB (waters/hetero handling) into a docking-ready receptor and return a PDBQT preview/download; a small embedded 1crn sample is included. | `studio_bridge.py` `receptor_prep`; `docking-extras.tsx` |
| Campaign launch / wizard | Docking tab → **Vina campaign wizard** (`dock-campaign`) | Builds a compact reviewed campaign plan (box, ligands, options, output files) from a form. **Plan-only**: the browser does not execute the Vina engine. | `studio_bridge.py` `campaign_plan`; `docking-extras.tsx` |
| Generative GA / RL optimizers and adaptive operators / Pareto | Generative tab → **Genetic optimizer** (`gen-ga`) and **Reinforcement-learning optimizer** (`gen-rl`) | Genetic evolution (sampling, mutation, crossover, adaptive operators, scaffold hopping, Pareto metadata) and REINFORCE policy optimization over a SMILES prior. RL needs torch and reports a dependency error when torch is absent. | `studio_bridge.py` `genetic`, `rl`; `generative-extras.tsx` |
| Studio Image Lab / heatmap explorer | Data & Tables tab → **Heatmap explorer** (`heatmap`) | Colormaps, drag-to-select ROI, hover readout, ROI statistics, histogram and ROI CSV download for a pasted numeric matrix. | `src/lib/table-tools.ts` `parseNumericGrid`; `heatmap-explorer.tsx` |
| Nested validation | Diagnostics tab → **Nested validation** (`diag-validation`) | Nested CV with ridge (regression) or logistic (classification), optional grouped folds, per-fold table and mean score. | `studio_bridge.py` `validation`; `studio-diagnostics.tsx` |
| Held-out uncertainty | Diagnostics tab → **Held-out uncertainty** (`diag-uncertainty`) | Split-conformal intervals/sets fit on train, calibrated on a separate calibration file, evaluated for coverage on an independent test partition; refuses exact key overlap. | `studio_bridge.py` `uncertainty`; `studio-diagnostics.tsx` |
| Reproducibility environment | Diagnostics tab → **Reproducibility environment** (`diag-environment`) | Read-only environment card: app/Python/OS/CPU/GPU, package versions, thread/env settings, seed and canonical config SHA-256. | `studio_bridge.py` `environment`; `studio-diagnostics.tsx` |
| Declared manifest compare | Diagnostics tab → **Declared manifest compare** (`diag-manifest`) | Build an experiment manifest from CSV bytes, split strategy and declared parameters; compare two manifests field by field. Metadata is declared, not training proof. | `studio_bridge.py` `manifest`; `studio-diagnostics.tsx` |
| Filesystem utilities: folder merge, campaign file plan, Word export | Data & Tables tab → **Merge a folder of CSV files** (`merge-folder`), **Campaign file planner** (`campaign-files`), **Export table to Word** (`export-word`) | Multi-file upload merge with union columns and sample files; dry-run campaign file plan (collect/distribute/delete/cleanup) with JSON plan download (no filesystem access); table-to-`.docx` export via `python-docx` with base64 download. | `src/lib/table-tools.ts` `campaignFilePlan`; `studio_bridge.py` `export_docx`; `data-extras.tsx` |

Card-finder catalog grew from 44 to 64 entries (20 new), with the
`chem` and `diagnostics` sub-tab labels added and the static drift probe
and `TestCardFinderParity` census updated to match.

## 3. Limits that remain honest

- **Vina campaign wizard is plan-only.** It validates and formats a
  campaign plan in the browser/Python bridge; it does not run the Vina
  executable or touch a local filesystem.
- **Folder merge and campaign planner are explicit-input tools.** A
  browser cannot safely walk local folders or delete files on disk.
  Folder merge takes a multi-file upload; the campaign planner takes a
  pasted/uploaded file list and only produces a dry-run plan. Nothing is
  deleted or moved.
- **RL and residual deep learning need torch.** If torch is not installed
  in the Python environment, the bridge returns a clear dependency error
  instead of silently changing the engine.
- **Docking extras are file-content utilities.** Pose RMSD, pocket
  extraction and receptor preparation parse text the user supplies; they
  do not launch a molecular docking engine or download structures.
- **Manifest comparison is declared metadata.** Equal hashes and fields
  show that two declared manifests agree; they do not prove what model
  was trained or which data was actually evaluated.
- **Image Lab is a heatmap explorer.** It inspects pasted numeric
  matrices; it is not a 3D molecular viewer or image-classification
  workbench.

## 4. Verification recorded (R724)

- `node --import tsx --test tests/table-tools.test.ts`: 10 passed
  (8 existing + `parseNumericGrid` + `campaignFilePlan`).
- `bun run scratch/probes/probe_card_directory_129.ts`: 64 entries,
  64 unique ids, 0 problems.
- `pytest tests/test_web_parity.py -k CardFinderParity`: 2 passed.
- `bunx eslint` on the changed TypeScript/TSX files: exit 0.
- `bunx tsc --noEmit`: exit 0.
- `bun run build`: exit 0.
- Browser check on the production build through the chat preview:
  Chem Lab and Diagnostics sub-tabs render their cards, and a bridge
  action returns a live result.

# Web-console GUI gap review (R723, from scratch)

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

## 1. Gaps found and closed in this round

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

## 2. Gaps reviewed but still open (honest scope)

These were present in one or both retired GUIs and are **not** closed in
this round:

- **PyTorch Deep Learning training UI** (Playground.py Deep Learning tab;
  Studio.py Deep Learning pages). Next.js has a demo-scale MLP model but
  no PyTorch feed-forward/residual network trainer, epoch history plot or
  early-stopping controls.
- **RDKit chemistry cards**: SDF/SMI/CSV structure converters, SELFIES
  codec/audit, canonical tautomer/3D multi-conformer writer, full
  descriptor table, Tanimoto similarity matrix/threshold scan, MACCS
  card, REINVENT4 score-transform lab and custom-alerts standardization.
  The existing Features bridge computes ranked top-K features only; it
  does not return the per-molecule matrix these need.
- **Docking extras**: DiffDock-style symmetry-corrected pose RMSD,
  pocket extraction (MOAD rule), receptor preparation and campaign launch
  or wizard. Docking execution and filesystem campaign operations do not
  fit the browser model.
- **Generative optimizers**: genetic algorithm and reinforcement-learning
  optimizers with adaptive operator/Pareto cards (MCTS, surgery and SA
  score already exist).
- **Studio Image Lab / heatmap explorer** and validation, uncertainty,
  reproducibility and declared-manifest dialogs. Some statistical cores
  exist on the Python side; browser cards do not.
- **Filesystem-wide utilities**: merging a folder, campaign file
  collection/cleanup with dry-run, Word report export. Browser pages
  cannot safely walk local folders; these need a desktop host or an
  explicit upload workflow.

## 3. Verification recorded

- `bun test tests/table-tools.test.ts`: 8 passed.
- `bun run scratch/probes/probe_card_directory_129.ts`: 44 entries,
  44 unique ids, 0 problems.
- `pytest tests/test_web_parity.py -k CardFinderParity`: 2 passed.
- `bunx eslint` on the changed TypeScript/TSX files: exit 0.
- `bunx tsc --noEmit`: exit 0 (after `prisma generate` with a placeholder
  `DATABASE_URL`; the generated client is git-ignored).
- `bun run build`: exit 0.
- Browser check on the production build through the chat preview: loaded
  `/`, clicked the Playground tab, opened the Data & Tables sub-tab
  (all six cards visible; the active panel held 7 cards including the
  session-report strip), then opened Calculators and saw all three new
  PK/PD cards (renal, infusion, TDM).

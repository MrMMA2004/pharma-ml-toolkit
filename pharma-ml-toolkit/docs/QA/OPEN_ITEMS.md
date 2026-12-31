# Open items (current)

Short register of what is still open. Historical rounds live in
`REMAINING_GAPS.md`. Update this file when an item closes.

## UI verification

Browser verification run 2026-12-31 in the Linux cloud browser against the
Vite dev server + real FastAPI backend (dev-same-origin, no Tauri/Windows
run; no automated Playwright spec added). Verified:

- Card format selectors on Dataset Inspect and Model Registry (Markdown /
  HTML / JSON / PDF). Dataset card PDF exported (artifact
  `verify_labeled-card.pdf`); model card PDF exported and digest verified
  (`random_forest-card.pdf`, 16,743 B).
- Multi-task panel: per-task table and the analyze lane's label-mask
  verdict (24 × 2; y1 24 labelled, y2 18 labelled / 6 missing).
- Workflow Builder: preflight (`ready — 10 node(s) pass the readiness
  checks`), asset upload (`asset ready — asset:<id>` + sha256; a `.csv`
  upload returns the typed 422 listing the allowed structure suffixes),
  saved spec save/list (`wf-spec-… · verify-spec · 10`), runs ledger and
  Replay this run (`replayed → wf-run-d75f… · guided-qsar · COMPLETED ·
  seed 42 · 10 completed / 0 failed`).
- SAR (matched pairs 1078 / activity cliffs 608 / transformations 1078),
  scaffold network (24 valid · 24 acyclic · 0 invalid), similarity scan
  (1 pair), active learning (query 10 candidates → import 1 label →
  retrain round 1 · RandomForestClassifier), multi-task analyze; Download
  JSON buttons render on the result rows.
- New offline connector panel: PubChem CSV map (3 rows read · 2 mapped ·
  1 dropped), cached artifact, target-backed dataset registration, and
  Select dataset.

Still not verified: Tauri/Windows packaged app; a screenshot/DOM capture
for every individual state; no dedicated automated browser spec for these
controls.

## Features still partial or missing

- Cross-workflow comparison export: implemented as the G-7
  `POST /api/v1/runs/compare` lane plus a Download JSON button in
  `RunLineage.tsx` (matrix §4.9, V).
- Transporter prediction (data-blocked; policy in
  TRANSPORTER_ENDPOINT_POLICY.md).
- External connectors: the offline PubChem CSV import is delivered
  (`POST /api/v1/connectors/pubchem/import` + `ConnectorsPanel.tsx`; cached
  CSV artifact + optional dataset registration, no fabricated target);
  live online ChEMBL/PubChem/DepMap/GDSC clients stay absent
  (offline-first).
- Persisted workflow runs do not serve raw frames or fitted models.
- Uploaded workflow assets now default to a durable folder under the
  user's home directory; `PHARMAML_STUDIO_DATA` still overrides it.
- Active-learning run store is durable when persistence is on (migration 6
  write-through + restart recovery, verified by
  `tests/api/test_active_learning_persistence.py`); an ephemeral app
  (`create_app()` without `data_dir`) stays in-memory by design.

## Platform and measurement — DEFERRED (hardware/runner-bound)

Not attempted in this Linux sandbox. Each item needs a real host or a
runner and stays open by decision:

- Windows native memory provider (needs a real Windows host).
- GPU memory probe for the admission lane (needs a GPU device).
- Browser runtime performance (time-to-first-usable-UI, render latency;
  needs a hardware-bound runner; no measurement is claimed).
- CSV/Excel large-file limits (documented only; no change without the
  benchmark runner).

## Docs

- Capability matrix drift guard: delivered (`tools/capability_matrix_guard.py`
  + pins in `tests/test_part35_capability_matrix.py`; checks cited paths,
  cited routes against `contracts/openapi.json`, Class cells, and P/M rows
  that cite an existing UI file and route).
- Compact this register; archive older rounds.

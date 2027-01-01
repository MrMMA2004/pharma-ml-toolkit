# Open items (current)

Short register of what is still open. Historical rounds live in
`REMAINING_GAPS.md`. Update this file when an item closes.

## UI verification

Browser verification run 2026-12-31 in the Linux cloud browser against the
Vite dev server + real FastAPI backend (dev-same-origin, no Tauri/Windows
run). Verified:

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
  Select dataset. Browser-verified again 2027-01-01 for both source
  families through the source selector: PubChem CSV registered
  `pubchem (pubchem) (ds-…) · 2 × 4`; ChEMBL CSV (default
  `molecule_chembl_id`, `canonical_smiles`, `pref_name`) registered
  `chembl (chembl) (ds-…) · 2 × 4`.

Automated browser smoke: `frontend/e2e/fullstack-followup-controls.spec.ts`
covers both connector panel imports end to end in the full-stack Playwright
lane. Local Chromium cannot start in this sandbox (missing `libglib`), so
the spec's selector flow was executed on 2027-01-01 in the cloud browser
against the real Vite + FastAPI app. That run caught one wrong selector
(the Datasets stage button is `1 · Import`, not `Import`); the spec was
fixed and the corrected flow passed for both tests. CI runs the spec on a
runner with Chromium installed through `playwright install --with-deps`.

Still not verified: Tauri/Windows packaged app; DOM screenshots for every
state.

## CI guards

The capability-matrix drift guard and the backend/frontend connection
audit now run in CI (`.github/workflows/ci.yml`, job `studio-guards`),
together with the guard and contract pins. The job is pinned by
`tests/test_ci_guards_workflow.py`.

## Features still partial or missing

- Cross-workflow comparison export: implemented as the G-7
  `POST /api/v1/runs/compare` lane plus a Download JSON button in
  `RunLineage.tsx` (matrix §4.9, V).
- Transporter prediction: **not planned** until a licensed endpoint
  dataset is approved (decision 2027-01-01; matrix §4.4 stays M, blocked
  on data; policy in `TRANSPORTER_ENDPOINT_POLICY.md`).
- External connectors: offline PubChem CSV and ChEMBL molecule CSV imports
  are delivered (`POST /api/v1/connectors/pubchem/import`,
  `POST /api/v1/connectors/chembl/import`; cached CSV artifact + optional
  dataset registration, no fabricated target); the panel has a source
  selector for PubChem or ChEMBL with matching default headers. Live online
  fetch is decided **not planned** for now; see `docs/CONNECTORS_POLICY.md`.
- Persisted workflow runs now store raw dataframe and fitted-model outputs
  in the persistence vault (`workflow/run_artifacts.py`) when persistence is
  on. `GET /api/v1/workflow/runs/{run_id}/nodes/{node_id}/artifacts/{port}/
  download` serves one artifact's bytes (CSV frame, joblib model bundle) with
  sha256 headers, survives a restart, and has a Download raw caller in the
  Workflow Builder run detail. Other artifact kinds keep summaries only and
  answer a typed 404.
- Uploaded workflow assets default to a durable folder under the user's
  home directory; `PHARMAML_STUDIO_DATA` still overrides it.
- Active-learning run store is durable when persistence is on (migration 6
  write-through + restart recovery, verified by
  `tests/api/test_active_learning_persistence.py`); an ephemeral app
  (`create_app()` without `data_dir`) stays in-memory by design.
- Connector upload cap: `MAX_UPLOAD_BYTES` is 64 MiB. An over-cap upload
  returns a typed 413 that names the cap and asks the user to split the
  file (pinned in `tests/api/test_connectors_api.py`). Synthetic benchmark
  in this Linux sandbox (`tools/benchmark_connector_import.py --rows 100000`):
  100,000 rows / 3.36 MB in 0.117 s (27.46 MiB/s) parse+map; not a
  target-hardware measurement.
- Cross-workflow comparison export: implemented as the G-7 `POST /api/v1/runs/compare` lane plus a Download JSON button in `RunLineage.tsx` (matrix §4.9, V).
- Workflow replay route is backend-only by design (no UI caller).
- Transporter prediction (data-blocked; policy in TRANSPORTER_ENDPOINT_POLICY.md).
- External connectors: offline PubChem/ChEMBL import APIs and the Datasets Import UI are implemented on `feat/windows-offline-connectors-parity-2027-01-01`; hosted CI and installed-MSI acceptance remain pending.
- Persisted workflow runs do not serve raw frames or fitted models.
- Uploaded workflow assets now default to a durable folder under the
  user's home directory; `PHARMAML_STUDIO_DATA` still overrides it.
- Active-learning run store is in-memory and session-scoped (32 runs).

## Platform and measurement — DEFERRED (hardware/runner-bound)

Not attempted in this Linux sandbox. Each item needs a real host or a
runner and stays open by decision. Commands and recording steps are in
`docs/QA/HARDWARE_VERIFICATION_RUNBOOK.md`:

- Windows native memory provider (needs a real Windows host).
- GPU memory probe for the admission lane (needs a GPU device).
- Browser runtime performance (time-to-first-usable-UI, render latency;
  needs a hardware-bound runner; no measurement is claimed).
- Large-file behaviour beyond the 64 MiB cap (needs a target-hardware
  benchmark before any cap or streaming change).

## Docs

- Capability matrix drift guard: delivered (`tools/capability_matrix_guard.py`
  + pins in `tests/test_part35_capability_matrix.py`; also run by CI).
- Compact this register; archive older rounds.

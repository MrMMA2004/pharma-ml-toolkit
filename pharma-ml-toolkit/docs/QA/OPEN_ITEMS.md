# Open items (current)

Short register of what is still open. Updated 2027-01-03 against `main`
at `4da06395b`. Historical rounds live in `REMAINING_GAPS.md`. Update
this file when an item closes.

## CI and release state (collected 2027-01-03)

- **`main` CI at `4da06395b` is red.** Failed jobs: Python 3.10 / 3.11 /
  3.12 lint step, API surface (`Frozen feature probe (source lane)`),
  Studio Tauri Windows compile (frozen sidecar feature probe), and the
  two Studio Playwright lanes. This branch fixes the 13 `ruff` findings
  in `src/` (Python lint failure). The feature-probe and Playwright
  failure causes were not visible from the public API and must be
  re-run after merge.
- **Windows Release v1.2.315** was `in_progress` on `681e05e30` when
  collected; the published `v1.2.315` release carries only the source
  zip, wheel and sdist (no EXE/MSI yet). The `v1.2.314` release remains
  the latest with installers.
- **Windows Install Smoke** runs on `main` were `skipped` at
  `4da06395b` and `0caf89c46` (no installer assets for those commits).

## Part 37 phase verification (focused local runs, 2027-01-03)

The Phase 2 (HPO parity), Phase 3 (Top-K / selected features) and
Phase 4 (CPU/GPU compute) source was merged to `main` in r785. The
focused backend suites pass locally on this branch:

- Phase 2 HPO: `tests/test_hpo_resumability.py` 12 passed;
  `tests/api/test_dl_hpo_resumability.py` 3 passed.
- Phase 3 Top-K / selected features: `tests/test_ml_feature_selection.py`
  18 passed; `tests/api/test_ml_feature_selection.py` 11 passed;
  `tests/api/test_dataset_feature_projection.py` 11 passed.
- Phase 4 compute: `tests/test_compute_capability.py` 12 passed (new);
  `tests/test_runtime_compute_devices.py` 5 passed;
  `tests/api/test_system_compute_devices.py` 28 passed.
- Same-SHA hosted CI evidence for those phases is still pending (see the
  red `main` CI state above).

Phase 4 moved forward in this branch: the explicit capability matrix
(`ml/compute_capability.py`) declares each family's tested device
family, runtime requirement, precision evidence and typed refusal; a
conservative VRAM estimate, admission and batch-size suggestion are
implemented as pure helpers; `DeepMLP*` fit now clears its fitted state
and the CUDA cache when training runs out of memory (or fails for any
reason) so the estimator stays unfitted. Remaining Phase 4 work:

- boosting GPU execution is not implemented or certified (CPU only);
- the job admission lane does not reserve VRAM from the new estimate
  (the helpers are not wired into the JobManager admission path);
- a separate Windows GPU add-on/installer is not designed or built;
- real NVIDIA/Windows hardware certification is blocked.

## UI verification

Verified in the Linux cloud browser on 2026-12-31 (Vite dev server +
real FastAPI backend, no Tauri/Windows run): card format selectors
(Markdown / HTML / JSON / PDF), card PDF exports, multi-task panel and
analyze lane, Workflow Builder preflight, asset upload, saved specs,
runs ledger and Replay, SAR / scaffold network / similarity scan /
active learning, and the offline connector panel (PubChem CSV and
ChEMBL CSV, registered through the source selector).

Browser verification 2027-01-03 in the Linux cloud browser against the
Vite dev server + real FastAPI backend (backend 1.2.315, ephemeral
tunnel with a loopback Host/Origin rewriter for the dev check):

- Workflow Builder: ran the `guided-qsar` template (10 completed / 0
  failed), opened the run detail row, and saw nine `Download raw`
  buttons, one `Download all raw` button and `Replay this run`. Clicking
  `Download all raw` saved `workflow-run-wf-run-…-raw.zip`; clicking the
  first `Download raw` saved `wf-run-…-import-dataset.csv`.
- Datasets Import stage: the `External connectors (offline CSV)` panel
  renders with the PubChem CSV / ChEMBL molecule CSV source selector
  and the SMILES / target column controls.

Still not verified in a browser here: Tauri/Windows packaged app; DOM
screenshots for every state; the HPO report surfaces; a full visual
review of the absorbed design-system refresh (the Mineral theme and
pages render, but no design comparison was made).

Automated browser smoke: `frontend/e2e/fullstack-followup-controls.spec.ts`
covers both connector imports in the full-stack Playwright lane. Local
Chromium cannot start in this sandbox (missing `libglib-2.0`), so the
Playwright lanes run in CI only.

## Features and follow-ups

- **Persisted workflow raw outputs** (delivered): persisted runs store
  raw outputs in the persistence vault (`workflow/run_artifacts.py`):
  dataframe frames (CSV), fitted estimators (joblib) and plain JSON
  report/metric dicts (bounded to 5 MiB; anything holding a dataframe or
  opaque object stays summary-only and answers a typed 404).
  `GET /api/v1/workflow/runs/{run_id}/nodes/{node_id}/artifacts/{port}/
  download` serves one artifact with sha256 headers;
  `GET /api/v1/workflow/runs/{run_id}/raw` serves the whole run as one
  zip archive with `manifest.json`. The Workflow Builder run detail has
  Download raw and Download all raw buttons. Raw vault files of runs
  evicted from the bounded run ledger (200) are deleted when the run
  record is pruned.
- **Cross-workflow comparison export** (delivered): `POST /api/v1/runs/
  compare` plus a Download JSON button in `RunLineage.tsx`.
- **Workflow replay** (delivered): `POST /api/v1/workflow/runs/{run_id}/
  replay` has a Replay caller in the workflow ledger drill-down; the one
  documented backend-only route is the Tauri-host shutdown
  (`POST /api/v1/system/shutdown`).
- **External connectors** (offline delivered): PubChem CSV and ChEMBL
  CSV imports, cached artifact + optional target-backed dataset
  registration, no fabricated target. Live online fetch is decided
  **not planned** (offline-first; see `docs/CONNECTORS_POLICY.md`).
- **Transporter prediction**: **not planned** until a licensed endpoint
  dataset is approved (policy in `TRANSPORTER_ENDPOINT_POLICY.md`).
- **Uploaded workflow assets** default to a durable folder under the
  user's home directory; `PHARMAML_STUDIO_DATA` overrides it.
- **Active-learning run store** is durable when persistence is on; an
  ephemeral app (`create_app()` without `data_dir`) stays in-memory by
  design.
- **Connector upload cap** is 64 MiB with a typed 413 naming the cap.
- **Capability-matrix drift guard** and the backend/frontend connection
  audit run in CI (`studio-guards`).
- **Part 37 Phase 4 helpers** (`ml/compute_capability.py`): capability
  matrix, conservative VRAM estimate/admission/batch suggestion and DL
  fit-failure cleanup are tested but not yet wired into the job
  admission path (recorded under the phase verification above).

## Platform and measurement — DEFERRED (hardware/runner-bound)

Not attempted in this Linux sandbox. Commands and recording steps are
in `docs/QA/HARDWARE_VERIFICATION_RUNBOOK.md`:

- Windows native memory provider (needs a real Windows host).
- GPU memory probe for the admission lane (needs a GPU device).
- Browser runtime performance (time-to-first-usable-UI, render latency;
  needs a hardware-bound runner; no measurement is claimed).
- Large-file behaviour beyond the 64 MiB cap (needs a target-hardware
  benchmark before any cap or streaming change).

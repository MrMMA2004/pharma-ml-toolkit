# ML_FAILURE_ANALYSIS.md — PharmaML Studio master-prompt part29, Phase B

- **Timestamp (audit-freeze):** 2026-12-17 23:10 UTC (2026-12-18 01:40 Asia/Tehran).
- **Auditing session:** the 512th recorded run (r717), the owner's part29 Phase B
  seat ("all requests are approved"), on the seventeenth-rollback recovery window
  (HEAD parked at the local snapshot ghost `e4916243`, a credential-free child of
  `origin/main` = `6d01d8ad` the r716 close; reset onto `origin/main`, ledger
  verified byte-identical, the three rollback-dropped disk files restored from the
  ghost blobs and secret-scanned).
- **Method:** part29 §0 discipline — live reproduction through the REAL route
  layer (`scratch/p29_phaseb_e2e_r717.py`, the exact `/api/v1` routes `MLPage.tsx`
  calls), source-level checklist verification (file:line evidence below), and
  failing-test-first fixes (§0.2). Nothing below is inferred from worklogs.

## 1. The call chain (traced end to end, both surfaces)

**Desktop Studio lane:** `MLPage.tsx:2472-2531 handleTrain` →
`services/ml/client.ts:2476-2515 mlApi.train` (POST `/api/v1/ml/train`, **mode
"job" hardcoded**, payload = full `TrainRequest`: dataset/model/task/tune/cv/
n_jobs[settings default 1]/preprocess/random_state/model_params/split) →
`routes/ml.py:725 train_model_route` → `_ml_train_body` → `ml/training.py:349
train_model` (GridSearchCV over the registry grid, impute+scale+optional one-hot
`Pipeline` wrapping the estimator) → `TrainedModelRecord` → model store → result
relayed: WS `job.completed` + 1.5 s REST poll (`services/jobs/tracker.ts`) →
`JobRunCard` (MLPage.tsx:982) fetches the authoritative
`GET /api/v1/jobs/{id}/result` → `handleTrainResult` → `GET /ml/trained` refresh.

**Web Console lane:** the Next.js app's bridge APIs call the same FastAPI
process surface (port-forwarded sidecar contract, unchanged this round).

## 2. The checklist verification (part29 §3, item by item)

| Checklist item | Verdict | Evidence |
| --- | --- | --- |
| target never in X | **Verified** | the loader logs `Excluding N non-numeric column(s)`; `dataset.X` carries only feature columns; `dataset.target` rides separately (`DatasetStore` view) — live E2E upload log |
| split before fit, no leakage | **Verified** | `_train_split_slice` (routes/ml.py:321-455) carves through the shared `ml/splits.split_indices` engine BEFORE the fit; live E2E: scaffold/group strategies report `shared_groups: []` and the model's `n_train_rows` equals the carved train side (90/60/96 of 120) |
| imputation/encoding/scaling inside CV folds | **Verified** | the `Pipeline("prep" → estimator)` shape (training.py:502-512) — GridSearchCV clones the whole pipeline per fold; pinned by the existing suites |
| rare-class folds | **Verified (documented contract)** | live E2E: a 3-row third class under cv=5 → fold scores `[0.63, 0.82, 0.76, None, None]`, `cv_mean: None` + the module warning — degenerate folds are EXPLICIT, never a crash or a fabricated number (TrainingResult docstring, 100x-41-C G1) |
| metrics match task type | **Verified** | `_select_scorer` (training.py:296): `roc_auc_ovo` with the `balanced_accuracy` fallback for estimators without `predict_proba`; `neg_root_mean_squared_error` for regression |
| cv ≥ 2, rows ≥ cv guards | **Verified** | live E2E 422: `cv=5 folds exceeds the number of training rows (n_samples=4)` (training.py:446, 524) |
| count-contract models | **Verified** | live E2E 422: `'multinomial_nb' needs non-negative features … 'f2' bottoms out at -3.91` (`_guard_non_negative_features`, training.py:318) |
| unknown model / dataset | **Verified** | 422 naming the registered set / 404 (`resolve_model_name` up front, route 404s) |
| `n_jobs` resolver on every path | **Verified** | ONE shared policy `ml.parallelism.resolve_training_parallelism` — the route delegates (routes/ml.py:291-309), `train_model` re-resolves + rides the estimator-internal parameter + `threadpoolctl` native budget (training.py:449-476); explicit `-1` live-verified: `requested=-1 → executed=2`, reported, never silent; the scheduler cap (r608) clamps per-job resolution at job start |
| worker death typed | **Verified** | `_translate_worker_death` (training.py:182-230): `TerminatedWorkerError`/`BrokenProcessPool` → typed `ModelError` with the memory forensics + retry levers; pinned by `tests/api/test_ml_worker_termination.py` |
| spawn-safety | **Verified (design)** | the JobManager is a `ThreadPoolExecutor` (runtime/jobs.py:147-150) — no spawn boundary in the job layer; the only process boundary is GridSearchCV's loky pool (n_jobs>1), import-safe by joblib |
| progress is real | **Verified** | `report_progress(job_id, 10, "preparing features")` pre-fit (routes/ml.py:602-603); the card renders the real %/stage (MLPage.tsx:1031-1055, WS + REST-reconciled) |
| job state persisted | **Verified** | every transition upserts the SQLite job row (`_persist`, runtime/jobs.py:160-169) |
| cancellation | **FIXED THIS ROUND** (was: silently ignored) | see §3.1 — mid-fit cancel now honored at the fit-end boundary |
| completed results reach the frontend | **Verified** | REST-authoritative result relay + registry refresh (frontend trace §1); pinned by the MLTrain i18n suite |
| GUI E2E (Windows desktop) | **Not Verifiable in Current Environment** | the Tauri/WebView2 GUI needs the owner's physical Windows machine — outstanding acceptance per BASELINE_AUDIT §6 |

## 3. Defects found and fixed this round (failing test first)

### 3.1 Mid-fit cancellation was silently discarded (backend, critical UX)

**Reproduction (pre-fix):** submit a ~38 s `random_forest` tune job, cancel 1.5 s
in → cancel acknowledged (`cancel_acknowledged: true`, state
`CANCELLATION_REQUESTED`) → the fit ran to completion → the record flipped back
to **COMPLETED** and the model was registered anyway. The cooperative flag was
observed only at body entry; the design intent (`except CancelledJob:
"Cancelled during the fit stage"`) had no wiring at the fit-end boundary.

**Fix:** `routes/ml.py _ml_train_body` — the cooperative check at the fit-end
stage boundary: a cancel set during the (uninterruptible) sklearn fit raises
`CancelledJob` BEFORE model registration; the run record + job ledger say
`cancelled` honestly. Honest limit kept and documented: a running fit itself
cannot be interrupted mid-fold (killing the loky pool would forfeit the
GridSearchCV state machine — the sequential retry lever stays the user's).

**Regression test (failed pre-fix, passes post-fix):**
`tests/api/test_ml_cancel_and_predict_contract.py::TestMidFitCancelIsHonoured`
— mid-fit cancel on a multi-second grid fit → terminal `CANCELLED`, registry
unchanged, result lane 409.

### 3.2 Predict rows column mismatch surfaced sklearn's raw error (backend, error UX)

**Reproduction (pre-fix):** predict with a row carrying an extra column →
422 with sklearn's verbatim `The feature names should match those that were
passed during fit. Feature names unseen at fit time: - cat` — the expected set
is never stated; dict key order was ALSO part of the contract (swapped key
order errored: `Feature names must be in the same order`).

**Fix:** `routes/ml.py ml_predict` — the typed rows-column contract at the
boundary: extra/missing columns → 422 naming BOTH sides (the trained feature
list and the extra/missing lists); the frame is reindexed onto the trained
column order, so dict key order stops being part of the contract. This also
improves the GUI's model×dataset mix path (the frontend trace's soft
candidate 4): the failure stays possible but becomes actionable.

**Regression tests (failed pre-fix, pass post-fix):** the
`TestPredictRowsColumnContract` three cases (extra / missing / key-order).

### 3.3 Cancel click died as an unhandled rejection (frontend, error UX)

**Reproduction:** the card's `onClick={() => void cancel()}` with
`useJob.cancel` uncaught — a 409 race (job finished between render and click)
was a silent unhandled rejection with zero UI feedback.

**Fix:** the failure surfaces through the card's existing error-banner lane
(`cancel().catch((error) => setRelayError(describeError(error)))`,
MLPage.tsx:1035-1045).

### 3.4 The ML job card's chrome was hardcoded English (frontend, i18n)

The twin Datasets-lane card rides the localized `t.datasetsImport` job-card
keys (`trackingJob/cancelJob/progressTemplate/queuedStage`, present in BOTH
dictionaries since the Datasets i18n flight); the ML-page duplicate hardcoded
`"Tracking job…"`, `"Cancel"`, `"% · "`, `"queued"`.

**Fix:** the card now rides the same keys + `fmt2` (dictionaries untouched —
key parity suites stay green). Both 3.3 and 3.4 are pinned by the new vitest
case `MLTrain.i18n.test.tsx` ("the live job card rides the localized chrome and
a failed cancel click surfaces the banner") — including a Persian runtime
switch asserting the live-dictionary render.

## 4. Verified-working facts recorded for the record

- The response `parallelism` block and the run record's
  `cross_validation.parallelism_advisory` carry the route-side advisory
  (`requested/executed/reason/estimated_bytes/available_bytes`,
  `ml/parallelism.py:138-141` — pinned by `tests/api/test_runs.py:147`); the
  deeper in-fit marks (`native_thread_limit`, `peak_rss_bytes`,
  `sampled_rss_bytes`) ride the library layer's `TrainingResult.parallelism`
  only — an observability note, not a correctness gap.
- The predict GUI lane always sends `dataset_id` mode (never `rows`) —
  `services/ml/client.ts:2518-2535`; the rows lane is the backend's inline path.
- The `TrackedJob.lastError` (REST-poll transport failures) is stored by the
  tracker but rendered nowhere — a queued follow-up (transient-vs-frozen UX
  decision), recorded here as **Deferred**.
- Frontend error rendering: localized prefix + verbatim English backend detail
  (the deliberate relay policy, `MLPage.tsx` describeError + en.ts:1450 note).

## 5. Status

| Part29 item | Status |
| --- | --- |
| Phase B backend chain (train/predict/persist/relay) | **Verified Working** (live E2E + 10,785-test carrier; 4 new failing-first tests this round) |
| Phase B error UX (typed/actionable) | **Verified Working** post-fix; localization of backend detail strings stays the §8 verbatim-relay policy |
| Phase B Windows GUI acceptance (1-8 of the part29 list) | **Not Verifiable in Current Environment** — the owner's physical-machine lane (BASELINE_AUDIT §6) |

Evidence bundle: `scratch/p29_phaseb_e2e_r717.py` (+ `.txt` output — the live
reproduction log), `tests/api/test_ml_cancel_and_predict_contract.py` (4
tests), `frontend/src/features/ml/__tests__/MLTrain.i18n.test.tsx` (the new
card-contract case), the r717 gate legs + vitest battery evidence at close.

# MASTER_PROMPT part36 — Phase 1 Repeated-Computation Freeze

Prepared: 2026-12-30 · Branch: `feat/part36-phase1-freeze-2026-12-29` ·
Base: `7f79f732` (`review/win-gui-parity`) · Scope: `pharma-ml-toolkit/`
desktop app only.

This is the Phase 1 deliverable of MASTER_PROMPT part36. It fixes a
repeat-use memory-retention defect in the session job lifecycle and stops
an idle JobTracker polling interval. Every number below comes from a fresh
command run in this sandbox. The Windows packaged soak is **BLOCKED** on
hardware that this sandbox does not have.

## 1. Verification boundary

| Fact | Value |
| --- | --- |
| OS / kernel | Linux (gVisor) x86_64 |
| CPUs / memory | 4 CPUs; 16 GiB RAM |
| Python | 3.12.3 |
| Frontend toolchain | Bun + Vite + Vitest + TypeScript present after lockfile install |
| Windows / Tauri / WebView2 | No Windows host, no Rust/Tauri toolchain, no WebView2 runtime, no packaged sidecar |
| GPU | No GPU; CUDA unavailable (`cudaAvailable=false`) |

Not run and **not** reported as verified: Windows packaged 45–60 minute
soak, installed EXE/MSI launch, real WebView2 UI session, GPU runs, and
Windows process-handle telemetry. All claims below come from Linux process
measurements, focused Python tests, focused Vitest/TypeScript checks, and
source inspection.

## 2. Root cause found (source-backed)

The session `JobManager` caps retained job metadata at
`_MAX_IN_MEMORY_JOBS = 500`, but it stored each completed job's `result`
payload with **no byte budget**. Repeated large results therefore
accumulated until the 500-job metadata cap evicted the oldest entries.
This is the repeated-computation growth class behind a session freeze:
result memory rises with every completed calculation instead of being
bounded per session.

Reproduction with 120 jobs, each returning a unique dict with a 1 MB
string payload (`JobManager(EventBus(), worker_threads=2)`), before the
fix:

| Metric | Before fix |
| --- | --- |
| Completed jobs | 120 |
| Retained result payloads | 120 |
| Start RSS | 143.59 MiB |
| End RSS | 262.55 MiB |
| RSS delta | +119 MiB |

The earlier shared-string probe was invalid and was discarded: it reused
one string object and showed no RSS growth. The unique-payload probe above
is the evidence used for this fix.

A second lifecycle issue was in the frontend `JobTracker`: `start()`
created a permanent `setInterval` poll timer even when no job was tracked,
and the timer stayed alive after the last `untrack()` until `stop()`.
That is a session-lifetime timer that serves no purpose while the tracker
has no entries.

## 3. Changes made

### 3.1 Backend bounded result retention

Files: `src/pharmaml/runtime/jobs.py`, `src/pharmaml/api/routes/jobs.py`.

- Added `_MAX_IN_MEMORY_RESULT_BYTES = 64 * 1024 * 1024` (64 MiB) and
  constructor keyword `max_result_bytes` for tests/configuration. The
  existing 500-job metadata cap and SQLite job history contract are
  unchanged.
- Added `_estimate_result_bytes`: a bounded-depth, cycle-safe estimate
  that handles strings/bytes, numpy `nbytes`, pandas `memory_usage`, and
  plain dict/list payloads without re-serialising the result.
- On job completion, the estimated payload size is recorded and the
  manager evicts oldest terminal result payloads (by submit sequence)
  until retained result bytes are within budget. The 500-count metadata
  eviction path also releases the payload it drops.
- Eviction sets `JobRecord.result_evicted = True` and clears `result`;
  the job row, state, timestamps and persisted history remain.
- `public()` now includes `result_evicted`. The status route returns
  `result_ready = false` when a completed result was evicted. The result
  route returns HTTP 410 with a clear message instead of returning a
  null/incorrect result.

### 3.2 Frontend JobTracker timer and eviction honesty

Files: `frontend/src/services/jobs/tracker.ts`,
`frontend/src/services/jobs/types.ts`,
`frontend/src/components/system/JobCenterCard.tsx`,
`frontend/src/services/i18n/en.ts`, `frontend/src/services/i18n/fa.ts`.

- `JobTracker` now starts its poll interval only when at least one job is
  tracked or present at `start()`, and clears the interval when the last
  entry is untracked. A later `track()` starts it again lazily. The
  singleton event-stream subscription and the one-timer design are kept.
- `JobView` gains `result_evicted?: boolean` (parsed from REST) to match
  the backend `public()` drift guard.
- The Job Center hides the Result action for an evicted result and shows
  an explanation. The message is added to both the English and existing
  fa-IR dictionaries; no new Persian documentation was added.

## 4. Before/after measurement (same probe)

After the fix, same 120 unique ~1 MB result jobs with defaults:

| Metric | After fix |
| --- | --- |
| Completed jobs | 120 |
| Retained result payloads | 67 |
| Evicted result payloads | 53 |
| Retained result bytes | 67,015,008 (≤ 67,108,864 budget) |
| Start RSS | 142.37 MiB |
| End RSS | 210.15 MiB |
| RSS delta | +67.78 MiB |

Honest reading: the result-retention growth is now capped by the 64 MiB
payload budget instead of rising without bound with the number of jobs.
The RSS delta tracks the retained payload budget because Python's
allocator keeps freed arena pages; it is not zero. The event-bus history
remains bounded at 512 entries and the job metadata registry at 500.

## 5. Regression and integrated tests

### 5.1 Smallest-layer regression tests

- `tests/test_runtime_jobs_shutdown.py::test_completed_result_payloads_are_evicted_by_memory_budget`
  — real `JobManager` with a small budget; asserts retained bytes stay
  under budget, oldest payload is cleared with `result_evicted=True`,
  newest payload remains intact.
- `tests/api/test_backend_service.py::TestEvictedJobResult::test_evicted_result_is_410_and_status_is_not_ready`
  — real FastAPI `TestClient` over the chemistry descriptors job route;
  asserts completed status reports `result_evicted=true` and
  `result_ready=false`, and `GET /api/v1/jobs/{id}/result` returns 410.
- `frontend/src/services/jobs/__tests__/tracker.test.ts` — fake-timer
  test asserts no poll timer after `start()` with no jobs, a timer after
  `track()`, and no timer after the last `untrack()`.
- `frontend/src/components/system/__tests__/JobCenterCard.test.tsx` —
  evicted completed row shows the explanation and offers no Result
  button.
- Updated `tests/test_frontend_job_center.py` source anchor to the new
  completed-and-not-evicted guard.

### 5.2 Integrated non-mocked repeated-computation test

`tests/test_phase1_repeat_compute.py` runs one continuous `JobManager`
session on the real engines (no mocked compute):

- Warm-up of real imports/caches, then **20 consecutive cycles** mixing
  real RDKit descriptors, real fold-aware Top-K feature selection, real
  matplotlib histogram rendering with a write/read/delete artifact
  download step, and real logistic-regression training/HPO jobs every
  fifth cycle.
- Cancellation/retry: an expensive slot is held while a real training job
  is queued and cancelled before start; it ends `CANCELLED` (not
  `COMPLETED`/`SUCCESS`), produces a `job.cancelled` event and no
  `job.failed` event, never runs its callable, and the next real training
  job (with tuning) runs to `COMPLETED`. A running cooperative job is
  also cancelled to `CANCELLED`, then the next descriptors job completes.
- Measured thresholds asserted after the 20 cycles (documented in the
  test):
  - RSS growth ≤ **96 MiB**;
  - threads ≤ baseline + **4**;
  - child processes ≤ baseline (**0** additional);
  - open file descriptors ≤ baseline + **8**;
  - retained result bytes ≤ `max_result_bytes` (64 MiB);
  - retained job rows ≤ **500**; event history ≤ **512**;
  - `shutdown()` leaves `remaining == []` and drains every accepted job.

The 20-cycle test passed in the focused battery below.

### 5.3 Existing lifecycle-cleanup coverage checked

- `frontend/src/components/charts/__tests__/PlotlyFigure.test.tsx`
  (plotly purge/listener cleanup) and
  `frontend/src/services/artifacts/__tests__/download.test.ts` (blob URL
  revocation): **25 passed**.
- Existing progress-cap freeze tests
  (`OptimizeIterationsCap`, `MonitorTelemetryCap`, `VizFreezeCaps`,
  `DockProgressCap`): **5 passed**.
- Tracker `stop()` still unsubscribes the stream and state listeners;
  the singleton stream is intentionally shared and untouched.

## 6. Fresh focused check results

Python (from `pharma-ml-toolkit/`):

```bash
PYTHONPATH=src python3 -m pytest \
  tests/test_frontend_job_center.py tests/test_phase1_repeat_compute.py \
  tests/test_runtime_jobs_shutdown.py tests/api/test_backend_service.py \
  tests/test_frontend_services.py tests/test_frontend_i18n.py \
  -o addopts="" -q --disable-warnings
```

Result: **460 passed, 43 warnings in 23.79s**, exit 0.

Frontend (from `pharma-ml-toolkit/frontend/`):

```bash
bunx vitest run src/services/jobs/__tests__/tracker.test.ts \
  src/components/system/__tests__/JobCenterCard.test.tsx \
  src/services/i18n/__tests__
```

Result: **24 passed** (4 files), exit 0.

```bash
bunx vitest run src/components/charts/__tests__/PlotlyFigure.test.tsx \
  src/services/artifacts/__tests__/download.test.ts
```

Result: **25 passed** (2 files), exit 0.

```bash
bunx vitest run src/features/generative/__tests__/OptimizeIterationsCap.test.tsx \
  src/features/dl/__tests__/MonitorTelemetryCap.test.tsx \
  src/features/visualization/__tests__/VizFreezeCaps.test.tsx \
  src/features/docking/__tests__/DockProgressCap.test.tsx
```

Result: **5 passed** (4 files), exit 0.

`npx tsc --noEmit` (from `frontend/`): exit 0.

Connection-audit check after regenerating the stale committed report:

```bash
PYTHONPATH=src python3 tools/connection_audit.py --report
PYTHONPATH=src python3 tools/connection_audit.py --check
```

Result: `paths=271 ops=280 schemas=218 sites=324 connected=279
backend_only=1 unclassified=0 contract_gap=0 orphans=0 parity=True`;
`CHECK PASSED: the committed report is current`, exit 0. The regenerated
file is `docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md`.

## 7. Phase 1 acceptance status

| Requirement | Status |
| --- | --- |
| 20 consecutive bounded cycles mixing compute/charts/downloads/jobs in one session | PASS on Linux (integrated test) |
| Repeated train/HPO with cancellation/retry; CANCELLED not SUCCESS; next job runs | PASS on Linux (integrated test) |
| Process/thread/handle/memory bounds asserted, thresholds documented | PASS on Linux (thresholds in §5.2) |
| Cleanup of WS subscriptions/poll timers/chart instances/workers/transient handles | PASS for tracker poll timer fix and existing pinned cleanup/cap tests; integrated test asserts threads/children/FDs |
| Regression test at smallest failing layer + integrated non-mocked test | PASS (backend JobManager, API route, tracker, Job Center, 20-cycle integrated test) |
| 45–60 minute Windows packaged soak | **BLOCKED** — no Windows host, Tauri/Rust/WebView2 runtime, or packaged sidecar in this sandbox |
| Root cause known; not mocked-only; memory growth measured; cancellation leaves no work alive | PASS on Linux evidence above |

**Exit gate is not fully signed off:** the Windows packaged soak remains
BLOCKED and must be run on real Windows hardware before Phase 1 is called
complete end to end.

## 8. Skills used

Canonical router from the repository root selected the Phase 1 skills
`performance-profiling`, `integration-audit`, `python-engineering`,
`react-performance`, `regression-and-qa`, plus process skills
`brainstorming`, `systematic-debugging`, `writing-plans`,
`test-driven-development`, `verification-before-completion`,
`react-patterns`, and `living-docs-governance` for the QA report. All
listed skills were read completely before implementation/reporting.

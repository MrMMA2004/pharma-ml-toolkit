# PERFORMANCE BASELINES — part15 §13 deliverable (refreshed round 342)

The part15 §12 measurement matrix instantiated HONESTLY: measured
lanes carry numbers + hardware context; unmeasured lanes carry
NOT-MEASURED, never a placeholder number (§16.15 forbids fabricated
benchmarks). One benchmark result is never a universal performance
guarantee.

Seeded: round 329 (part14); re-pinned r331; **refreshed round 342
(part15 roadmap #4) — the release-era rows re-measured at the v1.2.240
byte-frozen tree + the new backend startup/latency/memory/shutdown
lanes**. Wall-clock rows on this box are load-dependent — the r331
pins are kept for drift comparison, both honestly labeled.

## Measured (this environment, named runs)

| Metric | r342 value (2026-11-23) | r331 pin | Context | Evidence |
| --- | --- | --- | --- | --- |
| Web console landing render | HTTP 200 | HTTP 200 | Linux sandbox, Next.js dev server; 1440px | `scratch/logs/p15_r342_zip_size.txt` window + the r342 browser pass |
| zip-size API latency | 0.308 s total; answer `23,489,390 / v1.2.240 / exact:true / source:release` | sub-second, same answer | same; fstat-only path, zero spawns | `scratch/logs/p15_r342_zip_size.txt` |
| **Backend startup (NEW)** | **4.138 s spawn → PHARMAML-READY** (port-0 bind, machine-readable handshake) | — | sandbox venv (py 3.12.16, pharmaml 1.2.240, 2 cpus), fresh `PHARMAML_STUDIO_DATA` | `scratch/logs/p15_r342_backend_perf.txt` |
| **Health latency (NEW)** | **first 82.5 ms** (RDKit scientific-core probe), **warm 0.9 ms** (min/median, 3 probes) | — | same, `GET /api/v1/health` | `scratch/logs/p15_r342_backend_perf.txt` |
| **Idle backend memory (NEW)** | **RSS 228.4 MiB, +0.00 MiB drift over 10 s idle, 6 threads** | — | same, the r324 read-only instrument `GET /api/v1/system/resources` (psutil source), jobs_active=0 | `scratch/logs/p15_r342_backend_perf.txt` |
| **Graceful shutdown (NEW)** | **0.665 s SIGTERM → exit 0** (JobManager drain honored) | — | same | `scratch/logs/p15_r342_backend_perf.txt` |
| Trusted-origin matrix wall time | 10.955 s (34/34, exit 0) | 5.83 s (34) | sandbox venv; same suite — box load differs | `scratch/logs/p15_r342_trusted_origins.txt` |
| API regression suite wall time | 117.495 s (461 passed + 1 skip = 462 collected, exit 0) | 108.88 s (449 + 1 skip) | sandbox venv; the tree grew +13 tests since r331 (the r339/r341 WS lanes) | `scratch/logs/p15_r342_api_suite.txt` |
| Census collection wall time | 33.236 s (8,602 items, 0 errors, 472 files) | 23.45 s (8,589) | sandbox venv | `scratch/logs/p15_r342_census.txt` |

The r342 backend lanes rode the instrumented entry
`python -m pharmaml.api` (the part10 §10.1 structured startup
handshake — port-0 bind, one machine-readable stdout line), the
in-app r324 resource-snapshot API, and a faithful SIGTERM; the
driver is `scratch/scripts/p15_r342_backend_perf.py` (re-runnable).

## NOT-MEASURED (the §12 desktop matrix — rides the Windows box)

Frontend startup time; time-to-first-usable-UI; REST latency
(Windows loopback); WS latency; dataset import/filtering at
small/medium/large; ML training time (representative workloads);
model loading; Plot rendering; 3D scene load + frame rate; SQLite
query time; CPU/GPU utilization under load; the long-run stability
lane. The large-dataset/import-filtering rows are desktop-app
workflows (§9.5) — the sandbox venv cannot host them honestly, so
they stay NOT-MEASURED here rather than borrowing a stand-in.

- Required environment: the physical Windows box. Representative
  small/medium/large workloads per workspace; hardware + software
  configuration recorded per run.
- No numbers exist in this document for these rows — by rule.

## Investigation legs (§12 tail)

Memory leaks / unbounded caches / CPU saturation during long runs:
**BLOCKED** on the 45–60-min stability lane (the box). The JobManager
resource-snapshot API (`GET /api/v1/system/resources`, the r324
deliverable — read-only host/process/queue snapshot, GPU honestly
absent) is the in-app instrument those legs will read on the box;
the r342 idle lane above is its first measured use in the baselines.

— refreshed round 342 (the 134th recorded run); numbers only ever
land with named evidence.

## Part 35 Phase 3 bounded re-measurement (2026-12-25)

Environment: Linux 4.19.0-gvisor x86_64, 4 logical CPUs, 8.0 GiB RAM
(7.9 GiB available), no GPU, Python 3.12.3 (`/tmp/p35venv`). No performance
optimization was made in this increment; these are single-run fence checks,
not speedup claims. Command:
`PYTHONPATH=src /tmp/p35venv/bin/python tools/performance_benchmark.py --fences --report /tmp/phase3_performance.md`
(exit 0).

| Lane | Workload | Wall-clock | Fence | Verdict |
| --- | --- | ---: | ---: | --- |
| `csv_150k` | pandas read_csv 150k rows x 4 cols | 0.03 s | 25.0 s | PASS |
| `wide_profile_5kx512` | describe + 64-col corr + 128-col SVD | 0.69 s | 30.0 s | PASS |
| `fit_cv_rf` | RandomForest(60) 5-fold CV, 4k x 64, n_jobs=1 | 28.67 s | 120.0 s | PASS |
| `parallel_fit_njobs2` | same CV, n_jobs=2 (executed=2) | 15.00 s | 120.0 s | PASS |
| `predict_150k` | 150k-row predict through fitted pipeline | 0.81 s | 60.0 s | PASS |
| `scatter_150k` | 150k-point scatter -> PNG (Agg) | 0.40 s | 30.0 s | PASS |
| `heatmap_64` | 64x64 heatmap -> PNG (Agg) | 0.08 s | 30.0 s | PASS |

Stress lane: `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest
tests/test_stress_performance.py -q -o addopts=""` -> **9 passed, 1 skipped**
(legacy GUI-off-thread check without a desktop runtime). These sandbox
figures are not Windows/GPU guarantees; desktop and stability lanes remain
NOT-MEASURED in this environment. Full architecture/resource notes are in
`docs/QA/ARCHITECTURE_METRICS.md`.

## Part 35 Phase 3 frontend bundle measurement (2026-12-26)

Environment: same Linux sandbox, Node/Vite production build (`npx vite build`,
exit 0 before and after). The workspace pages moved to lazy `React.lazy`
chunks (`frontend/src/app/workspacePages.ts` + `Suspense` in `App.tsx`).

| Initial JS graph | Before | After |
| --- | ---: | ---: |
| Entry `index-*.js` + statically loaded `plotly`/`three`/`motion` | 8,130.13 kB (gzip 2,312.75 kB) | **1,171.36 kB (gzip 349.99 kB)** |
| Entry `index-*.js` alone | 2,661.47 kB (gzip 680.97 kB) | **1,076.41 kB (gzip 318.62 kB)** |
| `plotly-*.js` / `three-*.js` | 4,840.90 / 532.81 kB, loaded with entry | same lazy chunks, fetched on page demand |

This is a measured **bundle-size reduction only**. Browser startup,
time-to-first-usable-UI, Plot rendering, and 3D scene timings remain
NOT-MEASURED here (no browser runtime in the sandbox). Page-chunk details:
Introduction 69.88 kB, Datasets 92.12, ML 400.95, DL 143.90, Generative 103.21,
Docking 142.40, PK/PD 103.69, MD 106.50, Bacteriology 86.80, Visualization
72.57 (minified kB).

## Part 35 Phase 3 MLPage lane-split bundle measurement (2026-12-26)

Six self-contained specialist lanes (ADMET/MPO, DTA, repurposing, drug
response, pharmacogenomics, multi-objective) moved from `MLPage.tsx` into
focused modules under `frontend/src/features/ml/`. Production build measured
before and after with `npx vite build` (exit 0 both runs):

| Asset / graph | Before split | After split |
| --- | ---: | ---: |
| `MLPage-*.js` lazy chunk | 400.95 kB (gzip 83.11 kB) | **405.63 kB (gzip 83.24 kB)** |
| `index-*.js` entry | 1,076.41 kB (gzip 318.62 kB) | 1,076.41 kB (gzip 318.62 kB) |
| `plotly-*.js` / `three-*.js` lazy chunks | 4,840.90 / 532.81 kB | unchanged |
| Initial JS graph (entry + preloaded `motion`) | 1,171.36 kB (gzip 349.99 kB) | 1,171.36 kB (gzip 349.99 kB) |
| `MLPage.tsx` source | 590,475 bytes / 14,254 lines | **482,729 bytes / 11,281 lines** |

The split changed source organization only: the ML chunk grew slightly from
module-boundary overhead and the initial JS graph did not change. No runtime
speedup is claimed; browser timing remains NOT-MEASURED. Focused lane tests
and source-contract pins were re-run (see
`docs/QA/PART35_IMPLEMENTATION_REPORT.md`).

## Part 35 Phase 3 MLPage helper-views and dataset-selection split (2026-12-26)

The next self-contained group moved out of `MLPage.tsx`: the shared
`ErrorBanner` (now in `MLPageHelperViews.tsx`) plus the `select-dataset`
and `target-features` stage bodies (now in `DatasetSelectionLane.tsx` as
`DatasetSelectionStage` and `TargetFeaturesStage`). Production build measured
before and after with `npx vite build` (exit 0 both runs):

| Asset / graph | Before split | After split |
| --- | ---: | ---: |
| `MLPage-*.js` lazy chunk | 405.63 kB (gzip 83.24 kB) | **406.98 kB (gzip 83.30 kB)** |
| `index-*.js` entry | 1,076.41 kB (gzip 318.62 kB) | 1,076.41 kB (gzip 318.62 kB) |
| `plotly-*.js` / `three-*.js` lazy chunks | 4,840.90 / 532.81 kB | unchanged |
| Initial JS graph (entry + preloaded `motion`) | 1,171.36 kB (gzip 349.99 kB) | 1,171.36 kB (gzip 349.99 kB) |
| `MLPage.tsx` source | 434,773 bytes / 10,072 lines | **430,985 bytes / 10,000 lines** |

The split changed source organization only: the ML chunk grew slightly from
module-boundary overhead and the initial JS graph did not change. No runtime
speedup is claimed; browser timing remains NOT-MEASURED. Focused lane tests
and source-contract pins were re-run (see
`docs/QA/PART35_IMPLEMENTATION_REPORT.md`).

## Part 35 Phase 3 MLPage train/evaluate split (2026-12-26)

The next self-contained group moved out of `MLPage.tsx`: the `train` and
`evaluate-predictions` stage bodies (now in `TrainEvaluateLane.tsx` as
`TrainStage` and `EvaluateStage`), following the earlier
`PreprocessSplitLane`, `AlgorithmHyperparametersLane`, and
`DatasetSelectionLane` extractions. Production build measured before and
after with `npm run build` (exit 0 both runs):

| Asset / graph | Before split | After split |
| --- | ---: | ---: |
| `MLPage-*.js` lazy chunk | 406.97 kB (gzip 83.59 kB) | **408.35 kB (gzip 84.02 kB)** |
| `index-*.js` entry | 1,076.41 kB (gzip 318.62 kB) | 1,076.40 kB (gzip 318.62 kB) |
| `plotly-*.js` / `three-*.js` lazy chunks | 4,840.90 / 532.81 kB | unchanged |
| Initial JS graph (entry + preloaded `motion`) | 1,171.36 kB (gzip 349.99 kB) | 1,171.36 kB (gzip 349.99 kB) |
| `MLPage.tsx` source | 417,265 bytes / 9,723 lines | **395,689 bytes / 9,307 lines** |

The split changed source organization only: the ML chunk grew slightly from
module-boundary overhead and the initial JS graph did not change. No runtime
speedup is claimed; browser timing remains NOT-MEASURED. Focused lane tests
and source-contract pins were re-run (see
`docs/QA/PART35_IMPLEMENTATION_REPORT.md`).

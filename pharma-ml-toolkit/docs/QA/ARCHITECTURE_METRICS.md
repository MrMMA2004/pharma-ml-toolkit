# Architecture Metrics — Part 35 Phase 3 (2026-12-25)

Measured on `feat/scientific-platform-modernization-part35` against the actual
source tree. No microservice, runtime dependency, or API contract change was
made. The existing local-first Modular Monolith is preserved (see
`ADR_MODULAR_MONOLITH.md`).

## Commands and baseline/after

Environment: Linux sandbox, 4 logical CPUs, 8 GiB RAM, no GPU. Python 3.12
(`/tmp/p35venv` for scientific dependencies).

| Check | Baseline before this increment | After this increment |
| --- | --- | --- |
| `tools/architecture_metrics.py --pretty ...` | 407 modules, 1085 internal edges, 0 cycles, 0 forbidden-direction edges | **408 modules, 1087 internal edges, 0 cycles, 0 forbidden-direction edges** |
| `import_graph.py` | 407 modules, 1057 hard edges, 0 hard cycles, 243 lazy edges, 7 informational all-scope cycles | **408 modules, 1060 hard edges, 0 hard cycles, 243 lazy edges, 7 informational all-scope cycles** |
| `tools/connection_audit.py --check` | paths 249, ops 256, schemas 190, sites 300, connected 255, backend_only 1, unclassified 0, contract_gap 0, orphans 0, parity True | **identical: 249 / 256 / 190 / 300 / 255 / 1 / 0 / 0 / 0 / parity True** |
| `tests/test_architecture_boundaries_r441.py` | passed | passed (runtime exact-graph pins updated for the new runtime module and shared probe) |

The committed `docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json` was regenerated
from the fresh run. The one new module is `pharmaml.runtime.workloads` (pure
stdlib profile table). New edges: `runtime.jobs -> runtime.workloads` and
`runtime.compute_scheduler -> utils.resources` (shared memory probe).
No forbidden direction or hard cycle was introduced.

## 3.3 Large-module review (responsibility, not line count)

| Area | Finding | Action |
| --- | --- | --- |
| `ml/catalog_data.py` | Generated data table; size is content, not coupling | No split (existing ADR stance) |
| `api/routes/ml.py` (1,948 lines), `dl.py` (1,842), `docking.py` (1,682), `system.py` (1,678), `md.py` (1,614), `generative.py` (1,488), `datasets.py` (1,461) | Route adapters already delegate use cases to `pharmaml.application.*` where required; remainder is request/DTO mapping and response projection. No measured boundary defect in this pass. | No route split; avoid contract churn. Splitting remains a future focused increment with OpenAPI drift checks. |
| `chem/features.py`, `chem/feature_select.py`, `ml/tuner.py`, etc. | Previously split; current largest domain files are below the ~2,000-line threshold apart from the declared data catalog. | No change |
| `runtime/jobs.py` / `runtime/compute_scheduler.py` | Job lifecycle and admission are separate responsibilities; adding workload classification as a third pure-policy module keeps both focused and removes the duplicated memory probe. The stale `JobManager`/`ComputeScheduler` docstrings were also aligned with automatic workload admission (no hint required; explicit hint overrides profile; base reserve, workload, GPU-limitation telemetry, shared probe). | Implemented |

## 3.6 Frontend architecture review

Largest frontend sources inspected (sizes from `frontend/src`):

- `frontend/src/features/ml/MLPage.tsx` — was 590,475 bytes / 14,254 lines; now **395,689 bytes / 9,307 lines** after the specialist lanes, helper views, dataset-selection, preprocess/split-CV, algorithm/hyperparameters, and train/evaluate stages moved to focused modules (below). It already had feature-local lanes (`AdCatalogLane.tsx`, `CleaningSamplingLane.tsx`, `DistributionsLane.tsx`, `FeatureSelectionLane.tsx`, `UnsupervisedLearningLane.tsx`, etc.); the remaining inline stages/helpers are still a future split candidate.
- `frontend/src/features/dl/DLPage.tsx` (246,798 bytes / 5,846 lines), `docking/DockingPage.tsx` (243,429 bytes / 6,049 lines), `generative/GenerativePage.tsx`, `pkpd/PKPDPage.tsx`, `md/MDPage.tsx`, `visualization/VisualizationPage.tsx`, `datasets/DatasetsPage.tsx`.
- `frontend/src/services/ml/client.ts` 318,316 bytes, `dl/client.ts` 81,494 bytes; generated `types/api.d.ts` 562,389 bytes.

**Implemented frontend architecture/performance change (2026-12-26): lazy
workspace page chunks.** `App.tsx` previously statically imported all ten
workspace pages, so the entry graph carried every page plus Plotly and Three.js
before any workspace was selected. `frontend/src/app/workspacePages.ts` now
defines one `React.lazy` dynamic import per page, `App.tsx` renders the active
page inside `Suspense` with a localized status fallback
(`appShell.loadingWorkspace` in `en.ts` and `fa.ts`), and a source contract
test in `App.test.tsx` keeps all ten pages out of the shell's static imports.
No duplicate-page mount or state bug was changed; the existing conditional
active-page render is preserved.

Measured with `npx vite build` on the same sandbox (exit 0 both runs):

| Asset / graph | Before | After |
| --- | ---: | ---: |
| Entry `index-*.js` | 2,661.47 kB (gzip 680.97 kB) | **1,076.41 kB (gzip 318.62 kB)** |
| `plotly-*.js` | 4,840.90 kB (gzip 1,467.84 kB), statically imported by entry | 4,840.90 kB (gzip 1,467.84 kB), lazy chunk (not preloaded) |
| `three-*.js` | 532.81 kB (gzip 132.57 kB), statically imported by entry | 532.81 kB (gzip 132.57 kB), lazy chunk (not preloaded) |
| Preloaded `motion-*.js` | 94.95 kB (gzip 31.37 kB) | 94.95 kB (gzip 31.37 kB) |
| Initial JS graph (entry + statically loaded dependencies) | **8,130.13 kB / gzip 2,312.75 kB** | **1,171.36 kB / gzip 349.99 kB** |
| Per-page chunks | none (all inside entry) | Introduction 69.88 kB, Datasets 92.12, ML 400.95, DL 143.90, Generative 103.21, Docking 142.40, PK/PD 103.69, MD 106.50, Bacteriology 86.80, Visualization 72.57 (sizes in kB, minified) |

The built `dist/index.html` now preloads only the entry and `motion`; Plotly and
Three.js are fetched only when a page that imports them loads. This is a
**measured bundle-size reduction, not a runtime-time claim**: browser
startup/time-to-first-usable-UI/interaction profiling was not possible in this
sandbox and remains in `REMAINING_GAPS.md`.

### MLPage specialist lane split (2026-12-26)

Six self-contained dataset-free specialist lanes moved verbatim out of
`MLPage.tsx` into focused modules, without changing stage gating, registry
fetch timing, request payloads, or rendered markup:

| Module | Lines | Bytes | Contents |
| --- | ---: | ---: | --- |
| `AdmetProfileLane.tsx` | 854 | 33,020 | ADMET scorecard + molecule MPO card, helpers, fields |
| `DtaLane.tsx` | 353 | 13,132 | Drug–target interaction featurization + pair card |
| `RepurposingLane.tsx` | 495 | 15,891 | Repurposing screen + parameter spec |
| `DrugResponseLane.tsx` | 581 | 18,806 | Drug-response analysis + parameter spec |
| `PharmacogenomicsLane.tsx` | 357 | 13,302 | Pharmacogenomics ANOVA + parameter spec |
| `MultiobjectiveLane.tsx` | 727 | 25,470 | Pareto study, trial table, Plotly front |
| `mlLaneParams.ts` | 26 | 1,234 | Shared `ParamSpec` type |

`MLPage.tsx` keeps the stage registry, stage gating, registry state/mount
effects, and the workflow shell. Each lane owns its own input/result state,
handlers, and stage-result rows, reporting them through the existing
`onResult` callback pattern (same as `DistributionsLane`, `AlgorithmCatalogLane`,
etc.). A source-contract Vitest (`MLPageLaneSplit.test.tsx`) pins the imports,
mounts, absence of inline fragments, and the shared parameter type. Existing
lane suites (ADMET, MPO, DTA, repurposing, drug response, pharmacogenomics,
multi-objective, param tables, i18n/ARIA) still render through `MLPage` and
pass unchanged (see the verification table in
`PART35_IMPLEMENTATION_REPORT.md`).

Follow-up split (2026-12-26): the shared `ErrorBanner` moved into
`MLPageHelperViews.tsx`, and the `select-dataset` and `target-features`
stage bodies moved into `DatasetSelectionLane.tsx` as `DatasetSelectionStage`
and `TargetFeaturesStage`. `MLPage.tsx` is now 430,985 bytes / 10,000 lines;
`MLPageHelperViews.tsx` is 49,436 bytes / 1,263 lines and
`DatasetSelectionLane.tsx` is 6,422 bytes / 150 lines. A new source-contract
Vitest (`MLPageDatasetSelectionLaneSplit.test.tsx`) pins the imports and
mounts.

Further follow-up split (2026-12-26): the `preprocess` and
`configure-split-cv` stages moved into `PreprocessSplitLane.tsx` as
`PreprocessStage` and `SplitCvStage`; the `select-algorithm` and
`configure-hyperparameters` stages moved into `AlgorithmHyperparametersLane.tsx`
as `SelectAlgorithmStage` and `ConfigureHyperparametersStage`; and the `train`
and `evaluate-predictions` stages moved into `TrainEvaluateLane.tsx` as
`TrainStage` and `EvaluateStage`. `MLPage.tsx` is now 395,689 bytes /
9,307 lines; `TrainEvaluateLane.tsx` is 23,212 bytes / 488 lines.
`JobRunCard` moved into `MLPageHelperViews.tsx`. New source-contract Vitests
(`MLPagePreprocessSplitLaneSplit.test.tsx`,
`MLPageAlgorithmHyperparametersLaneSplit.test.tsx`,
`MLPageTrainEvaluateLaneSplit.test.tsx`) pin the imports and mounts.

Measured production build (`npx vite build`, exit 0 before and after): the
lazy ML page chunk went from 400.95 kB / gzip 83.11 kB to **405.63 kB / gzip
83.24 kB** (minified chunk slightly larger from module-boundary overhead), while
the initial JS graph stayed at **1,171.36 kB (gzip 349.99 kB)**. This split is
source-structure improvement, not a bundle-size or runtime-time improvement.
The remaining 9,307-line page still contains other inline lanes/helpers; a
 full split and browser profiling remain future work (tracked in
 `REMAINING_GAPS.md`).

Focused verification after the frontend change: `npx tsc --noEmit` exit 0;
`npx vitest run src/app/__tests__/App.test.tsx
src/app/__tests__/workspaces.test.ts
src/app/__tests__/stage_d_width_guard.test.tsx` passed 18 tests; focused
Python source pins for the App shell / i18n keys passed 6 tests; no generated
API contract or service changed.

## 3.8 Unified resource-aware Compute architecture

`JobManager.submit` had 43 submit sites across route modules; only ML training
(`ml.train`) and tabular DL training (`dl.train`) passed an explicit
`requested_workers` hint, while the others relied on the default expensive-job
semaphore. This increment adds one classification table in
`pharmaml.runtime.workloads` and makes `JobManager` resolve the profile
automatically when no explicit hint is supplied.

- **43 manager.submit sites, 41 distinct operations** are classified into 7
  workload classes (pinned by `tests/test_part35_phase3_admission.py`; an AST
  audit fails if a route adds an unclassified operation).
- Profiles vary by workload: default workers 1–2, conservative RAM reserve
  0–256 MiB (policy floor, not measured RSS), GPU-capable flag with honest
  "GPU memory is not probed" telemetry. User `requested_workers` remains the
  explicit hint for `ml.train` / `dl.train`; the scheduler clamps it.
- `ComputeScheduler.admit` now accepts `base_memory_bytes`, `workload`, and
  `gpu_capable`. RAM estimate = base reserve + `workers × 4 × matrix_bytes`
  (the existing documented floor). Clamps and the honest `AdmissionRefused`
  remain visible with advisories; telemetry records workload, reserve, and
  the GPU limitation. The scheduler still coordinates only through the
  existing single instance; no new scheduler was created.
- Release stays in the JobManager `finally` lane on completion, failure, and
  cancellation (existing tests plus new automatic-admission test).

| Workload class | Operations (distinct) | Examples |
| --- | ---: | --- |
| cpu_numeric | 15 | chemistry.descriptors, ml.predict, unsupervised.pca, pkpd.population |
| gpu_compute | 8 | dl.train, dl.gnn-train, generative.gan_train |
| light_io | 6 | chemistry.standardize, datasets.split, visualization.report |
| cpu_parallel | 6 | ml.train, ml.feature_selection, generative.optimize |
| memory_intensive | 2 | datasets.load, ml.explain |
| external_process | 2 | docking.dock, docking.campaign |
| long_simulation | 2 | md.study, workflow.run |

## 3.9 Cross-platform memory detection

`pharmaml.utils.resources` is now the one shared probe chain:

1. cgroup v2 / v1 limit + `/proc/meminfo` `MemAvailable` (tighter bound;
   source `cgroup+meminfo`, `cgroup`, or `meminfo`).
2. POSIX `sysconf` fallback (`sysconf`).
3. Windows `GlobalMemoryStatusEx` via stdlib `ctypes` when psutil is absent
   and procfs/cgroup are unavailable (`windows`).
4. Otherwise `unknown` and `None` — never a fabricated number.

`ComputeScheduler` delegates to this shared utility instead of keeping its own
Linux-only probe, so the scheduler, ML parallelism policy, and settings
snapshot cannot report contradictory memory. Provider ordering, partial
failures, and unknown-memory behavior are pinned in
`tests/test_part35_phase3_admission.py` and `tests/test_phase5_backends.py`.
The Windows API branch is unit-tested through the provider chain; it was not
executed on a real Windows host in this sandbox (tracked in
`REMAINING_GAPS.md`).

## 3.10–3.13 Performance verification

Bounded benchmark command (all 7 lanes, `--fences`):

`PYTHONPATH=src /tmp/p35venv/bin/python tools/performance_benchmark.py --fences --report /tmp/phase3_performance.md`

| Lane | Wall-clock | Fence | Verdict |
| --- | ---: | ---: | --- |
| csv_150k | 0.03 s | 25.0 s | PASS |
| wide_profile_5kx512 | 0.69 s | 30.0 s | PASS |
| fit_cv_rf | 28.67 s | 120.0 s | PASS |
| parallel_fit_njobs2 | 15.00 s | 120.0 s | PASS |
| predict_150k | 0.81 s | 60.0 s | PASS |
| scatter_150k | 0.40 s | 30.0 s | PASS |
| heatmap_64 | 0.08 s | 30.0 s | PASS |

Stress lane: `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest
tests/test_stress_performance.py -q -o addopts=""` → **9 passed, 1 skipped**
(the skip is the legacy GUI-off-thread check without a desktop runtime).

The backend benchmarks above made no code change, so there is **no backend
speedup claim**. These are single-run sandbox measurements (Linux 4.19 gVisor,
4 logical CPUs, 8 GiB RAM, no GPU); they are not Windows or GPU guarantees.
CSV chunk concatenation and in-memory Excel import remain documented limits;
no reader rewrite was justified by these fence-passing baselines. The separate
frontend lazy-page change reduced the initial production JS graph from
8,130.13 kB (gzip 2,312.75 kB) to 1,171.36 kB (gzip 349.99 kB) in `vite build`;
no runtime startup timing was measured (browser profiling was unavailable).

## OpenAPI / connection governance

No endpoint path, request schema, generated TypeScript type, or frontend
service changed. `tools/connection_audit.py --check` passes with zero gaps,
zero orphans, zero unclassified backend-only lanes, and parity True.
`tests/api/test_contracts.py` and `tests/test_connection_audit.py` pass.

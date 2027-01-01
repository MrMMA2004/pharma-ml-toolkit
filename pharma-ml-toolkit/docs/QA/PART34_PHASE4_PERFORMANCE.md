# Part 34 Phase 4 — compute and performance audit (r762 start, r763 finish)

Scope (from [`PART34_PHASE0_BASELINE.md`](PART34_PHASE0_BASELINE.md) §7):
profile large-data paths on documented hardware, audit resource admission
on the existing JobManager, and never fabricate GPU or Windows numbers.
This round records the start of Phase 4, fixes the concrete defects found
by fresh checks, and keeps every unmeasured lane explicit.

All commands ran in the temp venv `/tmp/p34venv` with `PYTHONPATH=src`
from `pharma-ml-toolkit/`.

Resource envelope measured in this sandbox: Linux 4.19.0-gvisor x86_64,
4 logical CPUs, 8.0 GiB total RAM (7.9 GiB available), no GPU
(`nvidia-smi` absent), 15.3 GiB free disk of 20.0 GiB, Python 3.12.3,
pandas 3.1.2, numpy 2.5.5, scikit-learn 1.10.0, scipy 1.18.1, rdkit
2026.09.3. `psutil` and `matplotlib` are absent from this venv.

## 1. Compute admission — P4-01 fixed (scheduler memory fallback)

Finding from the Phase 0/3 runs: async job-mode tests failed with
`AdmissionRefused` and `0 B of 0 B` RAM budget. Root cause found in r762:
`runtime/compute_scheduler.py::_available_memory()` returned `0` when the
optional `psutil` import failed. `ComputeScheduler` then set
`ram_budget_bytes = int(0 * RAM_HEADROOM) = 0`, so any `JobManager` job
with `requested_workers` and a nonzero matrix estimate was refused
(`even one worker's estimate (4 B) exceeds ... 0 B of 0 B`). `psutil` is
a dev/installer extra, not a base runtime dependency, so a base install
could refuse every async job.

Fix r762 (stdlib only, no new internal imports — `runtime` stays the
stdlib leaf pinned by the architecture test):

- keep the `psutil` probe first;
- fall back to `_filesystem_available_memory()`: the tighter of the
  cgroup v2 limit (`/sys/fs/cgroup/memory.max`) and `/proc/meminfo`
  `MemAvailable`, then POSIX `os.sysconf("SC_AVPHYS_PAGES") *
  os.sysconf("SC_PAGE_SIZE")`; return `0` only when no probe is readable
  (the honest fail-closed answer).

Verification:

- New pins in `tests/test_phase4_performance.py` cover the mocked
  stdlib fallback budget (`int(4_000_000_000 * 0.75)`), admission
  through `JobManager`, and a live host check (`_available_memory() > 0`).
- `tests/api/test_runs.py`: **39 passed in 22.02s**, including both
  `TestJobMode` tests that were blocked in the earlier sandbox.
- `tests/test_compute_scheduler.py tests/api/test_compute_scheduler.py`:
  **14 passed** (in the 23-passed focused batch).

Remaining honest note: the per-job `ml/parallelism.py` policy still
reports `available_bytes=None` when `psutil` is absent and carries its
existing "parallelism unclamped (best-effort)" advisory; the central
`ComputeScheduler` admission is now the effective RAM gate. Windows
without `psutil` was not measured (the Windows installer ships the
psutil pin); no Windows number is claimed.

## 2. R-08 performance benchmark CLI — fixed and bounded run

Finding confirmed: `tools/performance_benchmark.py` had no argument
parser. `--help` ran the full battery and failed on a missing import in
system Python; the script parsed only `--fences` and always rewrote the
tracked `docs/QA/PERFORMANCE_BASELINE_R424.md`. Its psutil-absent context
also printed `n/a (psutil absent)` total RAM and a misleading
`-0.0 GiB cap` available line.

Fix r762:

- `argparse` handles `--help` and invalid arguments before git/context or
  any benchmark lane runs.
- `--lanes LANE [LANE ...]` runs a bounded subset (choices are the
  battery keys); unrun lanes are listed under `## Lanes not run` with
  "not measured in this invocation — no result is claimed".
- `--report PATH` writes to a chosen path (creating parent directories);
  the default remains `docs/QA/PERFORMANCE_BASELINE_R424.md`.
- `--fences` returns exit 1 only when a measured lane is over its fence.
- `_memory_without_psutil()` reads total RAM from `os.sysconf` and
  available RAM from `/proc/meminfo` (then `RLIMIT_AS`), so reports show
  real host readings without psutil.

Fresh bounded run (one run, sandbox hardware above; not a speed claim):

```bash
python tools/performance_benchmark.py --lanes csv_150k wide_profile_5kx512 \
  fit_cv_rf parallel_fit_njobs2 predict_150k \
  --report docs/QA/PART34_PHASE4_BENCHMARK_R762.md
```

Measured 5 of 7 lanes in 41.15s total wrapper wall time, child peak RSS
0.435 GiB. The committed report is
[`PART34_PHASE4_BENCHMARK_R762.md`](PART34_PHASE4_BENCHMARK_R762.md)
(report header records base HEAD `3ac2591f`; the run used the r762
worktree on top of that commit):

| Lane | Wall-clock | Fence | Verdict |
| --- | ---: | ---: | --- |
| `csv_150k` | 0.02s | 25.0s | PASS |
| `wide_profile_5kx512` | 0.53s | 30.0s | PASS |
| `fit_cv_rf` | 22.47s | 120.0s | PASS |
| `parallel_fit_njobs2` | 11.89s | 120.0s | PASS |
| `predict_150k` | 0.65s | 60.0s | PASS |
| `scatter_150k` | not measured | 30.0s | NOT RUN — matplotlib absent |
| `heatmap_64` | not measured | 30.0s | NOT RUN — matplotlib absent |

The fences are generous regression boundaries, not speed targets. The
two chart lanes stay unmeasured here because `matplotlib` is absent from
`/tmp/p34venv`; the report lists them under "Lanes not run" and no plot
timing is claimed.

Verification: `tests/test_phase4_performance.py` pins help-before-battery,
CLI `--help` exit 0 without rewriting the report, invalid option/lane
exit 2 with no lane run, `--lanes` + `--report` + skipped section,
`--fences` exit 1 only over-fence, default all-lane behavior, and RAM
context without psutil. `python3 tools/performance_benchmark.py --help`
exited 0 with usage/lane text (system Python, no battery run).

## 3. W-06 `SparseEfficiencyWarning` — profiled, third-party origin

Phase 4 item: profile the construction path and use LIL/COO construction
where the measured hot path benefits. Trace on the disconnected
three-blob fixture (`180 x 3`, `n_neighbors=8`) with
`warnings.simplefilter("error", SparseEfficiencyWarning)`:

```text
pharmaml/ml/manifold.py:223 manifold_embedding
  -> sklearn/manifold/_isomap.py:378 fit_transform
  -> sklearn/manifold/_isomap.py:283 _fit_transform
  -> sklearn/utils/graph.py:154 _fix_connected_components
  -> scipy/sparse/_index.py:174 csr_matrix.__setitem__
  -> scipy/sparse/_compressed.py:879 SparseEfficiencyWarning
```

`ml/manifold.py` constructs no sparse matrix; it passes the dense feature
matrix to `sklearn.manifold.Isomap`. The warning comes from sklearn's
`_fix_connected_components` adding edges to its own `csr_matrix` when the
neighbors graph is disconnected. Bounded profile on the same input:
24.9ms wall, 6 `SparseEfficiencyWarning` records (7 warnings total);
`cProfile` shows 15ms in `manifold_embedding`, 13ms in sklearn
`Isomap._fit_transform`, 4ms in `_fix_connected_components`, 3ms in
`KernelPCA.fit`. A connected `300 x 6` input ran in 23ms with zero
warnings.

There is no local sparse-construction hot path to rewrite safely; fixing
the warning would require patching sklearn internals or suppressing the
warning, and both are rejected. W-06 stays **CLASSIFIED** (third-party
performance advisory, left visible) and is considered profiled for Phase
4.

## 4. Findings register

| ID | Area | Finding | Status |
| --- | --- | --- | --- |
| P4-01 | Compute admission | `ComputeScheduler` set a 0 B RAM budget when optional psutil was absent, refusing every async job | **FIXED r762** — stdlib `/proc/meminfo`/cgroup/`sysconf` fallback; new tests; `tests/api/test_runs.py` 39 passed including both job-mode tests |
| P4-02 / R-08 | Performance benchmark CLI | `--help` ran the full battery, only `--fences` parsed, report always rewritten, missing-psutil RAM context misleading | **FIXED r762** — argparse help/`--lanes`/`--report`/`--fences`, honest skipped-lane section, stdlib RAM context; fresh 5/7-lane report |
| P4-03 / W-06 | `SparseEfficiencyWarning` | Warning location 3rd-party sklearn Isomap graph completion | **CLASSIFIED (third-party)** — bounded profile shows no local sparse construction path; warning left visible; no filter added |
| P4-04 | Parallelism memory clamp | `ml/parallelism.py` skipped the memory clamp and reported `available_bytes=None` when optional psutil was absent | **FIXED r763** — stdlib `utils.resources.available_memory_bytes` fallback; red-then-green pin; R763 parallel lane records `available_bytes=8226840576` |
| P4-05 | Admission coverage audit | Only 2 of 43 `JobManager.submit` sites pass `requested_workers` (ML train, DL train); all 43 default `expensive=True` on the 2-slot semaphore | **ACCEPTED COVERAGE LIMIT** — documented in §7.4; no endpoint contract changed this round |

## 5. Verification (fresh this round, temp venv `/tmp/p34venv`)

| Command | Result |
| --- | --- |
| `tests/test_phase4_performance.py` (red before fixes) | 8 failed, 1 deselected (`cli_help` subprocess test added to green run) in 0.53s |
| `tests/test_phase4_performance.py tests/test_compute_scheduler.py tests/api/test_compute_scheduler.py` | **23 passed in 3.39s** |
| `tests/api/test_runs.py` (includes both job-mode tests) | **39 passed in 22.02s** |
| `python3 tools/performance_benchmark.py --help` | exit 0, usage and lane list; no battery run, tracked report unchanged |
| Fresh bounded benchmark (5 of 7 lanes) | exit 0 in 41.15s wall; child peak RSS 0.435 GiB; all measured lanes inside fences; 2 chart lanes not run (no matplotlib) |
| W-06 bounded profile (`180 x 3` disconnected blobs, isomap) | 24.9ms; 6 `SparseEfficiencyWarning` records from sklearn `_fix_connected_components`; no local sparse construction |
| Final combined r762 run (17 files incl. Phase 4 + runs/job-mode + Phase 3 + docs/leakage/warning + manifold + architecture/hygiene/connection) | **677 passed in 76.15s** |

## 6. Honest boundary

- Phase 4 is finished for the measured Linux sandbox paths in §7; one
  measured run on a 4-CPU sandbox is a single-run baseline, not a
  release-hardware guarantee; no speedup is claimed.
- `matplotlib 3.10.9` was installed into `/tmp/p34venv` for r763, so
  the chart lanes and plotting test now run here (see §7.2-7.3).
- No GPU was present or probed (`nvidia-smi` absent); no GPU numbers.
- No Windows/Tauri/frozen-sidecar runtime, browser E2E, frontend
  Vitest/build, or full unit/API suite ran in this Linux sandbox.
- `PySide6`/`pytest-qt` and the optional `xgboost`/`lightgbm`/`catboost`
  packages are absent; the legacy GUI stress test and optional boosting
  parametrizations were not run.
- No warnings were suppressed; W-06 stays visible and third-party.

## 7. Phase 4 finish (r763) — remaining paths, chart lanes, stress suite

### 7.1 P4-04 parallelism memory fallback — fixed

Finding: `ml/parallelism.py::_virtual_memory_available()` returned
`None` when optional `psutil` was absent, so
`resolve_training_parallelism` kept its advisory at
`available_bytes=None` / `estimated_bytes=None` with the message
`psutil unavailable -- parallelism unclamped (best-effort)`. The
memory-aware clamp was silently disabled even though the repository
already has a stdlib cgroup/`/proc/meminfo` probe.

Fix: psutil remains the first probe; when it is absent, the function
now calls `pharmaml.utils.resources.available_memory_bytes()` (the
existing stdlib probe). It returns `None` only when both probes are
unusable. No new dependency; the architecture direction `ml -> utils`
is already allowed (other `ml` modules import `pharmaml.utils`).

Evidence: new pin in `tests/test_phase4_performance.py` failed before
the fix (`available_bytes None != 20 MiB`) and passes after. In the
fresh R763 report the parallel lane now records
`estimated_bytes=122880000 available_bytes=8226840576` (R762 recorded
`None`/`None`), with the same `executed=2` workers; no speedup is
claimed from this correctness fix.

### 7.2 Chart lanes measured (matplotlib 3.10.9)

Installed `matplotlib==3.10.9` (the version named in
`requirements.txt`) into `/tmp/p34venv`; import reports `3.10.9`.
Fresh full 7-lane run on the sandbox hardware above:

```bash
python tools/performance_benchmark.py \
  --report docs/QA/PART34_PHASE4_BENCHMARK_R763.md
```

Exit 0; wrapper wall 43.94s; child peak RSS 0.428 GiB. Committed report:
[`PART34_PHASE4_BENCHMARK_R763.md`](PART34_PHASE4_BENCHMARK_R763.md)
(header records base HEAD `48fce520`; the run used the r763 worktree):

| Lane | R763 wall-clock | R762 reference | Fence | Verdict |
| --- | ---: | ---: | ---: | --- |
| `csv_150k` | 0.03s | 0.02s | 25.0s | PASS |
| `wide_profile_5kx512` | 0.58s | 0.53s | 30.0s | PASS |
| `fit_cv_rf` | 23.04s | 22.47s | 120.0s | PASS |
| `parallel_fit_njobs2` | 11.69s | 11.89s | 120.0s | PASS |
| `predict_150k` | 0.68s | 0.65s | 60.0s | PASS |
| `scatter_150k` | 0.35s | not measured | 30.0s | PASS |
| `heatmap_64` | 0.09s | not measured | 30.0s | PASS |

The two chart lanes stayed unmeasured in R762 because matplotlib was
absent; both now pass inside their fences. Differences from R762 are
single-run jitter, not speed claims.

### 7.3 Large-data paths audit and stress run

Fresh stress suite without the legacy GUI test:

```bash
python -m pytest tests/test_stress_performance.py \
  -k "not stays_off_the_gui_thread" --durations=12 -q
```

Result: **9 passed, 1 deselected in 35.33s**. Slowest bounded lanes:
model fit+CV 16.70s, Excel 40k import 9.18s, CSV 150k import 3.75s,
150k scatter 1.47s, wide 5k×512 ops 1.04s, 64×64 heatmap 0.98s,
fingerprints 2k 0.96s, CSV roundtrip 0.87s, predict 150k 0.20s. All
are inside their generous stress budgets. The deselected test is the
legacy PySide6 GUI worker-responsiveness test; `PySide6`/`pytest-qt`
are absent and the supported UI is React/Tauri (not measured here).
`tests/test_md_plots.py::test_correlation_ligand_values_and_undefined_constant`
also passes now that matplotlib is installed.

Code-path audit (evidence in the files named):

| Path | Bounded behavior / limit | Evidence / status |
| --- | --- | --- |
| Dataset upload | `MAX_UPLOAD_BYTES = 64 MiB` per upload; reads cap+1 and rejects over-cap | `runtime/stores.py`; bounded |
| Artifact store | `MAX_ARTIFACT_TOTAL_BYTES = 256 MiB` live artifacts | `runtime/stores.py`; bounded |
| CSV progressive read | 50k-row chunks; chunks list then `pd.concat` (peak includes the concat copy); cooperative cancel raises before concat | `utils/io.py`; 150k import 3.75s, roundtrip 0.87s; accepted copy cost |
| Excel read | Whole workbook in memory by nature (openpyxl); no chunk streaming | `utils/io.py`; 40k×6 import 9.18s; documented limit |
| Wide descriptor ops | describe + 64-col corr + 128-col SVD on 5k×512 | benchmark 0.58s, stress 1.04s |
| Fingerprints | 2k valid molecules × 2048-bit Morgan | stress 0.96s |
| Fit/predict | CV fit, parallel n_jobs=2, 150k predict | stress 16.70s; benchmark fit 23.04s / parallel 11.69s / predict 0.68s |
| Plots | 150k scatter PNG; 64×64 heatmap PNG | stress 1.47s / 0.98s; benchmark 0.35s / 0.09s |

No further code change was needed for these bounded paths; the only
defect found was the parallelism admission fallback in §7.1.

### 7.4 Resource-admission coverage audit

Evidence: `grep -rIn "\\.submit(" src/pharmaml/api/routes src/pharmaml/application`
shows **43** `JobManager.submit` sites across 14 route files, and
`grep -rIn "requested_workers=" src/pharmaml/api/routes` shows **2**.

| Lane | Admission today |
| --- | --- |
| ML train async (`api/routes/ml.py:816`) | `expensive=True` slot + `ComputeScheduler.admit` with `requested_workers=req.n_jobs` and matrix-byte estimate; uses clamped workers |
| DL train async (`api/routes/dl.py:502`) | `expensive=True` slot + `ComputeScheduler.admit` with `requested_workers=1` and matrix-byte estimate |
| Other 41 async submit sites | `expensive=True` by default (0 `expensive=False` sites) → the 2-slot expensive semaphore only; they do not request worker/RAM budget from `ComputeScheduler` |
| Sync ML training | Uses the per-job `ml/parallelism` memory-aware clamp (now with stdlib fallback); does not draw a `ComputeScheduler` reservation because it does not pass through JobManager |
| Worker-death forensics | `ml/training._available_memory_probe` remains psutil-only; when absent the error message honestly says the memory probe is unavailable (observability only, not admission) |

The scheduler fallback now works without psutil; the per-job clamp also
works without psutil. Full admission for all 41 other heavy job lanes is
a documented coverage limit (P4-05, accepted for this phase; wiring it
would change behavior across endpoints without a failing case, so it is
left as a follow-up recommendation). Runtime cgroup detection covers
v2 + `/proc/meminfo` + POSIX `sysconf`; cgroup v1 and Windows without
psutil remain uncovered (the installer ships psutil).

### 7.5 Verification (fresh r763, temp venv `/tmp/p34venv`)

| Command | Result |
| --- | --- |
| `tests/test_phase4_performance.py -k parallelism_policy` (red before fix) | 1 failed in 0.28s (`available_bytes None != 20 MiB`) |
| `tests/test_phase4_performance.py tests/test_ml_parallelism_reproduction.py tests/api/test_ml_parallelism_safety.py` | 3 failed, 44 passed, 3 skipped in 58.80s — failures are only the optional `xgboost`/`lightgbm`/`catboost` extras absent from the venv |
| `tests/test_phase4_performance.py tests/api/test_ml_parallelism_safety.py tests/test_md_plots.py::test_correlation_ligand_values_and_undefined_constant` | **35 passed, 3 skipped in 37.12s** |
| Full 7-lane benchmark (`PART34_PHASE4_BENCHMARK_R763.md`) | exit 0 in 43.94s wall; child peak RSS 0.428 GiB; 7/7 lanes inside fences |
| Stress suite non-GUI (`tests/test_stress_performance.py -k "not stays_off_the_gui_thread"`) | **9 passed, 1 deselected in 35.33s** |
| Final combined r763 run (21 files incl. stress suite, parallelism/scheduler, runs/job-mode, Phase 3, docs/leakage/warning, manifold/plots, architecture/hygiene/connection; `-k "not boosting_and_forest_families and not stays_off_the_gui_thread"`) | **721 passed, 3 skipped, 5 deselected in 129.75s** |

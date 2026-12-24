# Part 34 Phase 4 — compute and performance audit (start, r762)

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

- This is the start of Phase 4, not its end: one measured run on a
  4-CPU sandbox is a single-run baseline, not a release-hardware
  guarantee; no speedup is claimed.
- `matplotlib` is absent from `/tmp/p34venv`, so the chart lanes and
  plotting tests are blocked here; the report marks them not run.
- No GPU was present or probed (`nvidia-smi` absent); no GPU numbers.
- No Windows/Tauri/frozen-sidecar runtime, browser E2E, frontend
  Vitest/build, or full unit/API suite ran in this Linux sandbox.
- No warnings were suppressed; W-06 stays visible and third-party.

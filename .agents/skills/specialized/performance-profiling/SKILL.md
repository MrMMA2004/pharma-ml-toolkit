---
name: performance-profiling
description: "Use when profiling or improving PharmaML CPU, memory, GPU, large-dataset, parallel, async job, database, or frontend performance. Requires measurement before claims and resource-aware limits. Do not use to launch expensive experiments or unbounded parallel workloads without checking available CPU, RAM, and GPU first."
license: MIT
compatibility: "PharmaML repository; Python 3.10+; uses repository tools and optional science dependencies"
metadata:
  source: pharma-ml-custom
  category: specialized
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Performance Profiling

Measure first, change one bottleneck at a time, and measure again.

## Resource Guard

Before any load test, record available CPU cores, RAM, and GPU memory. Bound
workers and batch sizes to available resources. Do not run unbounded parallel
scientific jobs or expensive full-dataset tuning to profile.

Suggested safe inspection commands:

- Linux: `nproc`, `free -h`, `nvidia-smi` (if present).
- Windows: `Get-CimInstance Win32_ComputerSystem`, Task Manager.
- Python profiling: `cProfile`, `tracemalloc`, `time.perf_counter` around
  bounded representative input.

## Targets

- Python: `pharmaml/ml/parallelism.py`, training/descriptor loops, job managers
  `api/jobs.py`, scheduler/budgets in `runtime/`, dataset import in `api/routes/datasets.py`.
- Scientific hot spots: feature generation (`chem/features.py`), model fitting
  (`ml/fitting.py`, `ml/training.py`), docking prep/run (`docking/`),
  MD reading (`md/readers.py`), PK/PD calculations (`pkpd/`).
- Async/WebSocket jobs: job queue latency, progress events, cancellation,
  memory growth across jobs.
- Database: SQLite queries/stores in `api/persistence.py`, `api/stores.py`,
  `api/routes/database.py`; measure query counts and indexes.
- Frontend: large tables/charts, React renders, bundle size, WebSocket
  updates; use React profiler or browser performance tools when available.

## Procedure

1. Define workload, input size, hardware, and success metric (time, peak RSS,
   CPU, GPU memory, query count, render time).
2. Capture baseline with a bounded script or focused benchmark. Store the
   command and environment so the result is reproducible.
3. Profile to locate the top bottleneck. Avoid speculative rewrites.
4. Propose a minimal change, keep scientific outputs identical, and re-measure
   on the same workload/hardware.
5. Check peak memory and failure behavior under the available RAM limit.
6. Report measured before/after with variance or single-run caveat. Never claim
   a speedup without measurement.

## Required Output

- Workload and resource envelope.
- Baseline and after measurements with commands.
- Bottleneck evidence and change summary.
- Regression/verification results and remaining limits.

## Verification

- Re-run focused correctness tests after optimization.
- Before/after measurement numbers come from actual runs.

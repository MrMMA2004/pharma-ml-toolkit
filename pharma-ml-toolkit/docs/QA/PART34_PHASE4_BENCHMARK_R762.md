# PERFORMANCE BASELINE — round 424 (part25 Phase 18 item 112)

Measured at HEAD `3ac2591f` by `tools/performance_benchmark.py` —
the dated baseline the stress-suite fences
(`tests/test_stress_performance.py`) reference. Fences are
generous regression boundaries (a 10x regression fails; normal
jitter does not), never speed claims.

## System context (disk/CPU/RAM)

| Fact | Reading |
| --- | --- |
| host | Linux 4.19.0-gvisor x86_64 |
| cpu | x86_64 x 4 logical |
| python | 3.12.3 |
| ram_total | 8.0 GiB |
| ram_available_at_start | 7.9 GiB |
| disk_free | 15.3 GiB of 20.0 GiB |

## Measured lanes

Measured 5 of 7 lanes.

| Lane | Workload | Wall-clock | Fence | Verdict |
| --- | --- | ---: | ---: | --- |
| large CSV load | `csv_150k` | 0.02s | 25.0s | PASS |
| descriptor matrix | `wide_profile_5kx512` | 0.53s | 30.0s | PASS |
| model fit + CV (sequential) | `fit_cv_rf` | 22.47s | 120.0s | PASS |
| parallel models (n_jobs=2) | `parallel_fit_njobs2` | 11.89s | 120.0s | PASS |
| large prediction batch | `predict_150k` | 0.65s | 60.0s | PASS |

## Lanes not run

These lanes were not measured in this invocation — no result is claimed:

- `scatter_150k` (charts: scatter) — not measured in this invocation
- `heatmap_64` (charts: heatmap) — not measured in this invocation

## Detail

- pandas read_csv: 150000 rows x 4 cols
- describe + 64-col correlation + 128-col SVD on 5k x 512
- RandomForest(60) 5-fold CV, 4k x 64, n_jobs=1
- RandomForest(60) 5-fold CV, 4k x 64, n_jobs=2 (policy: requested=2 executed=2 estimated_bytes=None available_bytes=None)
- 150k-row predict batch through the fitted pipeline

Reproduce: `python tools/performance_benchmark.py --lanes csv_150k wide_profile_5kx512 fit_cv_rf parallel_fit_njobs2 predict_150k --report docs/QA/PART34_PHASE4_BENCHMARK_R762.md`

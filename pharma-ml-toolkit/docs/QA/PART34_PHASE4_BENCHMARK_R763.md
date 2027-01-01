# PERFORMANCE BASELINE — round 424 (part25 Phase 18 item 112)

Measured at HEAD `48fce520` by `tools/performance_benchmark.py` —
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

Measured 7 of 7 lanes.

| Lane | Workload | Wall-clock | Fence | Verdict |
| --- | --- | ---: | ---: | --- |
| large CSV load | `csv_150k` | 0.03s | 25.0s | PASS |
| descriptor matrix | `wide_profile_5kx512` | 0.58s | 30.0s | PASS |
| model fit + CV (sequential) | `fit_cv_rf` | 23.04s | 120.0s | PASS |
| parallel models (n_jobs=2) | `parallel_fit_njobs2` | 11.69s | 120.0s | PASS |
| large prediction batch | `predict_150k` | 0.68s | 60.0s | PASS |
| charts: scatter | `scatter_150k` | 0.35s | 30.0s | PASS |
| charts: heatmap | `heatmap_64` | 0.09s | 30.0s | PASS |

## Detail

- pandas read_csv: 150000 rows x 4 cols
- describe + 64-col correlation + 128-col SVD on 5k x 512
- RandomForest(60) 5-fold CV, 4k x 64, n_jobs=1
- RandomForest(60) 5-fold CV, 4k x 64, n_jobs=2 (policy: requested=2 executed=2 estimated_bytes=122880000 available_bytes=8226840576)
- 150k-row predict batch through the fitted pipeline
- 150k-point scatter -> PNG (Agg, 120 dpi)
- 64x64 heatmap -> PNG (Agg, 120 dpi)

Reproduce: `python tools/performance_benchmark.py --report docs/QA/PART34_PHASE4_BENCHMARK_R763.md`

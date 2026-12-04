# PERFORMANCE BASELINE — round 424 (part25 Phase 18 item 112)

Measured at HEAD `b70010be` by `tools/performance_benchmark.py` —
the dated baseline the stress-suite fences
(`tests/test_stress_performance.py`) reference. Fences are
generous regression boundaries (a 10x regression fails; normal
jitter does not), never speed claims.

## System context (disk/CPU/RAM)

| Fact | Reading |
| --- | --- |
| host | Linux 5.10.134-013.15.kangaroo.al8.x86_64 x86_64 |
| cpu | x86_64 x 2 logical |
| python | 3.12.16 |
| ram_total | 3.9 GiB |
| ram_available_at_start | 0.9 GiB |
| disk_free | 1.8 GiB of 9.8 GiB |

## Measured lanes

| Lane | Workload | Wall-clock | Fence | Verdict |
| --- | --- | ---: | ---: | --- |
| large CSV load | `csv_150k` | 0.05s | 25.0s | PASS |
| descriptor matrix | `wide_profile_5kx512` | 0.70s | 30.0s | PASS |
| model fit + CV (sequential) | `fit_cv_rf` | 38.18s | 120.0s | PASS |
| parallel models (n_jobs=2) | `parallel_fit_njobs2` | 26.45s | 120.0s | PASS |
| large prediction batch | `predict_150k` | 0.68s | 60.0s | PASS |
| charts: scatter | `scatter_150k` | 0.30s | 30.0s | PASS |
| charts: heatmap | `heatmap_64` | 0.07s | 30.0s | PASS |

## Detail

- pandas read_csv: 150000 rows x 4 cols
- describe + 64-col correlation + 128-col SVD on 5k x 512
- RandomForest(60) 5-fold CV, 4k x 64, n_jobs=1
- RandomForest(60) 5-fold CV, 4k x 64, n_jobs=2 (policy: requested=2 executed=2 estimated_bytes=122880000 available_bytes=865509376)
- 150k-row predict batch through the fitted pipeline
- 150k-point scatter -> PNG (Agg, 120 dpi)
- 64x64 heatmap -> PNG (Agg, 120 dpi)

Reproduce: `python tools/performance_benchmark.py`

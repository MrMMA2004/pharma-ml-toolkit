# Scientific ML Validation Checklist

- [ ] Task type and target(s) stated.
- [ ] Grouping unit identified (molecule/scaffold/cell line/time).
- [ ] Duplicates/leakage checked in and across splits.
- [ ] Learned transforms fit only on training partitions.
- [ ] Split method matches data dependence structure.
- [ ] Imbalance handling does not leak test samples.
- [ ] Metrics, calibration/uncertainty, and baseline reported.
- [ ] Cross-validation spread reported, not only best score.
- [ ] Seed/provenance/model+preprocessing persistence verified.
- [ ] Explainability and benchmarking use identical splits.

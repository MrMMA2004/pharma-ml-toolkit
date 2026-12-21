---
name: scientific-ml-validation
description: "Use when designing, reviewing, or changing ML/DL workflows in PharmaML: data leakage, preprocessing fit scope, cross-validation, feature selection, class imbalance, evaluation, tuning, reproducibility, model persistence, explainability, or benchmarks across classification, regression, clustering, semi-supervised, deep, and multi-response tasks. Do not use for pure UI or packaging changes."
license: MIT
compatibility: "PharmaML repository; Python 3.10+; uses repository tools and optional science dependencies"
metadata:
  source: pharma-ml-custom
  category: scientific
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Scientific ML Validation

High predictive scores are not evidence of generalization. Check the evaluation
design first.

## Repository Anchors

- Split and leakage controls: `pharmaml/ml/splits.py`, `split_audit.py`,
  `file_split_audit.py`, `scaffold_coverage.py`, `docs/DATA_SPLITTING.md`,
  `docs/LEAKAGE_AUDIT.md`, `tests/test_leakage.py`.
- Preprocessing and selection: `ml/preprocessing.py`, `ml/feature_selection.py`,
  `ml/fitting.py`, `ml/training.py`, `ml/heldout_partition.py`.
- Evaluation and reporting: `ml/evaluation.py`, `ml/calibration.py`,
  `ml/benchmark.py`, `ml/model_card.py`, `ml/persistence.py`,
  `ml/explain.py`, `ml/training_provenance.py`.
- Multi-response/deep/semi-supervised: `ml/multiresponse.py`, `ml/neural.py`,
  `ml/deepensemble.py`, `ml/semi_supervised.py`, `application/deep_learning.py`.

## Procedure

1. State task type (regression, classification, clustering, semi-supervised,
   deep, multi-response), target column(s), sample unit, and grouping unit
   (molecule, scaffold, cell line, patient/organism, time).
2. Audit leakage: duplicates, train/test overlap, target-derived features,
   group/scaffold crossing, temporal ordering, and normalization or imputation
   fitted outside the training fold.
3. Verify learned transforms (scaling, imputation, feature selection, encoding)
   fit inside each training partition only. Use pipeline or explicit fit logic.
4. Choose splitting appropriate to the data: random/stratified only when units
   are independent; scaffold/group/time-aware splits for chemistry, groups, or
   time series.
5. Check class imbalance handling does not resample across the test boundary.
6. Evaluate with task-appropriate metrics, calibration/uncertainty where used,
   and baselines. Report cross-validation spread, not only the best score.
7. Confirm reproducibility: fixed seeds where claimed, recorded provenance and
   versions, persisted model + preprocessing together, and explainability does
   not use held-out labels.
8. For benchmarks, compare on identical splits and report compute limits.

## Required Output

- Validation report: task, split design, leakage findings, metric table,
  uncertainty/calibration notes, reproducibility status.
- Evidence paths/tests for every checked control.
- Blocking risks before training or release.

## Verification

- Run leakage/split-focused tests, for example:
  `python3 -m pytest pharma-ml-toolkit/tests/test_leakage.py pharma-ml-toolkit/tests/test_data_splitting.py -q`
  (choose existing files).
- Never claim generalization from a single random split or in-sample score.

# Machine Learning / Deep Learning workflow capability parity

Date: 2026-12-28

## Purpose

ML and DL are separate scientific workflows, but several capabilities are
model-family agnostic and should be reusable across both. Reuse must preserve
the estimator's data contract and validation semantics; it must not imply that
a tabular method applies to graph, sequence, or image representations.

## Source-verified capability map

| Capability | Existing owner | Destination / shared behavior | Status and boundary |
|---|---|---|---|
| Leakage-aware Top-K feature selection | ML `FeatureSelectionLane`, `POST /api/v1/ml/feature-selection` | DL → Preprocess (tabular datasets) | Connected in this branch. The panel reports fold-aware selection; it does not mutate the registered dataset or silently change DL input columns. |
| Hyperparameter optimization | DL and ML training routes | Both workflows | Already share `pharmaml.ml.hpo.HPOStudy`. DL exposes a bounded custom search space with TPE/random sampling; ML currently uses each estimator registry's parameter grid. Do not fork the HPO engine. |
| Trained-model registry and prediction | ML session model store and `POST /api/v1/ml/predict` | Both workflows | Already shared for compatible tabular estimators. DL graph models retain their dedicated graph prediction route because their input contract differs. |
| Conformal prediction / coverage diagnostics | `/api/v1/model-evaluation/*` | ML and DL trained models | Backend explicitly accepts models trained by either `/api/v1/ml/train` or `/api/v1/dl/train`. Keep calibration rows independent of model-training rows; empirical coverage is not the formal guarantee. |
| Model report / artifact persistence | ML report and artifact routes | ML and DL trained models | Existing shared persistence/reporting path; do not create a second model store or duplicate prediction route. |
| Per-epoch loss monitoring | DL training telemetry | ML | Not directly portable: most classical estimators do not expose a compatible epoch history. Reuse generic chart primitives, not fabricated epoch curves. |
| SHAP explainability | ML SHAP route | Tabular DL | Not currently supported by the SHAP engine: its route uses tree explainers and explicitly refuses torch networks. A separate gradient/permutation attribution engine with model-family-specific validation is needed before exposing this in DL. |
| CV model comparison | ML cross-validation lane | DL | DL's current train path reports a validation carve and explicitly carries no CV scores. Do not place DL models in CV-ranked comparisons until a leakage-safe DL CV protocol exists. |
| GPU/device selection | DL device selector | ML | Not a direct UI transplant: the classical ML train request has no device parameter, and GPU availability is estimator-specific. Only add this after the ML API and estimator capability registry support it. |

## Implemented in this increment

The existing ML feature-selection lane is mounted in the DL Preprocess stage
when a registered dataset is selected. It retains the existing four methods:

- `f_classif` and `mutual_info`: supervised selection performed within CV
  folds by the backend.
- `variance` and `redundancy`: unsupervised diagnostics that do not claim
  predictive relevance.

The lane is intentionally scoped to tabular feature matrices. It is not shown
as a graph/sequence/image feature selector. The result is a diagnostic
recommendation only: users must create/select a derived dataset with the
chosen columns before DL training. This avoids implying that the current
`DLTrainRequest` accepts a feature-column mask; it does not.

## Next implementation priorities

1. **DL tabular explainability:** add a validated permutation or gradient
   attribution path for supported torch tabular models; keep GNN explainers
   specific to graph inputs and retain explicit refusal for unsupported
   architectures.
2. **DL cross-validation:** introduce fold-aware training with per-fold
   isolation of preprocessing, tuning, and early stopping. Only then surface
   fold metrics in the shared model comparison view.
3. **Shared experiment configuration:** factor common split/seed/metric
   contracts into typed shared frontend modules while retaining different
   model-specific controls.
4. **Common evaluation panel:** extract the existing conformal workflow UI
   into a reusable component so it can be mounted in both ML and DL without
   duplicating its bounded column bridge or calibration/test separation.
5. **Cross-family comparison:** compare ML and DL models only on a common,
   explicitly defined held-out dataset and metric contract; do not compare
   ML CV means with DL validation scores as if they were equivalent.

## Verification boundary

The feature-selection UI is wired to the existing ML service and backend
endpoint; no backend behavior or request schema was changed. A frontend
plumbing regression test was added. This connector session cannot execute
Vitest, TypeScript, browser, Python, or native desktop acceptance; CI remains
the required verification gate.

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
| Hyperparameter optimization | ML `train_model` / `GridSearchCV`; DL `tune_tabular_network` / `HPOStudy` | Both workflows, with distinct search protocols | Both expose hyperparameter search, but they do **not** currently share one execution engine: classical ML evaluates registry `param_grid` values with scikit-learn `GridSearchCV`; DL validates a network-specific bounded search space and runs TPE/random trials through `pharmaml.ml.hpo.HPOStudy`. Keep this distinction explicit; a future shared adapter may normalize progress, cancellation and provenance, but must not erase the search-space or scoring differences. |
| Nested validation | `pharmaml.ml.validation_workbench.nested_ridge_validation`; `pharmaml.ml.nested_classification.nested_logistic_validation`; `POST /api/v1/ml/nested-validation` | ML → Configure Split / CV | Connected for Ridge regression and logistic classification only. Inner-fold tuning is nested inside outer training folds; optional GroupKFold prevents group overlap. It is not yet a general estimator registry or DL nested-CV path. |
| Trained-model registry and prediction | ML session model store and `POST /api/v1/ml/predict` | Both workflows | Already shared for compatible tabular estimators. DL graph models retain their dedicated graph prediction route because their input contract differs. |
| Conformal prediction / coverage diagnostics | `/api/v1/model-evaluation/*`, shared `ConformalEvaluationLane` | ML Explainability and DL Evaluate | Connected to both workflows. The shared UI excludes the recorded training dataset, requires an independence attestation, obtains aligned columns in one batch, and partitions eligible rows into disjoint seeded calibration/test subsets. The backend accepts both ML- and DL-trained tabular estimators. |
| Model report / artifact persistence | ML report and artifact routes | ML and DL trained models | Existing shared persistence/reporting path; do not create a second model store or duplicate prediction route. |
| Per-epoch loss monitoring | DL training telemetry | ML | Not directly portable: most classical estimators do not expose a compatible epoch history. Reuse generic chart primitives, not fabricated epoch curves. |
| SHAP and local attribution | ML SHAP route; shared Integrated Gradients component and `POST /api/v1/ml/integrated-gradients` | ML + DL tabular Torch | SHAP remains limited to supported tree estimators. The shared Integrated Gradients lane is mounted in both ML → Explainability and DL → Evaluate for the six supervised tabular Torch families. Graph, sequence-CNN, D-MPNN and autoencoder families remain outside this tabular IG route and retain representation-specific explanation paths. |
| Model-output sensitivity / feature permutation | `pharmaml.ml.xai.feature_permutation`, `POST /api/v1/ml/feature-permutation`, shared `ModelOutputSensitivityLane` | ML → Explainability and DL → Evaluate | Connected to both for compatible tabular regression/classification models. It is label-free output sensitivity, not accuracy/performance importance or a causal effect; graph, sequence and autoencoder families are refused. |
| Cross-validation | Fixed-configuration ML-CV (`ml.cross_validation`) and DL-CV (`dl.cross_validation`) | Both → Evaluate | Both use the same split generator, provenance hashes, sklearn scorer contract and RunStore. Cross-family comparison is permitted only for completed fixed-configuration CV runs with matching dataset content, target, feature order, exact fold membership and metric implementation. ML training/GridSearchCV selection scores remain a separate protocol and are not mixed with fixed-CV scores. |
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

1. **Generalized nested model selection:** ML now exposes
   `MLNestedValidationLane` through `POST /api/v1/ml/nested-validation`,
   reusing the existing nested Ridge-regression and logistic-classification
   engines. The lane uses inner-fold tuning inside each outer training fold,
   supports optional group-disjoint folds, and runs as a single-worker managed
   job. Its current scope is deliberately limited to those two estimators,
   fixed alpha/C grids, at most 200 features and 10,000 rows; it is not a
   generic registry-model nested-CV engine. DL still has no nested CV. The
   next step is to generalize fold-local inner HPO across compatible registry
   estimators and DL without comparing ML GridSearchCV selection scores or DL
   tune-holdout scores with fixed-configuration CV estimates.
2. **Shared experiment configuration:** factor common split/seed/metric
   contracts into typed shared frontend modules while retaining model-specific
   controls and explicit representation boundaries.
3. **HPO observability parity:** align trial progress, cancellation summaries,
   trial-table fields and provenance across ML GridSearchCV and DL HPOStudy
   without implying that their search spaces or optimizers are identical.
4. **Conformal robustness:** add explicit scaffold/group-aware calibration/test
   partitioning where the domain supports it, and record the selected split
   design in evaluation provenance. The current shared panel uses a seeded
   random partition and explicitly states the exchangeability assumption.

## Additional audit correction

The repository already contains reusable `ConformalEvaluationLane` and
`ModelOutputSensitivityLane` components. Both are mounted in the ML
Explainability stage and in the DL prediction/evaluation stage. The first
connector-side draft briefly created a duplicate DL conformal component; it was
removed before completion. The shared component is the correct implementation
and should remain the single source of truth.

## Verification boundary

The feature-selection UI is wired to the existing ML service and backend
endpoint; no backend behavior or request schema was changed. A frontend
plumbing regression test was added. This connector session cannot execute
Vitest, TypeScript, browser, Python, or native desktop acceptance; CI remains
the required verification gate.


## Independent-data conformal workflow (r775)

The conformal panel is now a shared frontend component mounted in both ML
(Explainability & Uncertainty) and DL (Evaluate). The previous ML panel pulled
calibration and test rows from the model's own training dataset. That violated
the backend's documented calibration boundary, so the old path was removed.

The shared panel now:
- excludes the dataset ID stored on the trained model from the calibration/test
  dataset selector;
- requires an explicit user attestation that the selected dataset was not used
  for fitting, tuning, feature selection, or prior model selection and does not
  duplicate training observations;
- requests the model's exact ordered feature columns, one observed target
  column, and an optional SMILES column through one aligned batch-column read;
- filters rows with missing/non-numeric features or missing targets, then
  applies a deterministic seeded shuffle and partitions non-overlapping rows
  into calibration and test subsets;
- mirrors the backend bounds (2–2000 calibration rows; 1–1000 test rows) and
  reports rows skipped, available, sampled, and whether source truncation
  occurred;
- uses the same service and strict response parsers for regression intervals
  and classification prediction sets, regardless of whether the model was
  trained in ML or tabular DL.

Scientific boundary: excluding the exact training dataset ID is necessary but
not sufficient to prove independence. The app cannot detect duplicate or
derived datasets under different IDs, indirect leakage through feature/model
selection, or non-exchangeable sampling. The attestation and warning make this
limitation explicit. The seeded random partition creates disjoint calibration
and test subsets, but it does not establish exchangeability or remove
distribution shift. Empirical test coverage remains an empirical estimate,
not the conformal finite-sample guarantee.


## Cross-workflow model-output sensitivity (r776)

The existing `pharmaml.ml.xai.feature_permutation` engine supports fitted
estimators that expose `predict` or `predict_proba`, including compatible
classical sklearn and tabular Torch estimators. It is now exposed through
`POST /api/v1/ml/feature-permutation` and a shared
`ModelOutputSensitivityLane` mounted in ML → Explainability and DL → Evaluate.

The request is bounded (2–256 input rows, 1–10 permutation repeats, at most
64 selected model features). A wider descriptor model requires the user to
select exact feature names; the UI does not arbitrarily choose the first
columns. The route samples source row indices before converting any values
to a NumPy matrix, so the input matrix materialized for the scoring run is
bounded by the requested row cap. It preserves the model's full ordered
input-feature contract and permutes only the requested feature indices.
Missing/non-finite rows within the bounded sample are excluded and counted
separately from source rows that were not sampled. Classifiers must expose `predict_proba`, and the chosen
probability output index follows the estimator's class order. Graph, sequence
CNN, and autoencoder representations are rejected by this tabular route;
GNN models retain their graph-specific explanation lane.

Interpretation boundary: the score is the change in mean selected model
output after shuffling one column. A positive signed drop means that the
mean output fell; a negative value means it rose. This calculation uses no
true target labels and does not measure held-out accuracy, R², AUC, or any
other predictive-performance metric. It is not a causal effect. Correlated
features and interactions can distribute or distort the measured change.
The dataset controls the input distribution only; results should not be
presented as causal or as a ranking of biological drivers.


### Bounded materialization refinement

The permutation route now samples source row indices before materializing
numeric values. The response distinguishes:

- `n_rows_available`: rows in the selected registered source dataset;
- `n_rows_sampled`: rows selected by the seeded bounded sampler;
- `n_rows_complete`: sampled rows whose full model input vector is finite;
- `n_rows_skipped`: sampled rows with at least one missing/non-finite input;
- `n_samples`: complete rows actually used by the permutation engine.

The contract enforces
`n_rows_sampled <= n_rows_available` and
`n_rows_complete + n_rows_skipped = n_rows_sampled`.
This keeps the memory bound meaningful for wide descriptor frames instead
of converting the complete dataset before applying the row cap.


## Local Integrated Gradients for tabular Torch (PR #113)

The public XAI hub now dispatches `integrated_gradients` to an autograd
adapter when the fitted estimator is one of the six supervised tabular Torch
families: DeepMLP, ResidualMLP and TabularTransformer classifiers/regressors.
The existing NumPy LayerStack implementation remains the path for the NumPy
neural estimators. This is a model-family-aware dispatch, not a generic
`predict` gradient approximation.

The DL Evaluate stage mounts a dedicated `IntegratedGradientsLane` and calls
`POST /api/v1/ml/integrated-gradients`. It accepts a zero-based row position,
2–256 integration steps, a seed, and one selected output. The reference can
be either:
- the feature-wise median of a seeded, bounded sample (2–512 rows; at least
  two complete rows are required); or
- zero in the original feature units.

The adapter differentiates the model's public output contract. Classifiers
attribute the selected `predict_proba` column in `classes_` order.
Regressors attribute `predict` after the fitted target inverse-scaling, so
the output and attributions are in the original target units rather than
internal z-scores. The completeness residual is
`f(x) - f(baseline) - sum(attributions)`; it is a numerical integration
diagnostic, not predictive performance.

Chemical interpretation boundary: the straight-line path and feature-wise
median baseline live in descriptor/fingerprint space. Intermediate vectors
may leave the valid molecular manifold and need not correspond to a real
molecule; the result is not a molecular perturbation, counterfactual or causal
effect. A feature attribution therefore describes the fitted model's local
tabular response, not a change to a chemical structure.

The tabular route is bounded to 4,096 model inputs and refuses graph,
sequence-CNN, D-MPNN, autoencoder, sklearn and unsupported models. These
families have different input representations or output semantics and must
not be coerced into a flat tabular gradient route. GNN edge explanations
remain on `/api/v1/dl/gnn-explain`; tree SHAP remains on the existing ML SHAP
route. Integrated Gradients is local and baseline-dependent: it explains the
difference between one row and one reference, does not consume labels, and
does not establish causality or feature importance on an independent test set.

The DL prediction/evaluation stage's model-output permutation sensitivity is
still distinct: it measures label-free changes in mean output after feature
shuffling, whereas Integrated Gradients integrates local derivatives along
a path. Neither result should be described as a held-out accuracy metric or
as a causal biological driver.


## DL hyperparameter-search score boundary

The DL tune lane uses one seeded random holdout to compare candidate
configurations. Its `best_score` is therefore a **hyperparameter-selection
score**, not an unbiased estimate of final generalization: the same holdout
participates in selecting among the trials. The selected estimator is then
refit on the complete source dataset. The API reports the objective split
sizes and score role, but deliberately does not rescore that refitted model
on the same rows. Use a separate untouched test set or a properly nested
validation design for final performance assessment. The DL model registry
continues to mark CV fields as unavailable rather than fabricating CV scores.


## Typed DL training response contract

The synchronous `POST /api/v1/dl/train` response is described by
`DLTrainSyncResponse`. Its optional `tune` payload uses the typed
`DLTuneReportResponse` and includes the score role plus the seeded objective
split dimensions. Fixed-configuration fits serialize `tune: null`.

The managed-job submission response is described by `DLTrainJobResponse`.
The completed job payload is retrieved through the generic jobs result
endpoint, whose result schema remains job-category agnostic. The DL client
therefore keeps a strict runtime parser for that result payload and uses the
same generated `DLTuneReportResponse` contract for the nested `tune` block.
This distinction avoids claiming that a generic job-result endpoint has a
DL-specific static response schema.



## Shared Integrated Gradients in ML and DL

The same `IntegratedGradientsLane` now appears in ML → Explainability and
DL → Evaluate. Both use `POST /api/v1/ml/integrated-gradients` and the same
strict client parser. The result relay is wired into the ML Explainability
stage's existing table/export surface; it is not duplicated as a second
attribution engine. This path is limited to the six supervised tabular Torch
estimators. The ML SHAP route remains a separate tree-explanation method, and
graph, sequence-CNN, D-MPNN and autoencoder models are not coerced into this
route.

## Fold-isolated ML cross-validation

The `POST /api/v1/ml/cross-validation` endpoint evaluates a fixed classical
estimator configuration across 2–10 outer folds. The Evaluate stage uses the
selected ML model's estimator family and saved parameter configuration as
inputs, then refits a fresh estimator in each fold; it does not score the
already-fitted model object. The default split is stratified for classification
and shuffled K-Fold for regression. Group K-Fold requires an explicit metadata
column; scaffold K-Fold requires an explicit SMILES column and keeps
Bemis–Murcko groups intact.

When preprocessing is enabled, categorical encoding, imputation and scaling
are fitted inside each outer training fold only. The validation fold is used
only for scoring. The engine executes folds sequentially with one active
estimator to constrain peak memory and supports cooperative cancellation at
fold boundaries. Group/scaffold leakage is checked explicitly, and
classification splits that omit a class from either side are refused.

Classification reports the configured primary scorer plus accuracy, balanced
accuracy, macro precision, macro recall and macro F1. Regression reports the
primary negative-RMSE scorer plus R², MAE and RMSE. The API returns per-fold
metrics, sample counts, fit duration, mean and sample standard deviation.
The Studio Evaluate stage renders those results and provides a per-metric
fold chart plus the existing tabular download.

The saved parameter set is fixed throughout the evaluation. When it was
selected after inspecting these same folds, use nested CV for an unbiased
post-selection estimate. The endpoint does not perform hyperparameter search;
the training workflow's GridSearchCV score and this fixed-configuration
cross-validation score are different statistical quantities.

## Fold-isolated DL cross-validation

The `POST /api/v1/dl/cross-validation` endpoint evaluates a fixed tabular
Torch configuration across 2–10 outer folds. The default is stratified
folds for classification and shuffled KFold for regression. GroupKFold
requires an explicit metadata column; scaffold GroupKFold requires an
explicit nonblank SMILES column and keeps scaffold groups intact.

Every fold constructs a new estimator. Feature/target scaling and optional
early stopping are learned from that fold's outer training rows only. The
outer validation fold is used only for scoring. Classification training
and validation partitions must both contain the complete dataset class
set; the engine refuses a group/scaffold partition that omits a class
rather than calculating non-comparable fold metrics.

Fold execution is sequential with one active estimator to avoid multiplying
CPU/GPU memory use; temporary fold estimators are not registered in the
session model store. The Studio lane submits this operation as a managed job,
shows progress, supports cooperative cancellation, and transfers the
aggregate plus per-fold metric rows into the existing Evaluate-stage
visualization/download pipeline.

Classification reports accuracy, balanced accuracy, macro precision,
macro recall, and macro F1. Regression reports R², MAE, and RMSE. The result
includes per-fold metrics, sample counts, the mean and sample standard
deviation across folds, and the actual device/early-stopping summary.

Hyperparameter search is deliberately not included in this endpoint.
Selecting a configuration after inspecting these same fold scores and then
presenting those scores as an unbiased final estimate is selection bias;
use nested CV (inner selection inside each outer training fold) for that
question. The existing DL tune holdout remains a model-selection score and
is not interchangeable with CV performance.


## Fixed-configuration ML/DL cross-validation parity

The ML and DL Evaluate stages expose matching fixed-configuration CV
operations for tabular classification and regression. Both use the shared
`build_cv_provenance` contract and persist successful, failed and cancelled
runs in the existing `RunStore`. The backend comparison route accepts runs
only when the source dataset SHA-256, ordered feature hash, ordered target
hash, exact fold-membership fingerprint, training-row hash, task, metric
contract, metric implementation, metric direction and hyperparameter-selection
policy all match. This comparison is descriptive CV evidence, not an
untouched-test estimate and not proof of scientific superiority. ML
`ml.train`/GridSearchCV scores are not interchangeable with these
fixed-configuration CV scores.

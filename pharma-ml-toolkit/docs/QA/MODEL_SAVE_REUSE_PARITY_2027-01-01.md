# Trained-model save and reuse parity — 2027-01-01

## Scope

This change completes the shared trained-model lifecycle for the installed Studio without creating a second registry or changing the local-first architecture. The existing bounded `ModelStore`, persistence vault, model artifact export, and `ModelRegistry` remain the source of truth.

## Five implementation areas

### 1. Durable model storage and restart recovery

- The shared model store already persists registered estimators and their metadata through the runtime persistence vault.
- A regression test now trains a real `MultiResponseBundle`, closes the app, creates a new app against the same `data_dir`, and verifies that the model and its source dataset are recovered and can still predict.
- The test compares predictions before and after reopening with a strict numeric tolerance.

### 2. One registry for listing, export, import, and lifecycle management

- ML and DL continue to mount the same `ModelRegistry`; no parallel registry or model database was added.
- Existing listing, on-demand details, version derivation, digest-verified joblib export, model-card export, and bounded eviction remain in place.
- `POST /api/v1/ml/import` now accepts the typed `multiresponse-regression` bundle in addition to scalar classification/regression bundles.
- An imported model is registered as a normal session model with no fabricated training-dataset pairing.

### 3. Typed compatibility and dataset input validation

- Multi-response imports must deserialize to `MultiResponseBundle`; a generic estimator cannot claim the multi-response task.
- The ordered feature manifest must match the bundle's own ordered feature names. The target names must be present and unique.
- `POST /api/v1/multiresponse/predict` accepts exactly one source: explicit rows or a registered `dataset_id`.
- Dataset-backed prediction selects the bundle's ordered feature columns, leaves target/extra columns out of the estimator input, and preserves target order and per-target inverse scaling.
- Missing model features return a typed 422. Unknown datasets return 404. Datasets above the 500-row prediction bound are refused rather than silently truncated.
- The OpenAPI contract and generated TypeScript request type now express the optional `rows` / `dataset_id` alternatives.

### 4. Correct reuse routing in ML and DL

- The registry's Apply action dispatches scalar classification/regression models through `POST /api/v1/ml/predict`.
- Models with task `multiresponse-regression` dispatch through `POST /api/v1/multiresponse/predict` and present a bounded first-row summary with target labels.
- The selected dataset is always explicit; the original training dataset is not silently substituted.
- Specialized GNN, D-MPNN, sequence-CNN, and autoencoder model families are not sent through the generic tabular predictor. The generic Apply button is disabled for unsupported task families and the UI points to their dedicated inference workflow.
- Model-based AD and Williams require a scalar tabular classifier/regressor, its ordered feature schema, and its original registered training dataset. An imported bundle has no dataset pairing, so it cannot substitute a newly selected prediction batch as the training baseline; the UI disables these analyses with an explicit explanation. Data Drift similarly excludes imported models as model references; users can still choose the original registered dataset explicitly as a dataset reference.
- Both English and Persian locale dictionaries have the same new UI keys; no Persian-only application strings were added.

### 5. Installed Windows acceptance

The Windows installed-Studio acceptance runner now exercises the real Tauri/WebView2 process:

1. Train a multi-response model in the ML workspace using the visibly labelled synthetic demo.
2. Export the model through the shared Model Registry.
3. Save the `.joblib` through the native Windows Save dialog and compare the dialog evidence, file read-back, and SHA-256 digest.
4. Upload a new CSV with a compatible feature contract through the installed Datasets UI.
5. Import the saved bundle through the Model Registry and apply it to the new dataset.
6. Restart the installed Tauri host and backend sidecar with the same Studio data directory, then verify that the imported model and uploaded dataset still exist and prediction still succeeds.

## Verification boundaries

- Backend regression coverage is added for the dataset-backed feature contract, inline-vs-dataset parity, mutually exclusive input sources, missing features, the 500-row refusal, model artifact export/import, prediction parity after import, and persistence across app restart.
- Frontend component coverage is added for dispatching a multi-response model to the dedicated prediction route and rendering its target-aware result. The scalar Apply lane remains pinned by the existing tests.
- The installed acceptance extension is source-authored but must be confirmed by the Windows Release workflow on a real Windows runner. It has not been claimed as passed before that run completes.
- Hosted CI and installed-MSI execution are authoritative; repository connector operations do not execute the Python, TypeScript, or Windows GUI test suites locally.

## Security and compatibility notes

- `.joblib` and `.pkl` are pickle-based formats. Import only model files created by the toolkit or obtained from a fully trusted source; deserialization is not a sandbox.
- Version-skew warnings remain explicit.
- Imported models retain their ordered feature/target contract but do not claim access to the exporting machine's training dataset.
- No network model registry, remote inference dependency, microservice, or paid component was introduced.

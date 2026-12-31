# MASTER_PROMPT part37 — Phase 0 baseline and evidence map

**Status:** source/documentation baseline assembled; runtime freeze and performance evidence remain blocked.  
**Snapshot date:** 2026-12-31  
**Repository:** \`MrMMA2004/pharma-ml-toolkit\`  
**Working branch:** \`codex/part37-pharmaml-studio-execution\`  
**Snapshot commit:** \`d8bc66441855db810a7718a07f8a2d6ad169d256\`  
**Base branch at snapshot:** \`main\` at \`aeb00f5df7374e42d560007520d1b648e5ac2f0b\`  
**Application in scope:** \`pharma-ml-toolkit/\` — React/Vite + FastAPI sidecar + Tauri 2. The separate root Next.js application is out of scope.

## 1. Evidence rules and snapshot boundary

This is a source-backed Phase 0 inventory, not a claim that the desktop application has been exercised in this session. The snapshot was read from the GitHub tree and file APIs. The recursive Git tree returned **8,754 entries** with \`truncated=false\`; this is a tree-entry count, not a count of source files or lines. The branch was current with \`main\` after a non-forced merge of the two intervening main commits. The branch contains the previous HPO zero-objective correction and its regression tests.

Evidence labels used below:

- **Source-confirmed:** current code and current tests/contract files were inspected at the snapshot commit.
- **Existing automated coverage:** a test file exists and its assertions were inspected. This does not mean it ran in this session.
- **Freshly executed:** a current-session command or CI job completed and its output was read.
- **Not measured / blocked:** the required runtime, hardware, or execution evidence is absent. A source-level harness is not a substitute for running it.

**Execution limitation:** no local repository checkout or local project runtime was available in this session. The canonical Skill Router CLI, Python/pytest, Vitest, TypeScript build, browser acceptance, Tauri execution, and Windows hardware checks therefore were not run. Do not infer a clean worktree or a passing test suite from this source-only session.

### Freshly executed evidence in this session

| Check | Result | Interpretation |
|---|---|---|
| GitHub recursive tree at \`d8bc66441855db810a7718a07f8a2d6ad169d256\` | 8,754 entries; not truncated | Repository inventory only |
| Branch synchronization | Branch included current \`main\` through merge commit \`d8bc66441855db810a7718a07f8a2d6ad169d256\`; zero commits behind at snapshot | Remote ancestry checked; no local checkout claim |
| Skills ecosystem validation | Run [52869544139](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/52869544139) completed successfully on the snapshot commit | Skills structure/router/licence/security/adapters validation only |
| Main CI workflow on branch push | Run [52869533825](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/52869533825) concluded \`failure\`; the Jobs API returned **zero jobs** | No Python, frontend, or Windows test result was produced by that run; do not classify this as a test failure or a pass |
| v1.2.314 Windows Release | Run [52852490780](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/52852490780) is recorded in the R781 release closure as 34/34 steps successful | Release build/freeze/packaging evidence on its release tree; not a current Phase37 45-minute installed-app soak |

The R781 worklog records the published v1.2.314 EXE/MSI and the unsigned-by-default signing verdict. The clean-machine install, real certificate signing, and installed-app soak remain separate acceptance gates.

## 2. Current architecture map

| Responsibility | Current source of truth | Important boundary |
|---|---|---|
| Workspace navigation and order | \`frontend/src/app/workspaces.ts\`, \`frontend/src/features/workflows/definitions.ts\` | Ten workspaces remain; Visualization still occupies the final navigation slot |
| Workflow UI | \`frontend/src/features/<domain>/\` | Scientific owners keep their domain-specific compute and visualizations |
| API boundary | \`src/pharmaml/api/routes/\` | Request validation/auth/response envelopes live at the adapter boundary |
| Use cases | \`src/pharmaml/application/\` | Application orchestrates domain engines and runtime ports |
| Scientific engines | \`src/pharmaml/ml/\`, \`src/pharmaml/chem/\`, and domain packages | Do not reimplement algorithms in React or route modules |
| Managed work | \`src/pharmaml/runtime/jobs.py\` | ThreadPoolExecutor, cooperative cancellation, progress, result state, admission/release |
| Durable job/artifact/run state | \`src/pharmaml/runtime/persistence.py\`, \`runtime/stores.py\`, \`runtime/runs.py\` | SQLite + file vault in durable Studio mode; no parallel UI registry |
| Generic artifact client | \`frontend/src/services/artifacts/client.ts\` | List/view/delete/digest-verified download and export/import bundle contracts |
| Live resource view | \`src/pharmaml/api/routes/system.py\`, \`frontend/src/components/system/ResourceMonitor.tsx\` | Resource snapshot, compute-device and compute-scheduler capabilities |
| Installed Windows acceptance | \`frontend/scripts/installed-studio-acceptance.mjs\` | Attaches to the installed Tauri/WebView2 process; not a Vite/source-tree substitute |

The current JobManager implementation is already responsible for the core lifecycle. It records explicit QUEUED/RUNNING/COMPLETED/FAILED/CANCELLED states, marks callables without a \`cancel_event\` parameter as cancellation-unsupported, persists transitions when persistence is configured, prunes terminal in-memory job records beyond its 500-job bound, nulls completed Future references, and releases expensive slots and compute-scheduler admissions in \`finally\`. Its shutdown stops new admission, requests cooperative cancellation, and drains with a bound. These controls reduce likely leak surfaces, but do not prove a long-running installed process is leak-free.

## 3. Source-backed issue register

| ID / priority | Finding at this snapshot | Status | Evidence / next proof |
|---|---|---|---|
| P0-FREEZE — P0 | No current Phase37 reproduction or installed-process resource report is available in this session. The installed acceptance harness exists and contains explicit soak/resource assertions. | **BLOCKED — runtime proof** | Run it against the published/target installed Windows build with an isolated data directory and CDP-enabled WebView2. Preserve the full JSON report and process logs. Do not begin Phase 1 remediation from source inspection alone. |
| P1-HPO — P1 | Classical ML tuning and DL tuning are materially different protocols. Classical ML uses registry-grid \`GridSearchCV\`; tabular DL uses \`HPOStudy\` over a seeded 80/20 objective holdout, then refits on the full dataset. | **OPEN — parity design and integration** | Keep objectives/splits/metrics honest while aligning lifecycle, trial/report schema, cancellation, resume, provenance and user-facing status. No score-comparability claim is valid merely because both paths tune hyperparameters. |
| P1-VIZ — P1 | The seven-stage general-purpose Visualization workflow and its navigation entry still exist. No dedicated Results Explorer workspace identifier/page has replaced it. | **OPEN — migration not started** | Complete the one-for-one stage/operation/producer inventory, map every operation to Results Explorer or its owning workflow, then migrate behind contract and UI tests. Do not remove the existing page yet. |
| P1-GPU — P1 | Device discovery and resource reporting exist, but no compatible NVIDIA hardware execution evidence is available in this session. | **BLOCKED — hardware acceptance** | Run a real CUDA workload on a supported NVIDIA runner/device; capture device identity, driver/runtime, operation, memory/VRAM, duration, result parity and failure behavior. Capability discovery alone is not GPU execution. |
| P2-TOPK-JOB — P2 | \`FeatureSelectionLane\` submits the Top-K request with \`mode: "sync"\`, while the component also contains a job-result/useJob/cancel fallback branch. The UI's current route to that background branch is not established by the visible request mode. | **NEEDS TARGETED REACHABILITY TEST** | Either expose a deliberate job-mode option for larger selections or remove/justify the unreachable fallback. Verify the actual wire request and cancellation behavior rather than relying only on a mocked job-shaped response. |
| P2-TOPK-APPLY — P2 | The installed soak's Top-K helper validates the variance-selection report but does not invoke the “Create derived dataset” action. Backend and component tests cover the apply path separately. | **PARTIAL — installed acceptance gap** | Extend the installed acceptance path to apply the report, validate a new dataset ID/provenance, and prove the source dataset is unchanged. Keep descriptor catalog computation as a separate operation. |
| P2-DOC-HISTORY — P2 | Some older QA documents describe earlier source states and historical CI failures. | **GOVERNANCE RISK** | Use this baseline and the current source as authority; retain dated history but do not copy stale statements into current status. |

### Freeze hypothesis and evidence boundary

The R781 release closure records a successful Windows release pipeline, including the frozen-sidecar verification and installer build. The older Part36 ledger records an earlier shutdown failure; that failure is historical and must not be repeated as a current regression without reproduction. Neither statement replaces the Part37 installed-app soak. At this snapshot there is **no current 45-minute acceptance JSON**, no measured Top-K cycle count, and no current trend series for host/backend/WebView2 private bytes, handles, threads, JS heap, CPU, or free RAM.

## 4. Feature-selection and descriptor workflow map

These are three distinct operations. They must remain separate in the UI, API contracts, provenance, and acceptance tests.

| User operation | Frontend trace | Backend / engine trace | Data and safety contract |
|---|---|---|---|
| **Compute selected descriptors** | \`DescriptorCatalogPanel\` selects stable RDKit catalog IDs and calls \`onApplyColumns\`. \`DatasetsPage\` stores them as \`catalogColumns\`; the actual descriptor action calls \`chemistryApi.descriptors\`. | \`POST /api/v1/chemistry/descriptors\` → \`routes/chemistry.py::descriptors\` → \`_descriptors_body\` → descriptor engine. | Catalog Apply stages exact columns; it does not itself compute. The selected \`columns\` are included only for \`descriptor_set == "rdkit_all"\`. Sync/job API envelopes exist. |
| **Calculate Top-K report** | \`FeatureSelectionLane\` reads the selected dataset, k, method and CV, then calls \`mlApi.featureSelection\`. Current request literal is \`mode: "sync"\`. The UI renders the report and has a job/useJob/cancel fallback branch. | \`POST /api/v1/ml/feature-selection\` → \`FeatureSelectionRequest\` → fold-aware \`FoldAwareTopK\` / \`top_k_report\` in \`pharmaml.ml.feature_selection\`. | Supervised \`f_classif\` / \`mutual_info\` selection occurs inside each CV training fold; unsupervised \`variance\` / \`redundancy\` does not claim predictive relevance. k is validated, not silently clamped. This produces a report, not a dataset mutation. |
| **Apply selected features** | \`FeatureSelectionLane.applySelection\` calls \`datasetsApi.projectFeatures\`; \`MLPage.handleDerivedFeatureDataset\` prepends the returned dataset to the registry and selects it. | \`POST /api/v1/datasets/{dataset_id}/select-features\` → \`project_selected_features\` in \`routes/datasets.py\`. | Request binds to the report's source SHA-256. The route rejects stale hashes, missing target/task for apply, duplicate/unknown/non-feature columns, target selection and invalid CV semantics. It creates a separate immutable dataset with the exact user-selected feature order, preserving target, task, row order, missing cells and values; source remains unchanged. |

### Supporting evidence that exists (not freshly run)

- Engine and report: \`src/pharmaml/ml/feature_selection.py\`; unit tests: \`tests/test_ml_feature_selection.py\`.
- Top-K API: \`tests/api/test_ml_feature_selection.py\`.
- Derived projection: \`tests/api/test_dataset_feature_projection.py\` verifies source SHA binding, new dataset identity, explicit column order, preserved target/task/rows/values/missingness, source immutability and stale-hash refusal.
- UI: \`frontend/src/features/ml/__tests__/FeatureSelectionLane.test.tsx\` covers report/apply/result handoff and job-shaped result/cancellation branches; \`frontend/src/features/datasets/__tests__/DescriptorCatalogPanel.test.tsx\` covers catalog selection, estimate, exact RDKit IDs and fingerprint-selection refusal.
- Installed acceptance: \`frontend/scripts/installed-studio-acceptance.mjs::runTopKSmoke\` currently runs the variance report and checks its response/frequency table. It does not call the derived-dataset apply route. The repeated fingerprint run and report-only Top-K smoke are not proof of the full “select → apply → train on derived dataset” workflow.

## 5. HPO control-flow and parity map

| Workflow | Entry point | Search protocol | Validation / score semantics | Persistence and lifecycle |
|---|---|---|---|---|
| Classical ML | \`POST /api/v1/ml/train\` → \`_ml_train_body\` → \`pharmaml.ml.training.train_model\` | \`sklearn.model_selection.GridSearchCV\` over the selected model registry's grid after removing explicitly pinned parameters. Uses the workflow's preprocessing pipeline, fold splits, scorer and resolved n_jobs budget. | Winning parameter combination is refit through the sklearn search; per-fold scores are read from \`cv_results_\` and incorporated in the training result/run record. | The API supports managed job and sync modes. ML train lineage records dataset/feature hashes, preprocessing, requested/best parameters/search space, seed, CV protocol/fold fingerprints, split, evaluation, environment, toolkit version and job reference. |
| Tabular DL | \`POST /api/v1/dl/train\` with \`tune=true\` → \`tune_tabular_network\` in \`pharmaml.application.deep_learning\` | \`HPOStudy\` with TPE or random sampling over the network-specific \`SearchSpace\`; each trial fits the training partition and scores the objective holdout. | A seeded permutation creates one 80/20 objective holdout. Repeated trials select against that same holdout; the code explicitly warns that the best score is a hyperparameter-selection score, not an unbiased generalization estimate. The selected model is then refit on all rows. | Managed jobs report per-trial progress; cancellation is checked between trials; the winner is registered in the model store. This tabular-DL search body does not currently pass a checkpoint directory to HPOStudy for resumable trial-state recovery. |
| Shared HPO primitive | \`pharmaml.ml.hpo.HPOStudy\` / \`TPEOptimizer\` | Shared TPE/random trial sampler and state representation, used by DL and other HPO paths. | Minimize-objective convention internally; external score direction must be stated by each caller. | The current branch fixes zero-valued-objective handling in best-trial ordering and result conversion. Regression tests were added, but have not run in this session. |

**Parity decision for subsequent phases:** unify shared behavior and telemetry, not the scientific protocols. The common contract should expose workflow family, objective name/direction, metric, split/CV protocol, search space, completed/failed/pruned trials, best parameters, score meaning, seed, environment, provenance, cancellation/resume capabilities and honest result limitations. Classical CV and DL objective-holdout scores must remain labeled differently and must not be compared as if they were the same evaluation design.

The branch's zero-objective patch uses explicit \`None\` checks in RandomSampler best selection, TPE ordering, cancellation partial reports and final TuneReport conversion. \`tests/test_hpo.py\` and \`tests/test_hpo_resumability.py\` were updated, but pytest has not run here.

## 6. Visualization: current seven-stage inventory

Source: \`frontend/src/features/visualization/VisualizationPage.tsx\`, \`VIZ_STAGES\`. The labels remain in the live page and workflow registry.

| # | Stage ID / label | Current behavior | Results Explorer disposition |
|---:|---|---|---|
| 1 | \`select-source\` — Select Dataset/Analysis Result | Select a registered dataset or an existing analysis artifact; registry access is through the shared artifact client and dataset column bridge. | **Move** source discovery/filtering and explicit source binding here. Preserve dataset/artifact/run IDs and the selected source SHA/digest. |
| 2 | \`choose-visualization\` — Choose Visualization | Read the real visualization catalog and choose a general-purpose plot/table/report family. | **Move** generic visualization choice. Domain-specific charts and pose/learning diagnostics remain in their producing workflow. |
| 3 | \`variables\` — Variables | Map available source columns to plot roles and validate required fields. | **Move** generic variable mapping, with field constraints sourced from the real catalog/endpoint validation. |
| 4 | \`generate\` — Generate | Generate stat/interactive/table/report output; report jobs use JobManager and the completed REST job result, with cancellation and progress. | **Move** generic result generation. Keep specialized analyses and scientific computation at their owning workflow. |
| 5 | \`inspect\` — Inspect | Inspect generated result/metadata and result content. | **Move** artifact detail, metadata, preview, provenance and digest status; retain domain-specific inspection panels in owners. |
| 6 | \`compare\` — Compare | Compare local result artifacts and provide a separate cross-workflow comparison that requires at least two distinct workflow IDs; a single workflow is refused as non-comparable. | **Move** generic cross-workflow comparison and its refusal/comparability verdict. Keep comparisons whose scientific method belongs to a domain workflow in that workflow. |
| 7 | \`export\` — Export | Export tables/reports and download stored artifacts through the digest-verified artifact service. | **Move** generic report/export/bundle/download. Preserve exact bytes, Content-Length, ETag/SHA-256 and honest local digest-verification status. |

The current workspace registry still has ten IDs and still includes \`visualization\`; no \`results-explorer\` ID is present at this snapshot. The current stage-coverage JSON is an existing generated baseline reporting 10 workflows, 110 producers, 147 operations, 106 PASS and 4 NOT_APPLICABLE. This snapshot did not rerun its builder or all corresponding UI tests.

### Results Explorer target and ownership rules

The destination should be a single results-facing workflow over the existing source-of-truth services, not a new database or copied registry:

1. **Discover:** use \`artifactsApi.list(filters)\` and \`artifactsApi.workflowSummary()\`; filters already support workflow, run, job, dataset, model and unowned records.
2. **Bind and validate source:** retain artifact_id/run_id/job_id/dataset_id/model_id, provenance and source digest. Do not clone or mutate the source record just to browse it.
3. **Inspect:** use the existing artifact view, metadata and download APIs; distinguish missing/unowned provenance and unavailable local SHA recomputation rather than inventing metadata.
4. **Compare:** require distinct workflow IDs for cross-workflow comparison; show explicit “not comparable” reasons where task, metric, split, unit, version or protocol differ. Never present a one-workflow gallery as cross-workflow evidence.
5. **Visualize:** general-purpose visualizations may consume selected results; domain-specific figures remain at their owners and are linked, not duplicated.
6. **Report/export:** use existing table/report/artifact/export-bundle services and digest-verified save flow.

The authoritative stores remain \`ArtifactStore\`, \`RunStore\`, \`JobManager\`, and their configured persistence. \`ArtifactStore\` has explicit in-memory caps (64 items / 256 MiB total) and durable-mode persistence; \`RunStore\` is bounded in memory and persists records through SQLite in durable mode; JobManager result REST retrieval is authoritative over transient WebSocket payloads. Migration must preserve these IDs, owners, lifecycles and digests. Do not remove the Visualization page/navigation until every stage and producer is mapped and the replacement's UI, API, export and ownership tests pass.

## 7. Freeze, lifecycle and resource telemetry map

| Surface | Current responsibility | What it does not prove |
|---|---|---|
| \`runtime/jobs.py::JobManager\` | ThreadPoolExecutor, explicit job states, cooperative cancel flag, progress events, REST result state, bounded terminal-job registry, Future-reference release, optional SQLite history | Does not prove a caller checks cancellation at every expensive native-code boundary; that requires workload tests |
| \`runtime/compute_scheduler.py\` | Admission budget for workers/matrix memory/workload/GPU-capable hint; admission released with job cleanup | Capability hints are not device execution |
| \`runtime/stores.py\` / \`runtime/persistence.py\` | Dataset/model/artifact stores; persistent SQLite + file vault when durable Studio data-dir mode is configured | A session record does not guarantee an artifact will never be evicted; store caps remain in force |
| \`runtime/runs.py\` | ExperimentRunRecord and bounded RunStore; scientific lineage includes dataset, features, algorithm, hyperparameters, seed, CV protocol, evaluation, environment and job link | Not every non-ML workflow is guaranteed to emit a run record |
| \`api/routes/system.py\` | \`/system/resources\`, \`/system/compute-devices\`, \`/system/compute-scheduler\` snapshots; GPU availability is nullable/explicit, not fabricated | Snapshot polling is not a multi-hour leak measurement |
| \`frontend/components/system/ResourceMonitor.tsx\` | One scheduled poll loop; skips polling while document is hidden; cleanup clears the next timer and guards stale state writes | The UI monitor does not itself prove process-private-memory/handle trends; one in-flight request may complete after effect cleanup |
| \`frontend/scripts/installed-studio-acceptance.mjs\` | Windows-only CDP connection to installed Tauri/WebView2; process snapshots for host/backend/WebView2 (PrivateBytes, handles, threads), system RAM/CPU and JS heap | The script has not run in this Phase37 session; no current JSON report exists |

### Installed acceptance contract found in source

The runner defaults to a 45-minute soak and 10-second sample interval. It visits workspace tabs every 30 seconds, runs fingerprint generation plus variance Top-K every two minutes, and runs a PK/PD ODE workload every ten minutes. A soak of at least 45 minutes requires at least 20 Top-K cycles. It samples Studio host, backend sidecar and WebView2 processes, system CPU/RAM and JS heap. Its thresholds include a 512 MiB minimum free-RAM floor; per-process private-memory ceilings (2 GiB host, 6 GiB backend, 4 GiB WebView2); >512 MiB private-memory growth rejection when there are enough samples; and >256 MiB JS heap growth rejection when enough heap samples exist.

**Acceptance gap:** \`runTopKSmoke\` currently checks the Top-K variance report and frequency table but does not apply the selected columns to register a derived dataset. The Windows soak therefore does not yet prove the complete Top-K → immutable derived dataset → downstream training journey. The backend API and component tests cover projection separately, but the installed end-to-end path must be added.

## 8. Test and performance baseline

### Existing test map (coverage exists; not executed in this session)

| Area | Current test files / gate |
|---|---|
| Top-K engine | \`tests/test_ml_feature_selection.py\` |
| Top-K API/job envelope | \`tests/api/test_ml_feature_selection.py\` |
| Immutable derived-feature projection | \`tests/api/test_dataset_feature_projection.py\` |
| Top-K component result/apply/job fallback | \`frontend/src/features/ml/__tests__/FeatureSelectionLane.test.tsx\` |
| Descriptor catalog and estimate/apply callback | \`frontend/src/features/datasets/__tests__/DescriptorCatalogPanel.test.tsx\` |
| HPO trial engine and adapters | \`tests/test_hpo.py\`; \`tests/test_hpo_resumability.py\` |
| Visualization backend/client/OpenAPI and workflow wiring | \`tests/test_visualization_workspace.py\` |
| Visualization compare and artifact UI | \`frontend/src/features/visualization/__tests__/VisualizationPage.comparison.test.tsx\`, \`VisualizationPage.test.tsx\`, and the remaining suites in that directory |
| Producer → stage-result → download coverage | \`tests/test_stage_coverage.py\`, \`docs/QA/STAGE_COVERAGE_STATUS.json\` (existing generated artifact; builder not run here) |
| Installed app, freeze, repeated workload and process metrics | \`frontend/scripts/installed-studio-acceptance.mjs\` (Windows-only; not executed here) |

### Performance measurements

No new latency, throughput, CPU, RSS/private-bytes, handles, threads, JS-heap slope, GPU VRAM/temperature, or repeated-workload measurements were taken for this snapshot. The existing \`docs/QA/PERFORMANCE_BASELINES.md\` is a historical R342 baseline; its desktop rows are explicitly NOT-MEASURED and must not be promoted to current Part37 numbers. The source monitor and acceptance runner define how to measure; they do not supply measurements by existing.

### Verification matrix

| Gate | This session |
|---|---|
| Source/route/test inventory | Inspected through GitHub source APIs |
| Canonical Skill Router CLI | **Not run** — no local checkout |
| Skill validation | **PASS** — run 52869544139 on snapshot SHA |
| HPO zero-score unit/resume regressions | **Not run** |
| ML/descriptor/derived-dataset API tests | **Not run** |
| Visualization Vitest / contracts | **Not run** |
| Full Python suite / ruff / mypy | **Not run** |
| Frontend Vitest / typecheck / build | **Not run** |
| Installed WebView2 browser smoke / native save dialog | **Not run** |
| 45-minute installed soak / 20 Top-K cycles | **Not run** |
| Windows clean-install / upgrade / host shutdown | **Not run in this session** |
| Real NVIDIA GPU workload / VRAM telemetry | **Not run; hardware unavailable** |

## 9. Phase gate verdict

**Phase 0: PARTIAL.** The repository/source map, feature-selection trace, HPO control-flow comparison, Visualization seven-stage inventory, Results Explorer ownership proposal, and test/measurement evidence boundary are documented here. The local checkout/router/test baseline and current installed-process freeze/resource reproduction were not available, so this is not a full Phase 0 runtime pass.

**Phase 1: BLOCKED.** Do not begin speculative cleanup or lifecycle refactoring until a current installed Windows run produces the repeatable workload and resource report. If the run fails, capture the failing operation, process identity, job state, API/event sequence and resource deltas before changing code. Then form a single root-cause hypothesis and add a failing regression test.

**Next permitted work after Phase 0 gate completion:** complete the installed-run baseline and reproduce the freeze; only then begin the ordered Phase1 investigation. Phase2 HPO parity, Phase3 full selection acceptance, Phase4 physical GPU validation, Phase5 Results Explorer migration and Phase6 integrated Windows QA/release remain open.

---

## Snapshot source object IDs

These are Git blob SHAs of the files inspected at the snapshot branch; they identify the evidence version but are not test results.

| Source | Blob SHA |
|---|---|
| \`FeatureSelectionLane.tsx\` | \`f2907dfe2be6b75cb600fce3e1ca6a643fab6435\` |
| \`feature_selection.py\` | \`bb2cadc7f608b1be11455d7a537f951a72992d9b\` |
| \`routes/ml.py\` | \`859da0b5acd0358db0f811d697dae9fa477e5327\` |
| \`routes/datasets.py\` | \`dcfa99fe83988b1e09a78db693b60760715ec9f4\` |
| \`routes/chemistry.py\` | \`d5fae50aed1aa7b81e640bdec385867a00ef206f\` |
| \`DatasetsPage.tsx\` | \`f1f243729dec1f0cdbe51d9974f561e61cbfc3ed\` |
| \`MLPage.tsx\` | \`ed347f1163581394f5a216887167791b7c9e7399\` |
| \`FeatureSelectionLane.test.tsx\` | \`d3e133cc64211257c4405db937d6c2c00ebc5593\` |
| \`test_dataset_feature_projection.py\` | \`5e48536ed6eea29b3b9c7871e78d9285d27c1e3f\` |
| \`test_hpo.py\` | \`c1b15b257f260bf9dea7f8e45f9a9c1a6b4ffa18\` |
| \`test_hpo_resumability.py\` | \`8a6ab9ba86137132034969748ca2b976734ba4d9\` |
| \`hpo.py\` | \`6008242c090e1b005b7ed04b82ecdba0f96e1bcc\` |
| \`training.py\` | \`f675d1c5a0a415e932e0504b25c1609033fd8d4e\` |
| \`application/deep_learning.py\` | \`50725ceb9758be3fd492628a5d81d5d219ff40f4\` |
| \`VisualizationPage.tsx\` | \`1eb330412a8922b50dc58f32a5ad738ac6514a0b\` |
| \`test_visualization_workspace.py\` | \`c5cf94073d4e80f780d465dfa1e30c9d59c1444a\` |
| \`runtime/jobs.py\` | \`195f21f0d36a3654e20fe67b43fa9919e5e4efa0\` |
| \`runtime/stores.py\` | \`867cfb9965e4ece5096a881eea4d647980f48b\` |
| \`runtime/runs.py\` | \`21c3de69684fb3d4f4f48d00b00681cd4fedc078\` |
| \`ResourceMonitor.tsx\` | \`3f022ab28caf6979a633299e396e828f010ecb38\` |
| \`routes/system.py\` | \`ddc5b224338ecf5a2f6d702f24704cf9069d592a\` |
| \`installed-studio-acceptance.mjs\` | \`045fab2f3a847362d59743faf16096753575632c\` |
| \`routes/artifacts.py\` | \`924179c5e3f01d510b54dcdaf945e65280f34014\` |
| \`artifacts/client.ts\` | \`d5be8bdec60c67e6b9724ef6b50d93d49582e118\` |
| \`workspaces.ts\` | \`937f647067a51f51973c5c3b042ab49185af271f\` |
| \`workflows/definitions.ts\` | \`4a02f47190f2f18572fcefb0a017a1270121bbe0\` |

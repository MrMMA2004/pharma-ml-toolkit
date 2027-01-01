# MASTER_PROMPT part37 — Phase 2: HPO parity

**Status:** source implemented and merged to `main` in r785; focused backend suites pass locally (2027-01-03); same-SHA hosted CI evidence pending.  
**Started:** 2027-01-01  
**Base:** `main` at `e74f24a9e4db4f66cfa0b2342cc8c93fe52fd171`  
**Working branch:** `feat/part37-phase2-hpo-parity-2027-01-01`  
**Application in scope:** `pharma-ml-toolkit/` (FastAPI + React/Vite + Tauri Studio).

## 1. Objective and non-goals

Establish one honest, testable HPO lifecycle and reporting contract across classical ML and tabular DL while preserving the scientific distinction between their evaluation protocols.

This phase does **not** replace classical `GridSearchCV` with the DL sampler, does not make objective-holdout scores comparable to cross-validation scores, and does not add a new HPO database or parallel job registry. Existing `HPOStudy`, `JobManager`, model/run/artifact stores and checkpoint infrastructure remain the authorities.

## 2. Source-backed baseline

Inspected at the base commit:

| Concern | Classical ML | Tabular DL | Phase 2 finding |
|---|---|---|---|
| Search engine | `train_model` uses registry-grid `GridSearchCV` after removing pinned parameters | `tune_tabular_network` uses `HPOStudy` with TPE/random | Keep distinct algorithms and search spaces; align outer lifecycle/report fields |
| Evaluation design | CV folds over the training pipeline; per-fold scores and aggregate statistics | One seeded random 80/20 objective holdout; each trial reuses it; winner refit on all rows | Non-negotiable semantic boundary; label separately |
| Metric direction | sklearn scorer is larger-is-better | `HPOStudy` is smaller-is-better and DL negates `estimator.score` | Expose original metric and direction, not only internal objective value |
| Trial report | `TuneReport` includes trial history and best result | `DLTuneReportResponse` includes trial rows, best params/score, sampler, seed and search echo | Normalize common fields without erasing workflow-specific fields |
| Cancellation | `tune_model` can raise `JobCancelled` with a partial `TuneReport` | checks cancellation between trials and raises `UseCaseCancelled`; no partial tune report is attached | DL partial-result semantics are missing |
| Resume | `tune_model(checkpoint_dir=...)` fingerprints config + data and persists trials plus sampler RNG state for bit-exact resume | `tune_tabular_network` constructs an in-memory `HPOStudy`; no checkpoint directory, fingerprint, or restore path is passed | DL resumability is a concrete parity gap |
| Provenance | ML training lineage records dataset/feature hashes, preprocessing, search space, seed, CV/fold fingerprints, split, evaluation and environment | DL tune response echoes seed/search and holdout row counts; it does not publish an equivalent HPO provenance block | Add explicit, typed provenance while retaining distinct split protocol |
| Execution | sync and managed-job modes | sync and managed-job modes | Preserve equivalent terminal states, progress and cancellation behavior |

Primary inspected sources:
- `src/pharmaml/ml/hpo.py` — `HPOStudy.capture_state/restore_state` and resumable `tune_model`.
- `src/pharmaml/ml/training.py` — classical ML training and lineage.
- `src/pharmaml/application/deep_learning.py` — `tune_tabular_network`.
- `src/pharmaml/api/routes/dl.py` — DL request/response models and job/sync adapter.
- `tests/test_hpo_resumability.py`, `tests/api/test_dl_tune.py`, and `tests/test_frontend_dl_tune.py`.

## 3. Implementation sequence

1. **Shared report vocabulary:** define stable common fields for workflow family, objective/metric name, external metric direction, internal objective direction, score role, search algorithm, seed, requested/completed/failed/pruned trial counts, best parameters, and protocol metadata. Preserve typed ML/DL-specific payloads and backwards compatibility.
2. **DL cancellation semantics:** preserve completed trial history and best-so-far selection report when cooperative cancellation occurs between trials. Do not register/refit a final model after cancellation.
3. **DL checkpoint/resume:** add durable checkpoints at trial boundaries using existing checkpoint primitives and complete `HPOStudy` state (including RNG state). Fingerprint network, constructor base parameters, search-space definition, sampler, seed, objective split, dataset contents and requested trial budget. Refuse stale or malformed checkpoints; never silently resume a different study.
4. **Provenance:** emit dataset digest, split indices/fingerprint (without exposing row-level data), network, metric, score role, search config, sampler, seed, package/runtime versions and checkpoint/resume status. Keep CV provenance and objective-holdout provenance distinguishable.
5. **UI and contract parity:** expose lifecycle/provenance/status consistently in ML and DL trial/result surfaces; preserve all existing labels that explain score meaning.
6. **Acceptance:** exact-resume parity, interrupted-prefix parity, stale-checkpoint refusal, cancellation partial-report behavior, API sync/job parity, OpenAPI/client type parity, UI tests and regression suite.

## 4. Scientific invariants

- Classical CV scores and DL objective-holdout scores are **not directly comparable**.
- The DL holdout is repeatedly queried during model selection. Its best score is a selection score, not an unbiased generalization estimate.
- The DL winner is refit on the full dataset; do not publish the same holdout as a post-refit test score.
- Resume must restore the sampler RNG state as well as trial history. Replaying history alone is not exact.
- Dataset/config mismatch must start a fresh study or fail explicitly; it must never produce a mixed-history report.
- Cancellation is cooperative and occurs between completed trials. Preserve the completed prefix; never claim the active trial was checkpointed if it was not.
- Timing fields are measurements and need not be bit-identical across resumed vs uninterrupted runs. Parameters, objective values, states, and best result must be bit-exact where deterministic inputs permit.

## 5. Acceptance gates

| Gate | Required evidence | Status |
|---|---|---|
| Shared HPO report/protocol contract | Unit + API schema + generated client type tests | IMPLEMENTED — CV and objective-holdout variants; generated OpenAPI/TypeScript artifacts refreshed at `c7615495`; CI verification pending |
| DL partial cancellation report | Cancel-after-N application and API result-handoff tests | IMPLEMENTED — CI PENDING |
| DL exact checkpoint resume | Interrupted/resumed study equals uninterrupted study for trial params/values/states and best result | IMPLEMENTED — CI PENDING |
| Stale checkpoint refusal | Changed dataset/config/space/sampler/seed/budget never reuses prior trials | IMPLEMENTED — CI PENDING |
| ML/DL score semantics | Tests prove CV vs holdout roles and direction metadata remain distinct | SOURCE AUDIT COMPLETE |
| Sync/job lifecycle parity | API tests for equivalent final reports and cancellation | PARTIAL — existing tests cover report and CANCELLED state separately |
| Frontend parity | Vitest page/client tests and typecheck | PARTIAL — Job Center and Run Lineage HPO report surfaces are connected; dedicated ML/DL tune-lane parity remains open |
| Runtime verification | Focused pytest, API suite, Studio frontend suite and same-SHA CI | PENDING — Actions are running/approval-gated; no local project runtime available |

## 6. Verification boundary

This audit was performed through GitHub source and workflow APIs. No local checkout or local Python/Node runtime was available, so the canonical Skill Router CLI, pytest, Vitest, typecheck and local build were not run. Source inspection is not test execution.

At the base commit, GitHub Actions run [53024871461](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/53024871461) had all reported jobs successful except **Studio Tauri (Windows compile)**. The Windows job built/froze the backend, compiled Tauri, and built the MSI; its installed acceptance step failed before the soak because the runner invocation omitted required restart-recovery arguments `--host-exe`, `--host-cwd`, and `--host-pid-file`. This is a separate Phase 1 acceptance-harness defect, not evidence against HPO. The skills validation run [53024871382](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/53024871382) succeeded.

No Phase 2 acceptance gate is claimed complete by this entry.


## Phase 2 implementation entry — tabular DL exact resume (2027-01-01)

**Source changes pushed; CI verification pending.** The tabular-DL application use case now writes the complete `HPOStudy` state at completed-trial boundaries using the existing `CheckpointManager` and registered `deep_learning_hpo` operation envelope.

- The checkpoint carries completed trial records **and** the sampler RNG state through `HPOStudy.capture_state()`; restore uses `restore_state()`.
- Checkpoint identity binds source dataset ID and a content fingerprint, the seeded 80/20 split fingerprint, network/task, base hyperparameters, search space, sampler, seed, objective direction and requested trial budget. The operation ID additionally binds the current `deep_learning.py` source fingerprint.
- Checkpoints are isolated by study fingerprint below the supplied checkpoint root (or the existing per-user default checkpoint directory). A config/code/data mismatch starts a fresh study; malformed/stale state is cleared so a higher-step checkpoint cannot mask the fresh prefix.
- Cancellation remains cooperative between completed trials. A cancelled search does not refit or register a final model; its completed prefix is available to a later matching invocation through the durable checkpoint.
- The scientific protocol is unchanged: fixed seeded 80/20 objective holdout, larger-is-better external metric represented internally as a minimized objective, final refit on all rows, and no post-refit score on the reused holdout.
- A new API-suite test file, `tests/api/test_dl_hpo_resumability.py`, proves the integration-level bit-exact restore, changed-dataset refusal, and operation registry proof pointer. The test has been pushed but no current CI job has completed it yet.

**Remaining in Phase 2:** partial cancellation report handoff through JobManager/API, typed HPO provenance and common report semantics, frontend parity, and same-SHA test/build/Windows evidence. Exact resume must remain UNVERIFIED until the API test and relevant suite complete successfully.


## Phase 2 follow-up — partial DL tune results on Stop (2027-01-01)

**Source changes pushed; CI verification pending.** Cooperative cancellation now carries the completed DL HPO trial prefix through the application/API boundary:

- `UseCaseCancelled` and runtime `CancelledJob` accept an optional `partial_results` payload.
- The DL tune use case returns a selection-only partial report (best-so-far parameters/score, completed trials, holdout semantics, sampler, seed and search echo) when cancelled between trials or after the final trial before full-data refit.
- The DL route facade preserves the payload while translating the application cancellation signal into `CancelledJob`.
- JobManager retains the JSON-safe partial payload within its existing result-byte budget. The job remains `CANCELLED`; no final model is registered or reported.
- `GET /api/v1/jobs/{job_id}` marks a retained partial as `result_ready` / `partial_result_ready`. The result endpoint returns `partial: true`; cancelled jobs without a partial continue returning 409, and evicted partial payloads return 410.
- The API regression test exercises cancellation-to-result handoff, while the application-level checkpoint test checks that the report includes exactly the two completed trials.

The new partial-report gate is not marked PASS until same-SHA API CI completes successfully.


## Phase 2 verification checkpoint — latest source revision

- Latest source change: commit `fff630f18513c50ce539e7c5077850915745b527` on the Phase 2 branch.
- Pull request: [#155](https://github.com/MrMMA2004/pharma-ml-toolkit/pull/155), open draft.
- Skills validation, CI, derived API/QA refresh and Windows Release workflows have been scheduled for the preceding implementation revision; they have not yet produced same-SHA results for this latest revision.
- The API suite includes the new exact-resume, changed-dataset and partial-cancellation handoff tests. Their presence in source is confirmed; execution remains pending.
- No local pytest, ruff, mypy, Vitest, typecheck or build was run because this session has no repository checkout/runtime. Do not treat source inspection or queued Actions runs as acceptance.

The three DL HPO implementation gates above are implementation-complete at source level but remain acceptance-pending. No overall Phase 2 completion is claimed.


## Phase 2 frontend handoff — retained cancellation results (2027-01-01)

**Source implementation added; same-SHA verification pending.** The shared jobs client and global Job Center now recognize the cancellation result contract introduced above:

- The typed `JobView` includes `partial_result_ready`, and `parseJobView` preserves the backend flag.
- `JobResultResponse` and `jobsApi.result()` preserve the top-level `partial` discriminator instead of dropping it.
- The global Job Center offers its result action for a `CANCELLED` row only when the backend says a partial result is retained and it has not been evicted. Ordinary cancelled jobs still do not offer a result action.
- A component regression test exercises the cancelled-job path and checks that the retained trial count and partial marker are rendered.
- The Python 3.10–3.12 Actions runs also exposed Ruff `I001` in the new DL imports; the import order is corrected in this follow-up.

**Verification boundary:** the previous same-source CI run reported the frontend JobView drift and Ruff import-order errors described above. This follow-up addresses those specific failures; it is not marked PASS until the new head's workflows execute. The ML/DL tuning-specific frontend surfaces, common HPO report vocabulary and provenance remain open.


## Phase 2 lineage and HPO report envelope — tabular DL (2027-01-01)

**Source implementation pushed; same-SHA verification pending.**

- Tuned tabular-DL sync requests and managed jobs now register a `dl.train` record in the existing `RunStore`; completion, failure and cooperative cancellation use the same builder.
- The versioned `pharmaml-hpo-report/1` envelope carries external metric direction, internal trial-value direction, selection score role, explicit `objective_holdout` protocol, trial counts, best parameters/score, search definition, checkpoint/resume information, and non-reversible dataset/split/configuration/implementation fingerprints.
- The source-byte SHA-256 is taken from the registered `DatasetRecord`. Split indices and row-level data are not emitted; only row counts and a split digest are recorded.
- Run summaries expose `selection_score` separately. A DL-HPO record has null `cv_mean` and null CV fold count, and the existing comparison gate is not widened to accept it. This prevents objective-holdout selection scores from appearing as CV results.
- Failed/pruned trial counts remain null because the active HPOStudy contract does not distinguish those states. They are not inferred as zero.
- The API response model, RunStore record and API acceptance test include the same report vocabulary. Run Lineage DTO/detail rendering is connected, and the generated OpenAPI contract plus TypeScript declarations have been refreshed by the derived-evidence workflow.

**Verification boundary:** this source is not marked PASS until same-SHA API/Studio CI executes successfully. The existing CI jobs on the previous SHA remain queued; source inspection alone is not acceptance.


## CI correction note — HPO envelope success path (2027-01-01)

The first Python 3.11 Ruff execution on the preceding source head identified a duplicate `hpo_report` dictionary key in the successful tune result and an out-of-scope `best_trial` reference in that duplicate block. The actual success-path envelope builder already uses the selected `best` trial; the redundant second entry has been removed. The cancellation helper keeps its own locally scoped `best_trial`. This is a source correction, not a passing test claim; a fresh same-head run is required.


## Phase 2 shared report contract — classical ML GridSearchCV (2027-01-01)

**Source implementation pushed; same-SHA CI pending.**

- Classical tuned ML now persists the same `pharmaml-hpo-report/1` envelope as tabular DL, with `workflow_family=classical_ml`, `search_algorithm=grid_search_cv`, scorer name, metric direction, best selected parameters/score and candidate-grid counts.
- Its protocol is explicitly `kind=cross_validation`; fold count and split fingerprint come from the existing `cv_protocol`. There is no single validation-row count for overlapping CV folds, so that field is null rather than fabricated.
- The dataset-content digest hashes the feature/target inputs consumed by GridSearchCV, including column/dtype/shape metadata. The uploaded-source byte digest remains separate. The implementation digest comes from the training module source.
- The selected CV mean remains the ordinary CV metric and is additionally identified as a hyperparameter-selection score. The DL holdout score remains a separate objective-holdout selection score. Both protocols and optimization directions remain explicit.
- The generic API schema and TypeScript parser now accept either protocol and list-valued classical grids. Parser and API regression tests pin the GridSearchCV report to the actual fold fingerprints and selected result.
- The scorer reports sklearn's larger-is-better score direction (including sign-adjusted scorers such as `neg_root_mean_squared_error`); the report does not rewrite it into raw metric direction.

The shared report gate is implemented at source level but remains unverified until same-SHA Python/API/Studio CI and generated contract checks pass.


## Phase 2 verification checkpoint — generated contract refreshed (2027-01-01)

- Current branch head at checkpoint entry: `c7615495c67bbf12efc6a39c8620136e569e9493`, a bot-authored `chore(ci): refresh generated API contract and QA evidence` commit.
- The refresh workflow completed successfully and updated `contracts/openapi.json` and `frontend/src/types/api.d.ts`.
- The bot-triggered CI, Windows Release and skills-validate workflow runs on that generated-evidence commit concluded `action_required` with no jobs exposed by the Actions job endpoint. This is not a pass or a code failure; a maintainer-side Actions approval may be required.
- The pre-refresh user commit `cac3feefa8aad9270450077a7f2ba83e38a20d5b` still has CI queued and Windows Release in progress. It has not completed the API or Studio gates.
- This update is intentionally not an acceptance sign-off. Phase 2 remains open until the latest user-authored head receives same-SHA Python/API/Studio/Windows evidence.



## 2027-01-03 verification update

The Phase 2 source is merged to `main` (r785 absorption). Focused backend
suites ran green locally on the follow-up branch:

- `tests/test_hpo_resumability.py`: 12 passed.
- `tests/api/test_dl_hpo_resumability.py`: 3 passed.

Same-SHA hosted CI evidence for the merged tree is still pending: `main`
CI at `4da06395b` is red on unrelated lanes (Python lint, frozen feature
probe, Studio Playwright). No gate above is marked PASS from hosted CI
yet. Remaining from this document: dedicated ML/DL tune-lane frontend
parity and the same-SHA CI/Windows evidence.

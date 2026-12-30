# Part 36 — Engineering Execution Status

**Date:** 2026-12-30  
**Repository:** `MrMMA2004/pharma-ml-toolkit`  
**Application scope:** `pharma-ml-toolkit/` desktop application only  
**Base:** `main` at `0f0d401b45a97666d3f921761c1070c5190ab9f8`  
**Working branch:** `fix/part36-ci-followup-2026-12-30`

## Execution summary

This branch strengthens the installed-Windows acceptance runner. It executes the real Top-K Feature Selection UI/API workflow on the imported QSAR sample, repeats that workflow during the installed-app soak, requires at least 20 Top-K cycles during a 45-minute run, and records process private memory, handles, and threads alongside the existing system/heap metrics.

An earlier defensive JobTracker integration was removed after GitHub CI exposed two regressions: the job tracker requires a completed backend startup handshake when constructed, and the extra English-only strings violated the existing Persian dictionary contract. More importantly, this Feature Selection button deliberately sends `mode: "sync"`; its normal route does not return a job. The original synchronous UI and its existing regression/i18n tests are restored byte-for-byte from current `main`. No unsupported root-cause claim is made for the reported GUI issue.

## Source-to-test trace

### Top-K feature selection

| Layer | Current contract |
|---|---|
| UI | `frontend/src/features/ml/FeatureSelectionLane.tsx` validates K/CV, sends `mode: "sync"`, and renders the real report. |
| Client | `frontend/src/services/ml/client.ts` posts `POST /api/v1/ml/feature-selection` and parses the sync response. |
| API schema and route | `src/pharmaml/api/routes/ml.py` validates the request and delegates to the feature-selection body. Job mode remains an API capability, but it is not requested by this UI control. |
| Domain engine | `top_k_report` performs fold-aware supervised ranking and honest unsupervised variance/redundancy selection. |
| Tests | Existing `MLFeatureSelection.i18n.test.tsx` and `FeatureSelectionLane.test.tsx` cover bilingual UI and the sync path. The installed Windows runner now exercises the actual UI click and checks the returned dataset id, method, K, selected columns and the unsupervised non-predictive claim. |

### Descriptor catalog / selected descriptor calculation

The separate Datasets path was traced:

`DescriptorCatalogPanel` → `onApplyColumns` → `catalogColumns` in `DatasetsPage.tsx` → `chemistryApi.descriptors` → `POST /api/v1/chemistry/descriptors` → `_descriptors_body` → application `generate_descriptors` → `rdkit_descriptor_names` → `compute_descriptors(columns=...)`.

Catalog IDs such as `rdkit.MolWt` are mapped to RDKit engine names; exact-column compute is implemented. The Datasets page includes those IDs only for `rdkit_all`. This is descriptor calculation, not Top-K statistical feature selection. The new installed-app acceptance runner retains the separate descriptor/fingerprint computation check.

## Installed Windows acceptance expansion

The existing Windows-2022 CI job builds and installs the real MSI, verifies the frozen sidecar handshake/health/auth/shutdown, probes packaged features/resources, launches the installed Tauri host/WebView2, and runs its 45-minute soak. This branch extends that installed-app runner:

- Runs Top-K once against the registered `QSAR regression set (pIC50)` sample using the unsupervised variance method with K=3.
- During the 45-minute soak, runs fingerprint generation and Top-K every two minutes; the Top-K result is checked against the selected dataset and backend response contract.
- Fails the acceptance run when fewer than 20 Top-K cycles complete.
- Adds per-process baseline, ending, delta and peak handles/thread counts to the resource summary, alongside private bytes. No unsupported handle/thread growth threshold is invented before collecting a measured baseline.
- Keeps the existing 10-workspace navigation, six imported StatPlots cases, descriptor/fingerprint reject accounting, table export SHA-256 readback, PK/PD ODE reference, and process/heap/RAM sampling.

This gives repeat Top-K evidence on the installed CPU runner. It does not certify DL/HPO repeated workloads or GPU execution.

## CI findings and remediation

The first frontend run on the earlier branch head completed 2,326 tests successfully and failed 10 tests across two files. Those regressions were traced to eager JobTracker initialization before the backend handshake and English-only values added to the Persian dictionary; that experimental UI/i18n patch was reverted.

The pre-fix head's API suite passed (82 passed, 1 skipped), and its Windows MSI installed successfully. The installed app attached to WebView2, reached the backend, navigated all ten workspaces, imported the QSAR sample, and completed six StatPlots cases. The real Top-K sync call then returned HTTP 200 with an incomplete unsupervised report: _unsupervised_report returned selected_columns and scores for variance but omitted the frequency array required by the typed frontend parser. That run stopped before resource sampling and the 45-minute soak.

Commit 7430b1b adds the missing single-full-frame frequency rows for variance/redundancy, with unit/API tests and field-level installed-run diagnostics. On the next run (52733350520), the Skill Router validation succeeded, the API suite and Windows MSI job continued, but the Studio frontend job failed before typecheck/tests: regenerating frontend/src/types/api.d.ts from contracts/openapi.json produced a different declaration file. The diff shows current OpenAPI routes (including active-learning import/query/retrain) absent from the committed declarations, so the generated type artifact—not the drift guard—must be updated. The exact CI-generated file was recovered and its Git blob SHA verified as 246c93f4c4f4e718d240ab68d786d599f6a790d8. The 45-minute soak remains unverified.

The next integrated run (52737506241) passed the API-type drift gate and Studio frontend TypeScript/build, and passed the full-stack Playwright, Phase 1 browser, browser smoke, Windows bundled-engine smoke, Skills validation and most Python/package matrices. Three of 24 CI jobs failed:
- Studio frontend: 2 tests failed in DatasetTableToolsPanel because Testing Library could not resolve the exact label; 2,347 tests passed. The textarea label includes helper text in the same label node, so an explicit accessible name is added.
- API suite: 1,966 passed, 3 skipped, 5 failed. Two failures were the live OpenAPI contract (384 differences, 27 added routes) versus the stale committed contracts/openapi.json; the exact candidate from the API job is restored verbatim (Git blob 046cdca230776b69e943bc1b89d8ed61b3c2aeb9). The other three were a generative summary wording assertion, a ZAP misc-tail regex missing the inferential family, and a table-tools shape expectation of six columns where the documented two inputs contain five distinct columns.
- Windows Tauri: frontend build, PyInstaller freeze, frozen health/auth and RDKit SA-score probes passed, but the authenticated shutdown request returned 202 and the child did not exit within the verifier's 30-second window. The MSI install/installed-GUI acceptance/45-minute soak did not run. The server shutdown callback is moved onto the serving event loop with call_soon_threadsafe; verifier failure output now includes the timeout flag and sidecar stderr/stdout tails.

No Top-K regression appeared in the API failure list; its tests were among the passing cases. However the overall API suite and installed Windows acceptance remain unverified until rerun.


## Current-main synchronization

The default branch advanced through the Part36 merge commit 762a2e4 and now points to 0f0d401b45a97666d3f921761c1070c5190ab9f8. PR #124 was merged at 2026-12-30 12:21:15 UTC with head a344fda; this follow-up is a separate branch cut from the latest main. The current installed acceptance runner and native Windows Save As automation from main are retained. The Part36 Top-K helper, initial sync smoke, /api/v1/ml/feature-selection trace and two-minute repeated Top-K cadence remain in main. Main supplies per-process private-byte, handle and thread samples; the resource summary also reports baseline, ending, delta and peak values for handles and threads. The live OpenAPI candidate from the failing API run is now committed verbatim as contracts/openapi.json (Git blob 046cdca230776b69e943bc1b89d8ed61b3c2aeb9). The generated TypeScript declarations were regenerated by the CI workflow from this updated OpenAPI file and committed verbatim as `frontend/src/types/api.d.ts` (Git blob SHA `29c56dcdc051d46824ad1b1c72b207c1e9c14240`; 22,709 lines / 680,860 bytes). Run `52750135844` confirmed the drift check had stopped before typecheck because the old declarations no longer matched the updated contract; a fresh run must pass the drift gate and frontend build on the combined tree.

## Phase gate ledger

| Phase | Status | Evidence / remaining gate |
|---|---|---|
| 0. Baseline and evidence | **PARTIAL / BLOCKED** | Remote source, tree, branch history, routes, clients, engines, tests, Windows workflow and relevant skills were inspected. No local checkout is available, so the canonical Skill Router CLI, local clean-tree check and reproducible local baseline were not run. |
| 1. Repeated-computation freeze | **BLOCKED — WINDOWS SHUTDOWN GATE** | The latest Windows run froze the real sidecar and passed health/auth/SA probes, but the graceful HTTP shutdown request did not end the child within 30 seconds; MSI build/install and installed-app soak were not reached. A thread-safe event-loop shutdown callback and stderr/stdout diagnostics are added for the next run. 20+ Top-K cycles and the 45-minute resource report remain unverified. |
| 2. Hyperparameter optimization | **NOT COMPLETE** | The parity document distinguishes classical ML `GridSearchCV` from DL `HPOStudy`. No persisted/resumable end-to-end HPO change or ML/DL best-parameter training proof was implemented in this slice. |
| 3. Top-K and selected-feature workflow | **PARTIAL — DERIVED-DATASET IMPLEMENTATION MERGED; INSTALLED ACCEPTANCE OPEN** | The unsupervised variance/redundancy report emits full-frame frequency rows. The immutable selected-feature projection is now present on current `main` (`bffdbe8b6720`, `2e6b2df471b3`): `POST /api/v1/datasets/{dataset_id}/select-features` binds the request to the source SHA-256, preserves target/row order/missing values, records provenance, and registers a separate derived dataset; the ML lane exposes “Create derived dataset”. Backend and UI regression tests exist. Their current-PR CI result and installed-Windows UI/soak proof remain pending. Descriptor catalog exact-column compute remains a separate operation. |
| 4. CPU/GPU compute and telemetry | **PARTIAL / GPU BLOCKED** | Windows CPU packaging/source runners are available in CI; this branch's installed Windows runner is being extended. No compatible NVIDIA GPU runner was used, and GPU execution/VRAM/temperature are not certified. |
| 5. Retire Visualization workspace | **NOT STARTED — OWNER MIGRATION OPEN** | Existing audits are present: PART35_VISUALIZATION_CAPABILITY_MATRIX.md, STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md, and WORKFLOW_OWNED_VISUALIZATION_AUDIT_R436.md (110 producers / 147 operations; 106 PASS, 4 NOT_APPLICABLE). They do not close retirement: the current page still exposes general stat/interactive/table/report/gallery and same-workspace compare surfaces, while Datasets artifacts remain unowned and its Visualize lane is partial. No navigation/page/API is removed. |
| 6. Integrated QA and Windows release | **BLOCKED — THREE CI JOBS FAILED** | The last run passed the drift gate, frontend typecheck/build and browser lanes, but component tests (2 label assertions), API suite (2 contract + 3 unrelated regressions) and Windows sidecar shutdown failed. Targeted fixes and the exact live OpenAPI artifact are staged for rerun; no final release approval is claimed. |

## Skill routing and engineering references

The complete root `AGENTS.md`, router `SKILL.md`, routing policy and workflow matrix, plus the following complete Skills were read:

- `.agents/skills/pharmaml-skill-router/SKILL.md`
- `.agents/skills/repo-scan/SKILL.md` (bootstrap reviewed; no external skill installation performed)
- `.agents/skills/codebase-onboarding/SKILL.md`
- `.agents/skills/specialized/architecture-audit/SKILL.md`
- `.agents/skills/specialized/integration-audit/SKILL.md`
- `.agents/skills/specialized/security-audit/SKILL.md`
- `.agents/skills/specialized/regression-and-qa/SKILL.md`
- `.agents/skills/specialized/performance-profiling/SKILL.md`
- `.agents/skills/scientific/scientific-ml-validation/SKILL.md`
- `.agents/skills/python/python-engineering/SKILL.md`
- `.agents/skills/react-testing/SKILL.md`
- `.agents/skills/react-performance/SKILL.md`
- `.agents/skills/scientific/cheminformatics-validation/SKILL.md`
- `.agents/skills/specialized/stage-visualization/SKILL.md`

**Canonical router execution:** BLOCKED — the router source and policy were inspected, but `python3 .agents/skills/pharmaml-skill-router/scripts/route.py ...` was not run because no repository checkout is available in this environment. No router output is claimed.

## Verification record

| Check | Result |
|---|---|
| Existing ML Feature Selection source and i18n/test files | Restored byte-for-byte from current `main` after CI regression diagnosis |
| Installed Top-K smoke | First attempt returned HTTP 200 but revealed missing unsupervised frequency; rerun pending after engine fix |
| Unsupervised frequency engine/unit/API contract | Added; rerun pending in CI |
| 20-cycle Top-K soak gate | Added; not yet executed because first installed run stopped before soak |
| Per-process handles/threads trend summary | Added; current-head CI pending |
| Earlier frontend build/type-check | Passed on prior head; must re-run on current head |
| Earlier boot/full-stack Playwright | Passed on prior head; must re-run on current head |
| Earlier generic CI matrices / Windows engine smoke | Passed on prior head; not a current-head result |
| Failed earlier Vitest run | 2,326 passed, 10 failed; caused by now-removed eager JobTracker + Persian dictionary mismatch |
| Local pytest/Vitest/build | **NOT RUN** — no local checkout/runtime |
| Current-head CI + Windows MSI/soak | **PENDING** |

## Change inventory

- `src/pharmaml/ml/feature_selection.py` — emit a complete single-pass frequency table for unsupervised variance/redundancy reports.
- `tests/test_ml_feature_selection.py` and `tests/api/test_ml_feature_selection.py` — pin frequency coverage and selected-feature flags for the unsupervised response contract.
- `frontend/scripts/installed-studio-acceptance.mjs` — repeat real Top-K and fingerprint cycles every two minutes during the installed Windows soak; enforce 20+ Top-K runs; report process private memory, handles and threads; emit field-level contract diagnostics.
- `docs/QA/PART36_ENGINEERING_EXECUTION_STATUS.md` — record the installed-run failure, root cause, correction and remaining acceptance gates.

The earlier experimental JobTracker changes are intentionally reverted. The current branch remains a draft PR and is not merged.


## Follow-up verification — 2026-12-30 (PR #136)

This continuation is based on current `main` at `a3e562a4461ebf32d03798dbf2ca656c676d2a2c`; the work is isolated on `fix/part36-ci-nested-parser-and-api-types-2026-12-30` and tracked by [PR #136](https://github.com/MrMMA2004/pharma-ml-toolkit/pull/136).

### Newly verified source state

- The earlier Phase 3 statement that applying the selected feature set was unimplemented is superseded by main commits `bffdbe8b6720` and `2e6b2df471b3`. The current implementation creates a separate immutable dataset through `POST /api/v1/datasets/{dataset_id}/select-features`, binds the operation to the source SHA-256, preserves selected-column order, target, row order and missing values, and records source/derived provenance. The ML Feature Selection lane exposes a real **Create derived dataset** action. Tests exist at `tests/api/test_dataset_feature_projection.py` and `frontend/src/features/ml/__tests__/FeatureSelectionLane.test.tsx`. Current-head CI and installed-Windows acceptance remain the execution gates; source presence alone is not a PASS.
- Current-main HPO remains split by model family: classical ML uses registry-bounded scikit-learn `GridSearchCV` inside the training pipeline; DL's tabular tune route uses the in-tree `HPOStudy` TPE/random search and refits the winning configuration. This is not yet a unified, persisted/resumable ML+DL study experience with common trial lifecycle/provenance, nor nested post-selection evaluation. Keep Phase 2 open.
- The standalone Visualization workspace remains in the generated stage matrix (10 workflows, 110 producers, 147 operations; 106 PASS, 4 NOT_APPLICABLE). Those producer-coverage counts do not prove zero-loss migration or authorize deleting its page/navigation. Keep Phase 5 open.
- The CPU temperature audit documents a packaged WMI bridge but explicitly leaves physical sensor verification on the owner's Windows hardware outstanding. No compatible NVIDIA host evidence was found for this continuation; GPU execution and a real GPU-enabled installer remain BLOCKED.
- Phase 1's installed 20+ repeated-computation cycles and 45-minute soak remain unverified in this continuation. A successful source build or generic Windows engine smoke is not a substitute for the installed-app soak.

### PR #136 — regression correction and verification

The latest main CI at the base SHA failed the Studio frontend typecheck because the checked-in nested-validation regression test imported `parseMLNestedValidationResult`, which was not exported. The same TypeScript compile failure stopped Studio browser smoke, both Playwright lanes and Tauri compilation before those lanes could exercise the application. The frontend CI also reported an OpenAPI-generated `api.d.ts` diff for the selected-feature projection declarations.

PR #136 adds a strict nested-result parser, aligns the nested classification fixture with its actual two outer folds and aggregate score, and synchronizes the generated TypeScript declarations with the generator's observed diff. It does not add a nested-validation route/UI, does not claim nested-CV workflow completion, and does not close any unrelated Phase 1, 2, 4, 5 or 6 gate.

At this update:
- Base SHA: `a3e562a4461ebf32d03798dbf2ca656c676d2a2c`
- PR head SHA: `3092be857a26ac5b943de47e512961f0efe9247f`
- The repository Skill validation workflow completed successfully.
- The main CI workflow was still in progress; the completed checks observed so far had no failures. Studio frontend, API, browser/Playwright and Tauri checks had not all reached terminal states. Do not mark the PR verification PASS until the full required checks complete.
- Local pytest/Vitest/typecheck/build and the canonical Skill Router CLI remain **BLOCKED** because this connector session has no checked-out working tree or local project runtime. No local command result is claimed.


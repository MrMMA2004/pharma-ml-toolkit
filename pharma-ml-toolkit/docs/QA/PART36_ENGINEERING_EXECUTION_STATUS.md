# Part 36 — Engineering Execution Status

**Date:** 2026-12-30  
**Repository:** `MrMMA2004/pharma-ml-toolkit`  
**Application scope:** `pharma-ml-toolkit/` desktop application only  
**Base:** `main` at `565573530f663664e8113534fc91b14fc3cd9aaf`  
**Working branch:** `fix/ml-feature-selection-job-lifecycle-part36-2026-12-30`

## Execution summary

This branch adds defensive handling and UI tests for the Top-K feature-selection job response supported by the API. It is **not** a completion claim for the seven-phase release contract, and the reported GUI failure was not reproduced in a running desktop session.

The reviewed GitHub tree contains 8,459 paths (3,079 under `pharma-ml-toolkit/`). The protected default branch was read at the base SHA above. No changes were made to the root Next.js console.

## Source-to-test trace

### Top-K feature selection

| Layer | Current contract |
|---|---|
| UI | `frontend/src/features/ml/FeatureSelectionLane.tsx` validates K/CV and calls the ML client. |
| Client | `frontend/src/services/ml/client.ts` posts `POST /api/v1/ml/feature-selection` and parses the `sync` / `job` response union. |
| API schema and route | `src/pharmaml/api/routes/ml.py` defines `FeatureSelectionRequest.mode: Literal["job", "sync"]`; the route returns a synchronous report or submits `ml.feature_selection` to the existing JobManager. |
| Domain engine | `_feature_selection_body` delegates to `top_k_report`; supervised selection remains fold-aware and unsupervised methods do not claim predictive relevance. |
| Job lifecycle | `frontend/src/hooks/useJobTracking.ts`, `services/jobs/tracker.ts`, and `services/jobs/client.ts` provide WebSocket/REST state, result retrieval, and cooperative cancellation. |
| Tests | `tests/api/test_ml_feature_selection.py` already contains a job-mode API contract test. The frontend lane test now covers the job response, authoritative REST result parsing, progress UI, and cancellation action. |

The current Top-K button sends `mode: "sync"`; the inspected FastAPI route therefore returns `mode: "sync"` for this component's normal request. The job branch is a valid member of the client/API response union, but it is not normally reachable from this exact request without a contract change. This branch adds defensive handling and tests that branch; it does **not** establish that the job response caused the reported button failure. The synchronous path is preserved.

### Descriptor catalog / selected descriptor calculation

The Datasets path was also traced separately:

`DescriptorCatalogPanel` → `onApplyColumns` → `catalogColumns` in `DatasetsPage.tsx` → `chemistryApi.descriptors` → `POST /api/v1/chemistry/descriptors` → `_descriptors_body` → application `generate_descriptors` → `rdkit_descriptor_names` → `compute_descriptors(columns=...)`.

Catalog identifiers such as `rdkit.MolWt` are mapped to RDKit engine names, and the compute engine accepts the requested subset. The Datasets page includes the exact catalog columns only when the descriptor set is `rdkit_all`; the UI labels the selection as applied to the next RDKit descriptors run. This descriptor-calculation flow is separate from Top-K statistical ranking. Its real GUI click and API effect were not reproduced or executed in this environment.

### Branch change

The previous Top-K UI consumed only `response.mode === "sync"`. This branch adds the missing `job` branch using the existing JobTracker and JobManager contracts: status/progress, one-time REST result retrieval, typed failed/cancelled display, cancellation, and duplicate-submit gating. No new queue, persistence mechanism, or feature-selection engine is introduced.

New UI copy is stored in the existing typed locale dictionaries. The new job-lifecycle entries are English in both dictionaries to honour the Part 36 English-only UI requirement; no Persian strings were added.

## Existing work that is not part of this branch

At the time of review, PRs #118 and #122 were open and carried overlapping Top-K-derived-dataset implementation work; PR #123 was open with a broad desktop GUI parity change. None of these open PRs was treated as merged evidence or modified by this task. Their code is not included in this branch.

## Phase gate ledger

| Phase | Status | Evidence / remaining gate |
|---|---|---|
| 0. Baseline and evidence | **PARTIAL / BLOCKED** | Remote source, tree, default-branch SHA, relevant UI/client/API/engine/tests, architecture references, descriptor catalog flow, and open PRs were inspected. The local canonical Skill Router, local working-tree status, reproducible desktop baseline, and resource capture could not be run because no repository checkout is available in this execution environment and the local Git remote lookup failed DNS resolution. |
| 1. Repeated-computation freeze | **NOT STARTED — BLOCKED** | No local packaged application, process instrumentation, 20-cycle run, memory/thread/handle measurements, or 45–60 minute Windows soak was available. No performance threshold or speedup is claimed. |
| 2. Hyperparameter optimization | **NOT COMPLETE** | The parity document distinguishes classical ML `GridSearchCV` from DL `HPOStudy`. No shared lifecycle implementation, study persistence/resume work, or real ML/DL HPO verification was performed in this branch. |
| 3. Top-K and selected-feature workflow | **PARTIAL** | The optional job response is now handled defensively and frontend tests are added. The sync path is preserved. The reported GUI failure was not reproduced. Selected catalog descriptor/fingerprint computation and applying selected Top-K columns to a new derived dataset are not completed by this branch. |
| 4. CPU/GPU compute and telemetry | **NOT STARTED — BLOCKED** | No compatible Windows/NVIDIA host or frozen GPU-enabled installer runner was available. GPU execution and CPU-temperature sensor claims are not certified. |
| 5. Retire Visualization workspace | **NOT STARTED** | No complete seven-stage, per-capability migration matrix and owner-workflow test evidence was produced; therefore no Visualization navigation, page, or API was removed. |
| 6. Integrated QA and Windows release | **NOT STARTED — BLOCKED** | No Windows EXE/MSI build, clean-machine install, packaged-app soak, CPU/GPU parity, or release evidence was generated. |

## Skill routing and engineering references

The complete root `AGENTS.md`, router `SKILL.md`, routing policy, workflow matrix, and the following complete Skill files were read from the repository:

- `.agents/skills/pharmaml-skill-router/SKILL.md`
- `.agents/skills/repo-scan/SKILL.md` (bootstrap instructions reviewed; no external skill installation performed)
- `.agents/skills/codebase-onboarding/SKILL.md`
- `.agents/skills/specialized/architecture-audit/SKILL.md`
- `.agents/skills/specialized/integration-audit/SKILL.md`
- `.agents/skills/specialized/security-audit/SKILL.md`
- `.agents/skills/specialized/regression-and-qa/SKILL.md`
- `.agents/skills/specialized/performance-profiling/SKILL.md`
- `.agents/skills/scientific/scientific-ml-validation/SKILL.md`
- `.agents/skills/python/python-engineering/SKILL.md`
- `.agents/skills/react-testing/SKILL.md`

**Canonical router execution:** BLOCKED — the router CLI requires a checked-out repository. Its code and policy were inspected, but `python3 .agents/skills/pharmaml-skill-router/scripts/route.py ...` was not run and no router output is claimed.

## Verification record

| Check | Result |
|---|---|
| Remote source trace and API/JobManager contract review | Inspected via GitHub source |
| Existing API job-mode test | Source inspected; **not run in this environment** |
| New frontend job-mode result test | Added; **not run in this environment** |
| New frontend cancellation/progress test | Added; **not run in this environment** |
| Descriptor catalog stable-ID mapping and exact-column engine path | Source inspected; tests **not run** |
| `python3 -m pytest pharma-ml-toolkit/tests/api/test_ml_feature_selection.py -q` | **NOT RUN** — no local checkout/runtime |
| `cd pharma-ml-toolkit/frontend && npx vitest run src/features/ml/__tests__/FeatureSelectionLane.test.tsx` | **NOT RUN** — no local checkout/runtime |
| Frontend build, lint, complete regression suites | **NOT RUN** — no local checkout/runtime |
| Canonical Skill Router command | **BLOCKED** — no local checkout |
| Windows installer / soak / GPU-host verification | **BLOCKED** — no suitable Windows/NVIDIA host |

The attempted local Git remote lookup failed with DNS resolution for `github.com`; repository reads and branch publication were performed through the connected GitHub integration. Automated GitHub Actions results, if triggered by the branch update, must be checked separately and are not represented as local test runs.

## Skills recorded for this change

`pharmaml-skill-router` (policy read; CLI blocked), `architecture-audit`, `integration-audit`, `scientific-ml-validation`, `python-engineering`, `react-testing`, `regression-and-qa`, `security-audit`, and `performance-profiling`. Repository onboarding and repo-scan bootstrap files were also read; no external skill was installed.

## Change inventory

- `frontend/src/features/ml/FeatureSelectionLane.tsx` — consume job-mode responses; track status/progress; retrieve and parse the stored result; surface failed/cancelled/result-fetch errors; expose cancellation; prevent duplicate submissions while active.
- `frontend/src/features/ml/__tests__/FeatureSelectionLane.test.tsx` — cover completed job result retrieval and active-job cancellation.
- `frontend/src/services/i18n/en.ts`, `frontend/src/services/i18n/fa.ts` — add matching English-only job lifecycle copy.
- `docs/QA/PART36_ENGINEERING_EXECUTION_STATUS.md` — record source trace, scope, skill review, verification limits, and open phase gates.

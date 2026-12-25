# MASTER_PROMPT part34 — Phase 0 Baseline, Risk Register, and Execution Plan

Prepared: 2026-12-24 · Branch: `freebuff/part34-phase0` · Base: latest
`main` (`89653f89977f368086e6324be613c5942147a0dd`, r754 fix-up 3 / r755).
The working branch was synced with that main in merge commit `6bc422b4`
(`freebuff/chart-gui-wiring` merged; only the SHAP i18n test commit was
ahead), then the new branch was cut from the synced tree.

This is the Phase 0 deliverable of MASTER_PROMPT part34. Every value below
comes from a fresh command run in this round; historical docs were used as
leads only. Commands ran in a Linux sandbox with a temporary venv
(`/tmp/p34venv`) — see §2 for the exact limits.

## 1. Repository preflight

| Field | Observed value | Evidence |
| --- | --- | --- |
| Latest main SHA | `89653f89977f368086e6324be613c5942147a0dd` | `git fetch` via `cloud_git`; `git rev-parse FETCH_HEAD` |
| Branch base | `89653f89` (0 commits behind; 1 commit ahead before the sync merge) | `git merge --no-edit FETCH_HEAD` → `6bc422b4` |
| Version carriers | `pharma-ml-toolkit/VERSION` = `1.2.306`; pyproject = `1.2.306` | file reads |
| Latest tag / release | `v1.2.305` is the newest local tag; GitHub latest release = `v1.2.306` (published 2026-12-24T20:24:23Z) | `git tag --sort=-creatordate`; GitHub Releases API |
| Open PRs / issues | 0 open PRs, 0 open issues | GitHub API (unauthenticated) |
| Branch protection | Not observable — API returned `401 Requires authentication` | GitHub API |
| Dirty tree | 3 untracked scratch files preserved: `scratch/frontend_bacteriology_demo_check.png`, `scratch/screenshots_r725/`, `scratch/studio_relay_r725.mjs` | `git status --short` |
| Latest CI (run 51660898233, SHA `89653f89`) | 21 jobs: 17 success, 3 failure (Python 3.10 / 3.11 / 3.12, each at step 5 “Lint Python package”), 1 in progress (`API surface (tests/api)`) at capture | GitHub Actions API |
| Latest Windows Release (run 51660906188, SHA `89653f89`) | In progress at capture | GitHub Actions API |
| Other runs on `89653f89` | `Release` success, `skills-validate` success, `Push on main` success | GitHub Actions API |

CI job logs are not downloadable without authentication (`403 Must have
admin rights`), so the lint failure was reproduced locally with the CI-pinned
Ruff version (`ruff==0.17.1`) — see §5.

## 2. Environment and verification boundary

| Fact | Value |
| --- | --- |
| OS / kernel | Linux (gVisor) x86_64, 4.19.0-gvisor |
| Python | 3.12.3 (system); no project venv or host `~/.venv` present |
| Node / Bun | Node v24.22.1, Bun 1.3.14 |
| Rust / Tauri | `rustc` / `cargo` not installed |
| Memory / disk | 8.0 GiB RAM; 21G disk with 16G free |
| Browser / Windows | No Windows, no Tauri host, no frozen PyInstaller sidecar |

The system Python has no test dependencies (`pytest`, `fastapi`, `pandas`,
`rdkit` all absent). A temporary venv `/tmp/p34venv` was created outside the
project with: `pytest 9.2.0`, `ruff 0.17.1` (CI pin), `fastapi`, `httpx`,
`numpy`, `pandas`, `scipy`, `scikit-learn`, `python-multipart`, `uvicorn`,
`websockets`, `openpyxl`, `tqdm`, `rdkit`. This is a focused-check
environment, not the pinned `requirements.txt` stack. Full backend ten-chunk
gate, frontend Vitest battery, Tauri/Rust builds, and the Windows release
lanes were NOT run in this round (see R-06).

## 3. Scope map (two applications + automation)

| Scope | Path | Role |
| --- | --- | --- |
| Root web app | `src/`, `src/app/page.tsx`, `prisma/`, root `tests/` | Next.js 16 dashboard (single route `/`); not touched this round |
| Desktop application | `pharma-ml-toolkit/` | FastAPI sidecar `src/pharmaml/`, React+Vite `frontend/`, Tauri `src-tauri/`, packaging, tests, docs, examples |
| Shared automation | `scripts/`, `tools/`, `.github/`, `worklog.md`, `scratch/` | Round automation, evidence capture, CI |
| Skills | `.agents/skills/`, `skills/` | Canonical router, curated ECC copies, Superpowers process skills, project packs |

Existing primitives to extend (not duplicate): JobManager (`runtime/jobs`),
workflow engine (`pharmaml.workflow`), RunStore / SQLite persistence
(`runtime/persistence.py`, `runs`), DatasetStore / ArtifactStore, capability
registry + lazy optional imports, OpenAPI contract (`contracts/openapi.json` →
`frontend/src/types/api.d.ts`), `tools/connection_audit.py`,
`tools/architecture_metrics.py`, boundary tests, stage-coverage guard,
Skills validator.

## 4. Skills routing and usage record

Canonical router run from the repository root:

```bash
python3 .agents/skills/pharmaml-skill-router/scripts/route.py \
  "part34 Phase 0 current-state audit, baseline, architecture metrics, connection audit, risk register, implementation plan"
```

Selected (mandatory): `specialized/architecture-audit`,
`skills/superpowers/writing-plans`, `skills/superpowers/test-driven-development`,
`skills/superpowers/verification-before-completion`.

A second routing for the documentation deliverable selected
`living-docs-governance` (mandatory) and `writing-skills` (recommended).

Skills read completely this round:

- `.agents/skills/specialized/architecture-audit/SKILL.md`
- `.agents/skills/specialized/integration-audit/SKILL.md`
- `.agents/skills/living-docs-governance/SKILL.md`
- `.agents/skills/repo-scan/SKILL.md` (bootstrap pointer only — it installs an
  external skill; not installed, not run)
- `skills/superpowers/writing-plans/SKILL.md`
- `skills/superpowers/test-driven-development/SKILL.md`
- `skills/superpowers/verification-before-completion/SKILL.md`

Router validation: `python3 .agents/skills/pharmaml-skill-router/scripts/validate-routing.py`
→ `routing validation: 14 task cases, 57 registry example pairs, 0 error(s)`.
The router is instruction-enforced for agents and test-pinned in
`pharma-ml-toolkit/tests/test_skill_routing.py`; AGENTS.md itself does not
intercept OS commands.

## 5. Fresh baseline measurements

### 5.1 Architecture metrics

Command (from `pharma-ml-toolkit/`):
`python3 tools/architecture_metrics.py --pretty /tmp/r756_arch.json`

Result: `files=401 modules=401 edges=1068 cycles=0 forbidden=0`

- The fresh measurement is identical to the committed
  `docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json` for `measured_files`,
  `internal_modules`, `internal_edges`, `cycle_count`,
  `forbidden_direction_edges`, `layers`, `lazy_import_edges` (239), and
  `duplicate_route_helper_names` — no drift.
- Layer edge counts: api → domain 158, api → cross-cutting 44, api →
  application 10, api → runtime 6, api → api 8; application → domain 24,
  application → application 9, application → runtime 5, application →
  cross-cutting 5; cross-cutting → domain 62, cross-cutting → cross-cutting
  75; domain → cross-cutting 388, domain → domain 265; runtime → runtime 6,
  runtime → cross-cutting 3. Forbidden-direction edges: 0.
- Largest route modules: `api/routes/ml.py` 1,943 lines / 11 endpoints;
  `dl.py` 1,842 / 12; `docking.py` 1,682 / 18; `md.py` 1,614 / 12;
  `system.py` 1,575 / 8; `generative.py` 1,488 / 14.
- Largest files: `ml/catalog_data.py` 8,513 (declared data table),
  `ml/hpo_presets.py` 1,996, `ml/drugresponse.py` 1,994,
  `api/routes/ml.py` 1,943, `chem/csv_standardize.py` 1,893,
  `api/routes/dl.py` 1,842.
- Duplicate-helper probe: one name group, `__getattr__` in
  `chemistry.py` and `samples.py` (candidate P3, see R-05).

### 5.2 Architecture-audit skill import graph (definition differs)

Command: `python3 .agents/skills/specialized/architecture-audit/scripts/import_graph.py`

Result: `modules: 401 internal edges: 1280 cycles: 9`.

The 9 cycles are exactly the function-local lazy-import seams the ADR
explicitly exempts from the module-scope cycle rule (e.g.
`pharmaml.ml.explain -> pharmaml.ml._explain_offline -> pharmaml.ml.explain`,
`pharmaml.runtime.stores -> ... -> pharmaml.runtime.stores`). The script walks
every `ast` import including lazy imports and does not separate module-scope
edges; `architecture_metrics.py` counts only module-scope edges for its
cycle rule. Both tools are internally consistent; the difference is a tool
definition gap, recorded as R-04.

### 5.3 Connection audit

Command (from `pharma-ml-toolkit/`):
`PYTHONPATH=src python tools/connection_audit.py --check` (run in
`/tmp/p34venv`)

Result: `paths=245 ops=252 schemas=187 sites=296 connected=251
backend_only=1 unclassified=0 contract_gap=0 orphans=0 parity=True`

`CHECK PASSED: zero contract gaps, zero orphans, zero unclassified
backend-only lanes, contract parity holds` (exit 0).

Note: the bare system Python failed first with
`ModuleNotFoundError: No module named 'fastapi'` (and before that `pharmaml`)
because no project install exists in this sandbox; `PYTHONPATH=src` plus the
temp venv was required. That is an environment fact, not a source defect.

### 5.4 Boundary, hygiene, and connection tests

Command (from `pharma-ml-toolkit/`):

```bash
PYTHONPATH=src /tmp/p34venv/bin/python -m pytest \
  tests/test_architecture_boundaries_r441.py \
  tests/test_architecture_hygiene.py \
  tests/test_connection_audit.py -q
```

Result: **148 passed**, exit 0.

Before installing `rdkit` in the temp venv, 4 tests failed
(3 × `TestEndToEndParity` in the boundary suite returned 422 from
`DependencyError`, 1 × `TestScaffoldVariants::test_benchmark_variant_smoke`);
all were `RDKit is required` errors. With `rdkit` installed in the temp
venv, the same files pass 148/148. No source change was made for this.

### 5.5 Skills validation

Command (from repository root): `python3 scripts/validate-skills.py`

Result: `skills validation PASSED (all stages)`, exit 0.

### 5.6 Lint (CI-pinned Ruff)

Command (from `pharma-ml-toolkit/`): `/tmp/p34venv/bin/ruff check src/pharmaml`
with `ruff==0.17.1` (the version pinned in `.github/workflows/ci.yml`).

Result: **5 errors, exit 1** — all auto-fixable:

- `src/pharmaml/api/routes/ml.py:1672:50 UP037` remove quotes from type annotation
- `src/pharmaml/api/routes/ml.py:1699:27 UP037` remove quotes from type annotation
- `src/pharmaml/api/routes/ml.py:1700:5 I001` import block unsorted/unformatted
- `src/pharmaml/api/routes/ml.py:1917:5 I001` import block unsorted/unformatted
- `src/pharmaml/api/routes/visualization.py:50:1 I001` import block unsorted/unformatted
  (`from ..content_types import CONTENT_TYPES as _CONTENT_TYPES` sits after
  `..stores`; it should come before `..events`)

This matches the failing CI step “Lint Python package” on all three Python
matrix jobs at `89653f89`.

Phase 1.1 result (same round): `ruff check --fix` was run ONLY on those two
files; `ruff check src/pharmaml` then printed `All checks passed!` (exit 0),
and the focused boundary/hygiene/connection suite stayed green
(148 passed, exit 0).

### 5.7 Performance benchmark tool observation

`python tools/performance_benchmark.py --help` has no argument parser
help/intercept: it starts the full `BATTERY` immediately and failed in the
system Python at `ModuleNotFoundError: No module named 'pandas'`. The script
supports only `--fences`, runs 7 lanes, and rewrites its baseline report, so
it was not run in this round. Full performance measurement belongs to Phase 4
(see R-08).

## 6. Risk register

| ID | Severity | Area / module | Exact evidence (repro) | Root cause (confirmed/suspected) | Impact | Owning phase | Proposed fix | Verification | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-01 | P0 | `api/routes/ml.py`, `api/routes/visualization.py` | `ruff check src/pharmaml` (0.17.1) → 5 errors; CI run 51660898233 step 5 fails on Python 3.10/3.11/3.12 | Confirmed: unsorted import blocks + quoted annotation strings introduced by recent route edits | Python matrix CI is red on latest main | 1.1 | Run `ruff check --fix` on the two files only; no broad auto-fix | `ruff check src/pharmaml` exit 0; focused route import/boundary tests | FIXED this round — ruff clean, 148 focused tests pass |
| R-02 | P0 | CI / Windows Release | GitHub API at capture: CI run 51660898233 `in_progress` (API surface job pending); Windows Release run 51660906188 `in_progress`; job logs 403 | Pending run, not a proven defect | Cannot claim green release gate on `89653f89` | 1.1 / 1.3 | Re-collect run verdicts after the lint fix push; require same-SHA Windows evidence | Final job conclusions from API; Install Smoke outcome | OPEN / pending |
| R-03 | P1 | `tools/connection_audit.py` | `--check` reports `backend_only=1` (251 connected, 0 unclassified, 0 gaps, 0 orphans, parity true) | One declared backend-only lane remains by design | Contract is clean; 1 lane has no SPA consumer | 2 / 5 | Identify the single backend-only lane from the audit report; document or wire it | Audit report row + check stays green | RESOLVED (Phase 2, r758) — lane identified as `POST /api/v1/system/shutdown` (Tauri sidecar supervisor lifecycle); documented in `tools/connection_audit.py` `BACKEND_ONLY_REASONS`, pinned by `tests/test_connection_audit.py` + `tests/api/test_system_shutdown.py`; `--check` green |
| R-04 | P2 | `.agents/skills/specialized/architecture-audit/scripts/import_graph.py` | Script reports `1280 edges / 9 cycles`; `tools/architecture_metrics.py` reports `1068 edges / 0 cycles` on the same tree | Confirmed: script walked all AST imports (incl. function-local lazy seams) and resolved relative imports differently from the metric | Confusing audit output; false cycle alarms | 2 | Align script with the ADR definition (separate lazy edges) or state the difference in output/docs | Script output matches metric cycle count or clearly labels lazy cycles | FIXED (Phase 2, r758) — script now reports `hard` (module-scope, relative-resolved) edges/cycles separately from `lazy` and informational `all_scope` cycles; hard cycle count matches `architecture_metrics.py` (0); pinned by `tests/test_phase2_architecture_findings.py` |
| R-05 | P3 | `api/routes/chemistry.py`, `api/routes/samples.py` | `duplicate_route_helper_names` = `{'__getattr__': ['chemistry.py', 'samples.py']}` | Confirmed: both are Python PEP 562 module protocol hooks with different responsibilities (`chemistry.py` lazy compatibility aliases; `samples.py` dynamic `SAMPLES_DIR` resolver), not copied helpers; hoisting is unsafe | Low; potential duplicate-responsibility probe noise | 2 | Inspect both `__getattr__` bodies; hoist to `_helpers.py` only if identical and safe | Boundary tests + duplicate probe report | FIXED (Phase 2, r758) — probe excludes dunder protocol hooks (`__getattr__`, ...); `duplicate_route_helper_names` = `{}`; pinned by `tests/test_phase2_architecture_findings.py` |
| R-06 | P2 | Verification environment | System Python lacks pytest/fastapi/pandas/rdkit; no venv; no rustc/cargo, no Windows/Tauri | Confirmed environment limit | Full backend gate, frontend battery, Rust/Tauri, Windows installer lanes NOT verified here | 1.3 / 6 | Run on pinned environment / Windows runner; record exact commands and counts | CI and Windows Release jobs on candidate SHA | BLOCKED_ENV (documented) |
| R-07 | P2 | Warnings (`api/__init__.py`, TestClient) | Boundary/connection pytest output shows `DeprecationWarning: on_event is deprecated` at `api/__init__.py:256,263` and a Starlette `httpx` deprecation warning | Suspected: legacy FastAPI `@app.on_event` handlers; newer starlette TestClient | Warning noise; future FastAPI breakage | 1.2 | Inventory all warnings; migrate lifespan only after lifecycle checks; track warning budget | Warning inventory + focused lifecycle tests | FIXED (part34 close-out, r766) — inventory delivered Phase 1.2; the two `on_event` handlers migrated to the FastAPI `lifespan` context manager with restart-revival and shutdown/prune behavior preserved; pinned by `tests/test_warning_budget.py` + `tests/api/test_penetration_security.py::...::test_job_mode_survives_lifespan_restart` |
| R-08 | P2 | `tools/performance_benchmark.py` | `--help` runs the full battery and fails in system Python (`No module named 'pandas'`); only `--fences` is parsed | Confirmed: no argparse/help handling; rewrites baseline report | Surprising tool behavior; no current performance numbers | 4 | Add proper CLI help/guard or document the no-help behavior; run in pinned env | `--help` exits 0 without benchmarks; fresh report on documented env | FIXED (Phase 4, r762-r763) — argparse `--help`/`--lanes`/`--report`/`--fences`; `--help` exits 0 without benchmarks; full 7/7-lane report `docs/QA/PART34_PHASE4_BENCHMARK_R763.md` after installing matplotlib 3.10.9 |
| R-09 | P2 | CI vs installer pins | `ci.yml` API job pins `fastapi==0.168.1`, `uvicorn==0.57.0`, `python-multipart==0.0.34`; `installer-requirements.txt` pins `0.168.3`, `0.58.0`, `0.0.37`; only `rdkit` has a cross-carrier test | Confirmed pin drift | CI tests a slightly different server stack than ships | 1.3 / 6 | Align both stacks in a dedicated dependency change with the API suite re-run; record pin sources in `docs/REPRODUCIBLE_GATES.md` | FIXED (part34 close-out, r766) — `ci.yml` (3 install steps) + `tools/setup_ci_env.sh` now pin fastapi 0.168.3 / uvicorn 0.58.0 / python-multipart 0.0.37 like `installer-requirements.txt`; guard `tests/test_dependency_pins_in_sync.py::test_ci_workflow_api_stack_pins_match_the_installer` plus the `setup_ci_env.sh` mirror pin |

## 7. Prioritized execution plan (part34 phases, in order)

1. **Phase 1.1 — lint fix (R-01)**: run `ruff check --fix` limited to
   `src/pharmaml/api/routes/ml.py` and `src/pharmaml/api/routes/visualization.py`;
   verify `ruff check src/pharmaml` exit 0; run the focused
   boundary/hygiene/connection tests (148 passed baseline); commit. Then
   re-check CI / Windows Release run verdicts (R-02).
2. **Phase 1.2 — warning inventory (R-07)**: collect warnings from focused
   suites; classify owners; migrate `on_event` only with lifecycle tests.
3. **Phase 1.3 — reproducible gate commands**: one documented command set
   for lint, typecheck, unit/API/frontend/browser tests, OpenAPI parity,
   architecture guards, Skills validation, demo data, wheel, Windows
   packaging; failure artifact collection.
4. **Phase 2 — architecture/maintainability**: resolve R-04/R-05; audit large
   route modules and `ml/catalog_data.py` only where evidence shows coupling
   or duplication; keep OpenAPI contract byte-identical.
5. **Phase 3 — scientific quality/reproducibility**: audit existing RunStore
   provenance, leakage guards, benchmark manifest, FAIR metadata.
6. **Phase 4 — compute/performance (R-08)**: profile large-data paths on
   documented hardware; resource admission on existing JobManager; never
   fabricate GPU/Windows numbers.
7. **Phase 5 — integrated workflows/UX**: audit existing workflow engine,
   typed contracts, Result Inspector, experiment comparison; implement only
   evidence-backed gaps.
8. **Phase 6 — security/observability/docs/release**: local structured
   diagnostics, Tauri/FastAPI boundary review, current C4/ADR docs, final
   same-SHA Windows evidence and PR.

Every phase task must map to a verification command; no phase is marked
complete without fresh output.

## 8. Change record (this round)

- **Objective**: start MASTER_PROMPT part34 at Phase 0; sync branch with
  latest main; record fresh baseline, risk register, and ordered plan.
- **Selected skills**: architecture-audit, integration-audit,
  living-docs-governance, writing-plans, test-driven-development,
  verification-before-completion (repo-scan pointer read, not installed).
- **Changed files**: this document; `worklog.md` entry; then the Phase 1.1
  lint fix in `api/routes/ml.py` and `api/routes/visualization.py` (separate
  commit).
- **Architecture impact**: none (docs only in Phase 0; lint fix changes no
  behavior).
- **Data/schema impact**: none.
- **Tests executed**: architecture metrics; architecture-audit import graph;
  connection audit `--check`; 148 focused pytest tests; skills validation;
  routing validation; `ruff check src/pharmaml`.
- **Benchmark evidence**: none in this round (performance tool needs pinned
  env; Phase 4).
- **CI/Windows evidence**: collected via GitHub API at capture — see §1.
- **Known risks**: R-01..R-08 above.
- **Rollback/recovery**: docs/lint edits are isolated; `git revert <commit>`
  restores the baseline.

## 9. Phase 1.2 / 1.3 addendum (r757)

- Warning inventory delivered: `docs/QA/PART34_WARNING_INVENTORY.md` (rows
  W-01..W-12, budget policy, lifespan migration gate), guarded by
  `tests/test_warning_budget.py`. R-07 is updated above.
- Reproducible gate command set delivered: `docs/REPRODUCIBLE_GATES.md`,
  guarded by `tests/test_reproducible_gates.py`; `tools/setup_ci_env.sh` now
  mirrors the `ci.yml` API job pins; `tools/ci_diagnostics.py` + `ci.yml`
  failure-artifact steps added; `tests/test_ci_diagnostics.py` covers the
  sanitizer. R-09 (CI vs installer pin drift) is recorded above.

## 10. Phase 2 addendum (r758)

- Full Phase 2 record: `docs/QA/PART34_PHASE2_ARCHITECTURE.md`.
- W-04 feature-name warning fixed at source
  (`ml/preprocessing.py::_align_model_input`; named frames in
  `ml/semi_supervised.py`); regression tests
  `tests/test_feature_name_warnings.py` (7 tests).
- R-03 resolved (identified `POST /api/v1/system/shutdown`, Tauri host
  lifecycle, already documented/pinned); R-04 fixed (`import_graph.py`
  separates hard/lazy scopes; hard cycle count 0 matches
  `architecture_metrics.py`); R-05 fixed (dunder protocol hooks excluded
  from duplicate probe; probe now `{}`).
- Fresh metrics after changes: 401 files/modules, 1071 internal edges,
  0 cycles, 0 forbidden-direction edges, duplicate probe `{}`;
  `connection_audit.py --check` green (245 paths, 252 ops,
  `backend_only=1` documented, parity true).
- OpenAPI contract kept byte-identical (no route/schema edit;
  `test_connection_audit.py` parity gate passes).

## 11. Phase 3 addendum (r760, started — not complete)

- Full Phase 3 start record:
  `docs/QA/PART34_PHASE3_SCIENTIFIC_AUDIT.md`.
- P3-01 fixed: the home-path literal in `tests/test_ci_diagnostics.py`
  (which failed the shipped-tree leakage guard) is now assembled at
  runtime; `tests/test_leakage.py` + `tests/test_ci_diagnostics.py`
  pass (7 passed).
- P3-02 fixed: dataset source `sha256` is now carried by
  `DatasetRecord.view`, preserved on persistence recovery, and added to
  the RunStore `_dataset_lineage` block; pinned by
  `tests/api/test_phase3_provenance_api.py` (2 tests).
- W-07 fixed at source without warning filters: guarded Pearson math in
  `md/study.py::metric_correlations` and
  `application/deep_learning.py::_validation_correlation`; pinned by
  `tests/test_phase3_scientific_audit.py` (2 tests); MPNN target test
  passes with `-W error::RuntimeWarning`.
- Open for the rest of Phase 3: P3-03 benchmark manifest environment/
  protocol metadata; P3-04 FAIR metadata block in the reproducibility
  manifest/model card; P3-05 W-03 convergence metadata in run
  provenance. R-08 (`performance_benchmark.py --help`) remains OPEN.
- Environment limits observed this round: `matplotlib` absent from the
  temp venv (plot test blocked); async job-mode tests refused because
  the sandbox reports `0 B of 0 B` RAM budget.
- Fresh combined verification (new pins + leakage/split/provenance/
  manifest/docs/budget/gates, 19 files): **254 passed in 35.89s**.

## 12. Phase 3 follow-up addendum (r761)

Dated correction to §11: P3-03, P3-04, and P3-05 are now fixed and
pinned; all tracked Phase 3 audit findings (P3-01..P3-05) are closed.

- **P3-03 fixed:** `tools/benchmark_core.py` adds
  `MANIFEST_SCHEMA`/`PROTOCOL`/`build_manifest()`; new baselines write
  `benchmark_baseline.manifest.json`, `benchmark_trend.py` records a
  `manifest` per history row, and the committed legacy manifest
  `tools/benchmark_baseline.manifest.json` marks unknown legacy
  environment fields as `null` ("not recorded").
- **P3-04 fixed:** `src/pharmaml/fair_metadata.py` (`pharmaml-fair/1`)
  supplies license/citation/keywords/identifier metadata; added as
  `fair_metadata` to `studio/reports.py::write_manifest` and
  `ml/model_card.py` (structured card + Markdown/HTML rendering).
- **P3-05 fixed / W-03 closed:** `TrainingResult.convergence` captures
  fitted-estimator convergence facts and lands in the RunStore record as
  `algorithm.convergence` (and in CLI provenance as
  `training.convergence`). Convergence warnings remain visible; no
  warning filter was added.
- New pins: `tests/test_phase3_followups.py` (7 tests; red before fixes,
  green after). `tests/test_phase3_followups.py` plus related focused
  tests: **124 passed, 2 deselected** (the two known sandbox-blocked
  async job-mode tests).
- Architecture metrics regenerated for the new module:
  `docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json` = 402 files,
  1073 edges, 0 cycles, 0 forbidden-direction edges, duplicate probe `{}`.
- Final combined r761 run (17 files incl. follow-ups + architecture/
  hygiene/connection; `-k "not TestJobMode"`): **680 passed,
  2 deselected in 61.68s**.
- Environment limits from §11 still apply here: no `matplotlib`, and
  async jobs are refused because the sandbox reports zero RAM budget.
  Full suite, frontend build/Vitest, browser E2E, and Windows/Tauri/CI
  were not run.

## 13. Phase 4 start addendum (r762)

Dated correction to §11/§12 environment notes and R-08.

- **Compute admission fix (P4-01):** the async `AdmissionRefused`
  (`0 B of 0 B` RAM budget) was caused by
  `runtime/compute_scheduler.py::_available_memory()` returning `0`
  when optional `psutil` was missing. It now falls back to a stdlib
  probe (`_filesystem_available_memory`: tighter of cgroup v2
  `memory.max` and `/proc/meminfo` `MemAvailable`, then POSIX
  `sysconf`), keeping `runtime` a stdlib leaf. `tests/api/test_runs.py`
  now passes **39 passed in 22.02s** including both `TestJobMode` tests
  in the psutil-absent temp venv.
- **R-08 fixed:** `tools/performance_benchmark.py` has argparse
  `--help`, `--lanes`, `--report`, and `--fences`; `--help` exits 0
  without benchmarks. Fresh bounded run measured 5 of 7 lanes in 41.15s
  (child peak RSS 0.435 GiB, sandbox 4 CPUs / 8.0 GiB RAM, no GPU), all
  inside fences; committed report
  `docs/QA/PART34_PHASE4_BENCHMARK_R762.md`. `scatter_150k` and
  `heatmap_64` were not run because `matplotlib` is absent — no plot
  numbers are claimed.
- **W-06 profiled (P4-03):** bounded Isomap profile shows
  `SparseEfficiencyWarning` comes from sklearn
  `_fix_connected_components` writing to its own csr graph;
  `ml/manifold.py` constructs no sparse matrix. W-06 stays CLASSIFIED
  (third-party) and visible; no filter added.
- **Phase 4 audit:** `docs/QA/PART34_PHASE4_PERFORMANCE.md`.
- **Fresh combined r762 run** (17 files incl. Phase 4 pins, all of
  `tests/api/test_runs.py`, Phase 3 pins, docs/leakage/warning, manifold,
  architecture/hygiene/connection): **677 passed in 76.15s**.
- **Environment limits after r762:** async job-mode tests now run here;
  `matplotlib` absence still blocks chart tests; full suite, frontend
  build/Vitest, browser E2E, Windows/Tauri/CI and GPU remain unrun.

## 14. Phase 4 finish addendum (r763)

- **P4-04 fixed:** `ml/parallelism.py::_virtual_memory_available()` now
  falls back to `utils.resources.available_memory_bytes()` when optional
  `psutil` is absent, so the per-job memory-aware clamp and
  `available_bytes` stay active instead of degrading to unclamped. New
  red-then-green pin in `tests/test_phase4_performance.py`; R763
  parallel lane records `estimated_bytes=122880000
  available_bytes=8226840576`.
- **Chart lanes measured:** installed `matplotlib==3.10.9` into the temp
  venv; full 7/7-lane benchmark report committed at
  `docs/QA/PART34_PHASE4_BENCHMARK_R763.md` (exit 0, wrapper wall
  43.94s, child peak RSS 0.428 GiB; `scatter_150k` 0.35s,
  `heatmap_64` 0.09s, all lanes inside fences). R-08 is fully closed;
  R762 5-lane report kept as history.
- **Stress suite:** `tests/test_stress_performance.py -k "not
  stays_off_the_gui_thread"` = 9 passed, 1 deselected in 35.33s; the
  legacy PySide6 GUI test is blocked by absent PySide6/pytest-qt.
  `tests/test_md_plots.py::test_correlation_ligand_values_and_undefined_constant`
  now passes with matplotlib installed.
- **Remaining-path audit:** 43 `JobManager.submit` sites across 14
  route files; 2 pass `requested_workers` (ML train, DL train) and draw
  `ComputeScheduler` admission, while all 43 default `expensive=True`
  and use the 2-slot expensive semaphore. The other 41 heavy async
  lanes do not request central worker/RAM budget; sync ML training uses
  the per-job parallelism clamp without a scheduler reservation. This is
  recorded as accepted coverage limit P4-05 in
  `docs/QA/PART34_PHASE4_PERFORMANCE.md` §7.4. Upload cap 64 MiB,
  artifact cap 256 MiB, CSV 50k-row chunking (concat copy noted), and
  whole-workbook Excel reads are documented in §7.3.
- **Fresh combined r763 run** (21 files incl. non-GUI stress suite,
  parallelism/scheduler, runs/job-mode, Phase 3, docs/leakage/warning,
  manifold/plot, architecture/hygiene/connection; optional boosting and
  legacy GUI tests deselected): **721 passed, 3 skipped, 5 deselected in
  129.75s**.
- **Environment limits after r763:** optional `xgboost`/`lightgbm`/
  `catboost` extras and `PySide6`/`pytest-qt` remain absent (3 optional
  boosting parametrizations and the legacy GUI test not run); no GPU,
  Windows/Tauri, frontend, browser, or full-suite test ran.

## 15. Phase 5 addendum (r764)

- Full Phase 5 record: `docs/QA/PART34_PHASE5_WORKFLOWS.md`.
- **P5-01 fixed:** typed cross-domain contract — `PORT_KINDS` gains
  `admet_report` (9 kinds); new `admet.scorecard` step over the real
  `pharmaml.ml.admet.summarize_molecule` backend; `report.generate` gains
  the optional `admet_report` input and renders its table; new
  `admet-triage` template (9 nodes: import → standardize → descriptors →
  split → selection → train → evaluate + ADMET scorecard → report) — the
  second integrated pipeline over real backends.
- **P5-02 fixed:** artifact records carry `step_id`, `run_id`,
  `schema_version` (`pharmaml-artifact/1`) and a bounded JSON-safe
  `summary`; nodes carry effective `params`; runs carry an
  `inputs_summary` without raw rows.
- **P5-03 fixed:** Result Inspector — `inspect_run` +
  `GET /api/v1/workflow/runs/{run_id}/inspect` (producer, inputs, nodes,
  scalar tables, step provenance, limitations) and a frontend **Inspect
  result** button in the ledger drill-down.
- **P5-04 fixed:** compatibility-gated workflow comparison —
  `compare_runs` + `POST /api/v1/workflow/compare` (same workflow + spec
  digest only; 422 names the mismatched dimension; arithmetic facts
  only) and ledger compare checkboxes/table in the Workflow Builder.
- Contract/audit truth: OpenAPI 247 paths / 254 ops / 188 schemas;
  `connection_audit.py --check` green (253 connected + 1 documented
  backend-only); architecture metrics 402 files / 1075 edges / 0 cycles
  / 0 forbidden edges (regenerated R441 file).
- Capability roadmap audit recorded in the Phase 5 document §3
  (Existing / Partial / Missing, with probes); no Missing item was
  implemented this round. External connectors stay unimplemented
  (offline-first).
- Fresh verification: 58 backend workflow pins (phase 5 engine/API +
  existing workflow suites) + focused frontend Python pins + Vitest 15 +
  parser pins 4 + `bun run typecheck` clean + ruff clean + connection
  audit green. Full ten-chunk gate, full frontend battery, browser E2E,
  Tauri/Rust build, and Windows lanes were NOT run here.

## 16. Phase 6 addendum (r765)

- Full Phase 6 record: `docs/QA/PART34_PHASE6_RELEASE_AUDIT.md`.
- **P6-01 fixed:** local-first observability — new
  `api/observability.py` (sanitized bounded recent-log ring, 16-hex
  correlation IDs), `X-Request-ID` middleware (slow/failed requests only
  recorded), and `GET /api/v1/system/diagnostics` extended into the local
  export bundle (`bundle_schema`, `generated_at`, `platform`,
  `recent_logs`, `recent_jobs`); frontend gains **Download diagnostic
  bundle** and renders the recent-log ring (5 new bilingual keys).
  OpenTelemetry: not adopted (offline-first; decision recorded).
- **P6-02 fixed:** `Persistence.restore_bundle` bounds (entry count 1024,
  entry 512 MiB, total 2 GiB, no duplicates, no `\`/`:`/traversal names)
  enforced before any read/write; hard-read cap defeats lying headers; all
  payloads validated before writing (no partial restore).
- **P6-03 fixed:** `Persistence.status()` reports the real
  `PRAGMA journal_mode`.
- **P6-04 fixed:** `tests/test_ci_diagnostics.py` no longer carries a
  literal token-shaped fixture; strict secret scan green again.
- Trust boundary: Tauri capability stays `core:default` only; Host/Origin/
  token/CORS controls verified by `test_threat_model_surfaces.py` and
  `test_artifact_cors_exposure.py` (passed). Docs governance roles mapped
  to existing surfaces (no new top-level doc tree).
- Fresh verification: 1167 passed / 2 skipped / 1 deselected (28-file
  focused gate; the deselected test asserts torch is importable and this
  venv has no torch); 27 new Phase 6 pins; frontend typecheck clean + 31
  focused Vitest; `ruff` clean; `connection_audit.py --check` green
  (parity true); architecture metrics 403 files / 1075 edges / 0 cycles /
  0 forbidden; packaging static validation 30/31 (the FAIL is the pinned
  stack importability check in this incomplete venv). NOT run: full
  ten-chunk gate, full frontend battery, browser E2E, Tauri/Rust build,
  Windows build/install/uninstaller lanes (not runtime tested), same-SHA
  CI/Windows evidence (pending on the pushed branch), on-device walk.

## 17. Part34 close-out addendum (r766)

- **R-09 closed (CI vs installer API-stack pins):** `.github/workflows/ci.yml`
  (3 install steps: studio browser smoke, API job, docstring examples) and
  `pharma-ml-toolkit/tools/setup_ci_env.sh` now pin `fastapi==0.168.3`,
  `uvicorn==0.58.0`, `python-multipart==0.0.37` — the installer builds (and
  the commented block in `requirements.txt`). New guard
  `tests/test_dependency_pins_in_sync.py::test_ci_workflow_api_stack_pins_match_the_installer`
  checks every workflow literal against the installer;
  `tests/test_reproducible_gates.py::test_setup_ci_env_mirrors_the_api_job_pins`
  keeps the local mirror equal to the `api` job. `docs/REPRODUCIBLE_GATES.md`
  §1 records the aligned pin source; the "known pin drift" paragraph is replaced.
- **R-07 / W-01 closed (legacy `on_event` lifecycle):** `api/__init__.py` now
  registers a single `lifespan` context manager (`lifespan=_lifespan`) instead
  of the two deprecated `@app.on_event` handlers. Behavior is unchanged:
  startup revives a shut-down `JobManager` (the r438 restart lane) and the
  shutdown phase closes the CURRENT manager and calls `persistence.prune_jobs()`
  (failure swallowed and logged); the `finally` also keeps shutdown on a
  serving exception. `tests/test_warning_budget.py` now forbids `on_event`
  handlers and requires the `lifespan=_lifespan` hook.
- Fresh verification: focused guard/lifecycle run plus the API/lifecycle suites
  listed in worklog r766 on the aligned stack (fastapi 0.168.3, uvicorn 0.58.0,
  python-multipart 0.0.37); exact counts in worklog r766. NOT run here: full
  ten-chunk backend gate, full frontend Vitest battery, browser E2E, Tauri/Rust
  build, Windows EXE/MSI/install-smoke/uninstaller lanes, same-SHA CI/Windows
  evidence, on-device walk. No release-ready claim.
- Phase 6 close-out: all eight Phase 0 plan items and all risk-register items
  R-01..R-09 now have a disposition; R-06 (environment) and the Windows/CI
  evidence stay environment-blocked as recorded. PR opened from
  `freebuff/5606c65543e27cfcf0b108f5-part34` into `freebuff/part34-phase0`.

## 18. Warning-inventory close-out addendum (r767)

- **W-08 fixed (r767):** `viz/figures.py::render_matplotlib` draws a legend
  only when a trace carries a label (`ax.get_legend_handles_labels()[1]`),
  so unlabeled figures no longer emit matplotlib's "No artists with labels
  found to put in legend" warning; labeled figures keep the legend.
- **W-09 fixed (r767):** `data_profiling.py::_infer_kind` calls
  `pd.to_datetime(sample, format="mixed", errors="coerce")` (pandas >= 2.0 is
  the declared floor in `pyproject.toml`) — explicit opt-in to per-element
  parsing instead of pandas' silent inference fallback that emitted "Could
  not infer format ...". Plain string columns stay `categorical`, ISO date
  columns stay `datetime`, the >0.9 parse bar is unchanged.
- Red-first pins in `tests/test_phase3_scientific_audit.py` (3 failed before
  the fix: both date-inference pins and the legend pin), green after.
  Combined run `tests/test_phase3_scientific_audit.py
  tests/test_csv_standardize.py tests/api/test_datasets_ml_artifacts.py` =
  172 passed. `tests/test_viz.py` = 387 passed, 6 skipped, 5 failed,
  3 errors — every failure/error is an absent optional wheel in the temp
  venv (`torch` for the generative notebook / RL panels, `nbformat` for the
  notebook artifacts), not this change.
- Inventory rows still open/tracked: W-02 (version-dependent
  TestClient/httpx deprecation, tracked), W-10/W-11 (allowlisted
  suppressions), W-12 (frontend/Windows lanes not measured here).
- **CI evidence note:** `.github/workflows/ci.yml` triggers on `push` and
  `pull_request` to `main` only. PR #88 targets `freebuff/part34-phase0`,
  so no CI run is queued for `7cf022e5` or this round (GitHub API: 0
  workflow runs for the branch and for the SHA). Same-SHA CI evidence needs
  the final PR into `main` or an owner `workflow_dispatch`;
  `windows-release.yml` (tags `v*` / dispatch) and `windows-install-smoke.yml`
  (dispatch) are owner/tag-driven.

— prepared 2026-12-24 on `freebuff/part34-phase0` from main `89653f89`;
close-out addendum 2026-12-25; warning close-out addendum 2026-12-25.

## 19. Phase 5 roadmap close-out addendum (r768)

- **Re-audit of `PART34_PHASE5_WORKFLOWS.md` §3:** three rows recorded as
  Missing in r764 were probe false negatives and are Existing — R-group
  decomposition (`ml/sar.py`: `RGroup`, `rgroup_decomposition`,
  `rgroup_table`), transporter-mediated DDI for P-gp/ABCB1 and ABCG2
  (`pkpd/ddi.py`: `P_GP_DDI_RECORDS`, `ddi_classification`,
  `qualification_metrics`, `ddi_network_summary`), and batch virtual
  screening (the docking campaign lane: `docking/workflow.py::run_vina_batch`,
  `/api/v1/docking/campaign`).
- **Implemented (r768):** `ml/scaffold_network.py` (two-tier Murcko/generic
  scaffold graph, schema `pharmaml-scaffold-network/1`);
  `pharma/exposure_response.py` (Emax / sigmoid Emax / inhibitory Emax fits
  through the toolkit's own `pharma.pd` models, schema
  `pharmaml-exposure-response/1`); workflow steps `docking.score` and
  `md.timeseries` with port kinds `docking_report` / `md_report` and the
  `docking-md` template; `report.generate` accepts the two report kinds and
  its `metrics` input is optional. Counts now: 13 steps, 11 port kinds,
  4 templates; OpenAPI unchanged (no route contract change).
- **Honest scope:** the docking-MD pipeline scores an inline handoff table
  (no engine binary, no trajectory file, no MDAnalysis run); external
  scientific connectors remain NOT implemented (offline-first).
- **Not run here:** full ten-chunk backend gate, frontend battery/build
  (no frontend change), browser E2E, Tauri/Rust build, Windows
  EXE/MSI/install-smoke lanes, same-SHA CI/Windows evidence. PR #88 targets
  `freebuff/part34-phase0`; `ci.yml` triggers on `main` only.

## 20. Docking-MD UI wiring and molecule MPO addendum (r769)

- **docking-md UI wiring:** `MLPage.tsx` `wfTableSummaryText` now formats
  the Result Inspector summaries for `docking_report` (ligands, invalid,
  duplicate repeats, best ligand efficiency) and `md_report` (groups,
  analyzed groups, rows, metrics, groups with correlations). The Workflow
  Builder already serves `docking-md` and the two new steps from the real
  templates/steps routes; frontend pins were trued to 13 steps / 11 port
  kinds + the `docking-md` template, with new cases for template selection
  and the inspector tables. `bun run typecheck` exit 0; focused Vitest 16
  passed.
- **Next Phase 5 gap — molecule-level MPO:** new `ml/mpo.py`
  (`MPO_GOALS`, `MPO_SCHEMA = "pharmaml-mpo/1"`, `PropertyConstraint`,
  `score_mpo`, lazy exports in `ml/__init__.py`) implements molecule-level
  MPO with property constraints: four goals, Derringer-Suich desirabilities,
  weighted geometric mean, required acceptance gates, properties from frame
  columns or `admet.physchem_panel`, invalid-row accounting and JSON-safe
  bounded output. Pinned by `TestMoleculeMpo` in
  `tests/test_phase5_remaining.py` plus one doctest.
- OpenAPI unchanged (no route change); workflow registry unchanged (13
  steps / 11 port kinds / 4 templates); architecture metrics 406 files /
  1084 edges / 0 cycles; docs index 991 symbols. Not run: full ten-chunk
  gate, frontend build, browser E2E, Tauri/Rust build, Windows lanes,
  same-SHA CI/Windows evidence, on-device walk.

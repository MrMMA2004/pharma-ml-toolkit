# Part 33 remediation report — Phases 3–5 (source-verified) / Phase 6 (blocked)

- **Repository**: `MrMMA2004/pharma-ml-toolkit`
- **Starting SHA**: `c7222c01` (origin/main, r741 — already carried Phases 0–2.2)
- **Branch**: `freebuff/part33-phase3-5`
- **Version**: `1.2.304` (in flight; not bumped)
- **Decision**: **PARTIAL** — Phases 3–5 source contracts and focused tests are
  verified on Linux; the Phase 6 clean Windows rebuild and installed-GUI
  acceptance are **BLOCKED** (no Windows runner, Tauri toolchain, or native
  EXE/MSI in this sandbox).

## Implemented changes

### Backend

- `POST /api/v1/datasets/{dataset_id}/columns` (`routes/datasets.py`):
  one bounded batch request for an ordered column list (1–40 columns, limit
  1–5000, `head`/`evenly` deterministic sampling). Returns requested order,
  original row index/order, aligned values + null masks, per-column schema
  (`name`, `dtype`, `numeric`, `unit`, `non_null`), and explicit
  `n_rows`/`returned`/`truncated`/`sampling_method`. Duplicates, unknown
  columns, empty datasets and out-of-range requests are 422s with guidance.
  The existing single-column `GET …/column/{column}` bridge is unchanged.
- `POST /api/v1/applicability-domain/x-test` (`routes/applicability_domain.py`):
  server-side assembly of the model-ordered x_test matrix from the registered
  dataset. Validates the model's exact feature schema/order before allocation,
  refuses target columns, is bounded (50,000 rows / 25M cells), preserves row
  identity/order, excludes and names non-numeric/non-finite rows, and returns
  a bounded preview + `matrix_sha256`. The full matrix stays server-side.
- `POST /api/v1/applicability-domain/analyze` and `/leverage-williams` accept
  `use_dataset_x_test=true` with no `x_test` JSON body and reuse the same
  assembly, returning `x_test_assembly` provenance. The request validator
  refuses both-sources or neither-source for analyze.
- `GET /api/v1/visualization/catalog` now names per-row `owner`,
  `prerequisite`, `endpoint`, `cost`, and per-route `formats`, and adds the
  `model-explainability` family (SHAP/feature-importance/correlation/
  similarity/PLIF heatmaps) pointing at the existing `POST /api/v1/ml/explain`
  lane with its trained-compatible-model prerequisite.

### Frontend

- `services/datasets/client.ts`: typed `columns()` batch client + runtime-narrowed
  parser.
- `services/ml/client.ts` + `features/ml/MLPage.tsx`: `assembleXTest()` replaces
  the per-feature `Promise.all(features.map(datasetsApi.column(...500)))`
  fan-out; analyze/Williams send `useDatasetXTest` and `xTest: null` after the
  server-side assembly. Assembly line reports dataset rows assembled
  server-side (no 500-row cap).
- `features/visualization/VisualizationPage.tsx`: new **Imported dataset —
  StatPlots source** lane covering all six kinds. Single-column kinds use one
  aligned column; regression uses aligned x/y pairs; pairgrid/clustermap use
  2–9 selected columns as a labelled aligned matrix. Validation before the
  stat request is field-specific (missing column, same x/y, <2 or >9 columns,
  too few complete rows, constant regression/matrix columns, non-numeric
  columns), keeps the raw structured detail in an expandable Diagnostics block,
  and always states total rows, returned rows, sampling method and exclusions.
  The old single-column bridge card is preserved for compatibility.
  The catalog table now shows owner, API/plot endpoint, prerequisite, cost and
  per-route formats.
- Phase 5 navigation: new `WorkflowSectionContext` provider. `WorkflowShell`
  registers its canonical resolved stage registry and active stage, and the old
  in-page H1 dropdown is removed (plain `<h1>`). `WorkspaceNav` renders the
  section menu anchored to the active workspace tab with fixed positioning
  from the tab's bounding box, resize/scroll repositioning, viewport collision
  handling, internal `max-height` vertical scrolling, `role=menu`/`menuitem`,
  `aria-haspopup`/`aria-expanded`/`aria-controls`/`aria-current`, click,
  ArrowDown/ArrowUp, Escape with focus restore, outside pointer/focus close
  and workspace-change close. The workspace strip is `flex-wrap`; the old
  horizontal-scroll container and `shrink-0` buttons are removed.
- i18n: English + Persian keys for the new catalog columns and updated AD
  assembly line (79 -> 81 keys in `mlApplicabilityDomain`);
  `types/api.d.ts` and `contracts/openapi.json` regenerated.
- AD x_test assembly now exposes a busy state, a cancel action and retry after
  failure: `AssembleXTestOptions.signal` threads an `AbortSignal` through the
  API client, `MLPage` aborts on dataset/model change or cancel, ignores stale
  responses, and renders a disabled "assembling…" button plus a cancel button
  (localized in English and Persian).

### Tests and QA artifacts

- New `tests/api/test_part33_phase3_4.py` (batch columns, x_test assembly,
  dataset-backed analyze/Williams, reported 1,433 × 1,000 full-row assembly).
- New Vitest suites `StatDatasetLane.test.tsx` and
  `WorkspaceNav.sectionMenu.test.tsx`; updated affected ML/visualization/shell/
  keyboard/audit tests and Python pins. Added the 1,433 × 1,000 one-request UI
  path test, AD assembly busy/cancel/retry test, and StatDataset busy/error/
  retry test.
- New `docs/QA/PART33_BACKEND_VISUALIZATION_AUDIT.md` (Phase 6.1 source audit
  of visualization routes, plot modules, exporter/MIME map, PyInstaller inputs
  and the 26-row frozen matrix).
- Full-suite repairs: contract pins moved to 236 paths / 178 schemas (new Part
  33 routes/DTOs), catalog family pin 7 -> 8 (model-explainability), stale
  Vina test fixtures trued to valid PDBQT records for the Phase 2.2 preflight,
  and an autouse test-conftest figure cleanup prevents matplotlib figure leaks
  from making later CLI tests order-dependent.
- Regenerated `docs/QA/STAGE_COVERAGE_STATUS.json` and
  `docs/QA/STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md` via
  `tools/build_stage_coverage.py` (new routes in the machine inventory;
  110 producers / 147 operations, 106 PASS / 4 NOT_APPLICABLE).

## Commands executed in this sandbox

| Check | Command | Result |
| --- | --- | --- |
| Python focused suites | `pytest tests/api/test_part33_phase3_4.py tests/api/test_ad_highdim.py tests/api/test_visualization_stat_matrix.py tests/api/test_contracts.py tests/test_visualization_workspace.py tests/test_frontend_viz_bridge.py tests/test_frontend_services.py tests/test_frontend_i18n.py tests/test_frontend_foundation.py tests/test_frontend_quality.py tests/test_frozen_feature_matrix.py tests/test_workflow_contract_r442.py tests/test_stage_coverage.py -q` | exit 0 |
| Frontend typecheck | `cd frontend && npm run typecheck` | exit 0 |
| Frontend focused Vitest | `npx vitest run` over the 14 affected suites (nav, workflow shell/chrome/keyboard, App, dataset bridge, StatDataset lane, viz catalog, ML AD lanes) | 14 files / 89 tests passed |
| Stage coverage guard | `python tools/build_stage_coverage.py --check` | exit 0 (110 producers, 147 operations, 106 PASS / 4 NOT_APPLICABLE) |
| Skill validator | `python3 skills/pharmaml_skill_validator.py` | exit 0 (10 packs valid) |
| OpenAPI/type generation | `python tools/export_openapi.py`; `npm run generate:types` | both exit 0 (236 paths, 178 schemas) |
| Frontend full Vitest | `npm --prefix frontend test -- --testTimeout=30000 --hookTimeout=30000` | exit 0 — 308 files / 2,127 tests passed |
| Frontend typecheck | `npm --prefix frontend run typecheck` | exit 0 |
| Backend full ten-chunk gate | `pytest tests/test_[a-z]*.py` split a-g/h-l/m-p/q-s/t-v/w-z + `tests/api/test_[a-z]*.py` split a-f/g-m/n-z + `pytest src/pharmaml --doctest-modules` (`-n 3 --dist loadfile -o addopts=""`) | 11,002 passed, 18 skipped, 1 failed (fixed after the gate; see below) |

Backend chunk results: `tests_a_g` 4,854 passed / 4 skipped; `tests_h_l`
533 passed; `tests_m_p` 1,263 passed / 1 skipped; `tests_q_s` 945 passed /
1 skipped / 1 failed; `tests_t_v` 580 passed / 7 skipped; `tests_w_z` 186
passed / 1 skipped; `api_a_f` 784 passed; `api_g_m` 274 passed; `api_n_z` 615
passed / 1 skipped; `doctests` 968 passed / 3 skipped. The single failure is
`tests/test_repository_hygiene.py::test_owner_research_mirror_stays_removed`:
the branch history includes workspace-snapshot commit `847b0b92` (subject
`49d0f003-...`, only on this branch, not on `origin/main`), which tracks the
118-file dev-time mirror under `scratch/ml-codes-extract/`. That mirror is
byte-identical to the canonical tracked owner data (`extracted/` 118 files,
`upload/extracted_*` 27 files). Follow-up fix: `git rm -r --cached
scratch/ml-codes-extract` untracked the mirror from the branch index without
deleting the files on disk, and the hygiene test now passes 6/6. All failures
caused by Part 33 code or the local test environment (missing optional
packages/GUI libraries, root web-console `node_modules`, stale contract and
fixture pins, pytest-qt plugin auto-load, cross-test figure leaks) were fixed
and re-run green.

The Python venv for these runs installed the core + optional probe packages
(`fastapi`, `pydantic`, `numpy`, `pandas`, `scipy`, `scikit-learn`,
`matplotlib`, `joblib`, `openpyxl`, `httpx`, `pytest`, `python-multipart`,
`seaborn`, `MDAnalysis`, `rdkit`, `numba`, `llvmlite`, `meeko`, `gemmi`) so
the frozen-feature probe tests resolved in source mode.

## Skills used

- Router selection recorded from the Part 33 prompt: brainstorming,
  writing-plans, execution/verification, python-engineering, fastapi-patterns,
  api-design, react-patterns, react-testing, stage-visualization,
  scientific-ml-validation, frontend-a11y, performance profiling,
  desktop-release-qa.
- Read in this session: `.agents/skills/specialized/stage-visualization/SKILL.md`
  and `skills/superpowers/verification-before-completion/SKILL.md`;
  `skills/pharmaml_skill_validator.py` run green.

## Honest gaps (Phase 6 and beyond)

1. **BLOCKED — Windows clean rebuild + installed-GUI acceptance (Phase 6.1/6.2).**
   No Windows runner/Tauri build here, so there is no new EXE/MSI, no installed
   sidecar verification, no Windows workflow run ID, no archive hashes, and no
   clean-install upgrade result. CI Windows Release/Install Smoke must be run
   on the pushed branch.
2. **NOT TESTED — installed-GUI interaction/responsiveness and viewport matrix.**
   Phase 5 menu anchoring/wrapping is covered by component tests (DOM, ARIA,
   fixed positioning, `flex-wrap`, `max-height`, keyboard/pointer paths), not by
   browser/installed-GUI screenshots at 1920/1440/1024/768/375 widths. Long-task
   profiling under the 1,433 × 1,000 workload was not measured on a native
   WebView; the backend assembly test proves the full matrix is processed
   server-side without browser fan-out.
3. **DONE in this sandbox.** The full frontend Vitest suite passed (308
   files / 2,127 tests) and the full backend ten-chunk gate ran 11,002 passed
   / 18 skipped / 1 failed. The one failure was the branch-base workspace
   snapshot `847b0b92` tracking the duplicate `scratch/ml-codes-extract/`
   mirror; it was fixed by untracking those 118 paths from the index while
   keeping the files and canonical copies intact (`test_repository_hygiene.py`
   now 6 passed).
4. **DONE (source) — Phase 3.4/3.5 breadth.** The catalog declares per-route
   formats/owner/prerequisite/cost and every family advertises at least one
   format. The export contract audit now checks figure, table
   (CSV/TSV/XLSX/MD/JSON/HTML) and model (joblib) downloads for MIME type,
   Content-Length, ETag, X-Artifact-SHA256, body sha256, round-trip parsing,
   conditional GET (304), tamper refusal, download audit rows, and unsafe
   filename sanitisation. A shared `CONTENT_TYPES` registry serves the
   artifact, visualization, MD, AMR and docking routes. CI runs the
   catalog/export gate and the frozen feature probe in source mode, and the
   `test` extra is declared with torch split into `test-deep`. The installed
   Windows acceptance still rides Phase 6.
5. **NOT TESTED — native CPU/WMI telemetry and frozen-sidecar probes.** Source
   tests for the previously landed CPU-temperature/receptor/docking work stay
   in the suite, but the installed frozen sidecar on Windows was not available
   here; no fabricated reading was introduced.

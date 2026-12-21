# Stage-Level Visualization and Download Test Report

Date: 2026-12-21. Environment: Linux sandbox, Python 3.12 temporary virtual
environment with RDKit 2026.09.3, numpy 1.26.4, pandas 2.3.3, scikit-learn
1.7.2, FastAPI/httpx installed for Python tests. Frontend dependencies were
installed from the lockfile with `npm ci` (217 packages), so frontend
typecheck, production build, focused Vitest suites, and a browser check of
the Bacteriology overview Demo Data section were executed.

## What Was Executed

| Command / check | Result |
|---|---|
| `python tools/build_example_data.py --check` (in `pharma-ml-toolkit`) | exit 0 — 47 files byte-identical, 49 owned, no orphans, verify pins passed |
| `python tools/build_samples_manifest.py` | exit 0 — 18 entries |
| `python tools/build_stage_coverage.py` and `--check` | exit 0 — 110 producers across 10 workflows; 147 producer operations; `PASS`: 106, `PARTIAL`: 0, `NOT_APPLICABLE`: 4, `MISSING`: 0 |
| `python -m pytest tests/test_stage_coverage.py -q` | 5 passed |
| `python -m pytest tests/test_viz.py -q -k "export_table or html_report or report"` | **BLOCKED** — collection failed because `matplotlib` is not installed in the current temporary pytest venv; the existing source test remains referenced as backend format evidence, not re-executed here |
| `python -m pytest tests/test_skill_routing.py tests/test_stage_coverage.py tests/test_database_audit.py tests/test_data_provenance.py tests/test_cellline_examples.py tests/api/test_samples_packaging.py tests/api/test_samples.py -q --deselect tests/api/test_samples.py::TestWorkflowUsability::test_docking_ligand_preparation_over_the_demo_library` | 99 passed, 1 deselected; the deselected test fails only because Meeko is not installed (environmental) |
| `python3 scripts/validate-skills.py` (repository root) | exit 0 — 57 active skills, 57 registry entries, 57 example pairs, 0 routing errors, 24 ecosystem tests OK |
| `npm ci --no-audit --no-fund` (in `pharma-ml-toolkit/frontend`) | exit 0 — 217 packages installed from `package-lock.json` |
| `npm run typecheck` (in `pharma-ml-toolkit/frontend`) | exit 0 — strict `tsc --noEmit` passed |
| `npm run build` (in `pharma-ml-toolkit/frontend`) | exit 0 — `tsc --noEmit` and Vite production build passed; Vite printed only the existing large-chunk warning |
| `npx vitest run src/components/demo/__tests__/DemoDataSection.test.tsx src/components/demo/__tests__/DemoDataSection.i18n.test.tsx src/features/bacteriology/__tests__` | exit 0 — 12 test files, 113 tests passed, including the new overview DemoDataSection test (17 tests in `BacteriologyPage.test.tsx`). The figures test selector was tightened to the figure card's exact `Download` button after it matched both the figure card and the shared stage download card. |
| `npx vitest run` (full frontend suite, after fixing 4 failures) | exit 0 — 296 test files, 2051 tests passed (347.97 s). Fixed a missing-`content_type` crash in `StageVisualizationDownload`, supplied the artifact preview mock in the Datasets Visualize i18n lane, and scoped the RSM duplicate-figure/artifact assertions to the shared stage rendering. |
| `npx vitest run src/components/workflow/__tests__/StageVisualizationDownload.serializers.test.tsx src/components/workflow/__tests__/WorkflowShell.test.tsx` (after adding the serializer lane) | exit 0 — 2 test files, 35 tests passed (7 serializer/lifecycle tests + 28 shell tests). The full suite was not rerun after adding this new test file. |
| Browser check of the Bacteriology & AMR overview (cloud preview browser → Vite dev proxy → local FastAPI backend) | `Demo data` section rendered with the `bacteriology-amr` catalog entry `Bacteriology & AMR demo cohort (synthetic)`; Preview opened the raw head `16 rows × 13 columns`; no horizontal overflow at the 500 px preview viewport; no application page errors |

## Coverage Evidence

- All ten workspace pages declare stable stage registries; the generated
  inventory in `STAGE_COVERAGE_STATUS.json` records 110 producers and 147
  producer operations. Multi-operation stages (for example Bacteriology
  genomics, docking interactions, PK/PD diagnostics, RSM experimental design,
  generative generation, and MD analyses) enumerate their extra operations
  with input form, backend route(s), artifact owner, and supported formats.
- Every computational workspace page passes `stageResult` to `WorkflowShell`;
  `WorkflowShell` renders stage children first and then
  `StageVisualizationDownload` (Visualization section before Download section)
  in source DOM order. The serializer lane pins that order with
  `compareDocumentPosition`.
- `Introduction` stages are marked `NOT_APPLICABLE` with a justification: they
  are informational/overview stages with no user data input or computation.
- All 106 computational producers are marked `PASS` because they have at least
  one enumerated operation and the shared serializer/DOM-order Vitest lane
  covers table exports (CSV, TSV, XLSX, Markdown, JSON, HTML), HTML report,
  registered artifact download/cancel/retry/error, workflow-artifact fallback,
  and the producer → Visualization → Download DOM order. `PARTIAL` count is 0.
- `frontend_tests` and `backend_tests` are populated on every computational
  producer; the backend format test source is referenced but was not
  re-executed in this environment because `matplotlib` is missing from the
  current temporary pytest venv.
- `tools/build_stage_coverage.py --check` fails if a new stage, workflow page,
  lost `stageResult` wiring, missing operation metadata, or missing serializer
  test evidence makes the checked-in matrix stale.
- The Bacteriology overview `DemoDataSection` mount is pinned by a page test
  that asserts the `bacteriology-amr` workflow tag and the catalog sample row.
  The page check confirmed the live catalog fetch and preview path in a real
  browser session.

## Browser Check Details

- The cloud preview browser loaded the Studio app through the Vite dev server
  with the session token supplied to the dev server only. The app reported
  `backend 1.2.296 ready via dev-same-origin`.
- The Bacteriology & AMR overview rendered the shared `Demo data` card first in
  the overview body. It listed `Bacteriology & AMR demo cohort (synthetic)`
  (`amr_demo_cohort.csv`, 2.2 KiB, table → dataset, target interpretation) and
  the Preview action fetched and displayed the bounded raw table head.
- REST calls to `/api/v1/health`, `/api/v1/samples?workflow=bacteriology-amr`,
  `/api/v1/amr`, and `/api/v1/system/*` returned HTTP 200.
- The preview proxy did not forward the WebSocket `/api/v1/events` upgrade, so
  the page showed `reconnecting the live event stream` during this check. The
  preview host also injected a Cloudflare beacon script that the app's CSP
  blocked. Neither finding is an application code failure, but the live event
  stream over the loopback dev stack still needs a local Chromium run.
- Local Playwright Chromium could not launch in this sandbox because system
  library `libglib-2.0.so.0` is missing. The cloud preview browser was used for
  this page check instead.

## Not Run / Blocked

- Full Vitest suite after adding the new serializer test file: **NOT RERUN**;
  the full suite passed (296 files, 2051 tests) before that file was added, and
  the focused serializer + shell pair passed (2 files, 35 tests) after it was
  added.
- Focused backend format test `tests/test_viz.py`: **BLOCKED** in the current
  temporary venv by missing `matplotlib` (collection error).
- Browser QA (`frontend/scripts/qa-smoke.mjs`) across the ten workspaces and
  widths 375/768/1440, with axe checks and screenshots: **NOT RUN** here
  (local Playwright Chromium cannot launch without the missing system
  libraries; the cloud preview check covered only the Bacteriology overview).
- Live WebSocket event stream over a local Vite proxy and browser:
  **NOT VERIFIED** in this sandbox (the preview proxy returned 404 on the WS
  handshake).
- Native Windows/Tauri save-dialog behavior: **BLOCKED** (Linux sandbox).
- Meeko-dependent ligand preparation test: **FAILED — environment dependency
  missing** (Meeko). It is not a data or UI regression.
- Stage producer-operation enumeration and serializer tests: **DONE** — 147
  operations inventoried and the shared serializer/DOM-order lane passes.

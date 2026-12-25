# PART 35 — Implementation Report (in progress)

- **Branch**: `feat/scientific-platform-modernization-part35`
- **Base / starting SHA**: `60f46fd0448f88c7214431a2c8b7d078936788c5` (origin/main, r760)
- **Date**: 2026-12-25
- **Scope completed in this delivery**: PART 0 (preflight, skill routing,
  baseline/issue register) and the first PART 1 increment (Imported-dataset
  matrix-input safety + capability-to-producer matrix). Parts 2–4 are not
  started, per the "do not advance a phase until the current phase is fully
  implemented" instruction; the remaining Phase 1 verification items are
  listed as explicit gaps below.

## 1. Starting repository state

- `origin/main` fetched at `60f46fd0` (r760). The prompt's observed HEAD
  `5baf63c5` (r758) is an ancestor; 123 commits landed between the prompt's
  observation and the fetched main.
- A new branch `feat/scientific-platform-modernization-part35` was created
  from `origin/main`.
- Working tree: only untracked earlier-session scratch artifacts
  (`scratch/*.png`, `scratch/screenshots_r725/`, `scratch/studio_relay_r725.mjs`);
  they were not committed.
- Skills routed with the canonical router
  (`python3 .agents/skills/pharmaml-skill-router/scripts/route.py ...`):
  `architecture-audit`, `writing-plans`, `test-driven-development`,
  `verification-before-completion`, `stage-visualization` (optional),
  `react-patterns`, `frontend-a11y` (recommended), `react-performance`
  (optional), `performance-profiling`.
  Completely read for this delivery: `stage-visualization`,
  `export-pipeline`, `architecture-audit`, `performance-profiling`,
  `demo-data-validation`.

### Baseline defects named in the prompt

Both named baseline CI failures are already resolved on current `origin/main`
(verified from source and CI configuration; not re-run in this sandbox):

1. **Studio Playwright destructive button dark-mode colour**:
   `frontend/e2e/fullstack-datasets.spec.ts` now compares the confirm button
   background against the resolved `--color-destructive` token in both themes
   and polls (`expect.poll`, 2 s) for the `transition-colors` interpolation to
   settle before asserting. The token itself is `#e56a71` in `.dark`
   (`frontend/src/styles/globals.css`). The assertion is not weakened.
2. **Tauri Windows `resources\backend` missing**:
   `.github/workflows/ci.yml` has a dedicated "Stage the Tauri resources
   placeholder" step (creates `src-tauri/resources/backend`) before the
   compile-only `cargo build`; the release lane stages the real sidecar at
   step 14 (`windows-release.yml`).

CI on main is recorded green in the r759/r760 close-out commit messages
(CI run 51835044430, Windows Release run 51834883872). These were not
independently executed here.

## 2. Phase 1 visualization improvements (this increment)

### Changes

- **Bounded matrix work for the stat family** — Phase 1 §1.5/§1.9:
  - `src/pharmaml/api/routes/visualization.py`: added
    `_MAX_STAT_MATRIX_COLUMNS = 9`; `/visualization/stat` now returns a typed
    422 when a `clustermap`/`pairgrid` matrix is wider than 9 columns,
    matching the frontend Imported-dataset column bridge (2–9 numeric
    columns) and preventing O(columns²) pair-grid panels / unbounded UPGMA
    seriation from a pasted or API-crafted matrix. Updated the catalog
    prerequisite text to "2–200 rows x 2–9 columns".
  - `frontend/src/services/visualization/client.ts`: added
    `STAT_MATRIX_MAX_COLUMNS = 9` and a matching pre-flight check in
    `assertStatMatrixBounds`.
  - Tests added:
    `tests/api/test_visualization_stat_matrix.py` — 9-column matrix accepted
    for both kinds; 10-column matrix refused 422 with "at most 9 columns,
    got 10" / "bounded pairwise work".
    `frontend/src/services/visualization/__tests__/client.test.ts` — boundary
    test for the new cap.
- **Capability-to-producer matrix** — Phase 1 §1.4:
  `docs/QA/PART35_VISUALIZATION_CAPABILITY_MATRIX.md` maps each plot family /
  route to its legitimate producer operations and applicability conditions,
  grounded in the `viz/*` engines, `routes/visualization.py`, the frontend
  stage registries, and `STAGE_COVERAGE_STATUS.json` (110 producers / 147
  operations; 106 PASS, 4 NOT_APPLICABLE).

### Re-verified existing Phase 1 contracts (no change needed)

- Stage coverage builder: `python3 tools/build_stage_coverage.py --check`
  → "stage coverage current: 110 producers across 10 workflows; 147
  operations; {'PASS': 106, 'NOT_APPLICABLE': 4}".
- Imported-dataset stat lane (six families, aligned batch columns, null
  exclusion, truncated pairing, non-finite 422s) — 24 tests pre-existing,
  now 28 passed with the 4 new cap tests.
- `tests/test_frontend_viz_stat_kinds.py` drift guard — 6 passed.

### Commands run and results

| Command | Result |
| --- | --- |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/api/test_visualization_stat_matrix.py tests/api/test_statplots_imported_dataset.py -q -o addopts=""` | 28 passed (incl. 4 new cap tests) |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_frontend_viz_stat_kinds.py -q -o addopts=""` | 6 passed |
| `ruff check src/pharmaml/api/routes/visualization.py tests/api/test_visualization_stat_matrix.py` | All checks passed |
| `npx vitest run src/services/visualization/__tests__/client.test.ts` (frontend) | 12 passed |
| `npx vitest run src/features/visualization/__tests__/StatMatrixKinds.test.tsx src/features/visualization/__tests__/StatDatasetLane.test.tsx` | 15 passed |
| `npx tsc --noEmit` (frontend) | exit 0 |
| `python3 tools/build_stage_coverage.py --check` | exit 0 |

Environment: Linux sandbox, Python 3.12, Node 24, temporary venv
`/tmp/p35venv` with `pytest`, `httpx`, `matplotlib 3.11.2`, `seaborn 0.13.2`
over system FastAPI 0.168.4 / pandas 3.1.2 / numpy 2.5.5. Pin drift from
`requirements.txt` (FastAPI/pandas/numpy/matplotlib versions) is a
limitation of this verification run.

## 3. Demo Data improvements

Not started (Phase 2). No claim is made.

## 4. Architecture improvements

Not started (Phase 3). Not measured in this run.

## 5. Performance improvements

Not started (Phase 3). The matrix cap is an input-safety bound, not a
measured speedup; no before/after performance claim is made.

## 6. Scientific capability improvements

Not started (Phase 4).

## 7. Integrated research workflows

Not started (Phase 4).

## 8. Testing and verification

See the command table above. Not executed here:

- Playwright browser runs (`libnspr4`/`libGL` absent in this sandbox).
- Windows frozen sidecar / installer builds and installed-GUI checks.
- Full toolkit and full frontend batteries (only focused lanes run).

## 9. Remaining gaps (Phase 1 incomplete)

| Priority | Component | Evidence | Blocker | Next action |
| --- | --- | --- | --- | --- |
| P1 | Installed Windows GUI visualization verification (§1.11) | No EXE/MSI or frozen sidecar in this Linux environment | No Windows runner/PyInstaller build | Run Windows Release lane + `frozen_feature_probe.py --dist`; record per-family smoke results |
| P1 | Browser verification of the ten workflows (§1.10) | Playwright could not launch | Missing `libGL`/`libnspr4` and no root | Run `npm --prefix frontend run e2e` and the fullstack spec on a runner with browsers |
| P2 | Per-producer operation-specific figure applicability is documented at capability-family level, not yet enforced field-by-field for every one of the 147 operations | Capability matrix + stage coverage status | Large audit surface; requires per-producer result schemas | Add producer-level applicability guards/tests for operations that currently render generic result cards |
| P2 | Pairgrid/clustermap large-matrix behaviour verified only by cap tests | 9-column boundary tests; no render-time/memory benchmark | No measured benchmark run | Run a bounded benchmark of 200×9 pairgrid/clustermap and record RSS/time |
| P2 | Regression row exclusion count disclosure verified in component tests, not in a live browser | `StatDatasetLane.test.tsx` shows sampling/exclusion text | Browser lane unavailable | Confirm in Playwright/fullstack lane |

## 10. Delivery

- Branch: `feat/scientific-platform-modernization-part35`
- Commit/push: see the commit associated with this report (this delivery).
- Pull Request: not opened in this session (only commit + push requested).
- Release recommendation: do not treat Phase 1 as fully accepted until the
  Windows frozen-runtime and browser verifications above are executed.

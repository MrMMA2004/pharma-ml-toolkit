# Stage-Level Visualization and Download Test Report

Date: 2026-12-21. Environment: Linux sandbox, Python 3.12 temporary virtual
environment with RDKit 2026.09.3, numpy 1.26.4, pandas 2.3.3, scikit-learn
1.7.2, FastAPI/httpx installed for Python tests. Frontend `node_modules` were
not installed; the Vitest suite and Playwright browser QA were not executed in
this round.

## What Was Executed

| Command | Result |
|---|---|
| `python tools/build_example_data.py --check` (in `pharma-ml-toolkit`) | exit 0 — 47 files byte-identical, 49 owned, no orphans, verify pins passed |
| `python tools/build_samples_manifest.py` | exit 0 — 18 entries |
| `python tools/build_stage_coverage.py` and `--check` | exit 0 — 110 producers across 10 workflows; `PARTIAL`: 106, `NOT_APPLICABLE`: 4, `MISSING`: 0 |
| `python -m pytest tests/test_skill_routing.py tests/test_stage_coverage.py tests/test_database_audit.py tests/test_data_provenance.py tests/test_cellline_examples.py tests/api/test_samples_packaging.py tests/api/test_samples.py -q --deselect tests/api/test_samples.py::TestWorkflowUsability::test_docking_ligand_preparation_over_the_demo_library` | 99 passed, 1 deselected; the deselected test fails only because Meeko is not installed (environmental) |
| `python3 scripts/validate-skills.py` (repository root) | exit 0 — 57 active skills, 57 registry entries, 57 example pairs, 0 routing errors, 24 ecosystem tests OK |

## Coverage Evidence

- All ten workspace pages declare stable stage registries; the generated
  inventory in `STAGE_COVERAGE_STATUS.json` records 110 stage rows.
- Every computational workspace page passes `stageResult` to `WorkflowShell`;
  `WorkflowShell` renders stage children first and then
  `StageVisualizationDownload` (Visualization section before Download section)
  in source DOM order.
- `Introduction` stages are marked `NOT_APPLICABLE` with a justification: they
  are informational/overview stages with no user data input or computation.
- Every computational stage is marked `PARTIAL`, not `PASS`, because the
  producer-operation-level DOM-order and serializer evidence is not exhaustive.
- `tools/build_stage_coverage.py --check` fails if a new stage, workflow page,
  or lost `stageResult` wiring makes the checked-in matrix stale.

## Not Run / Blocked

- Vitest component and DOM-order tests for the frontend: **BLOCKED** here
  (frontend dependencies not installed).
- Browser QA (`frontend/scripts/qa-smoke.mjs`) across the ten workspaces:
  **BLOCKED** here (Playwright and running backend/frontend stack not set up).
- Native Windows/Tauri save-dialog behavior: **BLOCKED** (Linux sandbox).
- Meeko-dependent ligand preparation test: **FAILED — environment dependency
  missing** (Meeko). It is not a data or UI regression.
- Stage producer-operation enumeration beyond the stage registry: **NOT DONE**
  and recorded in `REMAINING_GAPS.md`.

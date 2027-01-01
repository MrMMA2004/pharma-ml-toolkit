# Stage-Level Visualization / Download Test Report

_Authoritative generator: `tools/build_stage_coverage.py` (the part32 §1
operation-level builder). The retired keyword-based predecessor
`scripts/build_stage_coverage_matrix.py` (part31 Phase 6, 115
navigation-stage rows / 106 PASS with only 9 DOM-verified — the
false-positive coverage model part32 §1.1 condemned) was removed with
its test; its bidirectional no-untracked/no-stale stage guard migrated
into `tests/test_stage_coverage.py` against the new schema. Current
matrix: see `STAGE_COVERAGE_STATUS.json` + `STAGE_LEVEL_VISUALIZATION_
DOWNLOAD_MATRIX.md` (110 producers / 147 operations, PASS only with the
serializer + DOM-order lane pinning the part32 §2.1 run-scoped
fallback contract)._

## Method

* Stage registries are parsed from each page's `WorkflowStageDef[]`
  declaration — the same single source the section menu renders.
* The Visualization + Download pair is credited to a stage only when
  its id appears in the page's `stageResult` payload builder (the
  `case`/`stage ===`/`stageResults` dialects) or an annex lane
  renders `StageVisualizationDownload` directly.
* Computations are the API client calls reached from the stage's
  dispatch site: its render region, the stage components it mounts,
  the handlers it references, and the annex lane files.
* Frontend suites are matched on stage-id tokens, curated aliases,
  and the stage id appearing in the suite body; backend suites on
  the workflow's domain words.
* `dom_order_verified` is true only when a matched suite asserts
  the Visualization/Download section itself.

## Results

* 115 producer rows across 9 workflows
* PASS: 106
* NOT_APPLICABLE: 9

## Consistency check

`tests/test_stage_coverage_matrix.py` re-derives the stage registries
from the same source and fails when a stage ships without a matrix
row (or a row references a stage the source no longer carries) —
the part31 section 7.3 no-untracked-producer guard.


# Stage-Level Visualization Test Report

_Generated 2026-12-21T16:09:16Z by `scripts/build_stage_coverage_matrix.py` over the live tree._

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


---
name: pharmaml-stage-visualization
description: Enforce and verify PharmaML's stage-level Visualization/Download contract — every producer operation renders its visualization group immediately after, then its own Download section, in DOM order, with honest coverage statuses.
---

# Skill: pharmaml-stage-visualization

Project-specific skill for the **stage-level visualization and download
contract** (the part31 Phase-3 critical requirement over the Studio
frontend). Written from the repo's own verified evidence
(`pharma-ml-toolkit/docs/QA/WORKFLOW_OWNED_VISUALIZATION_AUDIT_R436.md`,
the ML/DL visualization test reports, and the per-lane DOM-order tests).

## Triggers

- A producer operation (form, upload, train/evaluate/predict button,
  analysis control) renders results WITHOUT a visualization group or
  a stage-local Download section after it.
- A Download section placed before the final visualization of its
  producer, or reachable only through CSS repositioning.
- A stage-level chart that was moved to (or depends on) the generic
  Visualization workflow instead of staying with its producer.
- Coverage work: auditing workflows/pages for producers without
  visualization/download coverage, or truing a coverage matrix.
- New producer surfaces: adding an operation lane and needing the
  contract applied correctly the first time.

## Non-triggers

- The generic Visualization workflow's OWN features (statistical
  plotting, cross-workflow comparisons) — those stay separate.
- Backend export format capabilities (→ `pharmaml-export-pipeline`).
- Demo-data quality (→ `pharmaml-demo-data-validation`).

## Source inspection (read first, in order)

1. `pharma-ml-toolkit/docs/QA/WORKFLOW_OWNED_VISUALIZATION_AUDIT_R436.md`
   — the workflow-owned visualization audit (which plots belong to
   which producer).
2. `pharma-ml-toolkit/docs/QA/ML_DL_VISUALIZATION_TEST_REPORT.md` and
   `pharma-ml-toolkit/docs/QA/ML_DL_VISUALIZATION_UNIFICATION.md`.
3. The workflow pages under `pharma-ml-toolkit/frontend/src/features/`
   — every producing operation, its result container, its DOM order.
4. The DOM-order and download-coverage tests colocated with those
   features (`frontend/src/features/*/__tests__/`).
5. The artifact registry/provenance contract
   (`pharma-ml-toolkit/src/pharmaml/api/routes/` + the frontend
   artifacts service).

## Step-by-step workflow

1. **Enumerate the producers** for the target page at the OPERATION
   level (not navigation-stage level): every input form, upload
   surface, and computational control that can produce a result.
2. **Pin the contract red-first**: write/extend the DOM-order test
   that asserts producer → visualization group (all applicable
   visualizations) → the stage-local Download section, with nothing
   unrelated interleaved, using accessible queries over the rendered
   component (never screenshots alone).
3. **Implement the smallest correct change** using the existing
   result-container/download-panel conventions of that workflow —
   do NOT invent a second generic chart card or a global footer
   substitute.
4. **Honest formats**: the Download section advertises only formats
   the actual API/export implementation supports for that producer
   (the route's own allowlist is the source of truth).
5. **Result lifecycle**: empty/running/success/partial/error/
   cancelled/repeat states stay honest — no stale outputs presented
   as current, no fabricated empty charts, async jobs refresh their
   own section.
6. **Regression**: run the feature's test file(s) plus the workflow
   suite; a stage using the global Visualization page as a
   substitute is a defect, not a shortcut.

## Safety constraints

- Never move a producer's visualization to the generic
  Visualization workflow to satisfy coverage.
- Never claim 100% coverage while any applicable producer lacks its
  tested Visualization/Download sequence.
- Never expose export formats the backend does not support for that
  route.
- Preserve responsive layout, keyboard navigation and screen-reader
  labels in every new result container.

## Tests

- DOM-order tests: producer → visualizations → Download, correct
  ownership, no interleaving (per-feature `__tests__/`).
- Download-coverage tests: the retry/cancel/digest-status lanes
  (e.g. `frontend/src/features/dl/__tests__/DLExportOneClick.test.tsx`
  — the one-click register+save+retry+neutral-cancel contract).
- Backend format tests: the export route's per-format contracts in
  `pharma-ml-toolkit/tests/api/`.

## Deliverables

- The green DOM-order + download-coverage tests for every touched
  producer.
- A coverage statement per producer (PASS/PARTIAL/MISSING/BLOCKED/
  NOT_APPLICABLE with justification) recorded in the round's QA
  evidence.

## Links

- `pharma-ml-toolkit/docs/QA/WORKFLOW_ENHANCEMENT_ROADMAP.md`
- `pharma-ml-toolkit/docs/QA/PUBLICATION_CHART_GALLERY_MATRIX_R437.md`

## Limitations

- Browser-level checks need the frontend test environment; when the
  sandbox reaper has eaten `node_modules`, install and run inside a
  single tool-call window.
- Windows WebView save behavior is verified by the Windows lanes,
  not by this skill's jsdom tests.

## Escalation rules

- Export-format mismatches escalate to `pharmaml-export-pipeline`.
- Scientific validity of what is plotted escalates to
  `pharmaml-demo-data-validation` / `pharmaml-ml-debugging`.
- Coverage-matrix schema questions go to the docs-repository lane
  (living-docs governance).

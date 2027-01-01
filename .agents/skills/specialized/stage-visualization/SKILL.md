---
name: stage-visualization
description: "Use when implementing, auditing, or testing PharmaML stage-level visualizations and downloads. Enforces the contract: producer section, then all applicable visualizations, then a separate stage-specific Download section; keeps artifacts owned by the producing workflow; and rejects unsupported formats. Do not use for generic cross-workflow comparison work alone."
license: MIT
compatibility: "PharmaML repository; React/Vite frontend, FastAPI backend, Python 3.10+"
metadata:
  source: pharma-ml-custom
  category: specialized
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Stage-Level Visualization and Download

Implement and verify the part31 stage contract without relying on the global
Visualization workspace.

## Contract

Order in rendered DOM and source must be:

1. Input / configuration / computation section.
2. Every applicable visualization for that operation, immediately after it.
3. One separate Download section after the complete visualization group.

Download placement must not depend on CSS positioning. A workflow-level
artifact card is secondary and never replaces the stage-local Download section.

## Procedure

1. Enumerate the producer operation, not only the navigation stage. Record
   workflow, stage, operation, input form, backend route, artifact owner, and
   supported formats.
2. Reuse the shared workflow components:
   - `frontend/src/components/workflow/StageVisualizationDownload.tsx`
   - `frontend/src/components/workflow/WorkflowShell.tsx`
3. Pass the stage result to `WorkflowShell` (`stageResult=`) so the shared
   Visualization + Download block renders after stage children. Preserve
   existing workflow-owned figures and tables.
4. Advertise only formats accepted by the actual backend route:
   - `POST /api/v1/visualization/table`: csv, tsv, xlsx, md, json, html.
   - `POST /api/v1/visualization/stat`: PNG, SVG.
   - Other figure routes: PNG, SVG, TIFF, JPEG unless the route says less.
   - Reports and interactive figures: self-contained HTML plus artifact JSON.
5. Handle lifecycle: empty state, running, success, failure, missing optional
   output, repeated run refresh, stale-result clearing, cancellation.
6. Maintain provenance (`provenance.workflow`, run/stage identifiers where
   supported) and digest verification for downloads. Cancellation is neutral
   and keeps the artifact retryable.
7. Update the matrix with `python tools/build_stage_coverage.py` and keep
   `tools/build_stage_coverage.py --check` green.

## Guardrails

- Do not fabricate charts, zero values, or success messages.
- Do not move stage-local visualizations into the generic Visualization page.
- Do not claim PASS for a producer without test evidence; use PARTIAL.
- Keep UI text English.

## Verification

- `python tools/build_stage_coverage.py --check`
- Focused `pytest` for backend format/artifact routes.
- Relevant `vitest` component tests (actual save, cancel, retry, DOM order)
  when frontend dependencies are installed.

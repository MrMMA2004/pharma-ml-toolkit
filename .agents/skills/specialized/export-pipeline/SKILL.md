---
name: export-pipeline
description: "Use when changing PharmaML artifact export, registration, download, save, digest verification, report generation, or supported-format behavior across FastAPI routes and frontend controls. Covers CSV/TSV/XLSX/Markdown/JSON/HTML tables, PNG/SVG/TIFF/JPEG figures, interactive HTML figures, and HTML reports. Do not use for unrelated UI styling."
license: MIT
compatibility: "PharmaML repository; FastAPI backend, React/Vite frontend, Python 3.10+"
metadata:
  source: pharma-ml-custom
  category: specialized
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Export Pipeline

Keep export and save behavior consistent across every producer.

## Source of Truth

- Backend routes: `src/pharmaml/api/routes/visualization.py` and
  `src/pharmaml/api/routes/artifacts.py`.
- Format engine: `src/pharmaml/viz/export.py`.
- Shared UI: `frontend/src/components/workflow/StageVisualizationDownload.tsx`
  and artifact API services.
- QA format map: `docs/QA/ARTIFACT_FORMAT_SUPPORT_MATRIX.md`.

## Procedure

1. Identify the real route and its allowlist before exposing a format in UI.
   Never invent a format the route rejects.
2. Reuse artifact registration and the verified download/save lane. Preserve
   id, filename, MIME type, size, SHA-256, workflow provenance, and metadata.
3. Validate bytes against the registered SHA-256 before saving. A cancelled
   save dialog is neutral, leaves the artifact retryable, and is not a success
   or computation error.
4. Completed computations do not auto-download. An explicit Export action may
   register and invoke the verified save lane in one click.
5. Update `ARTIFACT_FORMAT_SUPPORT_MATRIX.md` when route support or limits
   change.

## Verification

- Focused `pytest` lanes for visualization table/figure/report routes and
  artifact registration/download.
- Frontend tests for save success, cancellation, retry, and invalid digest.
- No secrets or personal paths in exported filenames or reports.

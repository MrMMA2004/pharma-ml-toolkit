# Artifact Format Support Matrix

Source of truth (inspected from code): `src/pharmaml/api/routes/visualization.py`,
`src/pharmaml/viz/export.py`, and `src/pharmaml/api/routes/artifacts.py`.
The UI exposes only the formats each route actually accepts.

## Figure Artifacts

| Route / producer | Accepted formats | Registered artifact | Notes |
|---|---|---|---|
| `POST /api/v1/visualization/stat` (box, histogram, ECDF, regression, clustermap, pairgrid) | `PNG`, `SVG` | `stat*` figure when `with_artifact=true` | Statplots writes through its own `save_figure`; narrower than the four-format stack by design |
| `POST /api/v1/visualization/chem` (chemistry figure families) | `PNG`, `SVG`, `TIFF`, `JPEG` | `figure` artifact | Four-format export stack |
| `POST /api/v1/visualization/concentration-profile` | `PNG`, `SVG`, `TIFF`, `JPEG` | `figure` artifact | PK/PD profile figure |
| `POST /api/v1/visualization/dose-accumulation` | `PNG`, `SVG`, `TIFF`, `JPEG` | `figure` artifact | Repeated-dose figure |
| `POST /api/v1/visualization/md-series` | `PNG`, `SVG`, `TIFF`, `JPEG` | `figure` artifact | Up to 4 series; provenance tagged `md` |
| `POST /api/v1/artifacts/figure` | `PNG`, `SVG`, `TIFF`, `JPEG` | `figure` artifact | Shared export-and-register helper |
| Workflow-specific figure routes (docking, PK/PD, generative, AMR, etc.) | Route allowlist; usually `PNG`, `SVG`, `TIFF`, `JPEG` | `figure` artifact with workflow provenance | Only supported formats are advertised |

Limits: figure inputs are capped (5000 points / 5000 rows / 4 series in the
generic visualization routes; matrix kinds accept at most 200×200). Empty,
constant, mismatched, or non-positive log-axis inputs return 422 instead of
fabricating a figure.

## Table Artifacts

| Route / producer | Accepted formats | Content types | Artifact kind |
|---|---|---|---|
| `POST /api/v1/visualization/table` | `csv`, `tsv`, `xlsx`, `md`, `json`, `html` | text/csv, text/tab-separated-values, XLSX OOXML, text/markdown, application/json, text/html | `table` |
| `POST /api/v1/artifacts/table` | Same six formats through the shared exporter | Same | `table` |

Limits: at least 1 row and at most 5000 rows. `provenance.workflow` and
provenance metadata are recorded when supplied so workflow artifact filters
(`workflow-summary`, `WorkflowArtifactsCard`) show the table under its owner.

## Interactive Figures and Reports

| Route | Output | Artifact | Notes |
|---|---|---|---|
| `POST /api/v1/visualization/interactive` | Figure JSON (`traces`, `layout`, `json`) + self-contained offline HTML | `figure` artifact (`interactive-figure.html`) | Traces/layout or `dataset_id` + express spec; max 12 traces, 5000 points, heatmap ≤200 rows/cells 5000 |
| `POST /api/v1/visualization/report` | Self-contained HTML report | `report` artifact | Sync or job mode; metrics, up to 5 tables, optional profile/dose/stat sections |
| `POST /api/v1/amr/export/report` | Session export manifest + SHA-256 digest | JSON/manifest response | Bacteriology/AMR report lane |

## Artifact Integrity and Save Behavior

- `src/pharmaml/api/routes/artifacts.py` stores artifacts with id, filename,
  content type, size, SHA-256 digest, and provenance; `GET
  /api/v1/artifacts/{artifact_id}/download` serves digest-verified bytes.
- The frontend save lane checks the downloaded bytes against the registered
  digest before saving and treats a cancelled save dialog as neutral (not a
  success and not a computation error), keeping the artifact available for
  retry.
- Saving is explicit: a completed calculation does not auto-download. An
  explicit Export action creates/registers the artifact and invokes the
  verified save lane.
- Cancellation, invalid digest, and retry paths are covered by the existing
  artifact download tests and shared `StageVisualizationDownload` client logic;
  the full browser save-dialog lane is not run in this environment (no
  frontend dependencies or native dialog).

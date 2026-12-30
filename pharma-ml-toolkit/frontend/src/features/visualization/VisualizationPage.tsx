import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Eye,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useJob } from "@/hooks/useJobTracking";
import { useActiveManagedRun } from "@/hooks/useActiveRun";
import { jobsApi } from "@/services/jobs/client";
import {
  datasetsApi,
  type DatasetColumnsResult,
  type DatasetView,
} from "@/services/datasets/client";
import { ApiError, formatApiErrorDetail } from "@/services/api/client";
import {
  artifactsApi,
  type ArtifactView,
  type WorkflowSummaryRow,
} from "@/services/artifacts/client";
import { saveDownloadedBlob } from "@/services/artifacts/download";
import { getEventStream } from "@/services/websocket/client";
import { PlotlyFigure, type PlotLayout, type PlotTrace } from "@/components/charts/PlotlyFigure";
import { ImageLabMatrixPanel } from "@/features/visualization/ImageLabMatrixPanel";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import { HeatmapMatrixExplorer } from "@/features/visualization/HeatmapMatrixExplorer";
import {
  assertInteractiveBounds,
  assertReportBounds,
  assertStatBounds,
  assertStatMatrixBounds,
  classifyStatLane,
  describeStatError,
  STAT_MATRIX_MAX_COLUMNS,
  STAT_MATRIX_MAX_ROWS,
  vizApi,
  parseJobProgressPayload,
  parseReportBody,
  type InteractiveFigureOptions,
  type InteractiveFigureResponse,
  type InteractiveLayoutView,
  type JobProgressPayload,
  type ReportBodyView,
  type StatErrorView,
  type StatLane,
  type StatResponse,
  type VizCatalogResponse,
  type VizTableResponse,
} from "@/services/visualization/client";
import { fmt, fmtN, useTranslation } from "@/services/i18n";
import { HeatmapExplorerPanel } from "./HeatmapExplorerPanel";

/**
 * The Visualization workspace — part11 §11.8's sequential workflow,
 * de-scoped by part23 phase 5.1 to the genuinely general-purpose
 * families:
 *
 * Select Dataset/Analysis Result → Select Visualization → Configure
 * Variables → Generate → Inspect → Filter/Compare → Export
 *
 * Workflow-specific plots no longer render here — they live in
 * their own workspaces (the chemistry figures in Datasets, the
 * PK/PD figures in PK/PD, the MD .xvg series in MD), so no
 * scientific figure is duplicated across unrelated workspaces.
 * R436 (part26 Phase 10 / R19) — the comparison-only rule: the
 * generic surface's cross-workflow lane compares ONLY artifacts
 * from at least TWO distinct workflow IDs; a single workflow's
 * figures are refused with the explanation (they render under
 * their producing workflow's own result cards), and no unowned
 * artifact is ever silently classified as cross-workflow.
 * What remains is the general-purpose lane: the statplots family
 * (general dataset exploration: box / histogram / ecdf /
 * regression + the VIZ-2 matrix kinds), the VIZ-5 user-created
 * interactive figures, the rows-based table export, the HTML
 * report assembly, the Stage-1 artifact-registry gallery and the
 * Stage-6 filter/compare.
 *
 * Every control below executes the REAL backend through the typed
 * service layer (no fabricated data, no disabled pretend buttons).
 * The Select stage reads the session's artifact registry — the
 * outputs OTHER workspaces registered (figures, tables, reports) —
 * plus the paste lanes for raw values, an x/y series and the
 * descriptor matrix, and VIZ-1's registered-dataset column bridge
 * (stage 3): the stat family's values ride the same bounded
 * `datasetsApi.column()` lane every other workspace rides, one code
 * path with two entry points (the paste textarea and the bridge
 * both fill `valuesText`); the Select Visualization stage is the
 * backend's own `GET /visualization/catalog` inventory (each row
 * naming the backend module it wraps — never a client-side guess);
 * Configure edits the family's own variables; Generate posts the
 * lane — the report lane defaults to job mode (the COMPLETED job's
 * REST result is authoritative; the WS `file.progress` envelopes
 * drive the per-section progress bar only, and cancelling is
 * native — the job lands CANCELLED, never FAILED); Inspect renders
 * the stats dict the statplots family actually computed
 * (type-aware, bounded); Filter/Compare filters the registry by
 * kind and compares the last two generated artifacts side-by-side
 * (honest — only over what actually arrived); Export is the
 * digest-verified download lane plus the rows-based table export
 * with the backend's own 5000-row cap mirrored client-side.
 */

/** The backend's own table-export row cap (visualization.py's `_MAX_ROWS`). */
const TABLE_EXPORT_MAX_ROWS = 5000;

/** part23 phase 5.1 — only the general-purpose families stay; the
 * workflow-specific figure routes render in their own workspaces. */
type FamilyKey = "stat" | "interactive" | "table" | "report";

type StatKind =
  | "box"
  | "histogram"
  | "ecdf"
  | "regression"
  | "clustermap"
  | "pairgrid";

/** The VIZ-2 DataFrame-wide kinds (the roadmap's own column-set lane). */
function isMatrixStatKind(kind: StatKind): kind is "clustermap" | "pairgrid" {
  return kind === "clustermap" || kind === "pairgrid";
}

type ExportFormat = "csv" | "tsv" | "xlsx" | "md" | "json" | "html";

/** The express lane's own kinds (``express_figure``'s vocabulary). */
type ExpressKind = "scatter" | "line" | "bar" | "histogram";

/** The VIZ-5 traces lane's editable sample (the engine's own docstring
 * figure — a scatter + a bar, both fully valid). */
const SAMPLE_TRACES_JSON = `[
  {"type": "scatter", "name": "parabola", "mode": "markers", "x": [0, 1, 2, 3, 4], "y": [0, 1, 4, 9, 16]},
  {"type": "bar", "name": "delta", "x": ["a", "b", "c"], "y": [3.0, 5.0, 2.0]}
]`;

/**
 * A small demo x/y series (the pair lane's own editable sample, in
 * the `x y` format the parser reads — the table and report lanes
 * export it verbatim).
 */
const SAMPLE_PAIR = [
  "x y",
  "0 0.00",
  "0.5 2.10",
  "1 3.40",
  "2 3.90",
  "4 3.10",
  "6 2.30",
  "8 1.60",
  "12 0.80",
  "16 0.38",
  "24 0.09",
].join("\n");

/** A small demo descriptor matrix — the VIZ-2 matrix lane's own sample. */
const SAMPLE_MATRIX = [
  "312.4 2.10 68.1",
  "289.7 1.55 74.9",
  "341.2 3.02 51.3",
  "266.3 0.87 92.6",
  "377.8 2.64 63.0",
].join("\n");
const SAMPLE_ROW_LABELS = "cmp-01, cmp-02, cmp-03, cmp-04, cmp-05";
const SAMPLE_COL_LABELS = "MW, logP, TPSA";

/**
 * A realistic values sample (forty log-normal-ish draws) — the stat
 * lane's own editable sample.
 */
const SAMPLE_VALUES = [
  2.4, 2.9, 3.3, 3.7, 4.1, 4.4, 4.9, 5.2, 5.6, 6.0,
  6.3, 6.8, 7.1, 7.5, 7.9, 8.4, 8.8, 9.3, 9.8, 10.4,
  11.0, 11.6, 12.3, 13.0, 13.8, 14.7, 15.6, 16.6, 17.7, 19.0,
  20.4, 22.0, 23.8, 25.8, 28.1, 30.8, 33.9, 37.7, 42.3, 48.6,
].join("\n");

/**
 * VIZ-1's honest cell converter — the same guards the PK/PD bridge
 * rides: a `null` cell (json_safe's NaN → null) is a row-labeled
 * error, never `Number(null) === 0` fabricating a value the frame
 * never measured; a non-numeric string cell carries the same
 * labeled refusal; the backend's own 422 lanes (an unknown dataset,
 * an unknown column, a non-numeric column) surface verbatim through
 * `describeError` instead.
 */
function numericCell(
  value: string | number | null | undefined,
  row: number,
  column: string,
): number {
  if (value === null || value === undefined) {
    throw new Error(
      `row ${row + 1} of column "${column}": a null value (NaN/Inf in the frame) — never silently zero`,
    );
  }
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    throw new Error(
      `row ${row + 1} of column "${column}": "${String(value)}" is not a finite number`,
    );
  }
  return numeric;
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return formatApiErrorDetail(error.detail, error.status);
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * R436 (part26 Phase 10 / R19) — the honest provenance/meta reads the
 * comparison-only lane rides: a field surfaces only when the payload
 * actually carries a non-empty string for it; anything else is `null`
 * and rendered as “not stated”, never fabricated.
 */
function provenanceString(
  source: Readonly<Record<string, unknown>>,
  key: string,
): string | null {
  const value = source[key];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

/** The producing workflow of an artifact (`null` = unowned). */
function artifactWorkflow(artifact: ArtifactView): string | null {
  return provenanceString(artifact.provenance, "workflow");
}

/** The run/job reference an artifact carries (`null` = not stated). */
function artifactRunId(artifact: ArtifactView): string | null {
  return (
    provenanceString(artifact.provenance, "run_id") ??
    provenanceString(artifact.provenance, "job_id")
  );
}

/** The figure family an artifact's meta names (`null` = not stated). */
function artifactFamily(artifact: ArtifactView): string | null {
  return provenanceString(artifact.meta, "family");
}

/** The units an artifact's meta states (`null` = not stated). */
function artifactUnits(artifact: ArtifactView): string | null {
  return (
    provenanceString(artifact.meta, "units") ??
    provenanceString(artifact.meta, "unit")
  );
}

/**
 * The metric/units compatibility verdict across a comparison set —
 * honest by construction: same kind = format-compatible; the same
 * stated family / units strengthen it; different kinds carry an
 * explicit “no metric comparability implied” note (the cards are
 * provenance, never a fabricated equivalence).
 */
function comparisonVerdict(
  rows: readonly ArtifactView[],
): { verdict: string; compatible: boolean } {
  const kinds = [...new Set(rows.map((row) => row.kind))];
  if (kinds.length > 1) {
    return {
      verdict: `different artifact kinds (${kinds.join(", ")}) — no metric comparability is implied; the cards sit side by side for provenance only`,
      compatible: false,
    };
  }
  const families = rows.map((row) => artifactFamily(row));
  const familiesNamed = families.every((value) => value !== null);
  const units = [
    ...new Set(
      rows
        .map((row) => artifactUnits(row))
        .filter((value): value is string => value !== null),
    ),
  ];
  const parts: string[] = [
    `same artifact kind (${kinds[0]}) — format-compatible side by side`,
  ];
  if (familiesNamed && new Set(families).size === 1) {
    parts.push(`the same figure family (${families[0]})`);
  } else if (familiesNamed) {
    parts.push(
      `different figure families (${families.join(", ")}) — compare only like with like`,
    );
  }
  if (units.length === 1) {
    parts.push(`units: ${units[0]}`);
  } else if (units.length > 1) {
    parts.push(`units differ across the set (${units.join(" vs ")})`);
  }
  return { verdict: parts.join(" · "), compatible: true };
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">Request failed:</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

/**
 * part33 Phase 3.2 — the field-anchored lane refusal: the actionable
 * message rendered directly under the exact selector it indicts,
 * linked by the textarea's own `aria-describedby` (the id rides the
 * `stat-lane-<lane>` prefix the tests anchor on). The message is the
 * route's/engine's own words verbatim — never a bare "API 422".
 */
function LaneErrorNote({ lane, message }: { lane: StatLane; message: string }) {
  return (
    <p
      id={`stat-lane-${lane}`}
      role="alert"
      className="mt-1 text-xs text-[var(--color-destructive)]"
    >
      {message}
    </p>
  );
}

/** The §13 live job card: WS-driven state, progress, cancel, result relay. */
function JobRunCard({
  jobId,
  resultLabel,
  onResult,
}: {
  jobId: string;
  resultLabel: string;
  onResult: (result: unknown) => void;
}) {
  const { snapshot, cancel } = useJob(jobId);
  const relayed = useRef(false);
  const [relayError, setRelayError] = useState<string | null>(null);
  const view = snapshot?.view ?? null;

  useEffect(() => {
    if (
      view !== null &&
      view.state === "COMPLETED" &&
      view.result_ready &&
      !relayed.current
    ) {
      relayed.current = true;
      jobsApi
        .result(jobId)
        .then((response) => onResult(response.result))
        .catch((error) => setRelayError(describeError(error)));
    }
  }, [view, jobId, onResult]);

  if (view === null) {
    return <p className="text-sm text-[var(--color-muted-foreground)]">Tracking job…</p>;
  }
  const terminal =
    view.state === "COMPLETED" ||
    view.state === "CANCELLED" ||
    view.state === "FAILED";
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[var(--color-muted-foreground)]">
          {view.state}
        </span>
        <span className="text-xs text-[var(--color-muted-foreground)]">
          {view.operation} · {resultLabel}
        </span>
        {!terminal ? (
          <Button size="sm" variant="outline" onClick={() => void cancel()}>
            Cancel
          </Button>
        ) : null}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--color-muted)]">
        <div
          className="h-full rounded-full bg-[var(--color-primary)] transition-[width]"
          style={{ width: `${Math.min(100, Math.max(0, view.progress))}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        {view.progress}% · {view.stage || "queued"}
      </p>
      {view.error !== null ? (
        <p className="mt-2 text-xs text-[var(--color-destructive)]">{view.error}</p>
      ) : null}
      {relayError !== null ? <ErrorBanner message={relayError} /> : null}
    </div>
  );
}

/** A numbered workflow stage header (§11.8's fixed order) — RETIRED
 *  at the r458 shell migration: the shared WorkflowShell owns every
 *  stage heading now (number, label, the registry's own explanatory
 *  subtitle), so the page-local wrapper is gone and each stage's
 *  content rides the shell's children slot under its stage gate. */

/** One table cell's honest rendering (§17.3: type-aware, bounded). */
function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return "—";
    }
    return Number.isInteger(value) ? String(value) : value.toFixed(4);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => formatValue(v)).join(", ")}]`;
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

/** The stats dict's rows in the backend's own key order. */
function statsEntries(
  stats: Readonly<Record<string, unknown>>,
): readonly (readonly [string, unknown])[] {
  return Object.entries(stats);
}

/**
 * The VIZ-4 inline preview: the echoed arrays as PlotlyFigure traces,
 * verbatim — the same arrays the backend answered, no re-computation.
 */
function statEchoTraces(result: StatResponse): readonly PlotTrace[] {
  // the echo block rides the answer only when the backend echoed it —
  // an absent data block renders no preview (never a crash)
  if (result.kind === "regression") {
    return result.data?.x && result.data?.y
      ? [
          {
            type: "scatter",
            mode: "markers",
            name: "the (x, y) pairs",
            x: result.data.x,
            y: result.data.y,
          },
        ]
      : [];
  }
  if (result.data?.matrix) {
    return [{ type: "heatmap", name: "the matrix", z: result.data.matrix }];
  }
  if (result.data?.values) {
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "the values",
        x: result.data.values.map((_, i) => i),
        y: result.data.values,
      },
    ];
  }
  return [];
}

/** One pasted pair-series row (`x y`). */
interface PairPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * The VIZ-5 inline preview: the echoed figure-as-data traces rendered
 * through the house PlotlyFigure (reusing VIZ-4's lane), the engine's
 * own trace records passed through as plotly traces.
 */
function interactiveTraces(
  result: InteractiveFigureResponse,
): readonly PlotTrace[] {
  return result.figure.data.map((trace): PlotTrace => ({
    type: trace.type,
    ...(trace.name === undefined || trace.name === null
      ? {}
      : { name: trace.name }),
    ...(trace.mode === undefined ? {} : { mode: trace.mode }),
    ...(trace.x === undefined ? {} : { x: trace.x as PlotTrace["x"] }),
    ...(trace.y === undefined ? {} : { y: trace.y as PlotTrace["y"] }),
    ...(trace.z === undefined ? {} : { z: trace.z as PlotTrace["z"] }),
    ...(trace.hovertext === undefined
      ? {}
      : { hovertext: trace.hovertext }),
  }));
}

/** Translate the engine's layout record into plotly's own axis
 * vocabulary (the six-field record the engine validated). */
function interactivePlotLayout(
  layout: InteractiveLayoutView,
): PlotLayout {
  return {
    hovermode: "closest",
    ...(layout.title !== null ? { title: { text: layout.title } } : {}),
    xaxis: {
      ...(layout.x_title !== null
        ? { title: { text: layout.x_title } }
        : {}),
      ...(layout.x_log ? { type: "log" } : {}),
    },
    yaxis: {
      ...(layout.y_title !== null
        ? { title: { text: layout.y_title } }
        : {}),
      ...(layout.y_log ? { type: "log" } : {}),
    },
  };
}

/** Parse the traces textarea as a JSON array of trace objects — a
 * non-array or a non-object entry is a labeled client error, never a
 * request that surprises the backend. */
function parseTracesJson(text: string): Record<string, unknown>[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(
      "the traces lane is not valid JSON: " +
        (error instanceof Error ? error.message : "unknown error"),
    );
  }
  if (!Array.isArray(parsed)) {
    throw new Error("the traces lane must be a JSON array of trace objects");
  }
  return parsed.map((trace, i) => {
    if (typeof trace !== "object" || trace === null) {
      throw new Error(`trace ${i} is not an object`);
    }
    return trace as Record<string, unknown>;
  });
}

/**
 * Parse a pasted pair series — one `x y` pair per line (whitespace
 * or comma separated; a header row is skipped). Every malformed row
 * is this parser's own labeled error, never a silent drop; the
 * backend's own validator remains the authority.
 */
function parsePairSeries(text: string, label: string): PairPoint[] {
  const rows: PairPoint[] = [];
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  lines.forEach((line, i) => {
    const cells = line.split(/[\s,]+/).filter((cell) => cell !== "");
    // a header row (either spelling) is skipped, never parsed
    if (cells[0] === "x" || cells[0] === "time") {
      return;
    }
    if (cells.length !== 2) {
      throw new Error(
        `${label} row ${i + 1}: expected exactly 2 cells (x y), got ${cells.length}`,
      );
    }
    const x = Number(cells[0]);
    const y = Number(cells[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error(
        `${label} row ${i + 1}: "${cells[0]} ${cells[1]}" is not a pair of finite numbers`,
      );
    }
    rows.push({ x, y });
  });
  if (rows.length < 2) {
    throw new Error(
      `${label}: ${rows.length} points parsed, at least 2 required`,
    );
  }
  return rows;
}

/**
 * Parse a pasted number list (one per line, or comma/space
 * separated) — the stat lane's own paste format.
 */
function parseNumberList(text: string, label: string): number[] {
  const cells = text
    .split(/[\s,]+/)
    .map((cell) => cell.trim())
    .filter((cell) => cell !== "");
  const values: number[] = [];
  cells.forEach((cell, i) => {
    const v = Number(cell);
    if (!Number.isFinite(v)) {
      throw new Error(`${label} entry ${i + 1}: "${cell}" is not a finite number`);
    }
    values.push(v);
  });
  return values;
}

/**
 * Parse a pasted descriptor matrix — one row per line, whitespace or
 * comma separated (the VIZ-2 matrix lane). Every malformed cell is
 * this parser's own labeled error, never a silent drop; the backend's
 * own validator remains the authority.
 */
function parseNumberMatrix(text: string, label: string): number[][] {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) {
    throw new Error(`${label}: no rows pasted`);
  }
  const rows: number[][] = [];
  lines.forEach((line, i) => {
    const cells = line
      .split(/[\s,;]+/)
      .map((cell) => cell.trim())
      .filter((cell) => cell !== "");
    if (cells.length === 0) {
      throw new Error(`${label} row ${i + 1}: no values on the line`);
    }
    const row: number[] = [];
    cells.forEach((cell) => {
      const v = Number(cell);
      if (!Number.isFinite(v)) {
        throw new Error(
          `${label} row ${i + 1}: "${cell}" is not a finite number`,
        );
      }
      row.push(v);
    });
    rows.push(row);
  });
  return rows;
}

/**
 * Parse a pasted label list — comma or newline separated (the VIZ-2
 * matrix lanes' optional row/column labels).
 */
function parseLabelList(text: string, label: string): string[] {
  const labels = text
    .split(/[\n,;]+/)
    .map((cell) => cell.trim())
    .filter((cell) => cell !== "");
  if (labels.length === 0) {
    throw new Error(`${label}: no labels pasted`);
  }
  return labels;
}

/** One registry row + digest-verified download. */
function ArtifactRow({
  artifact,
  onDownload,
  digest,
  selected,
  onSelect,
  onView,
  onDelete,
}: {
  artifact: ArtifactView;
  onDownload: (artifact: ArtifactView) => void;
  digest: string | null;
  selected?: boolean;
  onSelect?: (artifact: ArtifactView) => void;
  onView?: (artifact: ArtifactView) => void;
  onDelete?: (artifact: ArtifactView) => void;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 ${
        selected === true
          ? "border-[var(--color-primary)]"
          : "border-[var(--color-border)]"
      }`}
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-[var(--color-foreground)]">
          {artifact.filename}
        </p>
        <p className="text-[11px] text-[var(--color-muted-foreground)]">
          {artifact.kind} · {artifact.content_type} ·{" "}
          {(artifact.size_bytes / 1024).toFixed(1)} KiB · sha256{" "}
          {artifact.sha256.slice(0, 16)}… ·{" "}
          {artifact.created_at.slice(0, 19).replace("T", " ")}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {onSelect !== undefined ? (
          <Button size="sm" variant="outline" onClick={() => onSelect(artifact)}>
            Select
          </Button>
        ) : null}
        <Button size="sm" variant="outline" onClick={() => onDownload(artifact)}>
          Download
        </Button>
        {onView !== undefined ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onView(artifact)}
            aria-label={`View artifact ${artifact.filename}`}
          >
            <Eye aria-hidden className="h-4 w-4" />
            View
          </Button>
        ) : null}
        {onDelete !== undefined ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onDelete(artifact)}
            aria-label={`Delete artifact ${artifact.filename}`}
          >
            <Trash2 aria-hidden className="h-4 w-4" />
            Delete
          </Button>
        ) : null}
        {digest !== null ? (
          <span className="text-[11px] text-[var(--color-muted-foreground)]">
            {digest}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/**
 * part27 Phase 5 (r458) — the TENTH and final per-workspace shell
 * migration. The page-local stage registry below mirrors the trued
 * definitions.ts registry verbatim (ids AND labels AND the
 * descriptions): the seven shipped lanes. The r442 draft's page
 * carried EIGHT StageHeader sections — the registry folds the old
 * stage-6 Filter/Compare and stage-7 Cross-workflow lanes into its
 * single `compare` stage (the r444/r456 fold precedent: the
 * registry trues the rail, the page follows), and the labels true
 * to the r443 renames ("Choose Visualization" over the page's
 * "Select Visualization", "Variables" over "Configure Variables").
 * Every shell-mounted workspace opens with the shell's own
 * Overview; the page's orientation prose + the demo-data lane ride
 * the caller-owned overviewExtra under it.
 */
const VIZ_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "select-source",
    label: "Select Dataset/Analysis Result",
    description: "Pick the dataset or analysis result to read.",
  },
  {
    id: "choose-visualization",
    label: "Choose Visualization",
    description: "Choose the visualization type for the source.",
  },
  {
    id: "variables",
    label: "Variables",
    description: "Map the variables — which columns and roles the chart uses.",
  },
  {
    id: "generate",
    label: "Generate",
    description: "Render the figure from the mapped data.",
  },
  {
    id: "inspect",
    label: "Inspect",
    description: "Read the figure — the interactive inspection of what was drawn.",
  },
  {
    id: "compare",
    label: "Compare",
    description: "The comparison lane — side-by-side reads across sources.",
  },
  {
    id: "export",
    label: "Export",
    description: "Write the figures and their data to portable formats.",
  },
];

type VizStageId = "overview" | (typeof VIZ_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r458): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface VizStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface VisualizationPageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: VizStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function VisualizationPage({
  stageRequest = null,
  onStageRequestConsumed,
}: VisualizationPageProps) {
  // part27 Phase 6 (r559 — the thirty-rounds firing continuing) — the
  // Visualization page-body's Variables stage lane rides the live
  // locale through the ``vizVariables`` branch: the configuration
  // card's title/description, the stat family's six §6.4 kind notes
  // (the former module-level STAT_KIND_NOTES map — flattened into
  // keyed dictionary lookups here; the KIND tokens themselves stay the
  // machine StatRequest vocabulary), the bins/whis/n_boot/seed/color
  // scalar labels with their schema-anchored explanations, the
  // interactive lane's source pair, traces field, express
  // dataset/column labels with the empty option, the four title
  // labels, the template label, the x/y log toggles, the table
  // filename label, the report title/subtitle/theme templates with
  // the three section toggles and the two mode labels, and the
  // registered-dataset column bridge card (title, description, the
  // two aria labels, the two empty options, the three-slot option
  // template, the empty state, the pull pair with its busy label,
  // and the 500-row cap note). Every VALUE stays machine — the chart
  // kind vocabulary (box/histogram/ecdf/regression/clustermap/
  // pairgrid; scatter/line/bar/histogram), the column names from the
  // backend, the request keys (bins, whis, n_boot, seed, color,
  // PNG/SVG, csv/tsv/xlsx/md/json/html, job/sync, the plotly
  // template tokens), and the backend's own route paths — so only
  // the chrome localizes; the Persian is a real translation under
  // the flight-1 rules (the machine tokens stay Latin inside the
  // Persian prose).
  const { t } = useTranslation();
  const variableStrings = t.vizVariables;
  // part27 Phase 6 (r561 — the thirty-rounds firing continuing, the
  // firing's final lane) — the Visualization page-body's Inspect stage
  // lane rides the live locale through the ``vizInspect`` branch: the
  // verdict card's title and description, the stat verdict's two-slot
  // summary template, the VIZ-4 echo's one-slot aria template, the
  // interactive branch's three-slot summary template with the sha256
  // digest template, the express row-cap note and the exported-figure
  // aria, the table branch's one-slot summary template, the report
  // branch's title/figures summary template with the stages template,
  // and the honest empty state. Every VALUE stays machine — the
  // figure/trace vocabulary (the kind, the trace_types, the
  // traces/express source), the stats dict's own keys and numbers,
  // the column names from the backend, the sha256 fingerprint and the
  // byte count, the 5000-row cap number, the report's own title,
  // stages and figure count, the request keys, and the backend's own
  // route paths — so only the chrome localizes; the Persian is a real
  // translation under the flight-1 rules (the machine tokens stay
  // Latin inside the Persian prose).
  const inspectStrings = t.vizInspect;
  // part27 Phase 6 (r560 — the thirty-rounds firing continuing) — the
  // Visualization page-body's Compare stage lane rides the live locale
  // through the ``vizCompare`` branch: the Filter/compare card's
  // title and description, the kind-filter chips (the "all" chip with
  // its count, the per-kind chip template, the refresh button), the
  // compare pair's latest/previous header template with the four
  // record-field row labels and the digest-verified download button,
  // the two honest empty states, and the Cross-workflow card (title and
  // description, the empty state, the sr-only caption, the six table
  // headers, the unowned row template over the machine ownership token,
  // the select/deselect pair with the aria template and the two button
  // labels, the comparison-set heading with the two-slot gate note, the
  // per-workflow picker with its busy and no-rows notes, its label and
  // aria template, the empty option and the filename/kind option
  // template, the compare button, the build-a-set empty state, and the
  // comparison view's two-slot heading and record-caption templates with
  // the nine field row labels and the not-stated fallback). Every VALUE
  // stays machine — the chart kind vocabulary (the registry's own
  // artifact kinds), the column names from the backend, the request keys
  // (unowned, workflow, limit), and the backend's own route paths — so
  // only the chrome localizes; the Persian is a real translation under
  // the flight-1 rules (the machine tokens stay Latin inside the Persian
  // prose).
  const compareStrings = t.vizCompare;
  // part27 Phase 6 (r591 — the thirty-rounds firing's closing lane) —
  // the Visualization page-body's Choose Visualization stage lane
  // rides the live locale through the ``vizChoose`` branch: the
  // plot-families card's title with its inventory description, the
  // family table's three headers, the palette/export-formats/
  // report-themes note as a three-slot template over the machine
  // joins, the honest loading state, the four family-selection
  // buttons, and the four families' §6.4 one-liners (the
  // module-frozen FAMILY_NOTES const flattened into the branch — the
  // statKindNotes precedent). Every VALUE stays machine — the
  // catalog's own rows (the family names, the kinds/formats joins,
  // the backend module paths), the palette/export-format/
  // report-theme vocabularies the backend answers, the family keys
  // (stat/interactive/table/report), and the chart kind vocabulary
  // inside the selection buttons — so only the chrome localizes;
  // the Persian is a real translation under the flight-1 rules (the
  // machine tokens — part23, chem-figures, pharma-figures,
  // md-series, Datasets, PK/PD, MD, Statplots' kind vocabulary,
  // traces/express, HTML, Plotly, matplotlib, CSV / TSV / XLSX /
  // Markdown / JSON / HTML, stat — stay Latin inside the Persian
  // prose).
  const chooseStrings = t.vizChoose;
  /** part23 Stage D §6.4 — the selected family's one-line scientific
   * note, keyed by the machine FamilyKey vocabulary (the four
   * flattened dictionary lookups the branch carries — the r591 ride
   * of the former module-level FAMILY_NOTES). */
  const familyNotes: Record<FamilyKey, string> = {
    stat: chooseStrings.familyNoteStat,
    interactive: chooseStrings.familyNoteInteractive,
    table: chooseStrings.familyNoteTable,
    report: chooseStrings.familyNoteReport,
  };
  /** part23 Stage D §6.4 — the selected kind's one-line scientific
   * note, keyed by the machine StatKind vocabulary (the six
   * flattened dictionary lookups the branch carries). */
  const statKindNotes: Record<StatKind, string> = {
    box: variableStrings.statKindNoteBox,
    histogram: variableStrings.statKindNoteHistogram,
    ecdf: variableStrings.statKindNoteEcdf,
    regression: variableStrings.statKindNoteRegression,
    clustermap: variableStrings.statKindNoteClustermap,
    pairgrid: variableStrings.statKindNotePairgrid,
  };

  // part27 Phase 5 (r458) — the shell stage state: "overview" is the
  // shell's own first stage; the seven lanes follow in rail order.
  const [stage, setStage] = useState<VizStageId>("overview");

  // part27 Phase 5 (r458) — the global subsection search's
  // exact-section routing: consume the pending request once (the
  // nonce lets repeated requests to the same stage re-fire), and
  // only honor stage ids the shipped registry actually contains —
  // an unknown id degrades to the Overview, never a silent
  // wrong-section jump.
  useEffect(() => {
    if (stageRequest === null) {
      return;
    }
    const requested = stageRequest.stageId;
    const known =
      requested !== null && VIZ_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as VizStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

  // stage 1: the source lanes
  const [registry, setRegistry] = useState<readonly ArtifactView[] | null>(null);
  const [registryError, setRegistryError] = useState<string | null>(null);
  // part25 Phase 8 — the cross-workflow rollup (the comparison lane)
  const [workflowSummary, setWorkflowSummary] = useState<
    readonly WorkflowSummaryRow[]
  >([]);
  // R436 (part26 Phase 10 / R19) — the comparison-only lane's state:
  // the selected workflows (each a distinct producing workflow ID),
  // that workflow's own registry rows (the bounded `list({workflow})`
  // pull), the one artifact picked per workflow, and the refusal /
  // comparison verdicts. The generic surface NEVER renders a single
  // workflow's figures as its own gallery — it only compares across
  // ≥2 distinct workflow IDs and refuses anything less, with the
  // explanation.
  const [compareWorkflows, setCompareWorkflows] = useState<readonly string[]>(
    [],
  );
  const [compareRows, setCompareRows] = useState<
    Readonly<Record<string, readonly ArtifactView[]>>
  >({});
  const [comparePicks, setComparePicks] = useState<
    Readonly<Record<string, string>>
  >({});
  const [compareBusy, setCompareBusy] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareRefusal, setCompareRefusal] = useState<string | null>(null);
  const [compareView, setCompareView] = useState<readonly ArtifactView[] | null>(
    null,
  );
  const [selectedArtifact, setSelectedArtifact] = useState<ArtifactView | null>(null);
  const [selectedDigest, setSelectedDigest] = useState<string | null>(null);
  // part17 §3.2 (the G1 lane) — the view/delete consumers the
  // consumption hub always owed: the one-row View fetch (the full
  // ArtifactView with its meta) and the two-step Delete over the
  // EXISTING typed artifactsApi.delete (no duplicate client)
  const [viewedArtifact, setViewedArtifact] = useState<ArtifactView | null>(null);
  const [viewBusy, setViewBusy] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState<ArtifactView | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null);
  const [valuesText, setValuesText] = useState(SAMPLE_VALUES);
  const [freeformHeatmapResult, setFreeformHeatmapResult] =
    useState<StageResultPayload | null>(null);
  const [xText, setXText] = useState("");
  const [yText, setYText] = useState("");
  const [matrixText, setMatrixText] = useState("");
  const [rowLabelsText, setRowLabelsText] = useState("");
  const [colLabelsText, setColLabelsText] = useState("");
  const [pairText, setPairText] = useState(SAMPLE_PAIR);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadedShape, setLoadedShape] = useState<string | null>(null);

  // stage 3 (VIZ-1): the registered-dataset column bridge — the
  // dataset registry, fetched once on mount through the SAME
  // datasetsApi.list() lane the other bridge cards ride
  const [bridgeDatasets, setBridgeDatasets] = useState<readonly DatasetView[]>([]);
  const [bridgeRegistryError, setBridgeRegistryError] = useState<string | null>(null);
  const [bridgeDataset, setBridgeDataset] = useState<DatasetView | null>(null);
  const [bridgeColumn, setBridgeColumn] = useState("");
  // part33 Phase 3.1 (VIZ-01): the aligned pair + matrix lanes' own
  // selections — ONE batch pull per lane, never two single-column pulls.
  const [bridgeX, setBridgeX] = useState("");
  const [bridgeY, setBridgeY] = useState("");
  const [bridgeMatrixCols, setBridgeMatrixCols] = useState<readonly string[]>(
    [],
  );
  const [bridgeBusyLane, setBridgeBusyLane] = useState<
    null | "column" | "pair" | "matrix"
  >(null);
  // the shared disable: every pull button goes dark while ANY lane's
  // pull runs, but each button swaps to ITS OWN lane's busy label only
  // (one honest busy text per lane — never three identical labels)
  const bridgeBusy = bridgeBusyLane !== null;
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [bridgeNote, setBridgeNote] = useState<string | null>(null);
  const [imageLabResult, setImageLabResult] = useState<StageResultPayload | null>(null);

  // part33 Phase 3.1 — the Imported dataset StatPlots lane: ONE
  // bounded batch-columns request aligns the selected columns, keeps
  // the original row identity and reports total/returned/sampling/
  // exclusions explicitly. The aligned result fills the same paste
  // state the existing Generate parser consumes (one post path).
  const [statDatasetId, setStatDatasetId] = useState("");
  const [statValuesColumn, setStatValuesColumn] = useState("");
  const [statXColumn, setStatXColumn] = useState("");
  const [statYColumn, setStatYColumn] = useState("");
  const [statColumnPick, setStatColumnPick] = useState<
    Readonly<Record<string, boolean>>
  >({});
  const [statSourceBusy, setStatSourceBusy] = useState(false);
  const [statSourceError, setStatSourceError] = useState<string | null>(null);
  const [statSourceRawError, setStatSourceRawError] = useState<string | null>(null);
  const [statSourceNote, setStatSourceNote] = useState<string | null>(null);
  const [statDatasetFieldErrors, setStatDatasetFieldErrors] = useState<
    Readonly<Record<string, string>>
  >({});
  const statDataset =
    bridgeDatasets.find((entry) => entry.dataset_id === statDatasetId) ?? null;

  // stage 2: the backend's own catalog + the family selection
  const [catalog, setCatalog] = useState<VizCatalogResponse | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [family, setFamily] = useState<FamilyKey>("stat");

  // stage 3: the per-family configuration
  const [statKind, setStatKind] = useState<StatKind>("histogram");
  const [statBins, setStatBins] = useState("auto");
  // part23 Stage D §6.3 — the three scalar knobs ride the shared
  // SuggestedValueInput (numeric state now, the route's own bounds
  // mirrored: visualization.py StatRequest whis (0, 10] default 1.5,
  // n_boot [0, 2000] default 200, seed [0, 2³¹−1] default 0). A null
  // (the field emptied) keeps the previous value — the payload
  // contract is unchanged and nothing is silently defaulted.
  const [statWhis, setStatWhis] = useState(1.5);
  const [statBoot, setStatBoot] = useState(200);
  const [statSeed, setStatSeed] = useState(0);
  const [statColor, setStatColor] = useState("");
  const [statFormat, setStatFormat] = useState<"PNG" | "SVG">("PNG");
  // part23 phase 5.1 — the chem / concentration-profile / dose-
  // accumulation / md-series families moved out (their figures render
  // in the Datasets / PK/PD / MD workspaces that own them); the
  // pairText lane stays for the table + report families, which
  // export any pasted x/y series
  // stage 3 (VIZ-5): the figure-as-data lane — pasted traces + layout,
  // or the express one-liner over a registered dataset
  const [interactiveSource, setInteractiveSource] = useState<
    "traces" | "express"
  >("traces");
  const [tracesJsonText, setTracesJsonText] = useState(SAMPLE_TRACES_JSON);
  const [interactiveTitle, setInteractiveTitle] = useState(
    "PharmaML interactive figure",
  );
  const [interactiveLayoutTitle, setInteractiveLayoutTitle] =
    useState("Study 42");
  const [interactiveXTitle, setInteractiveXTitle] = useState("dose");
  const [interactiveYTitle, setInteractiveYTitle] = useState("response");
  const [interactiveXLog, setInteractiveXLog] = useState(false);
  const [interactiveYLog, setInteractiveYLog] = useState(false);
  const [interactiveTemplate, setInteractiveTemplate] = useState<
    "plotly" | "plotly_white" | "ggplot2" | "seaborn"
  >("plotly");
  const [expressKind, setExpressKind] = useState<ExpressKind>("scatter");
  const [expressDatasetId, setExpressDatasetId] = useState("");
  const [expressX, setExpressX] = useState("");
  const [expressY, setExpressY] = useState("");
  const [expressColor, setExpressColor] = useState("");
  const [interactiveResult, setInteractiveResult] =
    useState<InteractiveFigureResponse | null>(null);
  const [tableFormat, setTableFormat] = useState<ExportFormat>("csv");
  const [tableFilename, setTableFilename] = useState("visualization-table");
  const [rpTitle, setRpTitle] = useState("PharmaML results");
  const [rpSubtitle, setRpSubtitle] = useState("");
  const [rpTheme, setRpTheme] = useState("auto");
  const [rpMetrics, setRpMetrics] = useState(true);
  const [rpTables, setRpTables] = useState(true);
  const [rpStat, setRpStat] = useState(false);
  const [rpMode, setRpMode] = useState<"job" | "sync">("job");

  // stage 4: the generated lanes
  const [busy, setBusy] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  // part33 Phase 3.2 — the field-anchored stat refusals: ONE lane's
  // actionable message (anchored at the exact selector it indicts via
  // aria-describedby) + the raw structured detail preserved for the
  // expandable diagnostics. At most one lane is blamed per run.
  const [statFieldErrors, setStatFieldErrors] = useState<
    Partial<Record<StatLane, string>>
  >({});
  const [statDiagnostics, setStatDiagnostics] = useState<StatErrorView | null>(
    null,
  );
  const [statResult, setStatResult] = useState<StatResponse | null>(null);
  // The single blamed lane's echo for the Generate stage (the anchored
  // form renders on the Variables stage's paste-lane card); the
  // `general` lane keeps only the honest banner + the diagnostics.
  const statLaneError: StatErrorView | null =
    statDiagnostics !== null && statDiagnostics.lane !== "general"
      ? statDiagnostics
      : null;
  const [tableResult, setTableResult] = useState<VizTableResponse | null>(null);
  const [reportJobId, setReportJobId] = useState<string | null>(null);
  // R433 (part26 Phase 2 / R11): the managed run's liveness guard —
  // busy covers only the local submission fetch; the tracked job's
  // own liveness keeps the Generate button disabled until terminal
  const { runActive: reportRunActive } = useActiveManagedRun(reportJobId);
  const [reportBody, setReportBody] = useState<ReportBodyView | null>(null);
  const [reportProgress, setReportProgress] = useState<
    readonly JobProgressPayload[]
  >([]);

  // stage 6: the filter + compare state
  const [kindFilter, setKindFilter] = useState("");
  const [generated, setGenerated] = useState<readonly ArtifactView[]>([]);
  const [digests, setDigests] = useState<Record<string, string | null>>({});

  // stage 1: the registry fetch — part25 Phase 8's ownership rule:
  // the GENERIC visualization keeps only the UNOWNED artifacts (the
  // Image Lab's own outputs + the raw artifacts surface); the
  // workflow-owned outputs live under their producing workflows'
  // result cards, and the cross-workflow rollup below compares them.
  const refreshRegistry = useCallback(() => {
    setRegistryError(null);
    artifactsApi
      .list({ unowned: true })
      .then((items) => setRegistry(items))
      .catch((error) => setRegistryError(describeError(error)));
    artifactsApi
      .workflowSummary()
      .then((rows) => setWorkflowSummary(rows))
      .catch(() => setWorkflowSummary([]));
  }, []);
  useEffect(() => {
    refreshRegistry();
  }, [refreshRegistry]);

  // R436 (part26 Phase 10 / R19) — the comparison-only lane's three
  // handlers. `toggleCompareWorkflow` selects/deselects ONE producing
  // workflow (the bounded per-workflow pull rides the SAME typed
  // `artifactsApi.list` lane, the `workflow` filter part25 Phase 8
  // added); a fetch failure deselects honestly and surfaces verbatim.
  const toggleCompareWorkflow = useCallback(
    (workflow: string) => {
      setCompareError(null);
      setCompareRefusal(null);
      setCompareView(null);
      if (compareWorkflows.includes(workflow)) {
        setCompareWorkflows(
          compareWorkflows.filter((item) => item !== workflow),
        );
        const nextPicks = { ...comparePicks };
        delete nextPicks[workflow];
        setComparePicks(nextPicks);
        return;
      }
      setCompareWorkflows([...compareWorkflows, workflow]);
      if (compareRows[workflow] === undefined) {
        setCompareBusy(true);
        artifactsApi
          .list({ workflow, limit: 20 })
          .then((rows) => {
            setCompareRows((current) => ({ ...current, [workflow]: rows }));
          })
          .catch((error) => {
            setCompareError(describeError(error));
            setCompareWorkflows((current) =>
              current.filter((item) => item !== workflow),
            );
          })
          .finally(() => setCompareBusy(false));
      }
    },
    [compareWorkflows, comparePicks, compareRows],
  );

  /** One artifact picked per selected workflow (the picker's select). */
  const pickCompareArtifact = useCallback(
    (workflow: string, artifactId: string) => {
      setCompareRefusal(null);
      setCompareView(null);
      setComparePicks((current) => ({ ...current, [workflow]: artifactId }));
    },
    [],
  );

  /**
   * The comparison gate itself: the picks resolve to their registry
   * rows, and ONLY a set spanning ≥2 DISTINCT workflow IDs compares —
   * anything less is refused with the explanation (a single
   * workflow's figures render under their producing workflow's own
   * result cards, never republished here as single-source cards).
   */
  const handleCrossWorkflowCompare = useCallback(() => {
    const picks = compareWorkflows
      .map(
        (workflow) =>
          (compareRows[workflow] ?? []).find(
            (row) => row.artifact_id === comparePicks[workflow],
          ) ?? null,
      )
      .filter((row): row is ArtifactView => row !== null);
    const distinctWorkflows = new Set(
      picks.map((row) => artifactWorkflow(row) ?? "unowned"),
    );
    if (picks.length < 2 || distinctWorkflows.size < 2) {
      setCompareView(null);
      setCompareRefusal(
        "Comparison refused — the generic Visualization surface compares only ACROSS workflows: artifacts from at least TWO distinct workflow IDs are required. A single workflow's figures render under their producing workflow's own result cards; this rollup never republishes them as single-source cards.",
      );
      return;
    }
    setCompareRefusal(null);
    setCompareView(picks);
  }, [compareWorkflows, compareRows, comparePicks]);

  // stage 2: the catalog fetch (once, honestly)
  useEffect(() => {
    let cancelled = false;
    vizApi
      .catalog()
      .then((response) => {
        if (!cancelled) {
          setCatalog(response);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setCatalogError(describeError(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // stage 3 (VIZ-1): the dataset registry fetch, once on mount — the
  // bridge lists what the Datasets workspace actually registered
  useEffect(() => {
    let cancelled = false;
    datasetsApi
      .list()
      .then((response) => {
        if (!cancelled) {
          setBridgeDatasets(response.datasets);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setBridgeRegistryError(describeError(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // stage 3 (VIZ-1): selecting a dataset fetches its view for the
  // column inventory (the same bounded lane every bridge rides)
  const selectBridgeDataset = useCallback(async (datasetId: string) => {
    setBridgeNote(null);
    setBridgeError(null);
    setBridgeColumn("");
    if (datasetId === "") {
      setBridgeDataset(null);
      return;
    }
    try {
      const view = await datasetsApi.view(datasetId);
      setBridgeDataset(view);
    } catch (error) {
      setBridgeDataset(null);
      setBridgeError(describeError(error));
    }
  }, []);

  // stage 3 (VIZ-1): the column pull — ONE column through the same
  // bounded column() lane every other workspace rides, converted to
  // the SAME newline-joined values text the paste lane parses (one
  // code path, two entry points — the bridge fills the values
  // textarea so the stat request rides parseNumberList exactly as
  // before). A truncated pull names its 500-row bound (§17.3 — the
  // bounded view never masquerades as the whole column); a null cell
  // is a row-labeled error, never a silent zero; every backend
  // 422/404 surfaces verbatim through describeError.
  const handleBridgeColumn = useCallback(async () => {
    if (bridgeDataset === null || bridgeColumn === "") {
      return;
    }
    setBridgeBusyLane("column");
    setBridgeError(null);
    setBridgeNote(null);
    try {
      const columnPayload = await datasetsApi.column(
        bridgeDataset.dataset_id,
        bridgeColumn,
      );
      const values = columnPayload.values.map((value, index) =>
        numericCell(value, index, bridgeColumn),
      );
      if (values.length < 4) {
        throw new Error(
          `the column carries ${values.length} finite values, at least 4 required by the stat lane`,
        );
      }
      setValuesText(values.map((value) => String(value)).join("\n"));
      setLoadError(null);
      setLoadedShape(null);
      if (columnPayload.truncated) {
        setBridgeNote(
          `the column bridge is bounded at 500 rows (the chemistry engine's own request cap) — the values lane carries the first ${columnPayload.returned} of the dataset's ${columnPayload.n_rows} rows`,
        );
      }
    } catch (error) {
      setBridgeError(describeError(error));
    } finally {
      setBridgeBusyLane(null);
    }
  }, [bridgeDataset, bridgeColumn]);

  // stage 3 (VIZ-01, part33 Phase 3.1): the ALIGNED pair pull — ONE
  // batch request for x + y (the columns/batch contract), rows where
  // either column misses a value excluded from BOTH at once with the
  // exclusion count disclosed; non-numeric columns refused by name
  // before anything rides.  The pull fills the x/y textareas so the
  // stat request rides parseNumberList exactly as the paste lane does
  // (one code path, two entry points) — the pair is never assembled
  // from two separately truncated single-column pulls.
  const handleBridgePair = useCallback(async () => {
    if (bridgeDataset === null || bridgeX === "" || bridgeY === "") {
      return;
    }
    if (bridgeX === bridgeY) {
      setBridgeError("the aligned pair needs two different columns");
      return;
    }
    setBridgeBusyLane("pair");
    setBridgeError(null);
    setBridgeNote(null);
    try {
      const batch = await datasetsApi.columnsBatch(
        bridgeDataset.dataset_id,
        [bridgeX, bridgeY],
      );
      for (const column of [bridgeX, bridgeY]) {
        const kind = batch.kinds[column];
        if (kind !== "numeric" && kind !== "integer") {
          throw new Error(
            `the aligned pair needs numeric columns — ${column} is ${kind}`,
          );
        }
      }
      const masks = batch.null_masks;
      // values and null_masks are compact arrays aligned to the returned
      // sample; row_index carries source identity and is not an array index.
      const keep: number[] = [];
      for (let offset = 0; offset < batch.row_index.length; offset += 1) {
        if (
          masks[bridgeX]?.[offset] === false &&
          masks[bridgeY]?.[offset] === false
        ) {
          keep.push(offset);
        }
      }
      if (keep.length < 4) {
        throw new Error(
          `the aligned pair carries ${keep.length} complete row(s), at least 4 required by the regression lane`,
        );
      }
      const x: number[] = [];
      const y: number[] = [];
      for (const offset of keep) {
        const sourceRow = batch.row_index[offset];
        const cellX = batch.values[bridgeX]?.[offset];
        const cellY = batch.values[bridgeY]?.[offset];
        if (typeof cellX !== "number" || typeof cellY !== "number") {
          throw new Error(
            `the aligned pair carries a non-numeric cell at dataset row ${sourceRow} — refusing instead of fabricating`,
          );
        }
        x.push(cellX);
        y.push(cellY);
      }
      setXText(x.map((cell) => String(cell)).join("\n"));
      setYText(y.map((cell) => String(cell)).join("\n"));
      setLoadError(null);
      setLoadedShape(null);
      const excluded = batch.returned - keep.length;
      setBridgeNote(
        `the aligned x/y pull rides ONE batch request (${batch.returned} of ${batch.n_rows} rows${batch.truncated ? ", truncated" : ""}) — ${excluded} row(s) with a missing value in either column excluded from both`,
      );
    } catch (error) {
      setBridgeError(describeError(error));
    } finally {
      setBridgeBusyLane(null);
    }
  }, [bridgeDataset, bridgeX, bridgeY]);

  // stage 3 (VIZ-01, part33 Phase 3.1): the ALIGNED matrix pull — ONE
  // batch request for the selected numeric columns (2..STAT_MATRIX_MAX_COLUMNS); rows with a
  // missing cell in ANY selected column are excluded from the whole
  // matrix at once with the exclusion count disclosed; the result is
  // clamped at the stat lanes' own 200-row chart cap (never past the
  // pre-flight) and the real column names ride the labels lane.  The
  // matrix is never assembled from separately truncated pulls.
  const handleBridgeMatrix = useCallback(async () => {
    if (bridgeDataset === null || bridgeMatrixCols.length < 2) {
      return;
    }
    setBridgeBusyLane("matrix");
    setBridgeError(null);
    setBridgeNote(null);
    try {
      const selected = [...bridgeMatrixCols].slice(
        0,
        STAT_MATRIX_MAX_COLUMNS,
      );
      const batch = await datasetsApi.columnsBatch(
        bridgeDataset.dataset_id,
        selected,
      );
      for (const column of selected) {
        const kind = batch.kinds[column];
        if (kind !== "numeric" && kind !== "integer") {
          throw new Error(
            `the aligned matrix needs numeric columns — ${column} is ${kind}`,
          );
        }
      }
      const masks = batch.null_masks;
      // Returned values/null masks are packed by sample offset. The
      // row_index array maps that offset back to the original source row.
      const keep: number[] = [];
      for (let offset = 0; offset < batch.row_index.length; offset += 1) {
        if (selected.every((column) => masks[column]?.[offset] === false)) {
          keep.push(offset);
        }
      }
      if (keep.length < 2) {
        throw new Error(
          `the aligned matrix carries ${keep.length} complete row(s), at least 2 required by the matrix lanes`,
        );
      }
      const boundedKeep = keep.slice(0, STAT_MATRIX_MAX_ROWS);
      const matrix: number[][] = [];
      for (const offset of boundedKeep) {
        const sourceRow = batch.row_index[offset];
        const cells: number[] = [];
        for (const column of selected) {
          const cell = batch.values[column]?.[offset];
          if (typeof cell !== "number") {
            throw new Error(
              `the aligned matrix carries a non-numeric cell at dataset row ${sourceRow}, column ${column} — refusing instead of fabricating`,
            );
          }
          cells.push(cell);
        }
        matrix.push(cells);
      }
      setMatrixText(matrix.map((row) => row.join(", ")).join("\n"));
      setColLabelsText(selected.join(", "));
      setLoadError(null);
      setLoadedShape(null);
      const excluded = batch.returned - boundedKeep.length;
      setBridgeNote(
        `the aligned matrix pull rides ONE batch request (${selected.length} columns × ${boundedKeep.length} of ${batch.n_rows} rows${batch.truncated ? ", truncated" : ""}${keep.length > STAT_MATRIX_MAX_ROWS ? `, clamped at the stat lanes' ${STAT_MATRIX_MAX_ROWS}-row chart cap` : ""}) — ${excluded} row(s) with a missing cell excluded from the whole matrix; the column names ride the labels lane`,
      );
    } catch (error) {
      setBridgeError(describeError(error));
    } finally {
      setBridgeBusyLane(null);
    }
  }, [bridgeDataset, bridgeMatrixCols]);

  // part33 Phase 3.1 — the Imported dataset StatPlots lane. One batch
  // columns request per click (never per-column fan-out), deterministic
  // sampling, stable row alignment, explicit exclusions and field-level
  // validation before the stat request is sent; the backend remains
  // the scientific authority.
  const handleLoadStatDataset = useCallback(async () => {
    if (statDataset === null) {
      return;
    }
    setStatSourceError(null);
    setStatSourceRawError(null);
    setStatSourceNote(null);
    const errors: Record<string, string> = {};
    let requested: string[] = [];
    if (isMatrixStatKind(statKind)) {
      requested = statDataset.columns.filter(
        (column) => statColumnPick[column] === true,
      );
      if (
        requested.length < 2 ||
        requested.length > STAT_MATRIX_MAX_COLUMNS
      ) {
        errors.matrix = `${statKind} needs 2–${STAT_MATRIX_MAX_COLUMNS} numeric columns; ${requested.length} selected`;
      }
    } else if (statKind === "regression") {
      if (statXColumn === "") {
        errors.x = "select the x column from the registered dataset";
      }
      if (statYColumn === "") {
        errors.y = "select the y column from the registered dataset";
      } else if (statXColumn !== "" && statXColumn === statYColumn) {
        errors.y =
          "x and y must be two different columns (paired row alignment is preserved)";
      }
      requested = [statXColumn, statYColumn].filter((column) => column !== "");
    } else {
      if (statValuesColumn === "") {
        errors.values = `select one numeric column for ${statKind}`;
      }
      requested = statValuesColumn === "" ? [] : [statValuesColumn];
    }
    if (Object.keys(errors).length > 0) {
      setStatDatasetFieldErrors(errors);
      setStatSourceRawError(
        `dataset=${statDataset.dataset_id}; kind=${statKind}; requested=${requested.join(",") || "<none>"}`,
      );
      return;
    }
    setStatDatasetFieldErrors({});
    setStatSourceBusy(true);
    try {
      const matrixKind = isMatrixStatKind(statKind);
      const inputLimit = matrixKind ? STAT_MATRIX_MAX_ROWS : 5000;
      const batch: DatasetColumnsResult = await datasetsApi.columns(
        statDataset.dataset_id,
        requested,
        { limit: inputLimit, sampling: "evenly" },
      );
      const returned = batch.returned;
      const inputBoundLabel = matrixKind ? "matrix rows" : "points";
      const samplingLabel = batch.truncated
        ? `${batch.sampling_method} sample of ${returned} of ${batch.n_rows} dataset rows (chart preview; bounded to ${inputLimit} ${inputBoundLabel})`
        : `all ${returned} of ${batch.n_rows} dataset rows (no sampling; ${inputLimit}-${inputBoundLabel} input cap)`;
      const cellNumber = (column: string, row: number): number | null => {
        const value = batch.values[column]?.[row];
        if (typeof value === "number" && Number.isFinite(value)) {
          return value;
        }
        if (typeof value === "string" && value.trim() !== "") {
          const parsed = Number(value);
          if (Number.isFinite(parsed)) {
            return parsed;
          }
        }
        return null;
      };
      const schemaByName = new Map(
        batch.columns.map((column) => [column.name, column]),
      );
      const newErrors: Record<string, string> = {};
      if (isMatrixStatKind(statKind)) {
        const rows: number[][] = [];
        let excluded = 0;
        for (let rowIndex = 0; rowIndex < returned; rowIndex += 1) {
          const row: number[] = [];
          let complete = true;
          for (const column of requested) {
            const value = cellNumber(column, rowIndex);
            if (value === null) {
              complete = false;
              break;
            }
            row.push(value);
          }
          if (complete) {
            rows.push(row);
          } else {
            excluded += 1;
          }
        }
        const constant = requested.filter(
          (_, columnIndex) =>
            rows.length > 0 &&
            rows.every((row) => row[columnIndex] === rows[0]?.[columnIndex]),
        );
        if (rows.length < 2) {
          newErrors.matrix = `${statKind} needs at least 2 complete numeric rows; ${requested.join(", ")} produced ${rows.length} complete rows (${excluded} excluded for missing/non-numeric cells)`;
        } else if (requested.length < 2) {
          newErrors.matrix = `${statKind} needs at least 2 columns; got ${requested.length}`;
        } else if (constant.length > 0) {
          newErrors.matrix = `${statKind} needs varying columns for valid distances/correlation; constant column(s): ${constant.join(", ")}`;
        }
        if (Object.keys(newErrors).length > 0) {
          setStatDatasetFieldErrors(newErrors);
          setStatSourceRawError(
            `dataset=${statDataset.dataset_id}; kind=${statKind}; requested=${requested.join(",")}; returned=${returned}/${batch.n_rows}; completeRows=${rows.length}; excludedRows=${excluded}; constant=${constant.join(",") || "none"}; schema=${JSON.stringify(batch.columns)}`,
          );
          return;
        }
        setMatrixText(rows.map((row) => row.join(" ")).join("\n"));
        setColLabelsText(requested.join("\n"));
        setRowLabelsText("");
        setStatSourceNote(
          `${statKind} from dataset "${statDataset.name}" · columns: ${requested.join(", ")} · aligned matrix ${rows.length} rows × ${requested.length} columns · ${excluded} row(s) excluded for missing/non-numeric cells · source rows: ${samplingLabel} · source workflow: Imported dataset`,
        );
      } else if (statKind === "regression") {
        const xs: number[] = [];
        const ys: number[] = [];
        let excluded = 0;
        for (let rowIndex = 0; rowIndex < returned; rowIndex += 1) {
          const xv = cellNumber(statXColumn, rowIndex);
          const yv = cellNumber(statYColumn, rowIndex);
          if (xv === null || yv === null) {
            excluded += 1;
            continue;
          }
          xs.push(xv);
          ys.push(yv);
        }
        const xConstant = xs.length > 0 && xs.every((value) => value === xs[0]);
        const yConstant = ys.length > 0 && ys.every((value) => value === ys[0]);
        if (xs.length < 4) {
          newErrors.x = `regression needs at least 4 complete paired numeric rows; ${statXColumn} × ${statYColumn} produced ${xs.length} pairs (${excluded} row(s) excluded for missing/non-numeric cells)`;
        } else if (xConstant) {
          newErrors.x = `regression x column "${statXColumn}" is constant — no slope can be fit`;
        } else if (yConstant) {
          newErrors.y = `regression y column "${statYColumn}" is constant — no slope can be fit`;
        }
        if (Object.keys(newErrors).length > 0) {
          setStatDatasetFieldErrors(newErrors);
          setStatSourceRawError(
            `dataset=${statDataset.dataset_id}; kind=regression; x=${statXColumn}; y=${statYColumn}; returned=${returned}/${batch.n_rows}; completePairs=${xs.length}; excludedRows=${excluded}; xConstant=${xConstant}; yConstant=${yConstant}`,
          );
          return;
        }
        setXText(xs.map((value) => String(value)).join("\n"));
        setYText(ys.map((value) => String(value)).join("\n"));
        setStatSourceNote(
          `regression from dataset "${statDataset.name}" · x=${statXColumn}, y=${statYColumn} · ${xs.length} aligned pairs · ${excluded} row(s) excluded for incomplete/non-numeric pairs · source rows: ${samplingLabel} · source workflow: Imported dataset`,
        );
      } else {
        const values: number[] = [];
        let excluded = 0;
        for (let rowIndex = 0; rowIndex < returned; rowIndex += 1) {
          const value = cellNumber(statValuesColumn, rowIndex);
          if (value === null) {
            excluded += 1;
            continue;
          }
          values.push(value);
        }
        const schema = schemaByName.get(statValuesColumn);
        if (values.length < 4) {
          newErrors.values = `${statKind} needs at least 4 finite numeric values in "${statValuesColumn}"; the aligned column carries ${values.length} valid values (${excluded} null/non-numeric excluded${schema !== undefined && !schema.numeric ? `; dtype ${schema.dtype}` : ""})`;
        }
        if (Object.keys(newErrors).length > 0) {
          setStatDatasetFieldErrors(newErrors);
          setStatSourceRawError(
            `dataset=${statDataset.dataset_id}; kind=${statKind}; column=${statValuesColumn}; returned=${returned}/${batch.n_rows}; validValues=${values.length}; excludedRows=${excluded}; schema=${JSON.stringify(schema ?? null)}`,
          );
          return;
        }
        setValuesText(values.map((value) => String(value)).join("\n"));
        setStatSourceNote(
          `${statKind} from dataset "${statDataset.name}" · column: ${statValuesColumn}${schema?.unit ? ` (${schema.unit})` : ""} · ${values.length} finite values · ${excluded} null/non-numeric row(s) excluded · source rows: ${samplingLabel} · source workflow: Imported dataset`,
        );
      }
      setStatSourceError(null);
    } catch (error) {
      setStatDatasetFieldErrors({});
      setStatSourceError(describeError(error));
      setStatSourceRawError(error instanceof Error ? error.message : String(error));
    } finally {
      setStatSourceBusy(false);
    }
  }, [
    statDataset,
    statKind,
    statColumnPick,
    statValuesColumn,
    statXColumn,
    statYColumn,
  ]);

  // stage 1: the paste lanes' own validation
  const handleLoad = useCallback(() => {
    setLoadError(null);
    setLoadedShape(null);
    try {
      const values = parseNumberList(valuesText, "the values lane");
      const pair = parsePairSeries(pairText, "the x/y series lane");
      setLoadedShape(
        `${values.length} values · ${pair.length} x/y pairs · ` +
          `${matrixText.trim() === "" ? "no matrix pasted" : "the matrix lane is pasted"}` +
          `${xText.trim() !== "" && yText.trim() !== "" ? " · regression x/y pasted" : ""}`,
      );
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [valuesText, pairText, xText, yText, matrixText]);

  // the digest-verified download lane (§15: the token-header raw lane)
  const verifiedDownload = useCallback(
    async (artifact: ArtifactView): Promise<string> => {
      const download = await artifactsApi.download(artifact.artifact_id);
      let status: string;
      if (download.digest_verified === true) {
        status = `digest verified: ${download.actual_sha256?.slice(0, 16)}…`;
      } else if (download.digest_verified === null) {
        status =
          "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received";
      } else {
        status =
          "DIGEST MISMATCH — the downloaded bytes differ from the route's promise";
      }
      // part30 Phase 5 — the view-first trusted name + the format
      // signature verification ride saveDownloadedBlob itself
      await saveDownloadedBlob(download, download.filename, artifact);
      return status;
    },
    [],
  );

  const rememberGenerated = useCallback((artifact: ArtifactView) => {
    setGenerated((prev) => [artifact, ...prev].slice(0, 8));
  }, []);

  const handleDownload = useCallback(
    async (artifact: ArtifactView) => {
      try {
        const digest = await verifiedDownload(artifact);
        setDigests((prev) => ({ ...prev, [artifact.artifact_id]: digest }));
      } catch (error) {
        setRunError(describeError(error));
      }
    },
    [verifiedDownload],
  );

  const handleSelect = useCallback(
    (artifact: ArtifactView) => {
      // the silent re-download class: selecting a row used to fire the
      // full verifiedDownload lane on EVERY click — a complete bytes
      // fetch PLUS a save-to-disk through saveDownloadedBlob, none of
      // it asked for. Selection is view-only state now: the digest
      // line only shows what a PREVIOUS explicit Download verified
      // (the digests map), and the export stage's own Download button
      // stays the one lane that fetches bytes and writes to disk.
      setSelectedArtifact(artifact);
      setSelectedDigest(digests[artifact.artifact_id] ?? null);
    },
    [digests],
  );

  // part17 §3.2 (G1) — the View lane: the one-row fetch through the
  // EXISTING typed artifactsApi.view (GET /api/v1/artifacts/{id}),
  // rendered as the full registry record below the list. A 404 is
  // shown honestly (the row can be evicted server-side between the
  // list and the click).
  const handleArtifactView = useCallback(async (artifact: ArtifactView) => {
    setViewBusy(true);
    setViewError(null);
    try {
      const view = await artifactsApi.view(artifact.artifact_id);
      setViewedArtifact(view);
    } catch (error) {
      setViewedArtifact(null);
      setViewError(describeError(error));
    } finally {
      setViewBusy(false);
    }
  }, []);

  // part17 §3.2 (G1) — the Delete lane, the r356 dataset-deletion
  // discipline applied to the artifact registry: the row action only
  // ARMS the confirmation; only the confirm button fires the typed
  // artifactsApi.delete (no second client, no inline fetch); the
  // honest 404 already-gone lane reconciles; and every stage-local
  // derivative that referenced the evicted row is cleared (the
  // selection, the compare memory, the digest cache, the viewed
  // record — never a dangling reference to an evicted id).
  const requestArtifactDelete = useCallback((artifact: ArtifactView) => {
    setDeletePending(artifact);
    setDeleteError(null);
    setDeleteNotice(null);
  }, []);

  const cancelArtifactDelete = useCallback(() => {
    setDeletePending(null);
    setDeleteError(null);
  }, []);

  const confirmArtifactDelete = useCallback(
    async (artifact: ArtifactView) => {
      setDeleteBusy(true);
      setDeleteError(null);
      setDeleteNotice(null);
      try {
        await artifactsApi.delete(artifact.artifact_id);
        setDeletePending(null);
        if (selectedArtifact?.artifact_id === artifact.artifact_id) {
          setSelectedArtifact(null);
          setSelectedDigest(null);
        }
        if (viewedArtifact?.artifact_id === artifact.artifact_id) {
          setViewedArtifact(null);
        }
        setGenerated((prev) =>
          prev.filter((row) => row.artifact_id !== artifact.artifact_id),
        );
        setDigests((prev) => {
          const next = { ...prev };
          delete next[artifact.artifact_id];
          return next;
        });
        await refreshRegistry();
        setDeleteNotice(
          `Deleted "${artifact.filename}" from the artifact registry.`,
        );
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          // the honest already-gone lane: the row was evicted
          // server-side (or by another surface) — reconcile and say so
          setDeletePending(null);
          if (selectedArtifact?.artifact_id === artifact.artifact_id) {
            setSelectedArtifact(null);
            setSelectedDigest(null);
          }
          await refreshRegistry();
          setDeleteNotice(
            `"${artifact.filename}" was already gone (404) — registry refreshed.`,
          );
          return;
        }
        setDeleteError(describeError(error));
      } finally {
        setDeleteBusy(false);
      }
    },
    [refreshRegistry, selectedArtifact, viewedArtifact],
  );

  // stage 4: the report job's authoritative REST relay (§13)
  const handleReportResult = useCallback((result: unknown) => {
    try {
      setReportBody(parseReportBody(result, "report job result"));
    } catch (error) {
      setRunError(describeError(error));
    }
  }, []);

  // the report job's live telemetry: the per-section file.progress
  // envelopes (progress-only — the body comes from the REST relay)
  useEffect(() => {
    if (reportJobId === null) {
      return;
    }
    const stream = getEventStream();
    const unsubscribe = stream.subscribe((envelope) => {
      if (envelope.job_id !== reportJobId) {
        return;
      }
      if (envelope.event_type === "file.progress") {
        try {
          const payload = parseJobProgressPayload(
            envelope.payload,
            "file.progress",
          );
          // r762 — the append is capped to the last 50 envelopes: the
          // render reads only the tail (the count + the latest stage),
          // so the uncapped array was pure O(events) memory growth with
          // a full-page re-render per envelope — the freeze class
          setReportProgress((prev) => [...prev, payload].slice(-50));
        } catch (error) {
          setRunError(describeError(error));
        }
      }
    });
    return unsubscribe;
  }, [reportJobId]);

  // stage 4: the generate lane
  // part33 Phase 3.2 — the field-anchored stat failure: ONE lane's
  // message (aria-describedby-anchored at the selector) + the raw
  // detail preserved for the diagnostics; the general lane keeps the
  // honest banner. The backend's validation stays the authority — this
  // only routes the presentation.
  const failStatLane = useCallback((lane: StatLane, error: unknown) => {
    const view = describeStatError(error);
    setStatFieldErrors({ [lane]: view.message });
    // the diagnostics report the lane WE blamed (the static one for
    // the pre-flight refusals — the classifier's own guess never
    // contradicts the anchor the user sees)
    setStatDiagnostics({ ...view, lane });
  }, []);

  const handleGenerate = useCallback(async () => {
    setBusy(true);
    setRunError(null);
    setStatFieldErrors({});
    setStatDiagnostics(null);
    setStatResult(null);
    setTableResult(null);
    setReportJobId(null);
    setReportBody(null);
    setReportProgress([]);
    try {
      if (family === "stat") {
        if (isMatrixStatKind(statKind)) {
          // the VIZ-2 matrix kinds: the pasted column set rides the
          // DataFrame-wide engines; the four values lanes stay out of
          // the payload entirely.
          let matrix: number[][];
          try {
            matrix = parseNumberMatrix(matrixText, "the matrix lane");
          } catch (error) {
            return void failStatLane("matrix", error);
          }
          let rowLabels: string[] | null;
          try {
            rowLabels =
              rowLabelsText.trim() === ""
                ? null
                : parseLabelList(rowLabelsText, "the row labels lane");
          } catch (error) {
            return void failStatLane("rowLabels", error);
          }
          let colLabels: string[] | null;
          try {
            colLabels =
              colLabelsText.trim() === ""
                ? null
                : parseLabelList(colLabelsText, "the column labels lane");
          } catch (error) {
            return void failStatLane("colLabels", error);
          }
          try {
            assertStatMatrixBounds("stat", statKind, matrix, rowLabels, colLabels);
          } catch (error) {
            return void failStatLane(
              classifyStatLane(error instanceof Error ? error.message : "") ===
                "rowLabels"
                ? "rowLabels"
                : classifyStatLane(error instanceof Error ? error.message : "") ===
                    "colLabels"
                  ? "colLabels"
                  : "matrix",
              error,
            );
          }
          // §3.2 — the engine's own scientific precondition mirrored
          // client-side (where possible): pairgrid's Pearson r is
          // undefined over a constant column — refuse before the
          // request leaves, with the engine's own words naming the
          // constant column indexes; the backend stays the authority
          // for everything past this mirror.
          if (statKind === "pairgrid") {
            const firstRow = matrix[0];
            const constantColumns: number[] = [];
            if (firstRow !== undefined) {
              for (let column = 0; column < firstRow.length; column += 1) {
                const first = firstRow[column];
                if (
                  first !== undefined &&
                  matrix.every((row) => row[column] === first)
                ) {
                  constantColumns.push(column);
                }
              }
            }
            if (constantColumns.length > 0) {
              return void failStatLane(
                "matrix",
                new Error(
                  `stat: pairgrid constant column(s) at index ${constantColumns.join(", ")} — Pearson r is undefined; drop or jitter the constant columns`,
                ),
              );
            }
          }
          try {
            const result = await vizApi.stat({
              kind: statKind,
              values: null,
              x: null,
              y: null,
              matrix,
              rowLabels,
              colLabels,
              bins: "auto",
              whis: 1.5,
              nBoot: 0,
              seed: 0,
              color: statColor.trim() === "" ? null : statColor,
              withArtifact: true,
              format: statFormat,
            });
            setStatResult(result);
            if (result.artifact !== null) {
              rememberGenerated(result.artifact);
            }
          } catch (error) {
            const view = describeStatError(error);
            if (view.lane === "general") {
              setRunError(view.message);
            } else {
              setStatFieldErrors({ [view.lane]: view.message });
            }
            setStatDiagnostics(view);
          }
        } else {
          let values: number[];
          try {
            values = parseNumberList(valuesText, "the values lane");
          } catch (error) {
            return void failStatLane("values", error);
          }
          let x: number[] | null;
          try {
            x = xText.trim() === "" ? null : parseNumberList(xText, "the x lane");
          } catch (error) {
            return void failStatLane("x", error);
          }
          let y: number[] | null;
          try {
            y = yText.trim() === "" ? null : parseNumberList(yText, "the y lane");
          } catch (error) {
            return void failStatLane("y", error);
          }
          try {
            assertStatBounds("stat", statKind, values, x, y);
          } catch (error) {
            // the pair refusal blames the lane that is actually
            // missing; a length mismatch blames the x lane (the
            // first-named array, adjacent to y in the form)
            const missing =
              statKind === "regression" && x === null
                ? "x"
                : statKind === "regression" && y === null
                  ? "y"
                  : "x";
            return void failStatLane(missing, error);
          }
          try {
            const result = await vizApi.stat({
              kind: statKind,
              values: statKind === "regression" ? null : values,
              x,
              y,
              matrix: null,
              rowLabels: null,
              colLabels: null,
              bins: statBins === "auto" ? "auto" : Number(statBins),
              whis: statWhis,
              nBoot: statBoot,
              seed: statSeed,
              color: statColor.trim() === "" ? null : statColor,
              withArtifact: true,
              format: statFormat,
            });
            setStatResult(result);
            if (result.artifact !== null) {
              rememberGenerated(result.artifact);
            }
          } catch (error) {
            const view = describeStatError(error);
            if (view.lane === "general") {
              setRunError(view.message);
            } else {
              setStatFieldErrors({ [view.lane]: view.message });
            }
            setStatDiagnostics(view);
          }
        }
      } else if (family === "interactive") {
        const layout: Record<string, unknown> = {
          template: interactiveTemplate,
        };
        if (interactiveLayoutTitle.trim() !== "") {
          layout.title = interactiveLayoutTitle;
        }
        if (interactiveXTitle.trim() !== "") {
          layout.x_title = interactiveXTitle;
        }
        if (interactiveYTitle.trim() !== "") {
          layout.y_title = interactiveYTitle;
        }
        if (interactiveXLog) {
          layout.x_log = true;
        }
        if (interactiveYLog) {
          layout.y_log = true;
        }
        const interactiveOptions: InteractiveFigureOptions = {
          traces:
            interactiveSource === "traces"
              ? parseTracesJson(tracesJsonText)
              : null,
          layout,
          title: interactiveTitle,
          datasetId:
            interactiveSource === "express" ? expressDatasetId : null,
          expressKind:
            interactiveSource === "express" ? expressKind : null,
          x: interactiveSource === "express" && expressX.trim() !== ""
            ? expressX.trim()
            : null,
          y: interactiveSource === "express" && expressY.trim() !== ""
            ? expressY.trim()
            : null,
          color: interactiveSource === "express" && expressColor.trim() !== ""
            ? expressColor.trim()
            : null,
          template: interactiveTemplate,
        };
        assertInteractiveBounds("interactive", interactiveOptions);
        const result = await vizApi.interactive(interactiveOptions);
        setInteractiveResult(result);
        rememberGenerated(result.artifact);
      } else if (family === "table") {
        const pair = parsePairSeries(pairText, "the x/y series lane");
        const rows = pair.map((p, i) => ({ index: i, x: p.x, y: p.y }));
        if (rows.length > TABLE_EXPORT_MAX_ROWS) {
          throw new Error(
            `the export carries ${rows.length} rows; the backend's own cap is ${TABLE_EXPORT_MAX_ROWS}`,
          );
        }
        const result = await vizApi.exportTable({
          rows,
          format: tableFormat,
          filename: tableFilename,
          workflow: "visualization",
        });
        setTableResult(result);
        rememberGenerated(result.artifact);
      } else {
        // the report lane (job default / sync) — part23 phase 5.1: the
        // assembly mechanism stays (metrics + tables + the stat
        // figure); the PK-specific figure sections moved out with
        // their families
        const theme = rpTheme;
        if (catalog !== null) {
          assertReportBounds("report", theme, catalog.report_themes, null);
        }
        const pair = parsePairSeries(pairText, "the x/y series lane");
        const values = parseNumberList(valuesText, "the values lane");
        const metrics: Record<string, number | string> =
          rpMetrics && statResult !== null
            ? Object.fromEntries(
                statsEntries(statResult.stats)
                  .filter(([, v]) => typeof v === "number")
                  .map(([k, v]) => [k, v as number]),
              )
            : {};
        const tables = rpTables
          ? [
              {
                heading: "the pasted x/y series",
                rows: pair.map((p, i) => ({
                  index: i,
                  x: p.x,
                  y: p.y,
                })),
              },
              {
                heading: "the pasted values",
                rows: values.map((v, i) => ({ index: i, value: v })),
              },
            ]
          : null;
        const stat =
          rpStat && !isMatrixStatKind(statKind)
            ? {
                kind: statKind,
                values,
                caption: `the ${statKind} panel`,
              }
            : null;
        const response = await vizApi.report({
          title: rpTitle,
          subtitle: rpSubtitle.trim() === "" ? null : rpSubtitle,
          theme,
          metrics: Object.keys(metrics).length > 0 ? metrics : null,
          tables,
          concentrationProfile: null,
          doseAccumulation: null,
          stat,
          mode: rpMode,
        });
        if (response.mode === "sync") {
          setReportBody(response);
          rememberGenerated(response.artifact);
        } else {
          setReportJobId(response.job.job_id);
        }
      }
    } catch (error) {
      setRunError(describeError(error));
    } finally {
      setBusy(false);
    }
  }, [
    catalog,
    colLabelsText,
    failStatLane,
    family,
    matrixText,
    pairText,
    rememberGenerated,
    reportJobId,
    rowLabelsText,
    rpMetrics,
    rpMode,
    rpStat,
    rpSubtitle,
    rpTables,
    rpTheme,
    rpTitle,
    expressColor,
    expressDatasetId,
    expressKind,
    expressX,
    expressY,
    interactiveLayoutTitle,
    interactiveSource,
    interactiveTemplate,
    interactiveTitle,
    interactiveXLog,
    interactiveXTitle,
    interactiveYLog,
    interactiveYTitle,
    statBins,
    statBoot,
    statColor,
    statFormat,
    statKind,
    statSeed,
    statWhis,
    statResult,
    tableFilename,
    tableFormat,
    tracesJsonText,
    valuesText,
    xText,
    yText,
  ]);

  // the registry filtered by kind (the Filter stage)
  const filteredRegistry = useMemo(() => {
    if (registry === null) {
      return null;
    }
    if (kindFilter === "") {
      return registry;
    }
    return registry.filter((artifact) => artifact.kind === kindFilter);
  }, [registry, kindFilter]);

  const registryKinds = useMemo(() => {
    if (registry === null) {
      return [];
    }
    const kinds = new Set(registry.map((artifact) => artifact.kind));
    return [...kinds];
  }, [registry]);

  // the compare pair: the last two generated artifacts (honest —
  // only over what actually arrived)
  const comparePair = useMemo(
    () => generated.slice(0, 2),
    [generated],
  );

  const visualizationStageResult = useMemo<StageResultPayload | null>(() => {
    if (stage === "variables" && freeformHeatmapResult !== null) {
      return freeformHeatmapResult;
    }
    if (stage === "generate" || stage === "inspect") {
      const artifacts = [
        statResult === null ? null : statResult.artifact,
        interactiveResult === null ? null : interactiveResult.artifact,
        tableResult === null ? null : tableResult.artifact,
        reportBody === null ? null : reportBody.artifact,
      ].filter((artifact): artifact is ArtifactView => artifact !== null);
      const rows: Record<string, unknown>[] = [];
      const figures = [...(imageLabResult?.figures ?? [])];
      if (imageLabResult?.rows) rows.push(...imageLabResult.rows);
      if (statResult !== null) {
        for (const [key, value] of statsEntries(statResult.stats)) {
          rows.push({ section: "stat", metric: key, value });
        }
      }
      if (interactiveResult !== null) {
        rows.push({
          section: "interactive",
          n_traces: interactiveResult.n_traces,
          trace_types: interactiveResult.trace_types.join(", "),
          source: interactiveResult.source,
          html_bytes: interactiveResult.html_bytes,
        });
      }
      if (tableResult !== null) {
        rows.push({ section: "table", rows: tableResult.rows });
      }
      if (reportBody !== null) {
        rows.push({
          section: "report",
          title: reportBody.title,
          figures: reportBody.figures,
        });
      }
      return rows.length > 0 || figures.length > 0 || artifacts.length > 0
        ? {
            title: imageLabResult?.title ?? (stage === "generate" ? "Generated visualization" : "Visualization result"),
            rows,
            figures,
            artifacts,
          }
        : null;
    }
    if (stage === "compare") {
      const artifacts = [...comparePair];
      const rows = comparePair.map((artifact) => ({
        artifact_id: artifact.artifact_id,
        filename: artifact.filename,
        kind: artifact.kind,
        size_bytes: artifact.size_bytes,
        created_at: artifact.created_at,
      }));
      return rows.length > 0 ? { title: "Comparison", rows, artifacts } : null;
    }
    if (stage === "export") {
      const artifacts = [
        selectedArtifact,
        tableResult === null ? null : tableResult.artifact,
        reportBody === null ? null : reportBody.artifact,
      ].filter((artifact): artifact is ArtifactView => artifact !== null);
      return artifacts.length > 0
        ? { title: "Visualization export", artifacts }
        : null;
    }
    return null;
  }, [
    stage,
    statResult,
    interactiveResult,
    tableResult,
    reportBody,
    comparePair,
    selectedArtifact,
<<<<<<< HEAD
    imageLabResult,
=======
    freeformHeatmapResult,
>>>>>>> origin/audit/legacy-webgui-to-windows-2026-12-29
  ]);

  // -- the render ------------------------------------------------------

  return (
    // part27 Phase 5 (r458) — the TENTH and final per-workspace shell
    // migration: the page rides the shared WorkflowShell (which itself
    // carries the part23 Stage D §6.2 Mineral width rule — the page's
    // own container is gone, the shell's root is the container now),
    // the shell owns the h1 + purpose + the stage headings, and the
    // page's own orientation prose + demo-data lane ride the
    // caller-owned overviewExtra under the shell's Overview.
    <WorkflowShell
      stageResult={visualizationStageResult ?? undefined}
      workflowId="visualization"
      title="Visualization"
      purpose="Select Dataset/Analysis Result → Choose Visualization → Variables → Generate → Inspect → Compare → Export."
      boundaryNotice="Limitation: a comparison is only as aligned as its sources — differing splits, versions, or units must be stated by you, not inferred by the chart."
      stages={VIZ_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as VizStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5) + part23 phase 5.1 — the workspace's
              demo-data entry point: a series load fills the x/y paste
              lane verbatim (the table / report lanes export it) */}
          <DemoDataSection
            workflow="visualization"
            onSeriesLoaded={(payload) => {
              setPairText(
                payload.times
                  .map((time, index) => `${time} ${payload.conc[index]}`)
                  .join("\n"),
              );
            }}
          />
          {/* the §11.8 orientation lane — the page's own honesty
              statement, its arrow chain trued to the registry labels
              at the r458 migration (the shell owns the h1 + purpose;
              this statement stays caller-owned) */}
          <div className="max-w-3xl">
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
              The comparison workspace — it charts the outputs other
              workspaces produced and owns no science of its own. Its
              arrow chain: Select Dataset/Analysis Result → Choose
              Visualization → Variables → Generate → Inspect → Compare →
              Export — the general-purpose plot families (statplots,
              user-built interactive figures, table export, HTML
              reports) over the session&apos;s own artifact registry. The
              workflow-specific figures render in their own workspaces —
              chemistry figures in Datasets, PK/PD figures in PK/PD, MD
              series in MD.
            </p>
          </div>
        </div>
      }
    >

      {/* stage 1 (registry: select-source): Select Dataset/Analysis
          Result — the session's artifact registry (the other
          workspaces' outputs) + the paste lanes +
          a registered dataset's own column (the stage-3 bridge, VIZ-1) */}
      {stage === "select-source" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">The source</CardTitle>
            <CardDescription>
              GET /api/v1/artifacts — the session&apos;s registry, newest
              first: every figure, table and report the other workspaces
              registered, each row content-addressed by its sha256
              digest so a download is verified against the bytes the
              backend promised. The paste lanes below carry the raw
              values, the x/y series and the descriptor matrix the
              stat, table and report lanes read.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {registryError ? <ErrorBanner message={registryError} /> : null}
            {/* part23 Stage D §6.2 — the gallery is a responsive grid
                (1 → 2 → 3 columns) so wide canvases show the session's
                outputs side by side instead of one long column */}
            {filteredRegistry !== null ? (
              <div className="grid max-h-64 gap-2 overflow-auto md:grid-cols-2 xl:grid-cols-3">
                {filteredRegistry.length === 0 ? (
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    the registry is empty — generate a figure in any workspace
                    and refresh
                  </p>
                ) : (
                  filteredRegistry.map((artifact) => (
                    <ArtifactRow
                      key={artifact.artifact_id}
                      artifact={artifact}
                      onDownload={handleDownload}
                      digest={digests[artifact.artifact_id] ?? null}
                      selected={selectedArtifact?.artifact_id === artifact.artifact_id}
                      onSelect={handleSelect}
                      onView={handleArtifactView}
                      onDelete={requestArtifactDelete}
                    />
                  ))
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                loading the registry…
              </p>
            )}
            {deleteNotice !== null ? (
              <p
                role="status"
                className="mt-3 text-sm text-[var(--color-muted-foreground)]"
              >
                {deleteNotice}
              </p>
            ) : null}
            {viewError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={viewError} />
              </div>
            ) : null}
            {viewBusy ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                fetching the full registry record…
              </p>
            ) : null}
            {viewedArtifact !== null ? (
              <div className="mt-4 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  The registry record — {viewedArtifact.filename}
                </p>
                <table className="mt-2 w-full text-[11px]">
                  <tbody>
                    <tr>
                      <td className="py-0.5 pr-2 align-top text-[var(--color-muted-foreground)]">artifact_id</td>
                      <td className="py-0.5 text-right font-mono">{viewedArtifact.artifact_id}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 align-top text-[var(--color-muted-foreground)]">kind</td>
                      <td className="py-0.5 text-right">{viewedArtifact.kind}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 align-top text-[var(--color-muted-foreground)]">content_type</td>
                      <td className="py-0.5 text-right">{viewedArtifact.content_type}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 align-top text-[var(--color-muted-foreground)]">size</td>
                      <td className="py-0.5 text-right">
                        {(viewedArtifact.size_bytes / 1024).toFixed(1)} KiB ({viewedArtifact.size_bytes.toLocaleString()} B)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 align-top text-[var(--color-muted-foreground)]">sha256</td>
                      <td className="py-0.5 text-right font-mono break-all">{viewedArtifact.sha256}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 align-top text-[var(--color-muted-foreground)]">created</td>
                      <td className="py-0.5 text-right">
                        {viewedArtifact.created_at.slice(0, 19).replace("T", " ")}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 align-top text-[var(--color-muted-foreground)]">meta</td>
                      <td className="py-0.5 text-right font-mono break-all">
                        {JSON.stringify(viewedArtifact.meta)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 align-top text-[var(--color-muted-foreground)]">download route</td>
                      <td className="py-0.5 text-right font-mono break-all">{viewedArtifact.download_url}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : null}
            {deletePending !== null ? (
              <Card className="mt-4 border-[var(--color-destructive)]/40">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Trash2 aria-hidden className="h-4 w-4" />
                    Delete artifact “{deletePending.filename}”?
                  </CardTitle>
                  <CardDescription>
                    {deletePending.kind} · {deletePending.content_type} ·{" "}
                    {(deletePending.size_bytes / 1024).toFixed(1)} KiB · id{" "}
                    {deletePending.artifact_id}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-[var(--color-muted-foreground)]">
                    This evicts the session registry row together with its
                    persisted copy (the SQLite row and the vault payload —
                    artifact_id {deletePending.artifact_id}). Datasets, trained
                    models, priors and the persisted job history stay
                    untouched — this action never deletes another record.
                    A workspace that already captured the figure stays
                    unaffected.
                  </p>
                  {deleteError !== null ? (
                    <div className="mt-3">
                      <ErrorBanner message={deleteError} />
                    </div>
                  ) : null}
                  <div className="mt-4 flex gap-2">
                    <Button variant="outline" onClick={cancelArtifactDelete} disabled={deleteBusy}>
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => void confirmArtifactDelete(deletePending)}
                      disabled={deleteBusy}
                    >
                      <Trash2 aria-hidden className="h-4 w-4" />
                      {deleteBusy ? "Deleting…" : "Delete artifact"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : null}
            <div className="mt-3">
              <p className="text-xs font-semibold text-[var(--color-foreground)]">
                The paste lanes
              </p>
              <textarea
                value={valuesText}
                onChange={(event) => setValuesText(event.target.value)}
                rows={5}
                spellCheck={false}
                placeholder={"one value per line (or comma/space separated)"}
                aria-invalid={statFieldErrors.values !== undefined}
                aria-describedby={
                  statFieldErrors.values !== undefined
                    ? "stat-lane-values"
                    : undefined
                }
                className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
              />
              {statFieldErrors.values !== undefined ? (
                <LaneErrorNote lane="values" message={statFieldErrors.values} />
              ) : null}
              <div className="mt-2 grid gap-3 md:grid-cols-2">
                <div>
                  <textarea
                    value={xText}
                    onChange={(event) => setXText(event.target.value)}
                    rows={4}
                    spellCheck={false}
                    placeholder={"regression x — one per line (optional)"}
                    aria-invalid={statFieldErrors.x !== undefined}
                    aria-describedby={
                      statFieldErrors.x !== undefined ? "stat-lane-x" : undefined
                    }
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                  {statFieldErrors.x !== undefined ? (
                    <LaneErrorNote lane="x" message={statFieldErrors.x} />
                  ) : null}
                </div>
                <div>
                  <textarea
                    value={yText}
                    onChange={(event) => setYText(event.target.value)}
                    rows={4}
                    spellCheck={false}
                    placeholder={"regression y — one per line (optional)"}
                    aria-invalid={statFieldErrors.y !== undefined}
                    aria-describedby={
                      statFieldErrors.y !== undefined ? "stat-lane-y" : undefined
                    }
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                  {statFieldErrors.y !== undefined ? (
                    <LaneErrorNote lane="y" message={statFieldErrors.y} />
                  ) : null}
                </div>
              </div>
              <textarea
                value={pairText}
                onChange={(event) => setPairText(event.target.value)}
                rows={6}
                spellCheck={false}
                placeholder={"x y (one pair per line)"}
                className="mt-2 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
              />
              <textarea
                value={matrixText}
                onChange={(event) => setMatrixText(event.target.value)}
                rows={5}
                spellCheck={false}
                placeholder={"matrix — one row per line, values space/comma separated (the VIZ-2 clustermap / pairgrid lane)"}
                aria-invalid={statFieldErrors.matrix !== undefined}
                aria-describedby={
                  statFieldErrors.matrix !== undefined
                    ? "stat-lane-matrix"
                    : undefined
                }
                className="mt-2 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
              />
              {statFieldErrors.matrix !== undefined ? (
                <LaneErrorNote lane="matrix" message={statFieldErrors.matrix} />
              ) : null}
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <div>
                  <textarea
                    value={rowLabelsText}
                    onChange={(event) => setRowLabelsText(event.target.value)}
                    rows={2}
                    spellCheck={false}
                    placeholder={"row labels — comma separated (optional, clustermap)"}
                    aria-invalid={statFieldErrors.rowLabels !== undefined}
                    aria-describedby={
                      statFieldErrors.rowLabels !== undefined
                        ? "stat-lane-rowLabels"
                        : undefined
                    }
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                  {statFieldErrors.rowLabels !== undefined ? (
                    <LaneErrorNote
                      lane="rowLabels"
                      message={statFieldErrors.rowLabels}
                    />
                  ) : null}
                </div>
                <div>
                  <textarea
                    value={colLabelsText}
                    onChange={(event) => setColLabelsText(event.target.value)}
                    rows={2}
                    spellCheck={false}
                    placeholder={"column labels — comma separated (optional; the pairgrid column set)"}
                    aria-invalid={statFieldErrors.colLabels !== undefined}
                    aria-describedby={
                      statFieldErrors.colLabels !== undefined
                        ? "stat-lane-colLabels"
                        : undefined
                    }
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                  {statFieldErrors.colLabels !== undefined ? (
                    <LaneErrorNote
                      lane="colLabels"
                      message={statFieldErrors.colLabels}
                    />
                  ) : null}
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button onClick={handleLoad}>Load &amp; validate</Button>
              <Button
                variant="outline"
                onClick={() => {
                  setValuesText(SAMPLE_VALUES);
                  setPairText(SAMPLE_PAIR);
                  setXText("");
                  setYText("");
                  setMatrixText(SAMPLE_MATRIX);
                  setRowLabelsText(SAMPLE_ROW_LABELS);
                  setColLabelsText(SAMPLE_COL_LABELS);
                }}
              >
                Load samples
              </Button>
            </div>
            {loadError ? <div className="mt-3"><ErrorBanner message={loadError} /></div> : null}
            {loadedShape !== null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                loaded: {loadedShape}
              </p>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {/* stage 2 (registry: choose-visualization): Choose
          Visualization — the backend's own GET /api/v1/visualization/catalog
          inventory */}
      {stage === "choose-visualization" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{chooseStrings.title}</CardTitle>
            <CardDescription>
              {chooseStrings.description}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {catalogError ? <ErrorBanner message={catalogError} /> : null}
            {catalog !== null ? (
              <div className="overflow-auto rounded-md border border-[var(--color-border)]">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="bg-[var(--color-muted)]">
                    <tr>
                      <th className="px-2 py-1 text-left font-medium">{chooseStrings.headerFamily}</th>
                      <th className="px-2 py-1 text-left font-medium">{chooseStrings.headerKindsFormats}</th>
                      <th className="px-2 py-1 text-left font-medium">{chooseStrings.headerOwner}</th>
                      <th className="px-2 py-1 text-left font-medium">{chooseStrings.headerEndpoint}</th>
                      <th className="px-2 py-1 text-left font-medium">{chooseStrings.headerPrerequisite}</th>
                      <th className="px-2 py-1 text-left font-medium">{chooseStrings.headerCost}</th>
                      <th className="px-2 py-1 text-left font-medium">{chooseStrings.headerBackend}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalog.families.map((row) => (
                      <tr key={row.family} className="odd:bg-[var(--color-muted)]/40">
                        <td className="px-2 py-0.5">{row.family}</td>
                        <td className="px-2 py-0.5">
                          <span>
                            {(row.kinds.length > 0 ? row.kinds : row.formats).join(", ")}
                          </span>
                          {row.kinds.length > 0 && row.formats.length > 0 ? (
                            <span className="block text-[10px] text-[var(--color-muted-foreground)]">
                              formats: {row.formats.join(", ")}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-2 py-0.5">{row.owner}</td>
                        <td className="px-2 py-0.5">{row.endpoint}</td>
                        <td className="px-2 py-0.5 text-[var(--color-muted-foreground)]">
                          {row.prerequisite}
                        </td>
                        <td className="px-2 py-0.5 text-[var(--color-muted-foreground)]">
                          {row.cost}
                        </td>
                        <td className="px-2 py-0.5 text-[var(--color-muted-foreground)]">
                          {row.backend}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="border-t border-[var(--color-border)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                  {fmtN(chooseStrings.catalogNoteTemplate, [
                    catalog.palette.join(", "),
                    catalog.export_formats.join(", "),
                    catalog.report_themes.join(", "),
                  ])}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {chooseStrings.loadingLabel}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  ["stat", chooseStrings.familyStatOption],
                  ["interactive", chooseStrings.familyInteractiveOption],
                  ["table", chooseStrings.familyTableOption],
                  ["report", chooseStrings.familyReportOption],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  size="sm"
                  variant={family === key ? "default" : "outline"}
                  onClick={() => setFamily(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
            {/* part23 Stage D §6.4 — the selected family's one-line
                scientific explanation */}
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {familyNotes[family]}
            </p>
          </CardContent>
        </Card>
        </>
      )}

      {/* stage 3 (registry: variables): Variables — the selected
          family's own parameters */}
      {stage === "variables" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{variableStrings.configTitle}</CardTitle>
            <CardDescription>
              {variableStrings.configDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {family === "stat" ? (
              <div className="flex flex-wrap items-center gap-2">
                {([
                  "box", "histogram", "ecdf", "regression",
                  "clustermap", "pairgrid",
                ] as const).map((kind) => (
                  <Button
                    key={kind}
                    size="sm"
                    variant={statKind === kind ? "default" : "outline"}
                    onClick={() => setStatKind(kind)}
                  >
                    {kind}
                  </Button>
                ))}
                {/* part23 Stage D §6.4 — the selected kind's one-line
                    scientific explanation */}
                <p className="w-full text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  {statKindNotes[statKind]}
                </p>
                <div className="mt-3 grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {/* part23 Stage D §6.3/§6.4 — bins is int | "auto" (a
                      string union), the one scalar that cannot ride the
                      numeric SuggestedValueInput, so it keeps its raw
                      input with its own §6.4 line; whis / n_boot / seed
                      ride the shared component with the route's own
                      bounds (StatRequest: whis (0, 10] default 1.5,
                      n_boot [0, 2000] default 200, seed [0, 2^31-1]
                      default 0) */}
                  <div className="text-xs">
                    {/* the htmlFor/id association keeps the input's
                        accessible name exactly the label (the wrapping
                        form would concatenate the §6.4 explanation into
                        the name — the twin's getByLabelText contract) */}
                    <label htmlFor="stat-bins-input" className="block text-[var(--color-muted-foreground)]">
                      {variableStrings.statBinsLabel}
                    </label>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                      {variableStrings.statBinsExplanation}
                    </span>
                    <input
                      id="stat-bins-input"
                      value={statBins}
                      onChange={(event) => setStatBins(event.target.value)}
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                    />
                  </div>
                  <SuggestedValueInput
                    label={variableStrings.statWhisLabel}
                    explanation={variableStrings.statWhisExplanation}
                    value={statWhis}
                    onChange={(value) => {
                      if (value !== null) {
                        setStatWhis(value);
                      }
                    }}
                    suggestions={[1.5, 2, 3]}
                    max={10}
                    step={0.5}
                    defaultValue={1.5}
                  />
                  <SuggestedValueInput
                    label={variableStrings.statBootLabel}
                    explanation={variableStrings.statBootExplanation}
                    value={statBoot}
                    onChange={(value) => {
                      if (value !== null) {
                        setStatBoot(value);
                      }
                    }}
                    suggestions={[0, 200, 1000, 2000]}
                    min={0}
                    max={2000}
                    step={100}
                    integer
                    defaultValue={200}
                  />
                  <SuggestedValueInput
                    label={variableStrings.statSeedLabel}
                    explanation={variableStrings.statSeedExplanation}
                    value={statSeed}
                    onChange={(value) => {
                      if (value !== null) {
                        setStatSeed(value);
                      }
                    }}
                    suggestions={[0, 42, 123, 2024]}
                    min={0}
                    max={2147483647}
                    integer
                    defaultValue={0}
                  />
                  <label className="text-xs">
                    <span className="text-[var(--color-muted-foreground)]">{variableStrings.statColorLabel}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                      {variableStrings.statColorExplanation}
                    </span>
                    <input
                      value={statColor}
                      onChange={(event) => setStatColor(event.target.value)}
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                    />
                  </label>
                  <div className="flex items-end gap-1">
                    {(["PNG", "SVG"] as const).map((format) => (
                      <Button
                        key={format}
                        size="sm"
                        variant={statFormat === format ? "default" : "outline"}
                        onClick={() => setStatFormat(format)}
                      >
                        {format}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            ) : family === "interactive" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {([
                    ["traces", variableStrings.interactiveTracesOption],
                    ["express", variableStrings.interactiveExpressOption],
                  ] as const).map(([key, label]) => (
                    <Button
                      key={key}
                      size="sm"
                      variant={
                        interactiveSource === key ? "default" : "outline"
                      }
                      onClick={() => setInteractiveSource(key)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                {interactiveSource === "traces" ? (
                  <label className="text-xs">
                    <span className="text-[var(--color-muted-foreground)]">
                      {variableStrings.interactiveTracesFieldLabel}
                    </span>
                    <textarea
                      value={tracesJsonText}
                      onChange={(event) => setTracesJsonText(event.target.value)}
                      rows={7}
                      spellCheck={false}
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                    />
                  </label>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <label className="text-xs">
                      <span className="text-[var(--color-muted-foreground)]">{variableStrings.expressDatasetLabel}</span>
                      <select
                        value={expressDatasetId}
                        onChange={(event) =>
                          setExpressDatasetId(event.target.value)
                        }
                        className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                      >
                        <option value="">{variableStrings.expressDatasetEmptyOption}</option>
                        {bridgeDatasets.map((d) => (
                          <option key={d.dataset_id} value={d.dataset_id}>
                            {d.name || d.dataset_id}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex flex-wrap items-end gap-1">
                      {(["scatter", "line", "bar", "histogram"] as const).map(
                        (kind) => (
                          <Button
                            key={kind}
                            size="sm"
                            variant={expressKind === kind ? "default" : "outline"}
                            onClick={() => setExpressKind(kind)}
                          >
                            {kind}
                          </Button>
                        ),
                      )}
                    </div>
                    <label className="text-xs">
                      <span className="text-[var(--color-muted-foreground)]">{variableStrings.expressXColumnLabel}</span>
                      <input
                        value={expressX}
                        onChange={(event) => setExpressX(event.target.value)}
                        className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    {expressKind !== "histogram" ? (
                      <label className="text-xs">
                        <span className="text-[var(--color-muted-foreground)]">{variableStrings.expressYColumnLabel}</span>
                        <input
                          value={expressY}
                          onChange={(event) => setExpressY(event.target.value)}
                          className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                        />
                      </label>
                    ) : null}
                    <label className="text-xs">
                      <span className="text-[var(--color-muted-foreground)]">{variableStrings.expressColorColumnLabel}</span>
                      <input
                        value={expressColor}
                        onChange={(event) => setExpressColor(event.target.value)}
                        className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    [variableStrings.interactiveHtmlTitleLabel, interactiveTitle, setInteractiveTitle],
                    [variableStrings.interactiveLayoutTitleLabel, interactiveLayoutTitle, setInteractiveLayoutTitle],
                    [variableStrings.interactiveXTitleLabel, interactiveXTitle, setInteractiveXTitle],
                    [variableStrings.interactiveYTitleLabel, interactiveYTitle, setInteractiveYTitle],
                  ].map(([label, value, setter]) => (
                    <label key={String(label)} className="text-xs">
                      <span className="text-[var(--color-muted-foreground)]">{String(label)}</span>
                      <input
                        value={String(value)}
                        onChange={(event) =>
                          (setter as (v: string) => void)(event.target.value)
                        }
                        className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  ))}
                  <label className="text-xs">
                    <span className="text-[var(--color-muted-foreground)]">{variableStrings.interactiveTemplateLabel}</span>
                    <select
                      value={interactiveTemplate}
                      onChange={(event) =>
                        setInteractiveTemplate(
                          event.target.value as
                            | "plotly"
                            | "plotly_white"
                            | "ggplot2"
                            | "seaborn",
                        )
                      }
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                    >
                      {(["plotly", "plotly_white", "ggplot2", "seaborn"] as const).map(
                        (name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <div className="flex items-end gap-3 text-xs">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={interactiveXLog}
                        onChange={(event) => setInteractiveXLog(event.target.checked)}
                      />
                      <span className="text-[var(--color-muted-foreground)]">{variableStrings.interactiveXLogLabel}</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={interactiveYLog}
                        onChange={(event) => setInteractiveYLog(event.target.checked)}
                      />
                      <span className="text-[var(--color-muted-foreground)]">{variableStrings.interactiveYLogLabel}</span>
                    </label>
                  </div>
                </div>
              </div>
            ) : family === "table" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs">
                  <span className="text-[var(--color-muted-foreground)]">{variableStrings.tableFilenameLabel}</span>
                  <input
                    value={tableFilename}
                    onChange={(event) => setTableFilename(event.target.value)}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                  />
                </label>
                <div className="flex items-end gap-1">
                  {(["csv", "tsv", "xlsx", "md", "json", "html"] as const).map(
                    (format) => (
                      <Button
                        key={format}
                        size="sm"
                        variant={tableFormat === format ? "default" : "outline"}
                        onClick={() => setTableFormat(format)}
                      >
                        {format}
                      </Button>
                    ),
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    [variableStrings.reportTitleLabel, rpTitle, setRpTitle],
                    [variableStrings.reportSubtitleLabel, rpSubtitle, setRpSubtitle],
                  ].map(([label, value, setter]) => (
                    <label key={String(label)} className="text-xs">
                      <span className="text-[var(--color-muted-foreground)]">{String(label)}</span>
                      <input
                        value={String(value)}
                        onChange={(event) =>
                          (setter as (v: string) => void)(event.target.value)
                        }
                        className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  ))}
                  <label className="text-xs">
                    <span className="text-[var(--color-muted-foreground)]">
                      {fmt(
                        variableStrings.reportThemeLabelTemplate,
                        catalog?.report_themes.join(" / ") ?? "auto",
                      )}
                    </span>
                    <input
                      value={rpTheme}
                      onChange={(event) => setRpTheme(event.target.value)}
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      [variableStrings.reportMetricsToggle, rpMetrics, setRpMetrics],
                      [variableStrings.reportTablesToggle, rpTables, setRpTables],
                      [variableStrings.reportStatToggle, rpStat, setRpStat],
                    ] as const
                  ).map(([label, value, setter]) => (
                    <Button
                      key={String(label)}
                      size="sm"
                      variant={value ? "default" : "outline"}
                      onClick={() => (setter as (v: boolean) => void)(!value)}
                    >
                      {String(label)}
                    </Button>
                  ))}
                </div>
                <div className="flex gap-2">
                  {(["job", "sync"] as const).map((mode) => (
                    <Button
                      key={mode}
                      size="sm"
                      variant={rpMode === mode ? "default" : "outline"}
                      onClick={() => setRpMode(mode)}
                    >
                      {mode === "job"
                        ? variableStrings.reportModeJobLabel
                        : variableStrings.reportModeSyncLabel}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        {family === "stat" ? (
          <Card className="mt-4" data-testid="stat-dataset-lane">
            <CardHeader>
              <CardTitle className="text-base">
                Imported dataset — StatPlots source
              </CardTitle>
              <CardDescription>
                Select a registered dataset and its columns: one bounded
                batch-columns request aligns rows, preserves original row
                order and states total rows, returned rows, sampling and
                exclusions explicitly. The aligned values feed the same
                Generate lane below.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <select
                aria-label="Imported dataset for StatPlots"
                value={statDatasetId}
                onChange={(event) => {
                  setStatDatasetId(event.target.value);
                  setStatValuesColumn("");
                  setStatXColumn("");
                  setStatYColumn("");
                  setStatColumnPick({});
                  setStatFieldErrors({});
                  setStatSourceError(null);
                  setStatSourceRawError(null);
                  setStatSourceNote(null);
                }}
                className="w-full max-w-md rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
              >
                <option value="">Choose a registered dataset…</option>
                {bridgeDatasets.map((entry) => (
                  <option key={entry.dataset_id} value={entry.dataset_id}>
                    {`${entry.name}${entry.source_filename !== entry.name ? ` · ${entry.source_filename}` : ""} (${entry.shape[0]} rows × ${entry.columns.length} columns)`}
                  </option>
                ))}
              </select>
              {bridgeDatasets.length === 0 && bridgeRegistryError === null ? (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  No registered dataset is available for the StatPlots lane yet — import one in the Datasets workspace.
                </p>
              ) : null}
              {statDataset !== null ? (
                <div className="mt-3 space-y-2">
                  {isMatrixStatKind(statKind) ? (
                    <fieldset>
                      <legend className="text-xs text-[var(--color-muted-foreground)]">
                        matrix columns (2–{STAT_MATRIX_MAX_COLUMNS} numeric columns for {statKind})
                      </legend>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                        {statDataset.columns.map((column) => {
                          const checked = statColumnPick[column] === true;
                          const selectedCount = Object.values(statColumnPick).filter(Boolean).length;
                          return (
                            <label key={column} className="flex items-center gap-1 text-xs">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={
                                  !checked &&
                                  selectedCount >= STAT_MATRIX_MAX_COLUMNS
                                }
                                onChange={(event) => {
                                  setStatColumnPick((previous) => ({
                                    ...previous,
                                    [column]: event.target.checked,
                                  }));
                                  setStatDatasetFieldErrors({});
                                }}
                                className="h-4 w-4"
                              />
                              {column}
                            </label>
                          );
                        })}
                      </div>
                      {statDatasetFieldErrors.matrix ? (
                        <p role="alert" className="mt-1 text-xs text-[var(--color-status-error)]">
                          {statDatasetFieldErrors.matrix}
                        </p>
                      ) : null}
                    </fieldset>
                  ) : statKind === "regression" ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="text-xs text-[var(--color-muted-foreground)]">
                        x column
                        <select
                          aria-label="StatPlots x column"
                          value={statXColumn}
                          onChange={(event) => {
                            setStatXColumn(event.target.value);
                            setStatDatasetFieldErrors({});
                          }}
                          className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                        >
                          <option value="">Choose x…</option>
                          {statDataset.columns.map((column) => (
                            <option key={column} value={column}>{column}</option>
                          ))}
                        </select>
                        {statDatasetFieldErrors.x ? (
                          <p role="alert" className="mt-1 text-xs text-[var(--color-status-error)]">
                            {statDatasetFieldErrors.x}
                          </p>
                        ) : null}
                      </label>
                      <label className="text-xs text-[var(--color-muted-foreground)]">
                        y column
                        <select
                          aria-label="StatPlots y column"
                          value={statYColumn}
                          onChange={(event) => {
                            setStatYColumn(event.target.value);
                            setStatDatasetFieldErrors({});
                          }}
                          className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                        >
                          <option value="">Choose y…</option>
                          {statDataset.columns.map((column) => (
                            <option key={column} value={column}>{column}</option>
                          ))}
                        </select>
                        {statDatasetFieldErrors.y ? (
                          <p role="alert" className="mt-1 text-xs text-[var(--color-status-error)]">
                            {statDatasetFieldErrors.y}
                          </p>
                        ) : null}
                      </label>
                    </div>
                  ) : (
                    <label className="block text-xs text-[var(--color-muted-foreground)]">
                      values column (numeric)
                      <select
                        aria-label="StatPlots values column"
                        value={statValuesColumn}
                        onChange={(event) => {
                          setStatValuesColumn(event.target.value);
                          setStatDatasetFieldErrors({});
                        }}
                        className="mt-1 w-full max-w-md rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                      >
                        <option value="">Choose a column…</option>
                        {statDataset.columns.map((column) => (
                          <option key={column} value={column}>{column}</option>
                        ))}
                      </select>
                      {statDatasetFieldErrors.values ? (
                        <p role="alert" className="mt-1 text-xs text-[var(--color-status-error)]">
                          {statDatasetFieldErrors.values}
                        </p>
                      ) : null}
                    </label>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      disabled={statSourceBusy}
                      onClick={() => void handleLoadStatDataset()}
                    >
                      {statSourceBusy
                        ? "Loading aligned columns…"
                        : "Load aligned columns"}
                    </Button>
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      one {statKind} request · deterministic head/evenly sampling · aligned null masks
                    </span>
                  </div>
                </div>
              ) : null}
              {statSourceNote !== null ? (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {statSourceNote}
                </p>
              ) : null}
              {statSourceError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={statSourceError} />
                </div>
              ) : null}
              {statSourceRawError !== null ? (
                <details className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  <summary>Diagnostics</summary>
                  <pre className="mt-1 overflow-auto whitespace-pre-wrap rounded-md border border-[var(--color-border)] p-2 font-mono text-[11px]">
                    {statSourceRawError}
                  </pre>
                </details>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
        {family === "stat" ? (
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">{variableStrings.bridgeTitle}</CardTitle>
              <CardDescription>
                {variableStrings.bridgeDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  aria-label={variableStrings.bridgeDatasetAriaLabel}
                  value={bridgeDataset?.dataset_id ?? ""}
                  onChange={(event) => void selectBridgeDataset(event.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="">{variableStrings.bridgeDatasetEmptyOption}</option>
                  {bridgeDatasets.map((entry) => (
                    <option key={entry.dataset_id} value={entry.dataset_id}>
                      {fmtN(variableStrings.bridgeDatasetOptionTemplate, [
                        entry.name,
                        String(entry.shape[0]),
                        String(entry.columns.length),
                      ])}
                    </option>
                  ))}
                </select>
                {bridgeDataset !== null ? (
                  <select
                    aria-label={variableStrings.bridgeColumnAriaLabel}
                    value={bridgeColumn}
                    onChange={(event) => setBridgeColumn(event.target.value)}
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]"
                  >
                    <option value="">{variableStrings.bridgeColumnEmptyOption}</option>
                    {bridgeDataset.columns.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span />
                )}
              </div>
              {bridgeDataset !== null ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    aria-label={variableStrings.bridgePairXAriaLabel}
                    value={bridgeX}
                    onChange={(event) => setBridgeX(event.target.value)}
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]"
                  >
                    <option value="">{variableStrings.bridgePairXEmptyOption}</option>
                    {bridgeDataset.columns.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={variableStrings.bridgePairYAriaLabel}
                    value={bridgeY}
                    onChange={(event) => setBridgeY(event.target.value)}
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]"
                  >
                    <option value="">{variableStrings.bridgePairYEmptyOption}</option>
                    {bridgeDataset.columns.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                  <select
                    multiple
                    size={5}
                    aria-label={variableStrings.bridgeMatrixAriaLabel}
                    value={[...bridgeMatrixCols]}
                    onChange={(event) => {
                      const picked = Array.from(
                        event.target.selectedOptions,
                      ).map((option) => option.value);
                      setBridgeMatrixCols(
                        picked.slice(0, STAT_MATRIX_MAX_COLUMNS),
                      );
                    }}
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)] sm:col-span-2"
                  >
                    {bridgeDataset.columns.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-[var(--color-muted-foreground)] sm:col-span-2">
                    {variableStrings.bridgeMatrixEmptyOption}
                  </p>
                </div>
              ) : null}
              {bridgeDatasets.length === 0 && bridgeRegistryError === null ? (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {variableStrings.bridgeEmptyState}
                </p>
              ) : null}
              {bridgeRegistryError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={bridgeRegistryError} />
                </div>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  disabled={
                    bridgeBusy ||
                    bridgeDataset === null ||
                    bridgeColumn === ""
                  }
                  onClick={() => void handleBridgeColumn()}
                >
                  {bridgeBusyLane === "column"
                    ? variableStrings.bridgePullingLabel
                    : variableStrings.bridgePullButton}
                </Button>
                <Button
                  disabled={
                    bridgeBusy ||
                    bridgeDataset === null ||
                    bridgeX === "" ||
                    bridgeY === "" ||
                    bridgeX === bridgeY
                  }
                  onClick={() => void handleBridgePair()}
                >
                  {bridgeBusyLane === "pair"
                    ? variableStrings.bridgePairPullingLabel
                    : variableStrings.bridgePairPullButton}
                </Button>
                <Button
                  disabled={
                    bridgeBusy ||
                    bridgeDataset === null ||
                    bridgeMatrixCols.length < 2
                  }
                  onClick={() => void handleBridgeMatrix()}
                >
                  {bridgeBusyLane === "matrix"
                    ? variableStrings.bridgeMatrixPullingLabel
                    : variableStrings.bridgeMatrixPullButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {variableStrings.bridgeCapNote}
                </span>
              </div>
              {bridgeNote !== null ? (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {bridgeNote}
                </p>
              ) : null}
              {bridgeError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={bridgeError} />
                </div>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
        <HeatmapMatrixExplorer onResult={setFreeformHeatmapResult} />
        </>
      )}

      {/* stage 4 (registry: generate): Generate — post the selected
          family over the REAL backend */}
      {stage === "generate" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Run the lane</CardTitle>
            <CardDescription>
              The report lane defaults to a managed job — the COMPLETED
              job&apos;s REST result is authoritative; the WS
              `file.progress` envelopes drive the per-section progress bar
              only, and cancelling between sections lands the job
              CANCELLED, never FAILED.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => void handleGenerate()} disabled={busy || reportRunActive}>
                {busy || reportRunActive ? "generating…" : "Generate"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {family === "stat"
                  ? "POST /api/v1/visualization/stat"
                  : family === "interactive"
                    ? "POST /api/v1/visualization/interactive"
                    : family === "table"
                      ? "POST /api/v1/visualization/table"
                      : "POST /api/v1/visualization/report"}
              </span>
            </div>
            {runError ? <div className="mt-3"><ErrorBanner message={runError} /></div> : null}
            {/* part33 Phase 3.2 — the field-specific echo: the lane's own
                actionable message (the exact selector's anchor lives on the
                Variables stage's paste-lane card), with the raw structured
                detail preserved in the expandable diagnostics below */}
            {statLaneError !== null ? (
              <p
                role="alert"
                className="mt-3 text-xs text-[var(--color-destructive)]"
              >
                {statLaneError.message}
              </p>
            ) : null}
            {statDiagnostics !== null ? (
              <details className="mt-2 rounded-md border border-[var(--color-border)] p-2 text-xs">
                <summary className="cursor-pointer font-medium text-[var(--color-foreground)]">
                  {variableStrings.validationDiagnosticsSummary}
                </summary>
                <dl className="mt-2 grid gap-1 text-[var(--color-muted-foreground)]">
                  <div className="flex gap-2">
                    <dt>{variableStrings.validationDiagnosticsLane}</dt>
                    <dd className="font-mono">{statDiagnostics.lane}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt>{variableStrings.validationDiagnosticsStatus}</dt>
                    <dd className="font-mono">
                      {statDiagnostics.status === null
                        ? "pre-flight (no request sent)"
                        : `HTTP ${statDiagnostics.status}`}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt>{variableStrings.validationDiagnosticsRaw}</dt>
                    <dd className="max-w-full font-mono break-all">
                      {statDiagnostics.rawDetail === null
                        ? statDiagnostics.message
                        : typeof statDiagnostics.rawDetail === "string"
                          ? statDiagnostics.rawDetail
                          : JSON.stringify(statDiagnostics.rawDetail)}
                    </dd>
                  </div>
                </dl>
              </details>
            ) : null}
            {reportJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={reportJobId}
                  resultLabel="the self-contained HTML report"
                  onResult={handleReportResult}
                />
                {reportProgress.length > 0 ? (
                  <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                    {reportProgress.length} `file.progress` envelopes · latest:{" "}
                    {reportProgress[reportProgress.length - 1]?.stage ?? ""} (
                    {reportProgress[reportProgress.length - 1]?.progress ?? 0}%)
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {/* stage 5 (registry: inspect): Inspect — the stats dict the
          backend actually computed + the artifact metadata */}
      {stage === "inspect" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{inspectStrings.resultTitle}</CardTitle>
            <CardDescription>
              {inspectStrings.resultDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {statResult !== null ? (
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {fmtN(inspectStrings.statSummaryTemplate, [
                    statResult.kind,
                    String(statResult.n_points),
                  ])}
                </p>
                <div className="mt-2 max-h-64 overflow-auto">
                  <table className="w-full text-[11px]">
                    <tbody>
                      {statsEntries(statResult.stats).map(([key, value]) => (
                        <tr key={key}>
                          <td className="py-0.5 pr-2 align-top text-[var(--color-muted-foreground)]">
                            {key}
                          </td>
                          <td className="py-0.5 text-right">{formatValue(value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {statEchoTraces(statResult).length > 0 ? (
                  <div className="mt-3">
                    <PlotlyFigure
                      data={statEchoTraces(statResult)}
                      layout={{ hovermode: "closest" }}
                      height={260}
                      ariaLabel={fmt(
                        inspectStrings.statEchoAriaTemplate,
                        statResult.kind,
                      )}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
            {interactiveResult !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {fmtN(inspectStrings.interactiveSummaryTemplate, [
                    String(interactiveResult.n_traces),
                    interactiveResult.trace_types.join(", "),
                    interactiveResult.source,
                  ])}
                </p>
                <p className="mt-1 font-mono text-[11px] text-[var(--color-muted-foreground)]">
                  {fmtN(inspectStrings.interactiveDigestTemplate, [
                    interactiveResult.html_sha256.slice(0, 16),
                    String(interactiveResult.html_bytes),
                  ])}
                  {interactiveResult.row_cap_applied
                    ? inspectStrings.rowCapNote
                    : ""}
                </p>
                <div className="mt-3">
                  <PlotlyFigure
                    data={interactiveTraces(interactiveResult)}
                    layout={interactivePlotLayout(
                      interactiveResult.figure.layout,
                    )}
                    height={280}
                    ariaLabel={inspectStrings.interactiveExportAria}
                  />
                </div>
                <div className="mt-2">
                  <ArtifactRow
                    artifact={interactiveResult.artifact}
                    onDownload={handleDownload}
                    digest={
                      digests[interactiveResult.artifact.artifact_id] ?? null
                    }
                  />
                </div>
              </div>
            ) : null}
            {tableResult !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {fmtN(inspectStrings.tableSummaryTemplate, [
                    String(tableResult.rows),
                  ])}
                </p>
                <ArtifactRow
                  artifact={tableResult.artifact}
                  onDownload={handleDownload}
                  digest={digests[tableResult.artifact.artifact_id] ?? null}
                />
              </div>
            ) : null}
            {reportBody !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {fmtN(inspectStrings.reportSummaryTemplate, [
                    reportBody.title,
                    String(reportBody.figures),
                  ])}
                </p>
                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                  {fmtN(inspectStrings.reportStagesTemplate, [
                    reportBody.stages.join(" · "),
                  ])}
                </p>
                <div className="mt-2">
                  <ArtifactRow
                    artifact={reportBody.artifact}
                    onDownload={handleDownload}
                    digest={digests[reportBody.artifact.artifact_id] ?? null}
                  />
                </div>
              </div>
            ) : null}
            {statResult === null && interactiveResult === null &&
            tableResult === null && reportBody === null && imageLabResult === null ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {inspectStrings.emptyState}
              </p>
            ) : null}
          </CardContent>
        </Card>
          <ImageLabMatrixPanel selected={bridgeDataset} onResult={setImageLabResult} />
        <Card>
          <CardContent>
            <HeatmapExplorerPanel />
          </CardContent>
        </Card>
        </>
      )}

      {/* stage 6 + stage 7 (registry: compare): the FOLD — the r442
          draft's Filter/Compare lane (filter the registry by kind;
          compare the last two generated artifacts) and its
          Cross-workflow rollup (the comparison-only rollup — ≥2
          distinct workflow IDs or an honest refusal) ride the single
          registry `compare` stage together (the r444/r456 fold
          precedent: the registry trues the rail, the page follows) */}
      {stage === "compare" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {compareStrings.filterCompareTitle}
            </CardTitle>
            <CardDescription>
              {compareStrings.filterCompareDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant={kindFilter === "" ? "default" : "outline"} onClick={() => setKindFilter("")}>
                {fmt(compareStrings.allKindsChipTemplate, String(registry?.length ?? 0))}
              </Button>
              {registryKinds.map((kind) => (
                <Button
                  key={kind}
                  size="sm"
                  variant={kindFilter === kind ? "default" : "outline"}
                  onClick={() => setKindFilter(kind)}
                >
                  {fmtN(compareStrings.kindChipTemplate, [
                    kind,
                    String(registry?.filter((artifact) => artifact.kind === kind).length ?? 0),
                  ])}
                </Button>
              ))}
              <Button size="sm" variant="outline" onClick={refreshRegistry}>
                {compareStrings.refreshButton}
              </Button>
            </div>
            {comparePair.length === 2 ? (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {comparePair.map((artifact, i) => (
                  <div
                    key={artifact.artifact_id}
                    className="rounded-md border border-[var(--color-border)] p-3"
                  >
                    <p className="text-xs font-semibold text-[var(--color-foreground)]">
                      {fmtN(compareStrings.pairRoleKindTemplate, [
                        i === 0 ? compareStrings.latestLabel : compareStrings.previousLabel,
                        artifact.kind,
                      ])}
                    </p>
                    <table className="mt-2 w-full text-[11px]">
                      <tbody>
                        <tr>
                          <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                            {compareStrings.filenameLabel}
                          </td>
                          <td className="py-0.5 text-right">{artifact.filename}</td>
                        </tr>
                        <tr>
                          <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                            {compareStrings.sizeLabel}
                          </td>
                          <td className="py-0.5 text-right">
                            {(artifact.size_bytes / 1024).toFixed(1)} KiB
                          </td>
                        </tr>
                        <tr>
                          <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                            {compareStrings.shaRowLabel}
                          </td>
                          <td className="py-0.5 text-right">
                            {artifact.sha256.slice(0, 16)}…
                          </td>
                        </tr>
                        <tr>
                          <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                            {compareStrings.createdLabel}
                          </td>
                          <td className="py-0.5 text-right">
                            {artifact.created_at.slice(0, 19).replace("T", " ")}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                    <div className="mt-2">
                      <Button size="sm" variant="outline" onClick={() => void handleDownload(artifact)}>
                        {compareStrings.downloadVerifiedButton}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {comparePair.length === 1
                  ? compareStrings.needOneMoreEmptyState
                  : compareStrings.needTwoEmptyState}
              </p>
            )}
          </CardContent>
        </Card>

      {/* part25 Phase 8 + R436 (part26 Phase 10 / R19) — the
          cross-workflow lane, COMPARISON-ONLY: the rollup inventories
          every workflow's owned outputs, and the comparison below it
          refuses any set that does not span at least TWO distinct
          workflow IDs (single-workflow figures live under their
          producing workflows' result cards — never republished here
          as single-source cards). */}
      <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {compareStrings.crossWorkflowTitle}
            </CardTitle>
            <CardDescription>
              {compareStrings.crossWorkflowDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {workflowSummary.length === 0 ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {compareStrings.noWorkflowArtifactsEmptyState}
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-xs">
                  <caption className="sr-only">
                    {compareStrings.rollupCaption}
                  </caption>
                  <thead>
                    <tr className="border-b text-left text-[var(--color-muted-foreground)]">
                      <th scope="col" className="py-2 pr-2 font-medium">{compareStrings.headerWorkflow}</th>
                      <th scope="col" className="py-2 pr-2 font-medium">{compareStrings.headerArtifacts}</th>
                      <th scope="col" className="py-2 pr-2 font-medium">{compareStrings.headerKinds}</th>
                      <th scope="col" className="py-2 pr-2 font-medium">{compareStrings.headerBytes}</th>
                      <th scope="col" className="py-2 pr-2 font-medium">{compareStrings.headerNewest}</th>
                      <th scope="col" className="py-2 pr-2 font-medium">{compareStrings.headerCompare}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {workflowSummary.map((row) => {
                      const selectable = row.workflow !== null;
                      const selected =
                        selectable &&
                        compareWorkflows.includes(row.workflow as string);
                      return (
                        <tr key={row.workflow ?? "unowned"} className="border-b">
                          <td className="py-2 pr-2 font-mono">
                            {row.workflow ?? fmt(compareStrings.unownedRowTemplate, "unowned")}
                          </td>
                          <td className="py-2 pr-2">{row.count}</td>
                          <td className="py-2 pr-2">
                            {Object.entries(row.kinds)
                              .map(([kind, n]) => `${kind} ×${n}`)
                              .join(", ")}
                          </td>
                          <td className="py-2 pr-2 whitespace-nowrap">
                            {(row.total_bytes / 1024).toFixed(1)} KiB
                          </td>
                          <td className="py-2 pr-2 whitespace-nowrap">
                            {row.newest_created_at === null
                              ? "—"
                              : row.newest_created_at.slice(0, 19).replace("T", " ")}
                          </td>
                          <td className="py-2 pr-2">
                            {selectable ? (
                              <Button
                                size="sm"
                                variant={selected ? "default" : "outline"}
                                aria-pressed={selected}
                                aria-label={fmtN(
                                  compareStrings.selectWorkflowAriaTemplate,
                                  [
                                    selected
                                      ? compareStrings.deselectWord
                                      : compareStrings.selectWord,
                                    row.workflow as string,
                                  ],
                                )}
                                onClick={() =>
                                  toggleCompareWorkflow(row.workflow as string)
                                }
                              >
                                {selected ? compareStrings.selectedButton : compareStrings.selectButton}
                              </Button>
                            ) : (
                              <span className="text-[var(--color-muted-foreground)]">
                                —
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {compareError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={compareError} />
              </div>
            ) : null}
            {compareWorkflows.length > 0 ? (
              <div className="mt-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {compareStrings.comparisonSetHeading}
                </p>
                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                  {fmtN(compareStrings.gateNoteTemplate, [
                    String(Object.keys(comparePicks).length),
                    String(compareWorkflows.length),
                  ])}
                </p>
                <div className="mt-2 grid gap-3 md:grid-cols-2">
                  {compareWorkflows.map((workflow) => {
                    const rows = compareRows[workflow];
                    const pick = comparePicks[workflow] ?? "";
                    return (
                      <div
                        key={workflow}
                        className="rounded-md border border-[var(--color-border)] p-3"
                      >
                        <p className="text-xs font-semibold font-mono text-[var(--color-foreground)]">
                          {workflow}
                        </p>
                        {rows === undefined ? (
                          <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                            {compareBusy
                              ? compareStrings.loadingWorkflowArtifactsLabel
                              : compareStrings.noRowsLoadedNote}
                          </p>
                        ) : rows.length === 0 ? (
                          <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                            {compareStrings.workflowOwnsNothingNote}
                          </p>
                        ) : (
                          <label className="mt-2 block text-xs">
                            <span className="text-[var(--color-muted-foreground)]">
                              {compareStrings.artifactToCompareLabel}
                            </span>
                            <select
                              value={pick}
                              aria-label={fmt(
                                compareStrings.artifactToCompareAriaTemplate,
                                workflow,
                              )}
                              onChange={(event) =>
                                pickCompareArtifact(
                                  workflow,
                                  event.target.value,
                                )
                              }
                              className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 text-xs"
                            >
                              <option value="">{compareStrings.pickOneOption}</option>
                              {rows.map((row) => (
                                <option
                                  key={row.artifact_id}
                                  value={row.artifact_id}
                                >
                                  {fmtN(compareStrings.artifactOptionTemplate, [
                                    row.filename,
                                    row.kind,
                                  ])}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3">
                  <Button onClick={handleCrossWorkflowCompare}>
                    {compareStrings.compareAcrossWorkflowsButton}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {compareStrings.buildSetEmptyState}
              </p>
            )}
            {compareRefusal !== null ? (
              <div
                role="alert"
                className="mt-3 rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
              >
                {compareRefusal}
              </div>
            ) : null}
            {compareView !== null ? (
              <div className="mt-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {fmtN(compareStrings.comparisonHeadingTemplate, [
                    String(compareView.length),
                    String(
                      new Set(
                        compareView.map(
                          (row) => artifactWorkflow(row) ?? "unowned",
                        ),
                      ).size,
                    ),
                  ])}
                </p>
                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                  {comparisonVerdict(compareView).verdict}
                </p>
                <div className="mt-2 grid gap-3 md:grid-cols-2">
                  {compareView.map((row) => (
                    <div
                      key={row.artifact_id}
                      className="rounded-md border border-[var(--color-border)] p-3"
                    >
                      <p className="text-xs font-semibold font-mono text-[var(--color-foreground)]">
                        {artifactWorkflow(row) ?? "unowned"}
                      </p>
                      <table className="mt-2 w-full text-[11px]">
                        <caption className="sr-only">
                          {fmt(compareStrings.comparisonRecordCaptionTemplate, row.filename)}
                        </caption>
                        <tbody>
                          <tr>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                              {compareStrings.sourceIdLabel}
                            </td>
                            <td className="py-0.5 text-right font-mono">
                              {row.artifact_id}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                              {compareStrings.runIdLabel}
                            </td>
                            <td className="py-0.5 text-right font-mono">
                              {artifactRunId(row) ?? compareStrings.notStatedLabel}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                              {compareStrings.kindLabel}
                            </td>
                            <td className="py-0.5 text-right">{row.kind}</td>
                          </tr>
                          <tr>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                              {compareStrings.filenameLabel}
                            </td>
                            <td className="py-0.5 text-right break-all">
                              {row.filename}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                              {compareStrings.sizeLabel}
                            </td>
                            <td className="py-0.5 text-right">
                              {(row.size_bytes / 1024).toFixed(1)} KiB
                            </td>
                          </tr>
                          <tr>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                              {compareStrings.shaRowLabel}
                            </td>
                            <td className="py-0.5 text-right font-mono">
                              {row.sha256.slice(0, 16)}…
                            </td>
                          </tr>
                          <tr>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                              {compareStrings.familyLabel}
                            </td>
                            <td className="py-0.5 text-right">
                              {artifactFamily(row) ?? compareStrings.notStatedLabel}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                              {compareStrings.unitsLabel}
                            </td>
                            <td className="py-0.5 text-right">
                              {artifactUnits(row) ?? compareStrings.notStatedLabel}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                              {compareStrings.createdLabel}
                            </td>
                            <td className="py-0.5 text-right">
                              {row.created_at.slice(0, 19).replace("T", " ")}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                      <div className="mt-2">
                        <Button size="sm" variant="outline" onClick={() => void handleDownload(row)}>
                          {compareStrings.downloadVerifiedButton}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {/* stage 8 (registry: export): Export — the digest-verified
          download lane + the rows-based table export */}
      {stage === "export" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Export</CardTitle>
            <CardDescription>
              The selected registry artifact downloads through the
              token-header raw lane with the local digest re-computed
              when the context is secure; the table lane carries the
              pasted series as one REAL table artifact (the backend&apos;s
              own 5000-row cap mirrored client-side).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {selectedArtifact !== null ? (
              <ArtifactRow
                artifact={selectedArtifact}
                onDownload={handleDownload}
                digest={selectedDigest}
              />
            ) : (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                select a registry artifact in stage one to export it
              </p>
            )}
            {tableResult !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  the last table export: {tableResult.rows} rows ·{" "}
                  {tableResult.artifact.filename}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}
    </WorkflowShell>
  );
}

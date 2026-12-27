/**
 * Stage result visualize + download section.
 *
 * Every computational stage (and every stage that accepts user data)
 * renders this block immediately after its own controls/results:
 *
 *   1. a Visualization section with every appropriate view of the
 *      stage result — the raw table, interactive Plotly charts, and
 *      the backend statplots family (box / histogram / ECDF /
 *      regression / pairgrid / clustermap), plus any figure
 *      artifacts the stage produced;
 *   2. a Download section immediately after it — the backend table
 *      export formats (CSV / TSV / XLSX / Markdown / JSON / HTML),
 *      an HTML report, and every registered artifact with the
 *      digest-verified save lane.
 *
 * All rows come from the real stage result. The component never
 * invents data; when a stage has no result yet it says so and
 * renders nothing that looks like a result.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, BarChart3, Download, Image as ImageIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ApiError, formatApiErrorDetail } from "@/services/api/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PlotlyFigure, type PlotTrace } from "@/components/charts/PlotlyFigure";
import { artifactsApi, type ArtifactView } from "@/services/artifacts/client";
import {
  createPreviewObjectUrl,
  saveArtifact,
} from "@/services/artifacts/download";
import {
  STAT_MATRIX_MAX_COLUMNS,
  STAT_MATRIX_MAX_ROWS,
  STAT_MIN_POINTS,
  vizApi,
} from "@/services/visualization/client";
import {
  preferredNumericColumn,
  producerSchemaFor,
} from "@/services/visualization/producerSchemas";

export type StageResultRow = Readonly<Record<string, unknown>>;

export interface StageFigureItem {
  readonly id: string;
  readonly label: string;
  readonly artifact?: ArtifactView;
  readonly plotly?: {
    readonly data: readonly PlotTrace[];
    readonly layout?: Readonly<Record<string, unknown>>;
  };
  readonly description?: string;
}

export interface StageResultPayload {
  /** Short title for the stage result; defaults to the stage label. */
  readonly title?: string;
  /** Tabular result rows (the table, charts, exports all use these). */
  readonly rows?: readonly StageResultRow[];
  /** Figure results already produced by the stage. */
  readonly figures?: readonly StageFigureItem[];
  /** Extra registered artifacts the stage produced. */
  readonly artifacts?: readonly ArtifactView[];
}

export interface StageVisualizationDownloadProps extends StageResultPayload {
  /** The workflow tag used for the run-scoped artifact lookup. */
  readonly workflow?: string;
  /** The active stage's display label. */
  readonly stageLabel?: string;
  /** Stable producer identifier rendered into the DOM (data-producer-id). */
  readonly producerId?: string;
  /**
   * part32 §2.1 — the workflow-wide artifact fallback is OFF by
   * default: a stage-specific Download section must only receive the
   * current producer's rows/figures/artifacts.  The lookup may only
   * run when a caller explicitly opts in AND supplies the producer's
   * run identity, so the registry query is filtered by
   * ``workflow`` + ``run_id`` (the backend's Phase-8 ownership
   * filters) instead of listing unrelated workflow artifacts.
   */
  readonly fallbackToWorkflowArtifacts?: boolean;
  /** The run identity required for the explicit fallback lookup. */
  readonly fallbackRunId?: string;
}

const EXPORT_FORMATS = [
  ["csv", "CSV"],
  ["tsv", "TSV"],
  ["xlsx", "XLSX"],
  ["md", "Markdown"],
  ["json", "JSON"],
  ["html", "HTML"],
] as const;

type ChartKind =
  | "table"
  | "bar"
  | "line"
  | "scatter"
  | "histogram"
  | "box"
  | "ecdf"
  | "regression"
  | "pairgrid"
  | "clustermap";

const LOCAL_CHARTS: readonly { kind: ChartKind; label: string }[] = [
  { kind: "table", label: "Table" },
  { kind: "bar", label: "Bar" },
  { kind: "line", label: "Line" },
  { kind: "scatter", label: "Scatter" },
];

const BACKEND_CHARTS: readonly { kind: ChartKind; label: string }[] = [
  { kind: "histogram", label: "Histogram" },
  { kind: "box", label: "Box" },
  { kind: "ecdf", label: "ECDF" },
  { kind: "regression", label: "Regression" },
  { kind: "pairgrid", label: "Pair grid" },
  { kind: "clustermap", label: "Clustermap" },
];

/**
 * Stage suffixes whose result rows are registry, catalog, selection or
 * configuration records rather than observations. Backend distribution,
 * regression and matrix charts treat each row as an independent
 * observation, so they are not applicable to these producers even when
 * some fields are numeric (for example dataset row/column counts).
 */
export const NON_OBSERVATIONAL_STAGE_SUFFIXES: readonly string[] = [
  "select-dataset",
  "select-algorithm",
  "select-architecture",
  "select-method",
  "select-analysis",
  "select-model",
  "select-source",
  "choose-visualization",
  "target-features",
  "preprocess",
  "configure-model",
  "configure-training",
  "configure-hyperparameters",
  "configure-split-cv",
  "algorithm-catalog",
  "ad-method-catalog",
  "engine",
  "binding-site-grid",
  "starting-molecules",
  "constraints-objectives",
];

/**
 * Setup-only stages must not show the generic result/export block. Their
 * selection and configuration values are not computed observations or
 * transformed data, and exporting them as CSV/plots adds no scientific value.
 */
export const NON_RESULT_STAGE_SUFFIXES: readonly string[] = [
  "select-dataset",
  "select-algorithm",
  "select-architecture",
  "select-method",
  "select-analysis",
  "select-model",
  "select-source",
  "choose-visualization",
  "target-features",
  "configure-model",
  "configure-training",
  "configure-hyperparameters",
  "configure-split-cv",
  "algorithm-catalog",
  "ad-method-catalog",
  "engine",
  "binding-site-grid",
  "starting-molecules",
  "constraints-objectives",
];

export function stageResultPanelsAllowedForProducer(producerId?: string): boolean {
  if (producerId === undefined || producerId === "") {
    return true;
  }
  const stage = producerId.includes(":")
    ? producerId.slice(producerId.lastIndexOf(":") + 1)
    : producerId;
  return !NON_RESULT_STAGE_SUFFIXES.includes(stage);
}

export function backendChartsAllowedForProducer(producerId?: string): boolean {
  if (producerId === undefined || producerId === "") {
    return true;
  }
  const stage = producerId.includes(":")
    ? producerId.slice(producerId.lastIndexOf(":") + 1)
    : producerId;
  return !NON_OBSERVATIONAL_STAGE_SUFFIXES.includes(stage);
}

function isNumericValue(value: unknown): boolean {
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  if (typeof value === "string" && value.trim() !== "") {
    return Number.isFinite(Number(value));
  }
  return false;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function displayCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function slugify(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "stage-result"
  );
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return formatApiErrorDetail(error.detail, error.status);
  }
  return error instanceof Error ? error.message : String(error);
}

/** One artifact image preview (fetches the bytes through the token lane). */
function ArtifactImage({ artifact, label }: { artifact: ArtifactView; label: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let disposePreview: (() => void) | null = null;
    setUrl(null);
    setError(null);
    void (async () => {
      try {
        const download = await artifactsApi.download(artifact.artifact_id);
        if (!active) {
          return;
        }
        // r737 — the inline-preview lane routes through the shared
        // download service (the phase-15/16 invariant: only
        // services/artifacts/download.ts touches the URL factory),
        // so the preview's object URL is created and disposed by the
        // same owner as every other Blob URL in the app.
        const preview = createPreviewObjectUrl(download.blob);
        disposePreview = preview.dispose;
        setUrl(preview.url);
      } catch (cause) {
        if (active) {
          setError(describeError(cause));
        }
      }
    })();
    return () => {
      active = false;
      if (disposePreview !== null) {
        disposePreview();
      }
    };
  }, [artifact.artifact_id]);

  if (error !== null) {
    return (
      <p className="text-xs text-[var(--color-destructive)]" role="alert">
        Preview failed: {error}
      </p>
    );
  }
  if (url === null) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        Loading image preview…
      </p>
    );
  }
  return (
    <img
      src={url}
      alt={label}
      className="max-h-80 w-full rounded-md border border-[var(--color-border)] bg-white object-contain"
    />
  );
}

function ArtifactFigurePreview({
  artifact,
  label,
}: {
  artifact: ArtifactView;
  label: string;
}) {
  const contentType = artifact.content_type ?? "";
  const filename = artifact.filename ?? "";
  const isImage =
    contentType.startsWith("image/") ||
    /\.(png|jpe?g|svg|tiff?|webp)$/i.test(filename);
  const canPreviewInBrowser =
    isImage &&
    !/tiff?/i.test(contentType) &&
    !/\.tiff?$/i.test(filename);
  if (!canPreviewInBrowser) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        {filename} · {contentType}
        {isImage ? " — preview is not available in the browser. Use Download." : ""}
      </p>
    );
  }
  return <ArtifactImage artifact={artifact} label={label} />;
}

export function StageVisualizationDownload({
  title,
  rows,
  figures,
  artifacts,
  workflow,
  stageLabel,
  producerId,
  fallbackToWorkflowArtifacts = false,
  fallbackRunId,
}: StageVisualizationDownloadProps) {
  const effectiveTitle = title ?? stageLabel ?? "Stage result";
  const backendChartsAllowed = backendChartsAllowedForProducer(producerId);
  const suppliedRows = rows ?? [];
  const suppliedFigures = figures ?? [];
  const suppliedArtifacts = artifacts ?? [];

  const [fetchedArtifacts, setFetchedArtifacts] = useState<readonly ArtifactView[]>([]);
  const [fallbackBusy, setFallbackBusy] = useState(false);
  const [fallbackError, setFallbackError] = useState<string | null>(null);

  const useFallback =
    fallbackToWorkflowArtifacts === true &&
    workflow !== undefined &&
    typeof fallbackRunId === "string" &&
    fallbackRunId !== "" &&
    suppliedRows.length === 0 &&
    suppliedFigures.length === 0 &&
    suppliedArtifacts.length === 0;

  useEffect(() => {
    if (!useFallback) {
      setFetchedArtifacts([]);
      setFallbackError(null);
      setFallbackBusy(false);
      return;
    }
    let active = true;
    setFallbackBusy(true);
    setFallbackError(null);
    void (async () => {
      try {
        const list = await artifactsApi.list({
          workflow,
          run_id: fallbackRunId,
          limit: 50,
        });
        if (active) {
          setFetchedArtifacts(list);
        }
      } catch (cause) {
        if (active) {
          setFallbackError(describeError(cause));
        }
      } finally {
        if (active) {
          setFallbackBusy(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [useFallback, workflow]);

  const allArtifacts = useMemo(() => {
    const byId = new Map<string, ArtifactView>();
    for (const artifact of suppliedArtifacts) {
      byId.set(artifact.artifact_id, artifact);
    }
    for (const figure of suppliedFigures) {
      if (figure.artifact !== undefined) {
        byId.set(figure.artifact.artifact_id, figure.artifact);
      }
    }
    if (useFallback) {
      for (const artifact of fetchedArtifacts) {
        byId.set(artifact.artifact_id, artifact);
      }
    }
    return [...byId.values()];
  }, [suppliedArtifacts, suppliedFigures, useFallback, fetchedArtifacts]);

  const columns = useMemo(() => {
    if (suppliedRows.length === 0) {
      return [] as string[];
    }
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const row of suppliedRows.slice(0, 50)) {
      for (const key of Object.keys(row)) {
        if (!seen.has(key)) {
          seen.add(key);
          keys.push(key);
        }
      }
    }
    return keys;
  }, [suppliedRows]);

  const numericColumns = useMemo(
    () =>
      columns.filter((column) =>
        suppliedRows.some((row) => isNumericValue(row[column])),
      ),
    [columns, suppliedRows],
  );

  // part35 Phase 1 P2 — the per-producer result schema. Registered
  // producers declare the rows they actually emit; the block discloses
  // the shape and pre-selects the producer's own numeric column when the
  // current rows carry it. Unregistered producers keep the generic
  // result-field guards (registry is additive honesty, never a
  // restriction).
  const producerSchema = useMemo(
    () => producerSchemaFor(producerId),
    [producerId],
  );

  const [chartKind, setChartKind] = useState<ChartKind>("table");
  const [showTable, setShowTable] = useState(false);
  const [yColumn, setYColumn] = useState<string>("");
  const [xColumn, setXColumn] = useState<string>("");
  const [figureFormat, setFigureFormat] = useState<"PNG" | "SVG">("PNG");
  const [statResult, setStatResult] = useState<{
    artifact: ArtifactView | null;
    stats: Readonly<Record<string, unknown>>;
  } | null>(null);
  const [statError, setStatError] = useState<string | null>(null);
  const [statBusy, setStatBusy] = useState(false);

  const downloadArtifacts = useMemo(() => {
    const seen = new Set(allArtifacts.map((artifact) => artifact.artifact_id));
    const list = [...allArtifacts];
    if (
      statResult !== null &&
      statResult.artifact !== null &&
      !seen.has(statResult.artifact.artifact_id)
    ) {
      seen.add(statResult.artifact.artifact_id);
      list.push(statResult.artifact);
    }
    return list;
  }, [allArtifacts, statResult]);

  useEffect(() => {
    if (numericColumns.length === 0) {
      setYColumn("");
      setXColumn("");
      return;
    }
    setYColumn((current) =>
      current !== "" && numericColumns.includes(current)
        ? current
        : (numericColumns[0] ?? ""),
    );
    setXColumn((current) =>
      current !== "" && numericColumns.includes(current)
        ? current
        : (numericColumns[1] ?? numericColumns[0] ?? ""),
    );
  }, [numericColumns]);

  const backendKind = useMemo(
    () =>
      BACKEND_CHARTS.some((entry) => entry.kind === chartKind)
        ? (chartKind as
            | "histogram"
            | "box"
            | "ecdf"
            | "regression"
            | "pairgrid"
            | "clustermap")
        : null,
    [chartKind],
  );

  const matrixData = useMemo(() => {
    if (numericColumns.length < 2 || suppliedRows.length < 2) {
      return null;
    }
    // Only use columns that are numeric in every row. Missing values must
    // not become zeros in a pair grid or clustermap.
    const completeColumns = numericColumns.filter((column) =>
      suppliedRows.every((row) => toNumber(row[column]) !== null),
    );
    if (completeColumns.length < 2) {
      return null;
    }
    // One matrix row per result row (the engines read rows as observations),
    // bounded to the stat route's own 9-column x 200-row cap. The clamp is
    // disclosed so a bounded view never poses as the whole result.
    const usedColumns = completeColumns.slice(0, STAT_MATRIX_MAX_COLUMNS);
    const boundedRows = suppliedRows.slice(0, STAT_MATRIX_MAX_ROWS);
    const matrix = boundedRows.map((row) =>
      usedColumns.map((column) => toNumber(row[column]) as number),
    );
    const clamped =
      completeColumns.length > usedColumns.length ||
      suppliedRows.length > boundedRows.length;
    return {
      matrix,
      rowLabels: boundedRows.map((_, index) => String(index + 1)),
      colLabels: usedColumns,
      note: clamped
        ? `Using the first ${usedColumns.length} of ${completeColumns.length} complete numeric columns and the first ${boundedRows.length} of ${suppliedRows.length} rows (the stat matrix cap: ${STAT_MATRIX_MAX_COLUMNS} columns × ${STAT_MATRIX_MAX_ROWS} rows).`
        : null,
    };
  }, [numericColumns, suppliedRows]);

  const selectedValues = useMemo(
    () =>
      yColumn === ""
        ? []
        : suppliedRows
            .map((row) => toNumber(row[yColumn]))
            .filter((value): value is number => value !== null),
    [suppliedRows, yColumn],
  );

  const pairedValues = useMemo(() => {
    if (xColumn === "" || yColumn === "" || xColumn === yColumn) {
      return { x: [] as number[], y: [] as number[] };
    }
    const xs: number[] = [];
    const ys: number[] = [];
    for (const row of suppliedRows) {
      const x = toNumber(row[xColumn]);
      const y = toNumber(row[yColumn]);
      if (x !== null && y !== null) {
        xs.push(x);
        ys.push(y);
      }
    }
    return { x: xs, y: ys };
  }, [suppliedRows, xColumn, yColumn]);

  // The producer-schema pre-selection: when a registered producer's
  // known numeric column is present in the rows (and nothing is
  // hand-selected yet), it becomes the Y column — one honest default
  // instead of the first column in map order.
  useEffect(() => {
    if (yColumn !== "") {
      return;
    }
    const preferred = preferredNumericColumn(producerSchema, numericColumns);
    if (preferred !== null) {
      setYColumn(preferred);
    }
  }, [producerSchema, numericColumns, yColumn]);

  // The applicability condition for each backend stat kind: a capability is
  // offered only when the result rows carry the fields the engine requires.
  const canUseBackendKind = useCallback(
    (kind: ChartKind): boolean => {
      if (!backendChartsAllowed) {
        return false;
      }
      if (kind === "histogram" || kind === "box" || kind === "ecdf") {
        return selectedValues.length >= STAT_MIN_POINTS;
      }
      if (kind === "regression") {
        return pairedValues.x.length >= STAT_MIN_POINTS;
      }
      if (kind === "pairgrid" || kind === "clustermap") {
        return matrixData !== null;
      }
      return false;
    },
    [backendChartsAllowed, selectedValues, pairedValues, matrixData],
  );

  // Local chart choices are also producer-aware. A one-row model/config
  // record or a catalog is still downloadable and inspectable as a table,
  // but must not be presented as a distribution or trend to be plotted.
  const localChartOptions = useMemo(() => {
    const shapeAllowsCharts =
      producerSchema === null ||
      producerSchema.shape === "dataset-preview" ||
      producerSchema.shape === "predictions" ||
      producerSchema.shape === "metric-list" ||
      producerSchema.shape === "per-model";
    if (!shapeAllowsCharts || suppliedRows.length < 2) {
      return LOCAL_CHARTS.filter((entry) => entry.kind === "table");
    }
    return LOCAL_CHARTS.filter((entry) => {
      if (entry.kind === "table") return true;
      if (entry.kind === "bar" || entry.kind === "line") {
        return numericColumns.length >= 1;
      }
      if (entry.kind === "scatter") {
        return numericColumns.length >= 2 && pairedValues.x.length >= 2;
      }
      return false;
    });
  }, [producerSchema, suppliedRows.length, numericColumns.length, pairedValues.x.length]);

  const backendChartOptions = useMemo(
    () => BACKEND_CHARTS.filter((entry) => canUseBackendKind(entry.kind)),
    [canUseBackendKind],
  );
  useEffect(() => {
    // Keep an unavailable backend selection long enough to show its
    // specific data requirement; reset only local views that no longer
    // have enough numeric columns to render.
    const isLocalView = LOCAL_CHARTS.some((entry) => entry.kind === chartKind);
    if (
      isLocalView &&
      !localChartOptions.some((entry) => entry.kind === chartKind)
    ) {
      setChartKind("table");
    }
  }, [localChartOptions, chartKind]);

  const statUnavailableReason = useCallback(
    (kind: ChartKind): string => {
      if (!backendChartsAllowed) {
        return "This stage shows registry, catalog, selection or configuration rows, not observations; backend distribution, regression and matrix charts do not apply.";
      }
      if (kind === "histogram" || kind === "box" || kind === "ecdf") {
        return `This view needs at least ${STAT_MIN_POINTS} finite numeric values in a numeric column.`;
      }
      if (kind === "regression") {
        if (numericColumns.length < 2) {
          return `Regression needs two different numeric columns (at least ${STAT_MIN_POINTS} aligned finite pairs).`;
        }
        return `Regression needs two different numeric columns with at least ${STAT_MIN_POINTS} aligned finite pairs; rows with a missing value in either column are excluded from the pair.`;
      }
      if (kind === "pairgrid" || kind === "clustermap") {
        return "Pair grid/clustermap needs at least 2 complete numeric columns and 2 rows.";
      }
      return "This view is not available for the current result rows.";
    },
    [backendChartsAllowed, numericColumns],
  );

  useEffect(() => {
    if (!backendChartsAllowed && backendKind !== null) {
      setChartKind("table");
      return;
    }
    if (backendKind === null || !canUseBackendKind(backendKind)) {
      setStatResult(null);
      setStatError(null);
      setStatBusy(false);
      return;
    }
    let active = true;
    setStatBusy(true);
    setStatError(null);
    void (async () => {
      try {
        const response = await vizApi.stat({
          kind: backendKind,
          values:
            backendKind === "histogram" ||
            backendKind === "box" ||
            backendKind === "ecdf"
              ? selectedValues
              : null,
          x: backendKind === "regression" ? pairedValues.x : null,
          y: backendKind === "regression" ? pairedValues.y : null,
          matrix: matrixData?.matrix ?? null,
          rowLabels: matrixData?.rowLabels ?? null,
          colLabels: matrixData?.colLabels ?? null,
          bins: "auto",
          whis: 1.5,
          nBoot: 200,
          seed: 0,
          color: null,
          withArtifact: true,
          format: figureFormat,
        });
        if (active) {
          setStatResult({ artifact: response.artifact, stats: response.stats });
        }
      } catch (cause) {
        if (active) {
          setStatError(describeError(cause));
          setStatResult(null);
        }
      } finally {
        if (active) {
          setStatBusy(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [
    backendChartsAllowed,
    backendKind,
    canUseBackendKind,
    selectedValues,
    pairedValues,
    figureFormat,
    matrixData,
  ]);

  const localTrace = useMemo<readonly PlotTrace[]>(() => {
    if (suppliedRows.length === 0 || yColumn === "") {
      return [];
    }
    const y = suppliedRows.map((row) => toNumber(row[yColumn]));
    if (chartKind === "bar" || chartKind === "line") {
      const x = suppliedRows.map((_, index) => String(index + 1));
      return [
        {
          type: chartKind === "bar" ? "bar" : "scatter",
          mode: chartKind === "bar" ? undefined : "lines+markers",
          x,
          y,
          name: yColumn,
        },
      ];
    }
    if (chartKind === "scatter") {
      const x = xColumn === yColumn ? null : suppliedRows.map((row) => toNumber(row[xColumn]));
      if (x !== null) {
        return [
          {
            type: "scatter",
            mode: "markers",
            x,
            y,
            name: `${yColumn} vs ${xColumn}`,
          },
        ];
      }
      return [
        {
          type: "scatter",
          mode: "markers",
          x: suppliedRows.map((_, index) => index + 1),
          y,
          name: yColumn,
        },
      ];
    }
    return [];
  }, [suppliedRows, yColumn, xColumn, chartKind]);

  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [artifactBusy, setArtifactBusy] = useState<string | null>(null);
  const [artifactNote, setArtifactNote] = useState<string | null>(null);

  const handleTableExport = useCallback(
    async (format: "csv" | "tsv" | "xlsx" | "md" | "json" | "html") => {
      if (suppliedRows.length === 0) {
        return;
      }
      setExportBusy(format);
      setExportError(null);
      setExportNote(null);
      try {
        const response = await vizApi.exportTable({
          rows: suppliedRows,
          format,
          filename: slugify(effectiveTitle),
          ...(workflow !== undefined ? { workflow } : {}),
        });
        const saved = await saveArtifact({
          artifact_id: response.artifact.artifact_id,
          filename: response.artifact.filename,
          sha256: response.artifact.sha256,
        });
        setExportNote(
          saved.cancelled
            ? "Save cancelled."
            : `Saved ${saved.filename} (${saved.size_bytes} bytes).`,
        );
      } catch (cause) {
        setExportError(describeError(cause));
      } finally {
        setExportBusy(null);
      }
    },
    [suppliedRows, effectiveTitle],
  );

  const handleReportExport = useCallback(async () => {
    if (suppliedRows.length === 0) {
      return;
    }
    setExportBusy("report");
    setExportError(null);
    setExportNote(null);
    try {
      const response = await vizApi.report({
        title: effectiveTitle,
        subtitle: stageLabel ?? null,
        theme: "auto",
        metrics: null,
        tables: [
          {
            title: effectiveTitle,
            rows: suppliedRows,
          },
        ],
        concentrationProfile: null,
        doseAccumulation: null,
        stat: null,
        mode: "sync",
      });
      if (response.mode !== "sync") {
        throw new Error("The report lane returned a job instead of a ready report.");
      }
      const saved = await saveArtifact({
        artifact_id: response.artifact.artifact_id,
        filename: response.artifact.filename,
        sha256: response.artifact.sha256,
      });
      setExportNote(
        saved.cancelled
          ? "Save cancelled."
          : `Saved ${saved.filename} (${saved.size_bytes} bytes).`,
      );
    } catch (cause) {
      setExportError(describeError(cause));
    } finally {
      setExportBusy(null);
    }
  }, [suppliedRows, effectiveTitle, stageLabel]);

  const handleArtifactDownload = useCallback(async (artifact: ArtifactView) => {
    setArtifactBusy(artifact.artifact_id);
    setArtifactNote(null);
    try {
      const saved = await saveArtifact({
        artifact_id: artifact.artifact_id,
        filename: artifact.filename,
        sha256: artifact.sha256,
      });
      setArtifactNote(
        saved.cancelled
          ? "Save cancelled."
          : `Saved ${saved.filename} (${saved.size_bytes} bytes).`,
      );
    } catch (cause) {
      setArtifactNote(`Download failed: ${describeError(cause)}`);
    } finally {
      setArtifactBusy(null);
    }
  }, []);

  const noResult =
    suppliedRows.length === 0 &&
    suppliedFigures.length === 0 &&
    allArtifacts.length === 0 &&
    !fallbackBusy &&
    fallbackError === null;

  return (
    <section
      className="mt-6 space-y-4"
      aria-label={`${effectiveTitle} visualization and download`}
      data-stage-visualization-download
      data-producer-id={producerId}
    >
      <Card data-stage-visualization>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 aria-hidden className="h-4 w-4" />
            Visualization — {effectiveTitle}
          </CardTitle>
          <CardDescription>
            All available views of this stage result. The charts and
            figures come from the result data or the backend figure
            engine; the backend stat charts are generated on demand.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {fallbackBusy ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              Loading artwork…
            </p>
          ) : null}
          {fallbackError !== null ? (
            <p className="text-sm text-[var(--color-destructive)]" role="alert">
              Could not load stage artifacts: {fallbackError}
            </p>
          ) : null}
          {noResult ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              No result data yet. Run this stage to see its visualization.
            </p>
          ) : null}

          {suppliedFigures.length > 0 ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {suppliedFigures.map((figure) => (
                <div key={figure.id} className="space-y-2">
                  <p className="text-sm font-medium">{figure.label}</p>
                  {figure.description ? (
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      {figure.description}
                    </p>
                  ) : null}
                  {figure.plotly !== undefined ? (
                    <PlotlyFigure
                      data={figure.plotly.data}
                      layout={figure.plotly.layout}
                      ariaLabel={figure.label}
                      height={300}
                    />
                  ) : figure.artifact !== undefined ? (
                    <ArtifactFigurePreview
                      artifact={figure.artifact}
                      label={figure.label}
                    />
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {suppliedRows.length > 0 ? (
            <>
              {producerSchema !== null ? (
                <p
                  className="text-xs text-[var(--color-muted-foreground)]"
                  data-producer-schema={producerSchema.shape}
                >
                  Producer schema — {producerSchema.note}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                {localChartOptions.map((entry) => (
                  <Button
                    key={entry.kind}
                    size="sm"
                    variant={chartKind === entry.kind ? "default" : "outline"}
                    onClick={() => setChartKind(entry.kind)}
                  >
                    {entry.label}
                  </Button>
                ))}
                {backendChartOptions.map(
                  (entry) => (
                    <Button
                      key={entry.kind}
                      size="sm"
                      variant={chartKind === entry.kind ? "default" : "outline"}
                      onClick={() => setChartKind(entry.kind)}
                    >
                      {entry.label}
                    </Button>
                  ),
                )}
              </div>

              {chartKind !== "table" ? (
                <div className="flex flex-wrap items-end gap-3 rounded-md border border-[var(--color-border)] p-3">
                  {numericColumns.length > 1 ? (
                    <>
                      <label className="text-xs">
                        <span className="block text-[var(--color-muted-foreground)]">
                          Y column
                        </span>
                        <select
                          className="mt-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-sm"
                          value={yColumn}
                          onChange={(event) => setYColumn(event.target.value)}
                        >
                          {numericColumns.map((column) => (
                            <option key={column} value={column}>
                              {column}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs">
                        <span className="block text-[var(--color-muted-foreground)]">
                          X column
                        </span>
                        <select
                          className="mt-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-sm"
                          value={xColumn}
                          onChange={(event) => setXColumn(event.target.value)}
                        >
                          {numericColumns.map((column) => (
                            <option key={column} value={column}>
                              {column}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  ) : null}
                  {backendKind !== null ? (
                    <label className="text-xs">
                      <span className="block text-[var(--color-muted-foreground)]">
                        Backend figure format
                      </span>
                      <select
                        className="mt-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-sm"
                        value={figureFormat}
                        onChange={(event) =>
                          setFigureFormat(event.target.value as "PNG" | "SVG")
                        }
                      >
                        <option value="PNG">PNG</option>
                        <option value="SVG">SVG</option>
                      </select>
                    </label>
                  ) : null}
                </div>
              ) : null}

              {backendKind !== null ? (
                <div className="space-y-2">
                  {backendKind === "pairgrid" ||
                  backendKind === "clustermap"
                    ? matrixData?.note != null && (
                        <p className="text-xs text-[var(--color-muted-foreground)]">
                          {matrixData.note}
                        </p>
                      )
                    : null}
                  {!canUseBackendKind(backendKind) ? (
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                      {statUnavailableReason(backendKind)}
                    </p>
                  ) : statBusy ? (
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                      Generating {backendKind} chart…
                    </p>
                  ) : statError !== null ? (
                    <p className="text-sm text-[var(--color-destructive)]" role="alert">
                      {statError}
                    </p>
                  ) : statResult !== null ? (
                    <>
                      {statResult.artifact !== null ? (
                        <ArtifactFigurePreview
                          artifact={statResult.artifact}
                          label={`${effectiveTitle} ${backendKind} chart`}
                        />
                      ) : null}
                    </>
                  ) : null}
                </div>
              ) : chartKind !== "table" ? (
                <PlotlyFigure
                  data={localTrace}
                  ariaLabel={`${effectiveTitle} ${chartKind} chart`}
                  height={320}
                />
              ) : null}

              <div>
                <Button
                  size="sm"
                  variant="outline"
                  aria-expanded={showTable}
                  onClick={() => setShowTable((value) => !value)}
                >
                  {showTable ? "Hide data table" : "Show data table"}
                </Button>
              </div>
              {showTable ? (
                <div className="relative max-h-80 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full text-left text-xs">
                    <caption className="sr-only">{effectiveTitle} rows</caption>
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        {columns.map((column) => (
                          <th key={column} scope="col" className="px-2 py-1 font-medium">
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {suppliedRows.slice(0, 50).map((row, index) => (
                        <tr key={index} className="border-t border-[var(--color-border)]">
                          {columns.map((column) => (
                            <td key={column} className="px-2 py-1 font-mono">
                              {displayCell(row[column]).slice(0, 80)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {showTable && suppliedRows.length > 50 ? (
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  Showing 50 of {suppliedRows.length} rows. The downloads carry
                  the full result (up to the backend 5000-row cap).
                </p>
              ) : null}
            </>
          ) : null}

          {allArtifacts.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">Registered figures and artifacts</p>
              <div className="grid gap-4 lg:grid-cols-2">
                {allArtifacts.map((artifact, index) => {
                  const contentType = artifact.content_type ?? "";
                  const kindLabel = contentType.startsWith("image/")
                    ? "figure"
                    : "file";
                  return (
                    <div key={artifact.artifact_id} className="space-y-2">
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        Registered {kindLabel} {index + 1} ·{" "}
                        {contentType || "type unspecified"}
                      </p>
                      <ArtifactFigurePreview
                        artifact={artifact}
                        label={`${effectiveTitle} registered ${kindLabel} ${index + 1}`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card data-stage-download>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Download aria-hidden className="h-4 w-4" />
            Download — {effectiveTitle}
          </CardTitle>
          <CardDescription>
            Save this stage result in every backend format, or download
            the registered figures with digest verification.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {suppliedRows.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">Result rows</p>
              <div className="flex flex-wrap gap-2">
                {EXPORT_FORMATS.map(([format, label]) => (
                  <Button
                    key={format}
                    size="sm"
                    variant="outline"
                    disabled={exportBusy !== null}
                    onClick={() => void handleTableExport(format)}
                  >
                    <ArrowDownToLine aria-hidden className="h-3.5 w-3.5" />
                    {exportBusy === format ? "Saving…" : label}
                  </Button>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={exportBusy !== null}
                  onClick={() => void handleReportExport()}
                >
                  <ArrowDownToLine aria-hidden className="h-3.5 w-3.5" />
                  {exportBusy === "report" ? "Saving…" : "HTML report"}
                </Button>
              </div>
              {exportError !== null ? (
                <p className="text-xs text-[var(--color-destructive)]" role="alert">
                  {exportError}
                </p>
              ) : null}
              {exportNote !== null ? (
                <p className="text-xs text-[var(--color-muted-foreground)]" aria-live="polite">
                  {exportNote}
                </p>
              ) : null}
            </div>
          ) : null}

          {downloadArtifacts.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">Registered files</p>
              <div className="flex flex-wrap gap-2">
                {downloadArtifacts.map((artifact, index) => (
                  <div
                    key={artifact.artifact_id}
                    className="flex flex-col gap-1"
                  >
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={artifactBusy !== null}
                      onClick={() => void handleArtifactDownload(artifact)}
                      aria-label={`Download registered artifact ${index + 1}`}
                    >
                      <ImageIcon aria-hidden className="h-3.5 w-3.5" />
                      {artifactBusy === artifact.artifact_id
                        ? "Saving…"
                        : "Download file"}
                    </Button>
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      {artifact.filename} · {artifact.size_bytes} B
                    </p>
                  </div>
                ))}
              </div>
              {artifactNote !== null ? (
                <p className="text-xs text-[var(--color-muted-foreground)]" aria-live="polite">
                  {artifactNote}
                </p>
              ) : null}
            </div>
          ) : null}

          {suppliedRows.length === 0 && downloadArtifacts.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              No downloadable result yet. Run this stage first.
            </p>
          ) : null}
          {fallbackBusy ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              Loading registered files…
            </p>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}

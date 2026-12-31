import { useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PlotlyFigure, type PlotTrace } from "@/components/charts/PlotlyFigure";
import { ApiError, formatApiErrorDetail } from "@/services/api/client";
import { biologyApi, type CellLineAnalysisOperation, type CellLineAnalysisResponse } from "@/services/biology/client";
import type { DatasetView } from "@/services/datasets/client";
import type { StageFigureItem, StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

const CONTROL_CLASS =
  "h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";
const CHECK_CLASS = "h-4 w-4 rounded border border-input accent-primary";

const OPERATIONS: readonly { value: CellLineAnalysisOperation; label: string }[] = [
  { value: "screen-audit", label: "Screen audit and replicate QC" },
  { value: "sensitivity-matrix", label: "Sensitivity matrix" },
  { value: "variable-genes", label: "Variable genes (MAD)" },
  { value: "biomarkers", label: "Biomarker discovery (BH-FDR)" },
];

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function tableRows(value: unknown): Record<string, unknown>[] {
  const rows = asRecord(value)?.["rows"];
  return Array.isArray(rows)
    ? rows.filter((row): row is Record<string, unknown> => asRecord(row) !== null)
    : [];
}

function tableColumns(value: unknown, rows: readonly Record<string, unknown>[]): string[] {
  const columns = asRecord(value)?.["columns"];
  if (Array.isArray(columns)) return columns.filter((column): column is string => typeof column === "string");
  return rows.length ? Object.keys(rows[0] ?? {}) : [];
}

function exportRows(result: CellLineAnalysisResponse): Record<string, unknown>[] {
  if (result.operation === "screen-audit") {
    return [
      ...tableRows(result["audit"]).map((row) => ({ section: "audit", ...row })),
      ...tableRows(result["replicate_variability"]).map((row) => ({ section: "replicate", ...row })),
    ];
  }
  const key = result.operation === "sensitivity-matrix"
    ? "matrix"
    : result.operation === "variable-genes" ? "ranked_genes" : "top_biomarkers";
  return tableRows(result[key]);
}

function finiteCell(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Build only from the backend's collapsed response matrix; null stays a heatmap gap. */
function sensitivityMatrixFigure(result: CellLineAnalysisResponse): StageFigureItem | null {
  if (result.operation !== "sensitivity-matrix") return null;
  const matrix = asRecord(result["matrix"]);
  if (matrix === null) return null;
  const columns = Array.isArray(matrix["columns"])
    ? matrix["columns"].filter((column): column is string => typeof column === "string")
    : [];
  const rows = tableRows(matrix);
  const indexName = typeof matrix["index_name"] === "string" ? matrix["index_name"] : "cell_line";
  if (columns.length === 0 || rows.length === 0) return null;
  const cellLines = rows.map((row, index) => {
    const value = row[indexName];
    return typeof value === "string" || typeof value === "number" ? String(value) : `row ${index + 1}`;
  });
  const values: (number | null)[][] = rows.map((row) =>
    columns.map((column) => finiteCell(row[column])),
  );
  const metric = typeof result["metric"] === "string" ? result["metric"] : "Response";
  const note = [
    "Replicate pairs are median-collapsed by the backend.",
    "Untested cell-line/compound pairs remain missing; no value is imputed.",
    matrix["truncated_rows"] === true || matrix["truncated_columns"] === true
      ? "The backend response is bounded and truncated."
      : null,
  ].filter((item): item is string => item !== null).join(" ");
  const trace: PlotTrace = {
    type: "heatmap",
    name: metric,
    x: columns,
    y: cellLines,
    z: values,
    colorscale: "Viridis",
    hoverongaps: false,
    hovertemplate: "%{y}<br>%{x}: %{z}<extra></extra>",
    colorbar: { title: { text: metric } },
  };
  return {
    id: "cell-line-sensitivity-matrix",
    label: "Cell-line sensitivity matrix",
    description: note,
    plotly: {
      data: [trace],
      layout: {
        title: { text: `${metric} · ${cellLines.length} cell lines × ${columns.length} compounds` },
        xaxis: { title: { text: "Compound" }, automargin: true },
        yaxis: { title: { text: "Cell line" }, automargin: true, autorange: "reversed" },
        margin: { l: 110, r: 35, t: 55, b: 85 },
      },
    },
  };
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) return formatApiErrorDetail(error.detail, error.status);
  return error instanceof Error ? error.message : String(error);
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-xs font-medium text-[var(--color-foreground)]">
      <span>{label}</span>{children}
    </label>
  );
}

export function CellLineAnalysisLane({
  datasets,
  onResult,
}: {
  datasets: readonly DatasetView[];
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  const [operation, setOperation] = useState<CellLineAnalysisOperation>("screen-audit");
  const [screenDatasetId, setScreenDatasetId] = useState("");
  const [expressionDatasetId, setExpressionDatasetId] = useState("");
  const [cellColumn, setCellColumn] = useState("cell_line");
  const [compoundColumn, setCompoundColumn] = useState("compound");
  const [tissueColumn, setTissueColumn] = useState("");
  const [expressionCellColumn, setExpressionCellColumn] = useState("cell_line");
  const [metrics, setMetrics] = useState<string[]>([]);
  const [compounds, setCompounds] = useState<string[]>([]);
  const [metric, setMetric] = useState("");
  const [compound, setCompound] = useState("");
  const [topN, setTopN] = useState("20");
  const [method, setMethod] = useState<"spearman" | "pearson">("spearman");
  const [logTransform, setLogTransform] = useState(true);
  const [zScore, setZScore] = useState(true);
  const [imputeStrategy, setImputeStrategy] = useState<"none" | "median" | "mean">("median");
  const [lowerIsSensitive, setLowerIsSensitive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CellLineAnalysisResponse | null>(null);
  const [screenMetaDatasetId, setScreenMetaDatasetId] = useState<string | null>(null);

  const screenDataset = useMemo(
    () => datasets.find((dataset) => dataset.dataset_id === screenDatasetId) ?? null,
    [datasets, screenDatasetId],
  );
  const expressionDataset = useMemo(
    () => datasets.find((dataset) => dataset.dataset_id === expressionDatasetId) ?? null,
    [datasets, expressionDatasetId],
  );
  const screenColumns = screenDataset?.columns ?? [];
  const expressionColumns = expressionDataset?.columns ?? [];
  const activeCellColumn = screenColumns.includes(cellColumn)
    ? cellColumn
    : (screenColumns.includes("cell_line") ? "cell_line" : (screenColumns[0] ?? ""));
  const activeCompoundColumn = screenColumns.includes(compoundColumn)
    ? compoundColumn
    : (screenColumns.includes("compound") ? "compound" : (screenColumns[1] ?? screenColumns[0] ?? ""));
  const activeTissueColumn = tissueColumn && screenColumns.includes(tissueColumn)
    ? tissueColumn
    : (screenColumns.includes("tissue") ? "tissue" : "");
  const activeExpressionCellColumn = expressionColumns.includes(expressionCellColumn)
    ? expressionCellColumn
    : (expressionColumns.includes("cell_line") ? "cell_line" : (expressionColumns[0] ?? ""));

  function invalidateScreenMapping() {
    setMetrics([]);
    setCompounds([]);
    setMetric("");
    setCompound("");
    setScreenMetaDatasetId(null);
    setResult(null);
    onResult?.(null);
  }

  const canRun =
    operation === "variable-genes"
      ? Boolean(expressionDatasetId)
      : Boolean(screenDatasetId) &&
        (operation === "screen-audit" ||
          (screenMetaDatasetId === screenDatasetId && Boolean(metric) &&
            (operation !== "biomarkers" || Boolean(expressionDatasetId && compound)) &&
            (operation !== "sensitivity-matrix" || Boolean(compound))));

  async function runAnalysis() {
    setBusy(true);
    setError(null);
    try {
      const parsedTopN = Number.parseInt(topN, 10);
      if (!Number.isInteger(parsedTopN) || parsedTopN < 1 || parsedTopN > 500) {
        throw new Error("Top N must be an integer between 1 and 500.");
      }
      const response = await biologyApi.analyze({
        operation,
        ...(operation !== "variable-genes" ? {
          screen_dataset_id: screenDatasetId,
          cell_column: activeCellColumn,
          compound_column: activeCompoundColumn,
          tissue_column: activeTissueColumn || null,
          ...(metrics.length ? { metrics } : {}),
          ...(operation !== "screen-audit" ? { metric, compound, lower_is_sensitive: lowerIsSensitive } : {}),
        } : {}),
        ...(operation === "variable-genes" || operation === "biomarkers"
          ? { expression_dataset_id: expressionDatasetId, expression_cell_column: activeExpressionCellColumn }
          : {}),
        top_n: parsedTopN,
        ...(operation === "biomarkers" ? {
          method,
          log_transform: logTransform,
          z_score: zScore,
          impute_strategy: imputeStrategy,
        } : {}),
      });
      setResult(response);
      if (operation === "screen-audit") {
        const screen = asRecord(response["screen"]);
        const discoveredMetrics = Array.isArray(screen?.["metrics"])
          ? screen["metrics"].filter((value): value is string => typeof value === "string")
          : [];
        const discoveredCompounds = Array.isArray(screen?.["compounds"])
          ? screen["compounds"].filter((value): value is string => typeof value === "string")
          : [];
        setMetrics(discoveredMetrics);
        setCompounds(discoveredCompounds);
        setMetric(discoveredMetrics[0] ?? "");
        setCompound(discoveredCompounds[0] ?? "");
        setScreenMetaDatasetId(screenDatasetId);
      }
      const figure = sensitivityMatrixFigure(response);
      onResult?.({
        title: "Cell-line Biology — " + (OPERATIONS.find((item) => item.value === operation)?.label ?? operation),
        rows: exportRows(response),
        ...(figure === null ? {} : { figures: [figure] }),
      });
    } catch (caught) {
      setResult(null);
      onResult?.(null);
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  const tableSource = result
    ? result[result.operation === "screen-audit" ? "audit"
      : result.operation === "sensitivity-matrix" ? "matrix"
        : result.operation === "variable-genes" ? "ranked_genes" : "top_biomarkers"]
    : null;
  const rows = tableRows(tableSource);
  const columns = result?.operation === "sensitivity-matrix"
    ? [String(asRecord(tableSource)?.["index_name"] ?? "cell_line"), ...tableColumns(tableSource, rows)]
    : tableColumns(tableSource, rows);
  const screenSummary = asRecord(result?.["screen"]);
  const matrixSummary = asRecord(result?.["matrix"]);
  const sensitivityFigure = result === null ? null : sensitivityMatrixFigure(result);

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="text-base">Cell-line Biology — real dataset analysis</CardTitle>
        <CardDescription>
          Audit a registered response screen, inspect sensitivity, rank expression variability, and discover exploratory biomarkers.
          No synthetic screen is substituted for imported data.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Field label="Analysis">
            <select className={CONTROL_CLASS} value={operation} onChange={(event) => { setOperation(event.target.value as CellLineAnalysisOperation); setResult(null); onResult?.(null); }}>
              {OPERATIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </Field>
          {operation !== "variable-genes" && (
            <>
              <Field label="Response screen dataset">
                <select className={CONTROL_CLASS} value={screenDatasetId} onChange={(event) => { setScreenDatasetId(event.target.value); invalidateScreenMapping(); }}>
                  <option value="">Select registered screen</option>
                  {datasets.map((dataset) => <option key={dataset.dataset_id} value={dataset.dataset_id}>{dataset.name}</option>)}
                </select>
              </Field>
              <Field label="Cell-line column">
                <select className={CONTROL_CLASS} value={activeCellColumn} onChange={(event) => { setCellColumn(event.target.value); invalidateScreenMapping(); }} disabled={!screenDataset}>
                  {screenColumns.map((column) => <option key={column} value={column}>{column}</option>)}
                </select>
              </Field>
              <Field label="Compound column">
                <select className={CONTROL_CLASS} value={activeCompoundColumn} onChange={(event) => { setCompoundColumn(event.target.value); invalidateScreenMapping(); }} disabled={!screenDataset}>
                  {screenColumns.map((column) => <option key={column} value={column}>{column}</option>)}
                </select>
              </Field>
              <Field label="Tissue / lineage column (optional)">
                <select className={CONTROL_CLASS} value={activeTissueColumn || "__none"} onChange={(event) => { setTissueColumn(event.target.value === "__none" ? "" : event.target.value); invalidateScreenMapping(); }} disabled={!screenDataset}>
                  <option value="__none">Not provided</option>
                  {screenColumns.map((column) => <option key={column} value={column}>{column}</option>)}
                </select>
              </Field>
            </>
          )}
          {(operation === "variable-genes" || operation === "biomarkers") && (
            <>
              <Field label="Expression dataset">
                <select className={CONTROL_CLASS} value={expressionDatasetId} onChange={(event) => { setExpressionDatasetId(event.target.value); setResult(null); onResult?.(null); }}>
                  <option value="">Select expression dataset</option>
                  {datasets.map((dataset) => <option key={dataset.dataset_id} value={dataset.dataset_id}>{dataset.name}</option>)}
                </select>
              </Field>
              <Field label="Expression cell-line column">
                <select className={CONTROL_CLASS} value={activeExpressionCellColumn} onChange={(event) => { setExpressionCellColumn(event.target.value); setResult(null); onResult?.(null); }} disabled={!expressionDataset}>
                  {expressionColumns.map((column) => <option key={column} value={column}>{column}</option>)}
                </select>
              </Field>
            </>
          )}
          {(operation === "sensitivity-matrix" || operation === "biomarkers") && (
            <>
              <Field label="Response metric">
                <select className={CONTROL_CLASS} value={metric} onChange={(event) => setMetric(event.target.value)} disabled={screenMetaDatasetId !== screenDatasetId || metrics.length === 0}>
                  <option value="">Run screen audit first</option>
                  {metrics.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </Field>
              <Field label="Compound">
                <select className={CONTROL_CLASS} value={compound} onChange={(event) => setCompound(event.target.value)} disabled={screenMetaDatasetId !== screenDatasetId || compounds.length === 0}>
                  <option value="">Run screen audit first</option>
                  {compounds.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </Field>
            </>
          )}
          <Field label="Top N genes / biomarkers">
            <input className={CONTROL_CLASS} type="number" min={1} max={500} value={topN} onChange={(event) => setTopN(event.target.value)} />
          </Field>
          {operation === "biomarkers" && (
            <>
              <Field label="Correlation method">
                <select className={CONTROL_CLASS} value={method} onChange={(event) => setMethod(event.target.value as "spearman" | "pearson")}>
                  <option value="spearman">Spearman</option>
                  <option value="pearson">Pearson</option>
                </select>
              </Field>
              <Field label="Missing expression values">
                <select className={CONTROL_CLASS} value={imputeStrategy} onChange={(event) => setImputeStrategy(event.target.value as "none" | "median" | "mean")}>
                  <option value="none">Leave missing</option>
                  <option value="median">Per-gene median</option>
                  <option value="mean">Per-gene mean</option>
                </select>
              </Field>
            </>
          )}
        </div>
        {(operation === "biomarkers" || operation === "sensitivity-matrix") && (
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2">
              <input className={CHECK_CLASS} type="checkbox" checked={lowerIsSensitive} onChange={(event) => setLowerIsSensitive(event.target.checked)} />
              Lower metric values mean greater sensitivity
            </label>
            {operation === "biomarkers" && (
              <>
                <label className="flex items-center gap-2"><input className={CHECK_CLASS} type="checkbox" checked={logTransform} onChange={(event) => setLogTransform(event.target.checked)} />Apply log2(x + 1)</label>
                <label className="flex items-center gap-2"><input className={CHECK_CLASS} type="checkbox" checked={zScore} onChange={(event) => setZScore(event.target.checked)} />Per-gene z-score</label>
              </>
            )}
          </div>
        )}
        {operation === "screen-audit" && screenMetaDatasetId === screenDatasetId && metrics.length > 0 && (
          <p className="text-xs text-[var(--color-muted-foreground)]">Discovered {metrics.length} response metric(s) and {compounds.length} compound(s). Select another analysis to continue.</p>
        )}
        {operation !== "screen-audit" && operation !== "variable-genes" && screenMetaDatasetId !== screenDatasetId && (
          <p className="text-xs text-[var(--color-muted-foreground)]">Run Screen audit once for the selected dataset to discover its metrics and compounds.</p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void runAnalysis()} disabled={busy || !canRun}>
            {busy ? "Analyzing…" : operation === "screen-audit" ? "Audit response screen" : "Run cell-line analysis"}
          </Button>
          <span className="text-xs text-[var(--color-muted-foreground)]">Source datasets are read-only. Results use the existing ML stage visualization and download pipeline.</span>
        </div>
        {error && <div role="alert" className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm">{error}</div>}
        {screenSummary && (
          <div className="grid gap-2 text-xs sm:grid-cols-3">
            <div className="rounded-md border p-2">Cell lines: <strong>{String(screenSummary["n_cell_lines"] ?? "—")}</strong></div>
            <div className="rounded-md border p-2">Compounds: <strong>{String(screenSummary["n_compounds"] ?? "—")}</strong></div>
            <div className="rounded-md border p-2">Pairs: <strong>{String(screenSummary["n_pairs"] ?? "—")}</strong></div>
          </div>
        )}
        {matrixSummary && <p className="text-xs text-[var(--color-muted-foreground)]">Matrix: {String(matrixSummary["n_cell_lines"] ?? "—")} cell lines × {String(matrixSummary["n_compounds"] ?? "—")} compounds.</p>}
        {sensitivityFigure?.plotly !== undefined ? (
          <div className="rounded-md border border-[var(--color-border)] p-2">
            <PlotlyFigure
              data={sensitivityFigure.plotly.data}
              layout={sensitivityFigure.plotly.layout}
              height={Math.min(620, Math.max(320, rows.length * 18 + 120))}
              ariaLabel="Cell-line response sensitivity heatmap; missing pairs are shown as gaps"
            />
            <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">{sensitivityFigure.description}</p>
          </div>
        ) : null}
        {result && (
          <div className="overflow-x-auto rounded-md border">
            <div className="border-b bg-muted/30 px-3 py-2 text-xs font-semibold">
              {result.operation === "screen-audit" ? "Screen quality issues" : result.operation === "sensitivity-matrix" ? "Cell-line response matrix" : result.operation === "variable-genes" ? "Top variable genes" : "Top biomarker associations"}
            </div>
            {rows.length === 0 ? <p className="p-3 text-xs text-[var(--color-muted-foreground)]">No rows were returned.</p> : (
              <table className="w-full min-w-[520px] text-xs">
                <thead><tr>{columns.map((column) => <th key={column} className="border-b px-3 py-2 text-left font-medium">{column}</th>)}</tr></thead>
                <tbody>{rows.slice(0, 30).map((row, index) => <tr key={index} className="border-b last:border-0">{columns.map((column) => <td key={column} className="px-3 py-2 align-top">{String(row[column] ?? "—")}</td>)}</tr>)}</tbody>
              </table>
            )}
          </div>
        )}
        {result && <p className="text-[11px] text-[var(--color-muted-foreground)]">{typeof result["note"] === "string" ? result["note"] : "Analysis completed from the selected registered datasets."}</p>}
      </CardContent>
    </Card>
  );
}

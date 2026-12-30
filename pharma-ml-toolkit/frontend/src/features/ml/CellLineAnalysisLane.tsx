import { useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError, formatApiErrorDetail } from "@/services/api/client";
import { biologyApi, type CellLineAnalysisOperation, type CellLineAnalysisResponse } from "@/services/biology/client";
import type { DatasetView } from "@/services/datasets/client";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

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

  function invalidateScreenMapping() {
    setMetrics([]);
    setCompounds([]);
    setMetric("");
    setCompound("");
    setScreenMetaDatasetId(null);
    setResult(null);
    onResult?.(null);
  }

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
      onResult?.({
        title: "Cell-line Biology — " + (OPERATIONS.find((item) => item.value === operation)?.label ?? operation),
        rows: exportRows(response),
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
            <Select value={operation} onValueChange={(value) => { setOperation(value as CellLineAnalysisOperation); setResult(null); onResult?.(null); }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{OPERATIONS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          {operation !== "variable-genes" && (
            <>
              <Field label="Response screen dataset">
                <Select value={screenDatasetId} onValueChange={(value) => { setScreenDatasetId(value); invalidateScreenMapping(); }}>
                  <SelectTrigger><SelectValue placeholder="Select registered screen" /></SelectTrigger>
                  <SelectContent>{datasets.map((dataset) => <SelectItem key={dataset.dataset_id} value={dataset.dataset_id}>{dataset.name}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Cell-line column">
                <Select value={activeCellColumn} onValueChange={(value) => { setCellColumn(value); invalidateScreenMapping(); }} disabled={!screenDataset}>
                  <SelectTrigger><SelectValue placeholder="Select cell-line column" /></SelectTrigger>
                  <SelectContent>{screenColumns.map((column) => <SelectItem key={column} value={column}>{column}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Compound column">
                <Select value={activeCompoundColumn} onValueChange={(value) => { setCompoundColumn(value); invalidateScreenMapping(); }} disabled={!screenDataset}>
                  <SelectTrigger><SelectValue placeholder="Select compound column" /></SelectTrigger>
                  <SelectContent>{screenColumns.map((column) => <SelectItem key={column} value={column}>{column}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Tissue / lineage column (optional)">
                <Select value={activeTissueColumn || "__none"} onValueChange={(value) => { setTissueColumn(value === "__none" ? "" : value); invalidateScreenMapping(); }} disabled={!screenDataset}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">Not provided</SelectItem>
                    {screenColumns.map((column) => <SelectItem key={column} value={column}>{column}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            </>
          )}
          {(operation === "variable-genes" || operation === "biomarkers") && (
            <>
              <Field label="Expression dataset">
                <Select value={expressionDatasetId} onValueChange={(value) => { setExpressionDatasetId(value); setResult(null); onResult?.(null); }}>
                  <SelectTrigger><SelectValue placeholder="Select expression dataset" /></SelectTrigger>
                  <SelectContent>{datasets.map((dataset) => <SelectItem key={dataset.dataset_id} value={dataset.dataset_id}>{dataset.name}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Expression cell-line column">
                <Select value={activeExpressionCellColumn} onValueChange={(value) => { setExpressionCellColumn(value); setResult(null); onResult?.(null); }} disabled={!expressionDataset}>
                  <SelectTrigger><SelectValue placeholder="Select cell-line column" /></SelectTrigger>
                  <SelectContent>{expressionColumns.map((column) => <SelectItem key={column} value={column}>{column}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            </>
          )}
          {(operation === "sensitivity-matrix" || operation === "biomarkers") && (
            <>
              <Field label="Response metric">
                <Select value={metric} onValueChange={setMetric} disabled={screenMetaDatasetId !== screenDatasetId || metrics.length === 0}>
                  <SelectTrigger><SelectValue placeholder="Run screen audit first" /></SelectTrigger>
                  <SelectContent>{metrics.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Compound">
                <Select value={compound} onValueChange={setCompound} disabled={screenMetaDatasetId !== screenDatasetId || compounds.length === 0}>
                  <SelectTrigger><SelectValue placeholder="Run screen audit first" /></SelectTrigger>
                  <SelectContent>{compounds.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            </>
          )}
          <Field label="Top N genes / biomarkers">
            <Input type="number" min={1} max={500} value={topN} onChange={(event) => setTopN(event.target.value)} />
          </Field>
          {operation === "biomarkers" && (
            <>
              <Field label="Correlation method">
                <Select value={method} onValueChange={(value) => setMethod(value as "spearman" | "pearson")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="spearman">Spearman</SelectItem><SelectItem value="pearson">Pearson</SelectItem></SelectContent>
                </Select>
              </Field>
              <Field label="Missing expression values">
                <Select value={imputeStrategy} onValueChange={(value) => setImputeStrategy(value as "none" | "median" | "mean")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">Leave missing</SelectItem><SelectItem value="median">Per-gene median</SelectItem><SelectItem value="mean">Per-gene mean</SelectItem></SelectContent>
                </Select>
              </Field>
            </>
          )}
        </div>
        {(operation === "biomarkers" || operation === "sensitivity-matrix") && (
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={lowerIsSensitive} onChange={(event) => setLowerIsSensitive(event.target.checked)} />
              Lower metric values mean greater sensitivity
            </label>
            {operation === "biomarkers" && (
              <>
                <label className="flex items-center gap-2"><input type="checkbox" checked={logTransform} onChange={(event) => setLogTransform(event.target.checked)} />Apply log2(x + 1)</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={zScore} onChange={(event) => setZScore(event.target.checked)} />Per-gene z-score</label>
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

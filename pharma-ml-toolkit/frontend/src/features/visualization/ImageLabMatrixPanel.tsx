import { useEffect, useMemo, useRef, useState } from "react";
import { Grid3X3, MousePointer2, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import type { DatasetView } from "@/services/datasets/client";
import {
  imageLabApi,
  type ImageLabMatrixResponse,
} from "@/services/visualization/imageLab";

const INPUT_CLASS =
  "mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]";
const LABEL_CLASS =
  "block min-w-0 text-xs font-medium text-[var(--color-muted-foreground)]";

interface RoiBounds {
  readonly rowStart: number;
  readonly rowEnd: number;
  readonly columnStart: number;
  readonly columnEnd: number;
}

interface RoiStatistics {
  readonly rows: number;
  readonly columns: number;
  readonly cells: number;
  readonly missing: number;
  readonly mean: number | null;
  readonly standardDeviation: number | null;
  readonly minimum: number | null;
  readonly maximum: number | null;
}

function parseBound(value: string, label: string): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }
  return number;
}

function roiStatistics(
  result: ImageLabMatrixResponse,
  bounds: RoiBounds,
): RoiStatistics {
  const values: number[] = [];
  let missing = 0;
  const rowEnd = Math.min(bounds.rowEnd, result.n_rows);
  const columnEnd = Math.min(bounds.columnEnd, result.n_columns);
  for (let row = bounds.rowStart; row < rowEnd; row += 1) {
    for (let column = bounds.columnStart; column < columnEnd; column += 1) {
      const value = result.matrix[row]?.[column];
      if (value === null || value === undefined || !Number.isFinite(value)) {
        missing += 1;
      } else {
        values.push(value);
      }
    }
  }
  if (values.length === 0) {
    return {
      rows: Math.max(0, rowEnd - bounds.rowStart),
      columns: Math.max(0, columnEnd - bounds.columnStart),
      cells: Math.max(0, rowEnd - bounds.rowStart) * Math.max(0, columnEnd - bounds.columnStart),
      missing,
      mean: null,
      standardDeviation: null,
      minimum: null,
      maximum: null,
    };
  }
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return {
    rows: Math.max(0, rowEnd - bounds.rowStart),
    columns: Math.max(0, columnEnd - bounds.columnStart),
    cells: Math.max(0, rowEnd - bounds.rowStart) * Math.max(0, columnEnd - bounds.columnStart),
    missing,
    mean,
    standardDeviation: Math.sqrt(variance),
    minimum: Math.min(...values),
    maximum: Math.max(...values),
  };
}

function numberText(value: number | null): string {
  return value === null || !Number.isFinite(value) ? "—" : value.toFixed(5);
}

export function ImageLabMatrixPanel({
  selected,
  onResult,
}: {
  readonly selected: DatasetView | null;
  readonly onResult: (result: StageResultPayload | null) => void;
}) {
  const [selectedColumns, setSelectedColumns] = useState<readonly string[]>([]);
  const [rowLabel, setRowLabel] = useState("");
  const [standardize, setStandardize] = useState(false);
  const [matrix, setMatrix] = useState<ImageLabMatrixResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rowStartText, setRowStartText] = useState("0");
  const [rowEndText, setRowEndText] = useState("0");
  const [columnStartText, setColumnStartText] = useState("0");
  const [columnEndText, setColumnEndText] = useState("0");
  const [selectedCell, setSelectedCell] = useState<{
    readonly row: number;
    readonly column: number;
    readonly value: number | null;
  } | null>(null);
  const datasetIdRef = useRef(selected?.dataset_id ?? null);
  const datasetColumns = selected?.columns ?? [];

  useEffect(() => {
    datasetIdRef.current = selected?.dataset_id ?? null;
    setMatrix(null);
    setSelectedColumns([]);
    setRowLabel("");
    setSelectedCell(null);
    setError(null);
    onResult(null);
  }, [selected?.dataset_id, onResult]);

  const bounds = useMemo<RoiBounds>(() => ({
    rowStart: Number(rowStartText),
    rowEnd: Number(rowEndText),
    columnStart: Number(columnStartText),
    columnEnd: Number(columnEndText),
  }), [rowStartText, rowEndText, columnStartText, columnEndText]);

  const canComputeRoi =
    matrix !== null &&
    Number.isInteger(bounds.rowStart) &&
    Number.isInteger(bounds.rowEnd) &&
    Number.isInteger(bounds.columnStart) &&
    Number.isInteger(bounds.columnEnd) &&
    bounds.rowStart >= 0 &&
    bounds.columnStart >= 0 &&
    bounds.rowEnd > bounds.rowStart &&
    bounds.columnEnd > bounds.columnStart &&
    bounds.rowEnd <= matrix.n_rows &&
    bounds.columnEnd <= matrix.n_columns;

  const roi = useMemo(
    () => matrix !== null && canComputeRoi ? roiStatistics(matrix, bounds) : null,
    [matrix, bounds, canComputeRoi],
  );

  const runMatrix = async () => {
    if (selected === null) {
      setError("Select a registered dataset first.");
      return;
    }
    if (selectedColumns.length < 2) {
      setError("Select at least two numeric columns.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await imageLabApi.matrix({
        dataset_id: selected.dataset_id,
        columns: selectedColumns,
        row_label: rowLabel || null,
        row_limit: 200,
        standardize,
      });
      if (datasetIdRef.current !== selected.dataset_id) return;
      setMatrix(response);
      setRowStartText("0");
      setRowEndText(String(response.n_rows));
      setColumnStartText("0");
      setColumnEndText(String(response.n_columns));
      setSelectedCell(null);
    } catch (caught) {
      setMatrix(null);
      setError(caught instanceof Error ? caught.message : String(caught));
      onResult(null);
    } finally {
      setBusy(false);
    }
  };

  const matrixRows = useMemo<Record<string, unknown>[]>(() => {
    if (matrix === null) return [];
    const rows: Record<string, unknown>[] = [];
    for (let row = 0; row < matrix.n_rows; row += 1) {
      for (let column = 0; column < matrix.n_columns; column += 1) {
        rows.push({
          dataset_id: matrix.dataset_id,
          row_index: row,
          row_label: matrix.row_labels[row] ?? String(row),
          column_index: column,
          column: matrix.columns[column] ?? String(column),
          value: matrix.matrix[row]?.[column] ?? null,
        });
      }
    }
    if (roi !== null) {
      rows.push({
        section: "ROI summary",
        row_start_inclusive: bounds.rowStart,
        row_end_exclusive: bounds.rowEnd,
        column_start_inclusive: bounds.columnStart,
        column_end_exclusive: bounds.columnEnd,
        rows: roi.rows,
        columns: roi.columns,
        cells: roi.cells,
        missing_cells: roi.missing,
        finite_mean: roi.mean,
        finite_standard_deviation: roi.standardDeviation,
        minimum: roi.minimum,
        maximum: roi.maximum,
      });
    }
    return rows;
  }, [matrix, roi, bounds]);

  useEffect(() => {
    if (matrix === null || matrixRows.length === 0) {
      onResult(null);
      return;
    }
    const heatmap = {
      id: "image-lab-matrix-heatmap",
      label: "Dataset matrix heatmap",
      description: "The bounded numeric matrix returned by the registered-dataset Image Lab endpoint.",
      plotly: {
        data: [{
          type: "heatmap",
          x: [...matrix.columns],
          y: [...matrix.row_labels],
          z: matrix.matrix.map((row) => row.map((value) => value ?? Number.NaN)),
          customdata: matrix.matrix.map((row, rowIndex) =>
            row.map((value, columnIndex) => ({
              row: rowIndex,
              column: columnIndex,
              row_label: matrix.row_labels[rowIndex] ?? String(rowIndex),
              column_label: matrix.columns[columnIndex] ?? String(columnIndex),
              value,
            })),
          ),
          hovertemplate: "%{customdata.row_label}<br>%{customdata.column_label}: %{customdata.value}<extra></extra>",
          colorscale: "Viridis",
          colorbar: { title: { text: matrix.standardization === "none" ? "Value" : "Z-score" } },
        }],
        layout: {
          title: { text: `${matrix.dataset_name} — numeric matrix` },
          xaxis: { title: { text: "Selected numeric columns" } },
          yaxis: { title: { text: "Dataset rows" }, autorange: "reversed" },
          margin: { l: 110, r: 30, t: 55, b: 80 },
        },
      },
    };
    onResult({
      title: "Image Lab matrix and ROI",
      rows: matrixRows,
      figures: [heatmap],
    });
  }, [matrix, matrixRows, onResult]);

  const onCellSelect = (point: { readonly customdata: unknown }) => {
    const data = point.customdata;
    if (typeof data !== "object" || data === null || Array.isArray(data)) return;
    const entry = data as Record<string, unknown>;
    if (
      typeof entry["row"] !== "number" ||
      typeof entry["column"] !== "number"
    ) return;
    setSelectedCell({
      row: entry["row"],
      column: entry["column"],
      value: typeof entry["value"] === "number" ? entry["value"] : null,
    });
  };

  const toggleColumn = (name: string, checked: boolean) => {
    setSelectedColumns((current) =>
      checked
        ? [...current, name].slice(0, 40)
        : current.filter((entry) => entry !== name),
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Grid3X3 aria-hidden className="h-4 w-4" />
          Image Lab — matrix explorer and ROI
        </CardTitle>
        <CardDescription>
          Build a heatmap from selected numeric columns in the registered dataset, click a cell to inspect it, and calculate descriptive statistics over a rectangular region of interest. Similarity/fingerprint matrices remain in Datasets → Similarity.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {selected === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Choose a registered dataset in the Visualization Variables stage, then return to Inspect.
          </p>
        ) : (
          <>
            <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/20 px-3 py-2 text-xs text-[var(--color-muted-foreground)]">
              Source: <strong className="text-[var(--color-foreground)]">{selected.name}</strong> · {selected.shape[0].toLocaleString()} rows × {selected.shape[1]} columns
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <fieldset className="min-w-0 rounded-md border border-[var(--color-border)] p-3">
                <legend className="px-1 text-xs font-semibold">Numeric columns (2–40)</legend>
                <div className="grid max-h-48 gap-2 overflow-auto sm:grid-cols-2">
                  {datasetColumns.map((name) => {
                    const disabled = selected.categorical_columns.includes(name) || selected.dropped_columns.includes(name);
                    return (
                      <label key={name} className="flex min-w-0 items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={selectedColumns.includes(name)}
                          disabled={disabled}
                          onChange={(event) => toggleColumn(name, event.target.checked)}
                        />
                        <span className="truncate">{name}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <div className="space-y-3">
                <label className={LABEL_CLASS}>Row identity column (optional)
                  <select className={INPUT_CLASS} value={rowLabel} onChange={(event) => setRowLabel(event.target.value)}>
                    <option value="">Use original dataset index</option>
                    {datasetColumns.map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={standardize} onChange={(event) => setStandardize(event.target.checked)} />
                  Z-score standardize each selected column
                </label>
                <Button size="sm" onClick={() => void runMatrix()} disabled={busy || selectedColumns.length < 2}>
                  <RefreshCw aria-hidden className="h-3.5 w-3.5" />
                  {busy ? "Loading matrix…" : "Build matrix"}
                </Button>
              </div>
            </div>
          </>
        )}
        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/5 px-3 py-2 text-sm text-[var(--color-destructive)]">
            {error}
          </div>
        ) : null}
        {matrix !== null ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 text-xs text-[var(--color-muted-foreground)]">
              <span>{matrix.n_rows} rows × {matrix.n_columns} columns</span>
              <span>{matrix.missing_cells} missing cells</span>
              <span>{matrix.truncated ? `First ${matrix.n_rows} of ${matrix.source_rows} rows` : "All rows included"}</span>
              <span>{matrix.standardization}</span>
            </div>
            {matrix.notes.map((note) => <p key={note} className="text-xs text-[var(--color-muted-foreground)]">{note}</p>)}
            <div className="rounded-md border border-[var(--color-border)] p-2">
              <PlotlyFigure
                data={[{
                  type: "heatmap",
                  x: [...matrix.columns],
                  y: [...matrix.row_labels],
                  z: matrix.matrix.map((row) => row.map((value) => value ?? Number.NaN)),
                  customdata: matrix.matrix.map((row, rowIndex) =>
                    row.map((value, columnIndex) => ({
                      row: rowIndex,
                      column: columnIndex,
                      row_label: matrix.row_labels[rowIndex] ?? String(rowIndex),
                      column_label: matrix.columns[columnIndex] ?? String(columnIndex),
                      value,
                    })),
                  ),
                  hovertemplate: "%{customdata.row_label}<br>%{customdata.column_label}: %{customdata.value}<extra></extra>",
                  colorscale: "Viridis",
                }]}
                height={Math.min(620, Math.max(320, matrix.n_rows * 13 + 120))}
                ariaLabel="Image Lab numeric dataset heatmap; click a cell to inspect its value"
                layout={{
                  title: { text: `${matrix.dataset_name} — ${matrix.standardization}` },
                  xaxis: { title: { text: "Selected numeric columns" } },
                  yaxis: { title: { text: "Dataset rows" }, autorange: "reversed" },
                  margin: { l: 120, r: 30, t: 55, b: 80 },
                }}
                onPointSelect={onCellSelect}
              />
            </div>
            {selectedCell !== null ? (
              <div role="status" className="flex items-center gap-2 rounded-md border border-[var(--color-border)] px-3 py-2 text-xs">
                <MousePointer2 aria-hidden className="h-3.5 w-3.5" />
                Cell: row {selectedCell.row} · column {selectedCell.column} · value {numberText(selectedCell.value)}
              </div>
            ) : null}
            <div className="rounded-md border border-[var(--color-border)] p-3">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold">Region of interest (ROI)</div>
              <p className="mb-3 text-xs text-[var(--color-muted-foreground)]">
                Coordinates are zero-based and half-open: start is included, end is excluded. Empty or out-of-range regions are not summarized.
              </p>
              <div className="grid gap-3 sm:grid-cols-4">
                {([
                  ["Row start", rowStartText, setRowStartText],
                  ["Row end (exclusive)", rowEndText, setRowEndText],
                  ["Column start", columnStartText, setColumnStartText],
                  ["Column end (exclusive)", columnEndText, setColumnEndText],
                ] as const).map(([label, value, setter]) => (
                  <label key={label} className={LABEL_CLASS}>{label}
                    <input className={INPUT_CLASS} inputMode="numeric" value={value} onChange={(event) => setter(event.target.value)} />
                  </label>
                ))}
              </div>
              {canComputeRoi && roi !== null ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-4">
                  {([
                    ["Finite cells", String(roi.cells - roi.missing)],
                    ["Missing cells", String(roi.missing)],
                    ["Mean", numberText(roi.mean)],
                    ["SD", numberText(roi.standardDeviation)],
                    ["Minimum", numberText(roi.minimum)],
                    ["Maximum", numberText(roi.maximum)],
                  ] as const).map(([label, value]) => (
                    <div key={label} className="rounded-md bg-[var(--color-muted)]/25 px-3 py-2">
                      <p className="text-[10px] text-[var(--color-muted-foreground)]">{label}</p>
                      <p className="mt-1 font-mono text-sm">{value}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p role="alert" className="mt-3 text-xs text-[var(--color-destructive)]">
                  ROI bounds must be integer coordinates inside the returned matrix, with end greater than start.
                </p>
              )}
            </div>
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => {
                setRowStartText("0");
                setRowEndText(String(matrix.n_rows));
                setColumnStartText("0");
                setColumnEndText(String(matrix.n_columns));
              }}>
                Reset ROI to full matrix
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

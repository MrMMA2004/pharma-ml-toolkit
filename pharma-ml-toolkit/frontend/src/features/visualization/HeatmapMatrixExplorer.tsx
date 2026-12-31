import { useEffect, useMemo, useRef, useState } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import type { PlotTrace } from "@/components/charts/PlotlyFigure";
import {
  histogramForMatrix,
  MATRIX_MAX_TEXT_CHARS,
  normalizeRegion,
  parseNumericMatrix,
  rowsForRegion,
  statisticsForRegion,
  type MatrixRegion,
  type NumericMatrix,
} from "@/features/visualization/heatmapMatrix";

type ColourMap = "viridis" | "plasma" | "magma" | "inferno" | "grayscale";

const SAMPLE_MATRIX = [
  "compound,A1,A2,A3,A4,A5,A6",
  "aspirin,0.91,0.82,0.41,0.28,0.35,0.17",
  "ibuprofen,0.88,0.79,0.38,0.31,0.42,0.22",
  "caffeine,0.34,0.45,0.92,0.81,0.27,0.55",
  "paracetamol,0.76,0.68,0.29,0.64,0.48,0.33",
  "naproxen,0.84,0.77,0.44,0.26,0.39,0.61",
  "salicylic,0.72,0.66,0.37,0.58,0.71,0.25",
].join("\n");

const COLOUR_STOPS: Record<ColourMap, readonly (readonly [number, number, number])[]> = {
  viridis: [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]],
  plasma: [[13, 8, 135], [126, 3, 168], [204, 71, 120], [248, 149, 64], [240, 249, 33]],
  magma: [[0, 0, 4], [81, 18, 124], [183, 55, 121], [252, 137, 97], [252, 253, 191]],
  inferno: [[0, 0, 4], [87, 16, 110], [188, 55, 84], [249, 142, 9], [252, 255, 164]],
  grayscale: [[24, 24, 27], [80, 80, 86], [140, 140, 146], [200, 200, 205], [250, 250, 252]],
};

function colourMapGradient(map: ColourMap): string {
  const stops = COLOUR_STOPS[map].map(([red, green, blue], index, all) => {
    const percentage = (index / Math.max(1, all.length - 1)) * 100;
    return `rgb(${red}, ${green}, ${blue}) ${percentage}%`;
  });
  return `linear-gradient(to right, ${stops.join(", ")})`;
}

function colourAt(value: number, minimum: number, maximum: number, map: ColourMap): string {
  const scale = COLOUR_STOPS[map];
  const fraction = Math.max(
    0,
    Math.min(1, maximum === minimum ? 0.5 : (value - minimum) / (maximum - minimum)),
  );
  const position = fraction * (scale.length - 1);
  const index = Math.min(scale.length - 2, Math.floor(position));
  const local = position - index;
  const from = scale[index] ?? [0, 0, 0];
  const to = scale[index + 1] ?? from;
  return `rgb(${Math.round(from[0] + (to[0] - from[0]) * local)}, ${Math.round(from[1] + (to[1] - from[1]) * local)}, ${Math.round(from[2] + (to[2] - from[2]) * local)})`;
}

function finiteBounds(matrix: NumericMatrix): { minimum: number; maximum: number } {
  const values = matrix.values.flatMap((row) =>
    row.filter((value): value is number => value !== null),
  );
  return values.length === 0
    ? { minimum: 0, maximum: 1 }
    : { minimum: Math.min(...values), maximum: Math.max(...values) };
}

function integerInput(value: string, maximum: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed)
    ? Math.max(1, Math.min(maximum, parsed)) - 1
    : 0;
}

function formatNumber(value: number | null): string {
  return value === null
    ? "—"
    : value.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function matrixPayload(
  matrix: NumericMatrix,
  region: MatrixRegion,
  map: ColourMap,
): StageResultPayload {
  const normalized = normalizeRegion(region, matrix.nRows, matrix.nColumns);
  const stats = statisticsForRegion(matrix, normalized);
  const histogram = histogramForMatrix(matrix, 10);
  const bounds = finiteBounds(matrix);
  const rows: Array<Record<string, unknown>> = [
    {
      section: "heatmap matrix",
      rows: matrix.nRows,
      columns: matrix.nColumns,
      non_missing_cells: matrix.nonMissing,
      colormap: map,
    },
    {
      section: "region of interest",
      row_start: normalized.rowStart + 1,
      row_end: normalized.rowEnd + 1,
      column_start: normalized.columnStart + 1,
      column_end: normalized.columnEnd + 1,
      count: stats.count,
      missing_cells: stats.missing,
      mean: stats.mean,
      median: stats.median,
      minimum: stats.minimum,
      maximum: stats.maximum,
      population_sd: stats.standardDeviation,
    },
    ...rowsForRegion(matrix, normalized),
  ];
  const heatmapTrace: PlotTrace = {
    type: "heatmap",
    name: "Numeric matrix",
    x: matrix.columnLabels,
    y: matrix.rowLabels,
    z: matrix.values,
    zmin: bounds.minimum,
    zmax: bounds.maximum,
    colorscale: map === "grayscale" ? "Greys" : map.charAt(0).toUpperCase() + map.slice(1),
    hoverongaps: false,
    hovertemplate: "%{y} · %{x}: %{z}<extra></extra>",
    colorbar: { title: { text: "Value" } },
  };
  const histogramTrace: PlotTrace = {
    type: "bar",
    name: "Value count",
    x: histogram.labels,
    y: histogram.counts,
    marker: { color: "var(--chart-1)" },
    hovertemplate: "%{x}: %{y} value(s)<extra></extra>",
  };
  return {
    title: "Free-form heatmap and ROI analysis",
    rows,
    figures: [
      {
        id: "freeform-heatmap-matrix",
        label: "Numeric matrix heatmap",
        description: "Heatmap of the complete pasted matrix. Missing values remain gaps; no cell is silently replaced with zero.",
        plotly: {
          data: [heatmapTrace],
          layout: {
            xaxis: { title: { text: "Column" }, automargin: true },
            yaxis: { title: { text: "Row" }, automargin: true, autorange: "reversed" },
            margin: { l: 90, r: 30, t: 35, b: 80 },
          },
        },
      },
      {
        id: "freeform-heatmap-histogram",
        label: "Matrix value histogram",
        description: "Ten-bin histogram over all non-missing values in the pasted matrix.",
        plotly: {
          data: [histogramTrace],
          layout: {
            xaxis: { title: { text: "Value interval" } },
            yaxis: { title: { text: "Cell count" } },
            margin: { l: 55, r: 20, t: 35, b: 65 },
          },
        },
      },
    ],
  };
}

function NumberInput({
  label,
  value,
  maximum,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly maximum: number;
  readonly onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[11px]">
      <span className="text-[var(--color-muted-foreground)]">{label} (1–{maximum})</span>
      <input
        aria-label={label}
        type="number"
        min={1}
        max={maximum}
        step={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
      />
    </label>
  );
}

export function HeatmapMatrixExplorer({
  onResult,
}: {
  readonly onResult?: (payload: StageResultPayload | null) => void;
}) {
  const [matrixText, setMatrixText] = useState(SAMPLE_MATRIX);
  const [fileError, setFileError] = useState<string | null>(null);
  const [colourMap, setColourMap] = useState<ColourMap>("viridis");
  const [hover, setHover] = useState<{ row: number; column: number } | null>(null);
  const [drag, setDrag] = useState<{ rowStart: number; columnStart: number; rowEnd: number; columnEnd: number } | null>(null);
  const [regionText, setRegionText] = useState({
    rowStart: "1",
    rowEnd: "3",
    columnStart: "1",
    columnEnd: "3",
  });
  const dragRef = useRef(false);

  const parsed = useMemo(() => {
    try {
      return { matrix: parseNumericMatrix(matrixText), error: null as string | null };
    } catch (caught) {
      return {
        matrix: null,
        error: caught instanceof Error ? caught.message : "The matrix could not be parsed.",
      };
    }
  }, [matrixText]);
  const matrix = parsed.matrix;
  const bounds = useMemo(
    () => matrix === null ? { minimum: 0, maximum: 1 } : finiteBounds(matrix),
    [matrix],
  );

  const region = useMemo<MatrixRegion>(() => {
    if (matrix === null) {
      return { rowStart: 0, rowEnd: 0, columnStart: 0, columnEnd: 0 };
    }
    const rowStart = integerInput(regionText.rowStart, matrix.nRows);
    const rowEnd = integerInput(regionText.rowEnd, matrix.nRows);
    const columnStart = integerInput(regionText.columnStart, matrix.nColumns);
    const columnEnd = integerInput(regionText.columnEnd, matrix.nColumns);
    return normalizeRegion(
      { rowStart, rowEnd, columnStart, columnEnd },
      matrix.nRows,
      matrix.nColumns,
    );
  }, [matrix, regionText]);

  const previewRegion = useMemo(
    () =>
      drag === null || matrix === null
        ? region
        : normalizeRegion(drag, matrix.nRows, matrix.nColumns),
    [drag, matrix, region],
  );
  const stats = useMemo(
    () => matrix === null ? null : statisticsForRegion(matrix, region),
    [matrix, region],
  );
  const histogram = useMemo(
    () => matrix === null ? null : histogramForMatrix(matrix, 10),
    [matrix],
  );

  useEffect(() => {
    if (matrix === null) {
      onResult?.(null);
      return;
    }
    onResult?.(matrixPayload(matrix, region, colourMap));
  }, [matrix, region, colourMap, onResult]);

  const finishDrag = () => {
    if (drag === null || matrix === null) {
      dragRef.current = false;
      setDrag(null);
      return;
    }
    const next = normalizeRegion(drag, matrix.nRows, matrix.nColumns);
    setRegionText({
      rowStart: String(next.rowStart + 1),
      rowEnd: String(next.rowEnd + 1),
      columnStart: String(next.columnStart + 1),
      columnEnd: String(next.columnEnd + 1),
    });
    dragRef.current = false;
    setDrag(null);
  };

  return (
    <section role="region" aria-label="Matrix heatmap explorer">
      <Card className="mt-4" data-testid="freeform-heatmap-explorer">
      <CardHeader>
        <CardTitle className="text-base">Free-form heatmap explorer</CardTitle>
        <CardDescription>
          Paste or load a numeric matrix (CSV, TSV, semicolon or whitespace separated).
          Optional column headers and row-label columns are detected. Hover any
          cell, drag a rectangular region of interest, inspect its statistics,
          and use the stage Download panel for the complete ROI table and charts.
          The preloaded example is demonstration data only; replace it before
          interpreting or exporting scientific results. Limits: 100 rows, 100
          columns and 5,000 cells per matrix.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="block space-y-1 text-xs">
          <span className="font-medium">Numeric matrix</span>
          <textarea
            aria-label="Heatmap matrix input"
            rows={7}
            maxLength={1_000_000}
            spellCheck={false}
            value={matrixText}
            onChange={(event) => {
              setMatrixText(event.target.value);
              setFileError(null);
            }}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
          />
          <span className="mt-2 block text-[10px] text-[var(--color-muted-foreground)]">
            Load CSV, TSV or TXT files up to 1 MB. File contents stay in this webview.
          </span>
          <input
            aria-label="Load matrix file (CSV, TSV, TXT; max 1 MB)"
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
            className="mt-1 block w-full text-xs"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file) return;
              if (file.size > MATRIX_MAX_TEXT_CHARS) {
                setFileError("The selected matrix file exceeds the 1 MB limit.");
                return;
              }
              void file.text().then((text) => {
                if (text.length > MATRIX_MAX_TEXT_CHARS) {
                  setFileError("The selected matrix file exceeds the 1,000,000 character limit.");
                  return;
                }
                setMatrixText(text);
                setFileError(null);
                setHover(null);
                setDrag(null);
                dragRef.current = false;
              }).catch(() => {
                setFileError("The selected matrix file could not be read as text.");
              });
            }}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-[minmax(12rem,1fr)_repeat(4,minmax(4rem,0.35fr))]">
          <label className="flex flex-col gap-1 text-xs">
            Colormap
            <select
              aria-label="Heatmap colormap"
              value={colourMap}
              onChange={(event) => setColourMap(event.target.value as ColourMap)}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm"
            >
              <option value="viridis">Viridis</option>
              <option value="plasma">Plasma</option>
              <option value="magma">Magma</option>
              <option value="inferno">Inferno</option>
              <option value="grayscale">Grayscale</option>
            </select>
          </label>
          {(
            [
              ["rowStart", "ROI row start", matrix?.nRows ?? 1],
              ["rowEnd", "ROI row end", matrix?.nRows ?? 1],
              ["columnStart", "ROI column start", matrix?.nColumns ?? 1],
              ["columnEnd", "ROI column end", matrix?.nColumns ?? 1],
            ] as const
          ).map(([key, label, maximum]) => (
            <NumberInput
              key={key}
              label={label}
              value={regionText[key]}
              maximum={maximum}
              onChange={(value) =>
                setRegionText((current) => ({ ...current, [key]: value }))
              }
            />
          ))}
        </div>
        <div className="rounded-md border border-[var(--color-border)] px-3 py-2">
          <div
            role="img"
            aria-label="Heatmap colormap scale"
            className="h-2 w-full rounded"
            style={{ background: colourMapGradient(colourMap) }}
          />
          <div className="mt-1 flex justify-between font-mono text-[10px] text-[var(--color-muted-foreground)]">
            <span>{formatNumber(bounds.minimum)}</span>
            <span>{formatNumber(bounds.maximum)}</span>
          </div>
        </div>

        {fileError !== null || parsed.error !== null ? (
          <p role="alert" className="rounded-md border border-[var(--color-destructive)] px-3 py-2 text-xs">
            {fileError ?? parsed.error}
          </p>
        ) : null}

        {matrix !== null && stats !== null && histogram !== null ? (
          <>
            <div className="overflow-auto rounded-md border border-[var(--color-border)] p-2" onMouseUp={finishDrag} onMouseLeave={finishDrag}>
              <div
                role="grid"
                aria-label={`Numeric heatmap, ${matrix.nRows} rows by ${matrix.nColumns} columns`}
                className="inline-grid select-none gap-0.5"
                style={{
                  gridTemplateColumns: `minmax(6rem,max-content) repeat(${matrix.nColumns}, minmax(30px, 1fr))`,
                }}
              >
                <div role="columnheader" />
                {matrix.columnLabels.map((label, column) => (
                  <div
                    key={`header-${column}`}
                    role="columnheader"
                    title={label}
                    className="max-w-28 truncate px-1 text-center text-[10px] text-[var(--color-muted-foreground)]"
                  >
                    {label}
                  </div>
                ))}
                {matrix.values.map((row, rowIndex) => (
                  <div key={`row-${rowIndex}`} className="contents">
                    <div
                      role="rowheader"
                      title={matrix.rowLabels[rowIndex]}
                      className="max-w-36 truncate pr-2 font-mono text-[10px] text-[var(--color-muted-foreground)]"
                    >
                      {matrix.rowLabels[rowIndex]}
                    </div>
                    {row.map((value, columnIndex) => {
                      const selected =
                        rowIndex >= previewRegion.rowStart &&
                        rowIndex <= previewRegion.rowEnd &&
                        columnIndex >= previewRegion.columnStart &&
                        columnIndex <= previewRegion.columnEnd;
                      const background =
                        value === null
                          ? "transparent"
                          : colourAt(value, bounds.minimum, bounds.maximum, colourMap);
                      const label =
                        `${matrix.rowLabels[rowIndex]} · ${matrix.columnLabels[columnIndex]}: ${value === null ? "missing" : value}`;
                      return (
                        <div
                          key={`cell-${rowIndex}-${columnIndex}`}
                          role="gridcell"
                          aria-label={label}
                          aria-selected={selected}
                          tabIndex={0}
                          title={label}
                          className={`flex h-7 min-w-[30px] cursor-crosshair items-center justify-center border text-[9px] ${selected ? "border-[var(--color-primary)] ring-1 ring-[var(--color-primary)]" : "border-transparent"}`}
                          style={{ backgroundColor: background }}
                          onMouseDown={(event) => {
                            event.preventDefault();
                            dragRef.current = true;
                            setDrag({
                              rowStart: rowIndex,
                              columnStart: columnIndex,
                              rowEnd: rowIndex,
                              columnEnd: columnIndex,
                            });
                            setHover({ row: rowIndex, column: columnIndex });
                          }}
                          onMouseEnter={() => {
                            setHover({ row: rowIndex, column: columnIndex });
                            if (dragRef.current) {
                              setDrag((current) =>
                                current === null
                                  ? null
                                  : {
                                      ...current,
                                      rowEnd: rowIndex,
                                      columnEnd: columnIndex,
                                    },
                              );
                            }
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setRegionText({
                                rowStart: String(rowIndex + 1),
                                rowEnd: String(rowIndex + 1),
                                columnStart: String(columnIndex + 1),
                                columnEnd: String(columnIndex + 1),
                              });
                              setDrag(null);
                              dragRef.current = false;
                            }
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(16rem,1fr)]">
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/20 p-3">
                <div className="text-xs font-semibold">
                  ROI {region.rowStart + 1}–{region.rowEnd + 1} × {region.columnStart + 1}–{region.columnEnd + 1}
                </div>
                {hover !== null ? (
                  <div className="mt-2 text-xs">
                    <span className="text-[var(--color-muted-foreground)]">Cell readout: </span>
                    {matrix.rowLabels[hover.row]} · {matrix.columnLabels[hover.column]} ={" "}
                    <span className="font-mono tabular-nums">
                      {formatNumber(matrix.values[hover.row]?.[hover.column] ?? null)}
                    </span>
                  </div>
                ) : null}
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {[
                    ["Values", String(stats.count)],
                    ["Missing", String(stats.missing)],
                    ["Mean", formatNumber(stats.mean)],
                    ["Median", formatNumber(stats.median)],
                    ["Min", formatNumber(stats.minimum)],
                    ["Max", formatNumber(stats.maximum)],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <div className="text-[10px] text-[var(--color-muted-foreground)]">{label}</div>
                      <div className="mt-0.5 text-sm font-semibold tabular-nums">{value}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[10px] text-[var(--color-muted-foreground)]">
                  Population SD: {formatNumber(stats.standardDeviation)} · matrix {matrix.nRows} × {matrix.nColumns} · {matrix.nonMissing} numeric cells
                </p>
              </div>
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/20 p-3">
                <div className="text-xs font-semibold">10-bin histogram</div>
                <div className="mt-2 flex h-16 items-end gap-1" role="img" aria-label="Histogram of matrix values">
                  {histogram.counts.map((count, index) => {
                    const maximum = Math.max(1, ...histogram.counts);
                    return (
                      <div
                        key={index}
                        title={`${histogram.labels[index]}: ${count}`}
                        className="flex-1 rounded-t bg-[var(--color-primary)]/70"
                        style={{ height: `${Math.max(2, (count / maximum) * 100)}%` }}
                      />
                    );
                  })}
                </div>
                <div className="mt-1 flex justify-between font-mono text-[10px] text-[var(--color-muted-foreground)]">
                  <span>{formatNumber(histogram.minimum)}</span>
                  <span>{formatNumber(histogram.maximum)}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--color-muted-foreground)]">
              <span>
                Values are local matrix data; no dataset is uploaded and no missing value is replaced by zero.
              </span>
              <span>
                Download CSV / XLSX / JSON from this stage's result panel.
              </span>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
    </section>
  );
}

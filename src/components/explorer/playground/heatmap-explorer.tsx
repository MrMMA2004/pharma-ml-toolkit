"use client";

import { useMemo, useState } from "react";
import { Download, Grid3X3, Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { downloadText } from "@/lib/studio-bridge";
import { parseNumericGrid } from "@/lib/table-tools";

const SAMPLE_GRID = [
  "compound,A1,A2,A3,A4,A5,A6",
  "aspirin,0.91,0.82,0.41,0.28,0.35,0.17",
  "ibuprofen,0.88,0.79,0.38,0.31,0.42,0.22",
  "caffeine,0.34,0.45,0.92,0.81,0.27,0.55",
  "paracetamol,0.76,0.68,0.29,0.64,0.48,0.33",
  "naproxen,0.84,0.77,0.44,0.26,0.39,0.61",
  "salicylic,0.72,0.66,0.37,0.58,0.71,0.25",
].join("\n");

type Colormap = "viridis" | "plasma" | "magma" | "inferno" | "grayscale";

const STOPS: Record<Colormap, Array<[number, number, number]>> = {
  viridis: [
    [68, 1, 84],
    [59, 82, 139],
    [33, 145, 140],
    [94, 201, 98],
    [253, 231, 37],
  ],
  plasma: [
    [13, 8, 135],
    [126, 3, 168],
    [204, 71, 120],
    [248, 149, 64],
    [240, 249, 33],
  ],
  magma: [
    [0, 0, 4],
    [81, 18, 124],
    [183, 55, 121],
    [252, 137, 97],
    [252, 253, 191],
  ],
  inferno: [
    [0, 0, 4],
    [87, 16, 110],
    [188, 55, 84],
    [249, 142, 9],
    [252, 255, 164],
  ],
  grayscale: [
    [24, 24, 27],
    [80, 80, 86],
    [140, 140, 146],
    [200, 200, 205],
    [250, 250, 252],
  ],
};

function colormapColor(t: number, name: Colormap): string {
  const stops = STOPS[name];
  const clamped = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  const scaled = clamped * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = stops[idx] ?? [0, 0, 0];
  const b = stops[idx + 1] ?? a;
  const r = Math.round(a[0] + (b[0] - a[0]) * frac);
  const g = Math.round(a[1] + (b[1] - a[1]) * frac);
  const bl = Math.round(a[2] + (b[2] - a[2]) * frac);
  return `rgb(${r}, ${g}, ${bl})`;
}

function clampInt(raw: string, min: number, max: number): number {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function HeatmapExplorer() {
  const [matrixText, setMatrixText] = useState(SAMPLE_GRID);
  const [colormap, setColormap] = useState<Colormap>("viridis");
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [drag, setDrag] = useState<{ r0: number; c0: number; r1: number; c1: number } | null>(null);
  const [roiText, setRoiText] = useState({ r0: "0", r1: "2", c0: "0", c1: "2" });

  const parsed = useMemo(() => {
    try {
      return { grid: parseNumericGrid(matrixText), error: null as string | null };
    } catch (err) {
      return { grid: null, error: err instanceof Error ? err.message : "Invalid matrix." };
    }
  }, [matrixText]);

  const grid = parsed.grid;
  const nRows = grid?.nRows ?? 0;
  const nCols = grid?.nCols ?? 0;

  const domain = useMemo(() => {
    if (!grid) return { min: 0, max: 1 };
    let min = Infinity;
    let max = -Infinity;
    for (const row of grid.values) {
      for (const v of row) {
        if (v === null) continue;
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1 };
    if (min === max) return { min, max: min + 1 };
    return { min, max };
  }, [grid]);

  const roi = useMemo(() => {
    if (!grid) return { r0: 0, r1: 0, c0: 0, c1: 0 };
    const r0 = clampInt(roiText.r0, 0, Math.max(0, nRows - 1));
    const r1 = clampInt(roiText.r1, 0, Math.max(0, nRows - 1));
    const c0 = clampInt(roiText.c0, 0, Math.max(0, nCols - 1));
    const c1 = clampInt(roiText.c1, 0, Math.max(0, nCols - 1));
    return {
      r0: Math.min(r0, r1),
      r1: Math.max(r0, r1),
      c0: Math.min(c0, c1),
      c1: Math.max(c0, c1),
    };
  }, [grid, roiText, nRows, nCols]);

  const roiStats = useMemo(() => {
    if (!grid) return { count: 0, mean: null as number | null, min: null as number | null, max: null as number | null };
    const values: number[] = [];
    for (let r = roi.r0; r <= roi.r1; r++) {
      for (let c = roi.c0; c <= roi.c1; c++) {
        const v = grid.values[r]?.[c];
        if (v !== null && v !== undefined) values.push(v);
      }
    }
    if (values.length === 0) return { count: 0, mean: null, min: null, max: null };
    const sum = values.reduce((a, b) => a + b, 0);
    return {
      count: values.length,
      mean: sum / values.length,
      min: Math.min(...values),
      max: Math.max(...values),
    };
  }, [grid, roi]);

  const histogram = useMemo(() => {
    const bins = Array.from({ length: 10 }, () => 0);
    if (!grid) return bins;
    const span = domain.max - domain.min;
    for (const row of grid.values) {
      for (const v of row) {
        if (v === null) continue;
        const idx = Math.min(9, Math.max(0, Math.floor(((v - domain.min) / span) * 10)));
        bins[idx] = (bins[idx] ?? 0) + 1;
      }
    }
    return bins;
  }, [grid, domain]);

  const maxBin = Math.max(1, ...histogram);

  function startDrag(r: number, c: number) {
    setDrag({ r0: r, c0: c, r1: r, c1: c });
  }

  function extendDrag(r: number, c: number) {
    if (!drag) return;
    setDrag({ ...drag, r1: r, c1: c });
  }

  function finishDrag() {
    if (!drag) return;
    const next = {
      r0: String(Math.min(drag.r0, drag.r1)),
      r1: String(Math.max(drag.r0, drag.r1)),
      c0: String(Math.min(drag.c0, drag.c1)),
      c1: String(Math.max(drag.c0, drag.c1)),
    };
    setRoiText(next);
    setDrag(null);
  }

  function downloadRoiCsv() {
    if (!grid) return;
    const lines: string[] = [];
    lines.push([grid.colLabels[roi.c0] ?? "row", ...grid.colLabels.slice(roi.c0, roi.c1 + 1)].join(","));
    for (let r = roi.r0; r <= roi.r1; r++) {
      lines.push([
        grid.rowLabels[r] ?? `r${r + 1}`,
        ...grid.values[r].slice(roi.c0, roi.c1 + 1).map((v) => (v === null ? "" : String(v))),
      ].join(","));
    }
    downloadText("pharmaml-roi.csv", lines.join("\n"), "text/csv;charset=utf-8");
  }

  const hoverValue = hover && grid ? grid.values[hover.r]?.[hover.c] ?? null : null;
  const activeDrag = drag
    ? {
        r0: Math.min(drag.r0, drag.r1),
        r1: Math.max(drag.r0, drag.r1),
        c0: Math.min(drag.c0, drag.c1),
        c1: Math.max(drag.c0, drag.c1),
      }
    : null;
  const activeRoi = activeDrag ?? roi;

  return (
    <Card data-slot="card" className="xl:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Grid3X3 className="size-4 shrink-0" aria-hidden />
          Heatmap explorer
        </CardTitle>
        <CardDescription>
          Studio Image Lab twin: paste a numeric grid (first row and first column may
          hold labels), switch colormaps, drag a rectangle to select a region of
          interest, and read hover values, ROI stats and the histogram.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-[1fr_18rem]">
          <div className="space-y-1">
            <Label htmlFor="heatmap-input" className="text-xs">
              Numeric grid — CSV, tab or space separated (optional header row and row-label column)
            </Label>
            <Textarea
              id="heatmap-input"
              value={matrixText}
              onChange={(e) => setMatrixText(e.target.value)}
              className="min-h-28 font-mono text-xs"
              spellCheck={false}
            />
          </div>
          <div className="space-y-2">
            <div className="space-y-1">
              <Label htmlFor="heatmap-map" className="text-xs">Colormap</Label>
              <select
                id="heatmap-map"
                value={colormap}
                onChange={(e) => setColormap(e.target.value as Colormap)}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="viridis">Viridis</option>
                <option value="plasma">Plasma</option>
                <option value="magma">Magma</option>
                <option value="inferno">Inferno</option>
                <option value="grayscale">Grayscale</option>
              </select>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ["r0", "row start"],
                  ["r1", "row end"],
                  ["c0", "col start"],
                  ["c1", "col end"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <Label htmlFor={`heatmap-${key}`} className="text-[10px] text-muted-foreground">
                    {label}
                  </Label>
                  <Input
                    id={`heatmap-${key}`}
                    value={roiText[key]}
                    onChange={(e) => setRoiText((prev) => ({ ...prev, [key]: e.target.value }))}
                    inputMode="numeric"
                    className="h-8 font-mono text-xs"
                  />
                </div>
              ))}
            </div>
            <Button variant="outline" onClick={downloadRoiCsv} disabled={!grid} className="h-8 w-full gap-1.5 text-xs">
              <Download className="size-3.5" aria-hidden />
              Download ROI CSV
            </Button>
          </div>
        </div>

        {parsed.error ? (
          <Alert variant="destructive">
            <Info className="size-4" aria-hidden />
            <AlertDescription>{parsed.error}</AlertDescription>
          </Alert>
        ) : null}

        {grid ? (
          <div className="space-y-3">
            <div className="grid gap-3 lg:grid-cols-[1fr_16rem]">
              <div className="overflow-auto rounded-md border p-2">
                <div
                  className="inline-grid select-none gap-0.5"
                  style={{ gridTemplateColumns: `minmax(6rem, max-content) repeat(${nCols}, minmax(28px, 1fr))` }}
                  role="img"
                  aria-label={`Heatmap of ${nRows} rows by ${nCols} columns; drag to select a region`}
                  onMouseLeave={finishDrag}
                  onMouseUp={finishDrag}
                >
                  <div />
                  {grid.colLabels.map((label, c) => (
                    <div key={`hc-${c}`} className="truncate px-1 text-center text-[10px] text-muted-foreground" title={label}>
                      {label}
                    </div>
                  ))}
                  {grid.values.map((row, r) => (
                    <div key={`hr-${r}`} className="contents">
                      <div className="max-w-36 truncate pr-2 font-mono text-[10px]" title={grid.rowLabels[r]}>
                        {grid.rowLabels[r] ?? `row ${r + 1}`}
                      </div>
                      {row.map((v, c) => {
                        const t = v === null ? 0 : (v - domain.min) / (domain.max - domain.min);
                        const inRoi =
                          r >= activeRoi.r0 && r <= activeRoi.r1 && c >= activeRoi.c0 && c <= activeRoi.c1;
                        return (
                          <div
                            key={`cell-${r}-${c}`}
                            role="presentation"
                            title={`${grid.rowLabels[r] ?? `row ${r + 1}`} · ${grid.colLabels[c] ?? `col ${c + 1}`}: ${v === null ? "missing" : v}`}
                            className={`h-7 cursor-crosshair border ${
                              inRoi ? "border-primary ring-1 ring-primary" : "border-transparent"
                            }`}
                            style={{ backgroundColor: v === null ? "transparent" : colormapColor(t, colormap) }}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              startDrag(r, c);
                            }}
                            onMouseEnter={() => {
                              setHover({ r, c });
                              if (drag) extendDrag(r, c);
                            }}
                            onMouseUp={finishDrag}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-md border bg-muted/30 p-2 text-xs">
                  <p className="font-medium">Hover / pixel readout</p>
                  {hover && grid ? (
                    <dl className="mt-1 space-y-0.5 font-mono text-[11px]">
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">row</dt>
                        <dd className="truncate">{hover.r + 1} · {grid.rowLabels[hover.r] ?? ""}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">column</dt>
                        <dd className="truncate">{hover.c + 1} · {grid.colLabels[hover.c] ?? ""}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">value</dt>
                        <dd>{hoverValue === null ? "missing" : hoverValue}</dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="mt-1 text-[11px] text-muted-foreground">Move over a cell to read it.</p>
                  )}
                </div>

                <div className="rounded-md border bg-muted/30 p-2 text-xs">
                  <p className="font-medium">
                    ROI {roi.r0 + 1}–{roi.r1 + 1} × {roi.c0 + 1}–{roi.c1 + 1}
                  </p>
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">
                    {roiStats.count} cells · mean {roiStats.mean === null ? "—" : roiStats.mean.toFixed(4)}
                    <br />
                    min {roiStats.min === null ? "—" : roiStats.min} · max {roiStats.max === null ? "—" : roiStats.max}
                  </p>
                </div>

                <div className="rounded-md border bg-muted/30 p-2">
                  <p className="text-xs font-medium">Histogram</p>
                  <div className="mt-1 flex h-14 items-end gap-0.5" role="img" aria-label="Value histogram with 10 bins">
                    {histogram.map((count, i) => (
                      <div
                        key={i}
                        title={`bin ${i + 1}: ${count} value(s)`}
                        className="flex-1 rounded-t bg-primary/70"
                        style={{ height: `${Math.max(2, (count / maxBin) * 100)}%` }}
                      />
                    ))}
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground">
                    <span>{domain.min.toFixed(3)}</span>
                    <span>{domain.max.toFixed(3)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span>scale</span>
              <span className="h-2 w-32 rounded" style={{ background: `linear-gradient(to right, ${colormapColor(0, colormap)}, ${colormapColor(0.5, colormap)}, ${colormapColor(1, colormap)})` }} />
              <span>{domain.min.toFixed(3)} → {domain.max.toFixed(3)}</span>
              <span className="ml-auto">{nRows} rows × {nCols} columns</span>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

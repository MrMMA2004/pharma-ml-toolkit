/**
 * Visualization workspace — the Matrix heatmap explorer panel.
 *
 * The installable Windows GUI's twin of the retired Studio Image Lab
 * (the ImageItem + HistogramLUT + live-ROI matrix inspector) and the
 * next-gen web console's "Heatmap explorer" card: a pasted/uploaded
 * numeric matrix rendered with a selectable colormap, a draggable
 * region of interest with live statistics, a 10-bin value histogram,
 * and an ROI CSV export.
 *
 * Everything runs in the webview; no backend request is made.
 */

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { saveLocalBlob } from "@/services/artifacts/download";
import { fmtN, useTranslation } from "@/services/i18n";
import {
  HEATMAP_COLORMAPS,
  colormapColor,
  parseNumericGrid,
  type HeatmapColormap,
  type NumericGrid,
} from "@/lib/tableTools";

const SAMPLE_MATRIX = [
  "compound,A1,A2,A3,A4,A5,A6",
  "aspirin,0.91,0.82,0.41,0.28,0.35,0.17",
  "ibuprofen,0.88,0.79,0.38,0.31,0.42,0.22",
  "caffeine,0.34,0.45,0.92,0.81,0.27,0.55",
  "paracetamol,0.76,0.68,0.29,0.64,0.48,0.33",
  "naproxen,0.84,0.77,0.44,0.26,0.39,0.61",
  "salicylic,0.72,0.66,0.37,0.58,0.71,0.25",
].join("\n");

interface RoiBox {
  readonly r0: number;
  readonly r1: number;
  readonly c0: number;
  readonly c1: number;
}

function clampInt(raw: string, min: number, max: number): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, parsed));
}

function fmtNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return Number(value.toPrecision(6)).toString();
}

function median(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function colormapGradient(name: HeatmapColormap): string {
  const stops: string[] = [];
  for (let i = 0; i <= 4; i++) {
    stops.push(colormapColor(i / 4, name));
  }
  return `linear-gradient(to right, ${stops.join(", ")})`;
}

function cellValue(grid: NumericGrid, r: number, c: number): number | null {
  return grid.values[r]?.[c] ?? null;
}

export function HeatmapExplorerPanel() {
  const { t } = useTranslation();
  const s = t.vizHeatmap;

  const [matrixText, setMatrixText] = useState(SAMPLE_MATRIX);
  const [colormap, setColormap] = useState<HeatmapColormap>("viridis");
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [drag, setDrag] = useState<{
    r0: number;
    c0: number;
    r1: number;
    c1: number;
  } | null>(null);
  const [roiText, setRoiText] = useState({
    r0: "0",
    r1: "2",
    c0: "0",
    c1: "2",
  });

  const parsed = useMemo(() => {
    try {
      return { grid: parseNumericGrid(matrixText), error: null as string | null };
    } catch (caught: unknown) {
      return {
        grid: null as NumericGrid | null,
        error: caught instanceof Error ? caught.message : String(caught),
      };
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
      for (const value of row) {
        if (value === null) continue;
        if (value < min) min = value;
        if (value > max) max = value;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1 };
    if (min === max) return { min, max: min + 1 };
    return { min, max };
  }, [grid]);

  const roi: RoiBox = useMemo(() => {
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
    if (!grid) {
      return {
        count: 0,
        mean: null as number | null,
        min: null as number | null,
        max: null as number | null,
        median: null as number | null,
      };
    }
    const values: number[] = [];
    for (let r = roi.r0; r <= roi.r1; r++) {
      for (let c = roi.c0; c <= roi.c1; c++) {
        const value = cellValue(grid, r, c);
        if (value !== null) values.push(value);
      }
    }
    if (values.length === 0) {
      return { count: 0, mean: null, min: null, max: null, median: null };
    }
    const sum = values.reduce((acc, value) => acc + value, 0);
    const sorted = values.slice().sort((a, b) => a - b);
    return {
      count: values.length,
      mean: sum / values.length,
      min: sorted[0] ?? null,
      max: sorted[sorted.length - 1] ?? null,
      median: median(sorted),
    };
  }, [grid, roi]);

  const histogram = useMemo(() => {
    const bins = Array.from({ length: 10 }, () => 0);
    if (!grid) return bins;
    const span = domain.max - domain.min;
    for (const row of grid.values) {
      for (const value of row) {
        if (value === null) continue;
        const index = Math.min(
          9,
          Math.max(0, Math.floor(((value - domain.min) / span) * 10)),
        );
        bins[index] = (bins[index] ?? 0) + 1;
      }
    }
    return bins;
  }, [grid, domain]);

  const maxBin = Math.max(1, ...histogram);

  function startDrag(r: number, c: number): void {
    setDrag({ r0: r, c0: c, r1: r, c1: c });
  }

  function extendDrag(r: number, c: number): void {
    setDrag((current) => (current === null ? null : { ...current, r1: r, c1: c }));
  }

  function finishDrag(): void {
    if (drag === null) return;
    setRoiText({
      r0: String(Math.min(drag.r0, drag.r1)),
      r1: String(Math.max(drag.r0, drag.r1)),
      c0: String(Math.min(drag.c0, drag.c1)),
      c1: String(Math.max(drag.c0, drag.c1)),
    });
    setDrag(null);
  }

  function downloadRoiCsv(): void {
    if (!grid) return;
    const lines: string[] = [];
    lines.push(
      ["row", ...grid.colLabels.slice(roi.c0, roi.c1 + 1)].join(","),
    );
    for (let r = roi.r0; r <= roi.r1; r++) {
      const label = grid.rowLabels[r] ?? `r${r + 1}`;
      const row = grid.values[r] ?? [];
      lines.push(
        [
          label,
          ...row
            .slice(roi.c0, roi.c1 + 1)
            .map((value) => (value === null ? "" : String(value))),
        ].join(","),
      );
    }
    saveLocalBlob(
      "pharmaml-roi.csv",
      new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }),
    );
  }

  async function loadMatrixFile(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
      setMatrixText(await file.text());
      setHover(null);
    } catch {
      /* the parse error path reports the unreadable text */
    }
  }

  const hoverValue =
    hover && grid ? cellValue(grid, hover.r, hover.c) : null;
  const activeRoi: RoiBox | null =
    drag !== null
      ? {
          r0: Math.min(drag.r0, drag.r1),
          r1: Math.max(drag.r0, drag.r1),
          c0: Math.min(drag.c0, drag.c1),
          c1: Math.max(drag.c0, drag.c1),
        }
      : roi;

  return (
    <section
      aria-label={s.ariaLabel}
      className="rounded-lg border border-[var(--color-border)] p-4"
    >
      <h3 className="text-sm font-medium text-[var(--color-foreground)]">
        {s.title}
      </h3>
      <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {s.methodNote}
      </p>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.matrixLabel}
          <textarea
            aria-label={s.matrixLabel}
            value={matrixText}
            onChange={(event) => setMatrixText(event.target.value)}
            placeholder={s.matrixPlaceholder}
            rows={7}
            spellCheck={false}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
          />
        </label>
        <div className="grid gap-3">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.fileUploadLabel}
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
              aria-label={s.fileUploadLabel}
              onChange={(event) => {
                void loadMatrixFile(event.target.files?.[0]);
              }}
              className="mt-1 block w-full text-xs"
            />
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.colormapLabel}
            <select
              aria-label={s.colormapLabel}
              value={colormap}
              onChange={(event) =>
                setColormap(event.target.value as HeatmapColormap)
              }
              className="mt-1 block w-48 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            >
              {HEATMAP_COLORMAPS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <div>
            <div
              aria-hidden
              className="h-3 w-full rounded"
              style={{ background: colormapGradient(colormap) }}
            />
            <div className="mt-0.5 flex justify-between text-[10px] text-[var(--color-muted-foreground)]">
              <span>{fmtNumber(domain.min)}</span>
              <span>{fmtNumber(domain.max)}</span>
            </div>
          </div>
        </div>
      </div>

      {parsed.error !== null ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
          {s.invalidMatrixPrefix}
          {parsed.error}
        </p>
      ) : null}

      {grid === null ? (
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          {s.noMatrix}
        </p>
      ) : (
        <>
          <p role="status" className="mt-2 text-xs text-[var(--color-muted-foreground)]">
            {fmtN(s.summaryTemplate, [
              String(grid.nRows),
              String(grid.nCols),
              fmtNumber(domain.min),
              fmtNumber(domain.max),
            ])}
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
            {s.dragHint}
          </p>

          <div
            className="mt-2 overflow-auto rounded-md border border-[var(--color-border)]"
            onMouseUp={finishDrag}
          >
            <table
              aria-label={s.heatmapAria}
              className="border-collapse text-[10px]"
            >
              <thead>
                <tr>
                  <th scope="col" className="px-1 py-0.5" />
                  {grid.colLabels.map((label, c) => (
                    <th
                      key={`${label}-${c}`}
                      scope="col"
                      className="px-1 py-0.5 text-left font-mono font-normal text-[var(--color-muted-foreground)]"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.values.map((row, r) => (
                  <tr key={r}>
                    <th
                      scope="row"
                      className="whitespace-nowrap px-1 py-0.5 text-left font-mono font-normal text-[var(--color-muted-foreground)]"
                    >
                      {grid.rowLabels[r] ?? `r${r + 1}`}
                    </th>
                    {row.map((value, c) => {
                      const normalized =
                        value === null
                          ? 0
                          : (value - domain.min) / (domain.max - domain.min);
                      const inRoi =
                        activeRoi !== null &&
                        r >= activeRoi.r0 &&
                        r <= activeRoi.r1 &&
                        c >= activeRoi.c0 &&
                        c <= activeRoi.c1;
                      const rowLabel = grid.rowLabels[r] ?? `r${r + 1}`;
                      const colLabel = grid.colLabels[c] ?? `c${c + 1}`;
                      return (
                        <td
                          key={c}
                          aria-label={`${rowLabel} · ${colLabel} = ${fmtNumber(value)}`}
                          title={`${rowLabel} · ${colLabel} = ${fmtNumber(value)}`}
                          onMouseDown={() => startDrag(r, c)}
                          onMouseEnter={() => {
                            extendDrag(r, c);
                            setHover({ r, c });
                          }}
                          onMouseLeave={() => setHover(null)}
                          className="h-5 w-6 cursor-crosshair border border-[var(--color-background)]"
                          style={{
                            backgroundColor:
                              value === null
                                ? "transparent"
                                : colormapColor(normalized, colormap),
                            outline: inRoi
                              ? "2px solid var(--color-foreground)"
                              : undefined,
                            outlineOffset: inRoi ? "-2px" : undefined,
                          }}
                        />
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
            {hover !== null && grid.rowLabels[hover.r] !== undefined
              ? fmtN(s.hoverTemplate, [
                  grid.rowLabels[hover.r] ?? "",
                  grid.colLabels[hover.c] ?? "",
                  fmtNumber(hoverValue),
                ])
              : s.hoverEmpty}
          </p>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="rounded-md border border-[var(--color-border)] p-3">
              <p className="text-xs font-medium text-[var(--color-foreground)]">
                {s.roiTitle}
              </p>
              <div className="mt-2 grid grid-cols-4 gap-2">
                <label className="text-[11px] text-[var(--color-muted-foreground)]">
                  {s.roiRowStartLabel}
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, nRows - 1)}
                    aria-label={s.roiRowStartLabel}
                    value={roiText.r0}
                    onChange={(event) =>
                      setRoiText((current) => ({
                        ...current,
                        r0: event.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-xs"
                  />
                </label>
                <label className="text-[11px] text-[var(--color-muted-foreground)]">
                  {s.roiRowEndLabel}
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, nRows - 1)}
                    aria-label={s.roiRowEndLabel}
                    value={roiText.r1}
                    onChange={(event) =>
                      setRoiText((current) => ({
                        ...current,
                        r1: event.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-xs"
                  />
                </label>
                <label className="text-[11px] text-[var(--color-muted-foreground)]">
                  {s.roiColStartLabel}
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, nCols - 1)}
                    aria-label={s.roiColStartLabel}
                    value={roiText.c0}
                    onChange={(event) =>
                      setRoiText((current) => ({
                        ...current,
                        c0: event.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-xs"
                  />
                </label>
                <label className="text-[11px] text-[var(--color-muted-foreground)]">
                  {s.roiColEndLabel}
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, nCols - 1)}
                    aria-label={s.roiColEndLabel}
                    value={roiText.c1}
                    onChange={(event) =>
                      setRoiText((current) => ({
                        ...current,
                        c1: event.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-xs"
                  />
                </label>
              </div>
              <p className="mt-3 text-xs font-medium text-[var(--color-foreground)]">
                {s.roiStatsTitle}
              </p>
              {roiStats.count === 0 ? (
                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                  {s.roiEmpty}
                </p>
              ) : (
                <dl className="mt-1 grid grid-cols-5 gap-2 text-[11px]">
                  <div>
                    <dt className="text-[var(--color-muted-foreground)]">
                      {s.roiCountLabel}
                    </dt>
                    <dd className="font-mono">{roiStats.count}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-muted-foreground)]">
                      {s.roiMeanLabel}
                    </dt>
                    <dd className="font-mono">{fmtNumber(roiStats.mean)}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-muted-foreground)]">
                      {s.roiMinLabel}
                    </dt>
                    <dd className="font-mono">{fmtNumber(roiStats.min)}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-muted-foreground)]">
                      {s.roiMedianLabel}
                    </dt>
                    <dd className="font-mono">{fmtNumber(roiStats.median)}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-muted-foreground)]">
                      {s.roiMaxLabel}
                    </dt>
                    <dd className="font-mono">{fmtNumber(roiStats.max)}</dd>
                  </div>
                </dl>
              )}
              <div className="mt-3">
                <Button size="sm" variant="secondary" onClick={downloadRoiCsv}>
                  {s.downloadRoiButton}
                </Button>
              </div>
            </div>

            <div className="rounded-md border border-[var(--color-border)] p-3">
              <p className="text-xs font-medium text-[var(--color-foreground)]">
                {s.histogramTitle}
              </p>
              <div
                role="img"
                aria-label={s.histogramTitle}
                className="mt-2 flex h-32 items-end gap-1"
              >
                {histogram.map((count, index) => (
                  <div
                    key={index}
                    title={`${index + 1}: ${count}`}
                    className="flex-1 rounded-t bg-[var(--color-primary)]"
                    style={{
                      height: `${Math.max(2, (count / maxBin) * 100)}%`,
                    }}
                  />
                ))}
              </div>
              <div className="mt-1 flex justify-between font-mono text-[10px] text-[var(--color-muted-foreground)]">
                <span>{fmtNumber(domain.min)}</span>
                <span>{fmtNumber(domain.max)}</span>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

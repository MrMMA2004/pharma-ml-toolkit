/** The classification confusion-matrix heatmap over the sample rows.
 *
 * Extracted from the ML workspace (part21 §3.1) and extended with the
 * part21 §3.1 raw/normalized toggle: the counts mode shows absolute
 * tallies; the normalized mode divides each cell by its ACTUAL-class
 * row total (the per-true-class recall view), reporting the share of
 * the true class each predicted class received — a row the sample
 * never carried stays all-zero rather than a fabricated 0/0 division.
 *
 * part23 §5.3 — interactive point inspection: a cell click opens the
 * class-pair detail below the matrix (the raw count and its share of
 * the actual class's row, plus up to eight example sample names from
 * the evaluation rows themselves). The click rides the heatmap
 * `pointNumber` [row, col] pair PlotlyFigure passes through verbatim
 * (row indexes the actual class, col the predicted class — the same
 * orientation as `z`), so the panel always names the REAL class pair
 * the cell tallies. A new matrix (new rows) clears the selection.
 */
import { useEffect, useMemo, useState } from "react";

import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import type { PlotPoint, PlotTrace } from "@/components/charts/PlotlyFigure";
import { Button } from "@/components/ui/button";
import type { EvaluationRow } from "@/services/ml/client";

import { formatEvalValue } from "./formatValue";

export interface ConfusionChartProps {
  readonly rows: readonly EvaluationRow[];
}

/** One selected heatmap cell: [actual-class index, predicted-class index]. */
interface SelectedCell {
  readonly row: number;
  readonly col: number;
}

export function ConfusionChart({ rows }: ConfusionChartProps) {
  const [normalized, setNormalized] = useState(false);
  const [cell, setCell] = useState<SelectedCell | null>(null);
  const { traces, layout, classes, counts } = useMemo(() => {
    const classSet = new Set<string>();
    for (const row of rows) {
      classSet.add(String(row.actual));
      classSet.add(String(row.predicted));
    }
    const classes = Array.from(classSet).sort();
    const index = new Map(classes.map((cls, i) => [cls, i]));
    const z = classes.map(() => classes.map(() => 0));
    for (const row of rows) {
      const i = index.get(String(row.actual));
      const j = index.get(String(row.predicted));
      if (i === undefined || j === undefined) continue;
      z[i]![j]! += 1;
    }
    const rowTotals = z.map((row) => row.reduce((a, b) => a + b, 0));
    const display = normalized
      ? z.map((row, i) =>
          row.map(
            (count) =>
              rowTotals[i]! > 0
                ? Math.round((count / rowTotals[i]!) * 1000) / 1000
                : 0,
          ),
        )
      : z;
    const annotations = [];
    for (let i = 0; i < classes.length; i++) {
      for (let j = 0; j < classes.length; j++) {
        annotations.push({
          x: classes[j],
          y: classes[i],
          text: normalized
            ? String(display[i]![j]! === 0 ? "0" : display[i]![j]!.toFixed(2))
            : String(z[i]![j]!),
          showarrow: false,
          font: { size: 11 },
        });
      }
    }
    const traces: readonly PlotTrace[] = [
      {
        type: "heatmap",
        z: display,
        x: classes,
        y: classes,
        hovertemplate: normalized
          ? "actual %{y}<br>predicted %{x}<br>share %{z}<extra></extra>"
          : "actual %{y}<br>predicted %{x}<br>count %{z}<extra></extra>",
        colorscale: [
          [0, "rgba(47, 125, 95, 0.06)"],
          [1, "rgba(47, 125, 95, 0.92)"],
        ],
        showscale: false,
      },
    ];
    return {
      traces,
      layout: {
        xaxis: { title: { text: "predicted class" }, constrain: "domain" },
        yaxis: { title: { text: "actual class" }, autorange: "reversed" },
        annotations,
        margin: { l: 64, r: 12, t: 8, b: 48 },
      },
      classes,
      // the raw tallies stay the click panel's source of truth in
      // BOTH display modes — the normalized view never replaces them
      counts: z,
    };
  }, [rows, normalized]);
  // part23 §5.3 — no stale cell selection across a new matrix
  useEffect(() => {
    setCell(null);
  }, [rows]);
  // part23 §5.3 — a cell click maps the heatmap [row, col] pair
  // through the class labels; an out-of-range pair is ignored
  const handlePointSelect = (point: PlotPoint): void => {
    const pair = point.pointNumber;
    if (!Array.isArray(pair) || pair.length !== 2) return;
    const [row, col] = pair;
    if (
      typeof row !== "number" ||
      typeof col !== "number" ||
      !Number.isInteger(row) ||
      !Number.isInteger(col) ||
      row < 0 ||
      col < 0 ||
      row >= classes.length ||
      col >= classes.length
    ) {
      return;
    }
    setCell({ row, col });
  };
  const detail = useMemo(() => {
    if (cell === null) return null;
    const actualLabel = classes[cell.row];
    const predictedLabel = classes[cell.col];
    // a stale cell against a shrunken label set (one render ahead of
    // the reset effect) renders no panel rather than a wrong pair
    if (actualLabel === undefined || predictedLabel === undefined) {
      return null;
    }
    const count = counts[cell.row]?.[cell.col] ?? 0;
    const rowTotal = counts[cell.row]?.reduce((a, b) => a + b, 0) ?? 0;
    const share = rowTotal > 0 ? (count / rowTotal) * 100 : 0;
    const examples = rows
      .filter(
        (row) =>
          String(row.actual) === actualLabel &&
          String(row.predicted) === predictedLabel,
      )
      .slice(0, 8)
      .map((row) => formatEvalValue(row.name));
    return { actualLabel, predictedLabel, count, rowTotal, share, examples };
  }, [cell, counts, classes, rows]);
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          aria-pressed={normalized}
          onClick={() => setNormalized((prev) => !prev)}
        >
          {normalized ? "Show raw counts" : "Show normalized (per true class)"}
        </Button>
      </div>
      <PlotlyFigure
        data={traces}
        layout={layout}
        height={300}
        ariaLabel={`the confusion matrix heatmap over ${rows.length} evaluation rows and ${classes.length} classes`}
        emptyHint="No class pairs to chart."
        onPointSelect={handlePointSelect}
      />
      {detail !== null && cell !== null ? (
        <div
          className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {`actual ${detail.actualLabel} → predicted ${detail.predictedLabel}: ${detail.count} sample${detail.count === 1 ? "" : "s"} (${detail.share.toFixed(1)}% of row)`}
            </p>
            <Button size="sm" variant="outline" onClick={() => setCell(null)}>
              Clear
            </Button>
          </div>
          <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
            {detail.count > 0 ? (
              <>
                Examples (up to 8, the rows&apos; own identities):{" "}
                {detail.examples.join(" · ")}
                {detail.count > detail.examples.length
                  ? ` · +${detail.count - detail.examples.length} more`
                  : ""}
              </>
            ) : (
              <>
                No sample in this evaluation sample landed in this cell —
                the count is a real zero, not a missing value.
              </>
            )}
          </p>
        </div>
      ) : null}
    </div>
  );
}

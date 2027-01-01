/** The regression parity scatter with the identity reference line.
 *
 * Extracted from the ML workspace verbatim (part21 §3.1: the proven
 * §22.5 implementation becomes the shared layer's regression anchor):
 * two traces over the aligned sample (markers + the dashed y=x line),
 * and the click-through sample inspector riding `onRowSelect`.
 *
 * part23 §5.3 — the multi-trace guard: the y=x reference trace is
 * `interactive: false` (PlotlyFigure drops its points before they
 * reach this component), and the select handler additionally
 * rejects any click that positively identifies the reference trace —
 * a click on the identity line can never select a sample row.
 *
 * part27 Phase 10 — the hover restriction: the hover tooltip carries
 * EXACTLY the two requested values (Actual and Predicted) — never row
 * IDs, SMILES, residual or any other field (the spec's own rule: the
 * rich per-sample detail belongs to the CLICK surface, the compact
 * inspector, not to the hover).  `customdata` is trimmed to the pair
 * so even a misconfigured template cannot leak more.
 */
import { useMemo } from "react";

import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import type { PlotTrace } from "@/components/charts/PlotlyFigure";
import type { EvaluationRow } from "@/services/ml/client";

export interface ParityChartProps {
  readonly rows: readonly {
    readonly name: unknown;
    readonly actual: unknown;
    readonly predicted: unknown;
    readonly residual: number | null;
    readonly smiles: string | null;
  }[];
  readonly onRowSelect: (row: EvaluationRow) => void;
}

export function ParityChart({
  rows,
  onRowSelect,
}: ParityChartProps) {
  const traces = useMemo<readonly PlotTrace[]>(() => {
    const xs = rows.map((row) => row.actual as number);
    const ys = rows.map((row) => row.predicted as number);
    const lo = Math.min(...xs, ...ys);
    const hi = Math.max(...xs, ...ys);
    const pad = (hi - lo) * 0.05 || 0.5;
    const x0 = lo - pad;
    const x1 = hi + pad;
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "samples",
        x: xs,
        y: ys,
        // part27 Phase 10 — customdata carries ONLY the actual/
        // predicted pair: the hover is the two requested values, and
        // no other field rides the wire where a template could print it
        customdata: rows.map((row) => [row.actual, row.predicted]),
        hovertemplate:
          "actual %{customdata[0]:.4g}" +
          "<br>predicted %{customdata[1]:.4g}<extra></extra>",
        marker: { color: "var(--chart-1)", size: 7, opacity: 0.85 },
      },
      {
        type: "scatter",
        mode: "lines",
        name: "y = x",
        x: [x0, x1],
        y: [x0, x1],
        showlegend: false,
        hoverinfo: "skip",
        // part23 §5.3 — the reference line is decoration: its two
        // points must never reach onPointSelect as sample rows
        interactive: false,
        line: { color: "var(--chart-5)", width: 1, dash: "dot" },
      },
    ];
  }, [rows]);
  const layout = useMemo(
    () => ({
      xaxis: { title: { text: "actual" }, scaleanchor: "y", scaleratio: 1 },
      yaxis: { title: { text: "predicted" } },
      margin: { l: 56, r: 12, t: 8, b: 40 },
    }),
    [],
  );
  return (
    <PlotlyFigure
      data={traces}
      layout={layout}
      height={300}
      ariaLabel="the actual-versus-predicted parity scatter over the evaluation sample"
      emptyHint="No numeric actual/predicted pairs to plot."
      onPointSelect={(point) => {
        // part23 §5.3 — the belt-and-suspenders multi-trace guard:
        // the reference trace is non-interactive so its clicks never
        // arrive, but a payload that positively identifies it (by
        // trace name or by its curve index in this component's own
        // two-trace array) is rejected before the bounds check too
        if (point.traceName === "y = x" || point.curveNumber === 1) {
          return;
        }
        const index = point.pointIndex ?? null;
        if (index === null || index < 0 || index >= rows.length) return;
        onRowSelect(rows[index] as EvaluationRow);
      }}
    />
  );
}

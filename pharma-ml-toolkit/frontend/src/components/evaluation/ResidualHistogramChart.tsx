/** The residual distribution over the sample's own residuals.
 *
 * part21 §3.1: a bar chart over the backend-computed histogram (the
 * bin edges and counts the evaluation block attached) — the frontend
 * renders what the backend computed, never re-binning in TypeScript.
 *
 * part23 §5.3 — interactive point inspection: a click on a bar opens
 * the detail line under the chart (the bin's own [lo, hi) edges and
 * its count, straight from the bar's customdata). A click without
 * well-formed customdata changes nothing; a new histogram clears the
 * detail.
 */
import { useEffect, useMemo, useState } from "react";

import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import type { PlotPoint, PlotTrace } from "@/components/charts/PlotlyFigure";
import type { ResidualDiagnostics } from "@/services/ml/client";

export interface ResidualHistogramChartProps {
  readonly diagnostics: ResidualDiagnostics;
}

/** One clicked histogram bin (its own customdata [lo, hi, count]). */
interface BinDetail {
  readonly lo: number;
  readonly hi: number;
  readonly count: number;
}

export function ResidualHistogramChart({
  diagnostics,
}: ResidualHistogramChartProps) {
  const [detail, setDetail] = useState<BinDetail | null>(null);
  // part23 §5.3 — no stale detail across a new histogram
  useEffect(() => {
    setDetail(null);
  }, [diagnostics]);
  const { traces, layout } = useMemo(() => {
    const edges = diagnostics.histogram.bin_edges;
    const counts = diagnostics.histogram.counts;
    const centers: number[] = [];
    const widths: number[] = [];
    for (let i = 0; i < counts.length; i++) {
      const lo = edges[i] ?? 0;
      const hi = edges[i + 1] ?? lo + 1;
      centers.push((lo + hi) / 2);
      widths.push(Math.max(hi - lo, 1e-9));
    }
    const traces: readonly PlotTrace[] = [
      {
        type: "bar",
        name: "residuals",
        x: centers,
        y: counts,
        width: widths,
        customdata: centers.map((_, i) => [edges[i], edges[i + 1], counts[i]]),
        hovertemplate:
          "residual bin [%{customdata[0]:.4g}, %{customdata[1]:.4g})" +
          "<br>count %{customdata[2]}<extra></extra>",
        marker: { color: "var(--chart-2)" },
      },
    ];
    return {
      traces,
      layout: {
        xaxis: { title: { text: "residual (actual − predicted)" } },
        yaxis: { title: { text: "count" } },
        bargap: 0.05,
        margin: { l: 56, r: 12, t: 8, b: 40 },
      },
    };
  }, [diagnostics]);
  // part23 §5.3 — the click reads the bar's own customdata triple;
  // anything else is ignored, never re-derived from the bar center
  const handlePointSelect = (point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 3) return;
    const [lo, hi, count] = data as readonly unknown[];
    if (typeof lo !== "number" || typeof hi !== "number") return;
    if (typeof count !== "number") return;
    setDetail({ lo, hi, count });
  };
  return (
    <div>
      <PlotlyFigure
        data={traces}
        layout={layout}
        height={240}
        ariaLabel="the residual distribution histogram over the evaluation sample"
        emptyHint="No residuals to histogram."
        onPointSelect={handlePointSelect}
      />
      {detail !== null ? (
        <p
          className="mt-1 text-[11px] text-[var(--color-foreground)]"
          aria-live="polite"
        >
          {`bin [${detail.lo.toFixed(4)}, ${detail.hi.toFixed(4)}): ${detail.count} sample${detail.count === 1 ? "" : "s"}`}
        </p>
      ) : null}
    </div>
  );
}

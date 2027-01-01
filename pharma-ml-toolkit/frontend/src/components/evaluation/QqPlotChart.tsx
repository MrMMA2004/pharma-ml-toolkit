/** The normal Q–Q plot of the sample's residuals.
 *
 * part21 §3.1: the backend computed the Blom-position theoretical
 * quantiles and the standardized empirical order statistics — the
 * frontend draws exactly those pairs against the identity line. A
 * heavy-tailed deviation from the line is the honest signal it shows;
 * the reference line is the visual anchor, never a fitted claim.
 *
 * part23 §5.3 — interactive point inspection: a click on an ordered
 * residual opens the detail line under the chart (theoretical vs
 * empirical from the point's own customdata, plus the point's
 * 1-based order position). The y=x reference line is
 * `interactive: false` — its two endpoints can never be misattributed
 * as ordered residuals. A click without well-formed customdata
 * changes nothing; a new pair set clears the detail.
 */
import { useEffect, useMemo, useState } from "react";

import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import type { PlotPoint, PlotTrace } from "@/components/charts/PlotlyFigure";
import type { QQPoints } from "@/services/ml/client";

export interface QqPlotChartProps {
  readonly qq: QQPoints;
}

/** One clicked ordered-residual point (its own customdata pair). */
interface QqDetail {
  readonly theoretical: number;
  readonly empirical: number;
  readonly order: number;
  readonly n: number;
}

export function QqPlotChart({ qq }: QqPlotChartProps) {
  const [detail, setDetail] = useState<QqDetail | null>(null);
  // part23 §5.3 — no stale detail across a new pair set
  useEffect(() => {
    setDetail(null);
  }, [qq]);
  const traces = useMemo<readonly PlotTrace[]>(() => {
    const xs = qq.theoretical;
    const ys = qq.empirical;
    const lo = Math.min(...xs, ...ys);
    const hi = Math.max(...xs, ...ys);
    const pad = (hi - lo) * 0.05 || 0.5;
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "ordered residuals",
        x: xs,
        y: ys,
        customdata: xs.map((x, i) => [x, ys[i]]),
        hovertemplate:
          "theoretical %{customdata[0]:.4g}" +
          "<br>empirical %{customdata[1]:.4g}<extra></extra>",
        marker: { color: "var(--chart-4)", size: 6, opacity: 0.85 },
      },
      {
        type: "scatter",
        mode: "lines",
        name: "y = x",
        x: [lo - pad, hi + pad],
        y: [lo - pad, hi + pad],
        showlegend: false,
        hoverinfo: "skip",
        // part23 §5.3 — the reference line is decoration: its two
        // endpoints never reach onPointSelect as ordered residuals
        interactive: false,
        line: { color: "var(--chart-5)", width: 1, dash: "dot" },
      },
    ];
  }, [qq]);
  // part23 §5.3 — the click reads the point's own customdata pair;
  // the 1-based order position rides the scalar pointIndex (an
  // ordered residual is the i-th of n, never a bare array cell)
  const handlePointSelect = (point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 2) return;
    const [theoretical, empirical] = data as readonly unknown[];
    if (typeof theoretical !== "number" || typeof empirical !== "number") {
      return;
    }
    const index = point.pointIndex;
    if (index === null || index < 0 || index >= qq.theoretical.length) {
      return;
    }
    setDetail({
      theoretical,
      empirical,
      order: index + 1,
      n: qq.theoretical.length,
    });
  };
  return (
    <div>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "theoretical normal quantile" } },
          yaxis: { title: { text: "residual (standardized)" } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={240}
        ariaLabel="the normal quantile-quantile plot of the evaluation sample's residuals"
        emptyHint="No residual quantile pairs to plot."
        onPointSelect={handlePointSelect}
      />
      {detail !== null ? (
        <p
          className="mt-1 text-[11px] text-[var(--color-foreground)]"
          aria-live="polite"
        >
          {`theoretical ${detail.theoretical.toFixed(4)} vs empirical ${detail.empirical.toFixed(4)} (point ${detail.order} of ${detail.n})`}
        </p>
      ) : null}
    </div>
  );
}

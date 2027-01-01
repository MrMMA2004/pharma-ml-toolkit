/** The per-class one-vs-rest ROC curves.
 *
 * part21 §3.1: one line per class over the backend-computed FPR/TPR
 * walks (each class colored from the design-token palette —
 * colorblind-aware by construction), the chance diagonal as the
 * dashed anchor, and the class's own AUC + sample counts in the
 * legend/hover. Only the classes with both positives and negatives
 * in the sample are here — the backend omits the rest honestly.
 *
 * part23 §5.3 — interactive point inspection: a click on a curve
 * point opens the threshold detail line under the chart (the point's
 * own customdata: label, FPR, TPR, threshold, plus the curve's AUC).
 * The chance diagonal is `interactive: false` — its two points are
 * decoration and can never be misattributed as threshold points. A
 * click without well-formed customdata changes nothing (honest
 * no-metadata handling); a new curve set clears the detail.
 */
import { useEffect, useMemo, useState } from "react";

import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import type { PlotPoint, PlotTrace } from "@/components/charts/PlotlyFigure";
import { seriesStyle } from "@/services/design/seriesStyle";
import type { RocCurveSeries } from "@/services/ml/client";

export interface RocCurveChartProps {
  readonly curves: readonly RocCurveSeries[];
}

/** One clicked ROC operating point (the trace's own customdata). */
interface ThresholdDetail {
  readonly label: string;
  readonly threshold: number;
  readonly fpr: number;
  readonly tpr: number;
  readonly auc: number;
}

export function RocCurveChart({ curves }: RocCurveChartProps) {
  const [detail, setDetail] = useState<ThresholdDetail | null>(null);
  // part23 §5.3 — no stale detail across a new curve set
  useEffect(() => {
    setDetail(null);
  }, [curves]);
  const traces = useMemo<readonly PlotTrace[]>(() => {
    const series: PlotTrace[] = curves.map((curve, i) => {
      // part27 Phase 7 (r595) — the series-differentiation engine:
      // the one-vs-rest ROC family is the same open-ended
      // multi-class surface as the PR curves — the seven-token
      // hue cycle with the dash ladder at the period, never a
      // five-token wrap
      const { color, dash } = seriesStyle(i);
      return {
        type: "scatter",
        mode: "lines",
        name: `${curve.label} (AUC ${curve.auc.toFixed(3)})`,
        x: curve.fpr,
        y: curve.tpr,
        customdata: curve.fpr.map((fpr, j) => [
          curve.label,
          fpr,
          curve.tpr[j],
          curve.thresholds[j],
        ]),
        hovertemplate:
          "%{customdata[0]}<br>FPR %{customdata[1]:.4g}" +
          "<br>TPR %{customdata[2]:.4g}" +
          "<br>threshold ≥ %{customdata[3]:.4g}<extra></extra>",
        line: {
          color,
          width: 2,
          dash,
        },
      };
    });
    series.push({
      type: "scatter",
      mode: "lines",
      name: "chance",
      x: [0, 1],
      y: [0, 1],
      showlegend: false,
      hoverinfo: "skip",
      // part23 §5.3 — the chance diagonal is decoration: its points
      // never reach onPointSelect as threshold points
      interactive: false,
      line: { color: "var(--chart-5)", width: 1, dash: "dot" },
    });
    return series;
  }, [curves]);
  // part23 §5.3 — the click reads the point's own customdata (label,
  // fpr, tpr, threshold) and the curve's own AUC; anything else is
  // ignored, never approximated from the plot position
  const handlePointSelect = (point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 4) return;
    const [label, fpr, tpr, threshold] = data as readonly unknown[];
    if (typeof label !== "string") return;
    if (typeof fpr !== "number" || typeof tpr !== "number") return;
    if (typeof threshold !== "number") return;
    const curve = curves.find((c) => c.label === label);
    if (curve === undefined) return;
    setDetail({ label, threshold, fpr, tpr, auc: curve.auc });
  };
  return (
    <div>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "false-positive rate" }, range: [0, 1] },
          yaxis: { title: { text: "true-positive rate" }, range: [0, 1] },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={280}
        ariaLabel="the one-vs-rest ROC curves per class over the evaluation sample"
        emptyHint="No ROC curves in this answer."
        onPointSelect={handlePointSelect}
      />
      {detail !== null ? (
        <p
          className="mt-1 text-[11px] text-[var(--color-foreground)]"
          aria-live="polite"
        >
          {`label ${detail.label} · threshold ${detail.threshold.toFixed(3)} · FPR ${detail.fpr.toFixed(3)} · TPR ${detail.tpr.toFixed(3)} · AUC ${detail.auc.toFixed(3)}`}
        </p>
      ) : null}
    </div>
  );
}

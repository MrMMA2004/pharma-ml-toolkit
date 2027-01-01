/** The per-class one-vs-rest Precision–Recall curves.
 *
 * part21 §3.1: one line per class over the backend-computed
 * recall/precision walks, each carrying its own average precision and
 * — the imbalance-honest rail — its PREVALENCE baseline as the dashed
 * horizontal (a class present in 10% of the sample anchors its no-skill
 * line at 0.10, never at ROC's 0.5): on imbalanced data the PR curve's
 * baseline is the honest reference, not the ROC diagonal.
 *
 * part23 §5.3 — interactive point inspection: a click on a curve
 * point opens the threshold detail line under the chart (the point's
 * own customdata: label, recall, precision, threshold, plus the
 * curve's AP and prevalence). The prevalence baselines are
 * `interactive: false` — their points are reference decoration and
 * can never be misattributed as curve operating points. A click
 * without well-formed customdata changes nothing (honest no-metadata
 * handling); a new curve set clears the detail.
 */
import { useEffect, useMemo, useState } from "react";

import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import type { PlotPoint, PlotTrace } from "@/components/charts/PlotlyFigure";
import { seriesStyle } from "@/services/design/seriesStyle";
import type { PrCurveSeries } from "@/services/ml/client";

export interface PrCurveChartProps {
  readonly curves: readonly PrCurveSeries[];
}

/** One clicked PR operating point (the trace's own customdata). */
interface ThresholdDetail {
  readonly label: string;
  readonly threshold: number;
  readonly recall: number;
  readonly precision: number;
  readonly averagePrecision: number;
  readonly prevalence: number;
}

export function PrCurveChart({ curves }: PrCurveChartProps) {
  const [detail, setDetail] = useState<ThresholdDetail | null>(null);
  // part23 §5.3 — no stale detail across a new curve set
  useEffect(() => {
    setDetail(null);
  }, [curves]);
  const traces = useMemo<readonly PlotTrace[]>(() => {
    const series: PlotTrace[] = [];
    curves.forEach((curve, i) => {
      // part27 Phase 7 (r594) — the series-differentiation engine:
      // the multi-class family can exceed the palette (a 10-class
      // problem renders 10 curves), so the hue cycle rides the
      // seven-token set and the dash ladder engages at the period —
      // never a bare five-token wrap with two indistinguishable
      // curves in one hue
      const { color, dash } = seriesStyle(i);
      series.push({
        type: "scatter",
        mode: "lines",
        name: `${curve.label} (AP ${curve.average_precision.toFixed(3)})`,
        x: curve.recall,
        y: curve.precision,
        customdata: curve.recall.map((rec, j) => [
          curve.label,
          rec,
          curve.precision[j],
          curve.thresholds[j],
        ]),
        hovertemplate:
          "%{customdata[0]}<br>recall %{customdata[1]:.4g}" +
          "<br>precision %{customdata[2]:.4g}" +
          "<br>threshold ≥ %{customdata[3]:.4g}<extra></extra>",
        line: { color, width: 2, dash },
      });
      series.push({
        type: "scatter",
        mode: "lines",
        name: `${curve.label} prevalence`,
        x: [0, 1],
        y: [curve.prevalence, curve.prevalence],
        showlegend: false,
        hovertemplate:
          "%{customdata[0]}<br>prevalence %{y:.4g}<extra></extra>",
        customdata: curve.recall.map(() => [curve.label]),
        // part23 §5.3 — the prevalence baseline is decoration: its
        // points never reach onPointSelect as operating points
        interactive: false,
        line: { color, width: 1, dash: "dot" },
      });
    });
    return series;
  }, [curves]);
  // part23 §5.3 — the click reads the point's own customdata (label,
  // recall, precision, threshold) and the curve's own AP/prevalence;
  // anything else is ignored, never approximated from the position
  const handlePointSelect = (point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 4) return;
    const [label, recall, precision, threshold] = data as readonly unknown[];
    if (typeof label !== "string") return;
    if (typeof recall !== "number" || typeof precision !== "number") return;
    if (typeof threshold !== "number") return;
    const curve = curves.find((c) => c.label === label);
    if (curve === undefined) return;
    setDetail({
      label,
      threshold,
      recall,
      precision,
      averagePrecision: curve.average_precision,
      prevalence: curve.prevalence,
    });
  };
  return (
    <div>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "recall" }, range: [0, 1] },
          yaxis: { title: { text: "precision" }, range: [0, 1] },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={280}
        ariaLabel="the one-vs-rest precision-recall curves per class over the evaluation sample"
        emptyHint="No PR curves in this answer."
        onPointSelect={handlePointSelect}
      />
      {detail !== null ? (
        <p
          className="mt-1 text-[11px] text-[var(--color-foreground)]"
          aria-live="polite"
        >
          {`label ${detail.label} · precision ${detail.precision.toFixed(3)} · recall ${detail.recall.toFixed(3)} · threshold ${detail.threshold.toFixed(3)} · AP ${detail.averagePrecision.toFixed(3)} · prevalence ${detail.prevalence.toFixed(3)}`}
        </p>
      ) : null}
    </div>
  );
}

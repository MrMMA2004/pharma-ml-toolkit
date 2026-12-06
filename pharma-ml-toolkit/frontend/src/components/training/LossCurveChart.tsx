/**
 * The shared training-history chart (part21 §3.3).
 *
 * Extracted from the Deep Learning workspace (the live loss/validation
 * curve) as the reusable training visualization: a real Plotly line
 * chart drawn from the REAL per-epoch telemetry points (no chart
 * fabrication: two lines over the points the backend actually
 * published, the missing points of either series skipped, axes
 * labelled honestly; §22.2's learning-curve form, §22.4's per-point
 * hover without any mouse-following crosshair).
 *
 * The component displays only the signals the backend supplies — the
 * `TrainingMetricsPoint` contract (train_loss, val_loss, best_val,
 * stale) — and never invents accuracy, learning-rate, or epoch values
 * that no lane publishes. Additional series (train/val accuracy,
 * learning-rate schedule, epoch duration) attach here the day their
 * lanes genuinely emit them.
 *
 * part23 §5.3 — interactive point inspection: a click on either line
 * opens the detail line under the chart with the clicked epoch's own
 * COMPLETE record (train loss, validation loss, and the best-val
 * marker when that epoch's validation loss is the running best). The
 * epoch comes from the point's own customdata — never the plot
 * position — and a missing series reads as an honest "—". A new
 * telemetry envelope set clears the detail.
 */
import { useEffect, useMemo, useState } from "react";

import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import type { PlotPoint, PlotTrace } from "@/components/charts/PlotlyFigure";
import type { TrainingMetricsPoint } from "@/services/dl/client";

export interface LossCurveChartProps {
  readonly points: readonly TrainingMetricsPoint[];
  /**
   * part26 R15 — the accessible description of THIS mounting (the
   * Monitor stage keeps the default "live" wording; a result card
   * charting the FINAL history passes its own honest label).
   */
  readonly ariaLabel?: string;
}

/** One clicked epoch's own record (looked up by its customdata epoch). */
interface EpochDetail {
  readonly epoch: number;
  readonly trainLoss: number | null;
  readonly valLoss: number | null;
  readonly bestSoFar: boolean;
}

export function LossCurveChart({
  points,
  ariaLabel = "the live train and validation loss per epoch",
}: LossCurveChartProps) {
  const [detail, setDetail] = useState<EpochDetail | null>(null);
  // part23 §5.3 — no stale detail across a new telemetry set
  useEffect(() => {
    setDetail(null);
  }, [points]);
  const traces = useMemo<readonly PlotTrace[]>(() => {
    const series = (key: "train_loss" | "val_loss"): readonly {
      epoch: number;
      value: number;
    }[] =>
      points
        .filter((p) => {
          const value = p[key];
          return value !== null && Number.isFinite(value);
        })
        .map((p) => ({ epoch: p.epoch, value: p[key] as number }));
    const train = series("train_loss");
    const val = series("val_loss");
    return [
      {
        type: "scatter",
        mode: "lines+markers",
        name: "train loss",
        x: train.map((p) => p.epoch),
        y: train.map((p) => p.value),
        customdata: train.map((p) => [p.epoch]),
        hovertemplate: "epoch %{customdata[0]} · train %{y:.4g}<extra></extra>",
        line: { color: "var(--chart-1)", width: 2 },
        marker: { size: 4 },
      },
      {
        type: "scatter",
        mode: "lines+markers",
        name: "validation loss",
        x: val.map((p) => p.epoch),
        y: val.map((p) => p.value),
        customdata: val.map((p) => [p.epoch]),
        hovertemplate: "epoch %{customdata[0]} · val %{y:.4g}<extra></extra>",
        line: { color: "var(--chart-3)", width: 2, dash: "dash" },
        marker: { size: 4 },
      },
    ];
  }, [points]);
  // part23 §5.3 — the click reads the point's own customdata epoch and
  // hands back that epoch's COMPLETE telemetry record (both losses +
  // the running-best marker the envelope carries); an unknown epoch
  // or missing customdata changes nothing
  const handlePointSelect = (point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 1) return;
    const [epoch] = data as readonly unknown[];
    if (typeof epoch !== "number" || !Number.isInteger(epoch)) return;
    const record = points.find((p) => p.epoch === epoch);
    if (record === undefined) return;
    setDetail({
      epoch: record.epoch,
      trainLoss: record.train_loss,
      valLoss: record.val_loss,
      bestSoFar:
        record.val_loss !== null &&
        record.best_val !== null &&
        record.val_loss === record.best_val,
    });
  };
  if (points.length < 2) {
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">
        Waiting for at least two epochs of telemetry — the backend
        publishes one `training.metrics` envelope per epoch.
      </p>
    );
  }
  return (
    <div>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "epoch" } },
          yaxis: { title: { text: "loss" } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={260}
        ariaLabel={ariaLabel}
        onPointSelect={handlePointSelect}
      />
      {detail !== null ? (
        <p
          className="mt-1 text-[11px] text-[var(--color-foreground)]"
          aria-live="polite"
        >
          {`epoch ${detail.epoch} · train loss ${detail.trainLoss === null ? "—" : detail.trainLoss.toFixed(4)} · val loss ${detail.valLoss === null ? "—" : detail.valLoss.toFixed(4)}${detail.bestSoFar ? " · best validation loss so far (the envelope's own best_val)" : ""}`}
        </p>
      ) : null}
    </div>
  );
}

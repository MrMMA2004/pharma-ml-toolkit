import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowDownToLine,
} from "lucide-react";
import {
  Button,
} from "@/components/ui/button";
import {
  fmt2,
  fmtN,
  useTranslation,
} from "@/services/i18n";
import {
  formatValue,
} from "@/components/evaluation/EvaluationCharts";
import { ApiError } from "@/services/api/client";
import { saveDownloadedBlob } from "@/services/artifacts/download";
import { jobsApi } from "@/services/jobs/client";
import { useJob } from "@/hooks/useJobTracking";
import {
  type ADAnalyzeResult,
  type ADFrameRow,
  type AdSpaceBlock,
  type ConformalIntervalRow,
  type DriftFeatureRow,
  type MultiresponseResidualBlock,
  type MultiresponseTrainResponse,
  type TrainedModelView,
  type WilliamsFrameRow,
  type WilliamsResultPayload,
  mlApi,
  type WilliamsTestRow,
  type WorkflowArtifactView,
  type WorkflowRunRecordView,
} from "@/services/ml/client";
import {
  PlotlyFigure,
  type PlotPoint,
  type PlotTrace,
} from "@/components/charts/PlotlyFigure";

/** A dismissible error banner (§8.3: clear, actionable errors). */
export function ErrorBanner({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">{t.mlSelectDataset.requestFailedPrefix}</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

export function FeatureChips({
  title,
  columns,
}: {
  title: string;
  columns: readonly string[];
}) {
  const { t } = useTranslation();
  const chipStrings = t.mlTargetFeatures;
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold text-[var(--color-foreground)]">
        {title} ({columns.length})
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {columns.length === 0 ? (
          <span className="text-[11px] text-[var(--color-muted-foreground)]">{chipStrings.chipsNone}</span>
        ) : (
          columns.slice(0, 24).map((name) => (
            <span
              key={name}
              className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]"
            >
              {name}
            </span>
          ))
        )}
        {columns.length > 24 ? (
          <span className="text-[10px] text-[var(--color-muted-foreground)]">
            {fmtN(chipStrings.chipsMoreTemplate, [
              String(columns.length - 24),
            ])}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** The trained model card — the train job's relayed result view. */
export function TrainedModelCard({ model }: { model: TrainedModelView }) {
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--color-foreground)]">{model.name}</span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.task}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.model_id}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.n_train_rows} train rows
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          fit {model.fit_seconds.toFixed(2)} s
        </span>
      </div>
      {model.cv_scores !== null && model.cv_scores.length > 0 ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
          <table className="w-full border-collapse text-[11px]">
            <thead className="bg-[var(--color-muted)]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">fold</th>
                {model.cv_scores?.map((_, i) => (
                  <th key={i} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">{i}</th>
                ))}
                <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">mean ± std</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">score</td>
                {model.cv_scores?.map((score, i) => (
                  <td key={i} className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{score.toFixed(4)}</td>
                ))}
                <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">
                  {model.cv_mean === null ? "—" : model.cv_mean.toFixed(4)} ±{" "}
                  {model.cv_std === null ? "—" : model.cv_std.toFixed(4)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          No CV scores in this view — the registry entry carries no
          cross-validation summary (they show as — in Compare).
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-1">
        {Object.entries(model.best_params).map(([key, value]) => (
          <span key={key} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
            {key}: {formatValue(value)}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        The authoritative REST result of the train job, parsed at
        runtime — the fitted estimator itself stays server-side in the
        session model store.
      </p>
    </div>
  );
}

/**
 * part23 §5.3 — one customdata slot as a number-or-null (a missing
 * value stays missing, never a fabricated 0).
 */
export function asNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}

/**
 * part23 §5.2/§5.3 — the residual sample's per-point inspection
 * payload: the test-row index (the block carries no row names, so the
 * index is the honest identity), the actual, the predicted and the
 * residual from the response's own aligned arrays.
 */
export function buildMrResidualCustomdata(
  block: MultiresponseResidualBlock,
): readonly (readonly unknown[])[] {
  return block.actual.map((value, i) => [
    i,
    value,
    block.predicted[i] ?? null,
    block.residual[i] ?? null,
  ]);
}

/**
 * part23 §5.2 — the target-correlation matrix as a REAL heatmap (the
 * shape view; the table beside it stays the precise/accessible view —
 * the defect was the text table as the chart's SUBSTITUTE). Both axes
 * are target names, the diverging scale is pinned to the correlation
 * range [-1, 1] on the app's own chart tokens, and a cell click rides
 * the heatmap [row, col] pointNumber pair through the §5.3 contract:
 * the panel names the REAL target pair and its Pearson r, never a
 * plot coordinate. A new matrix clears the selection.
 */
export function MrCorrelationHeatmap({
  matrix,
}: {
  matrix: MultiresponseTrainResponse["target_correlation_matrix"];
}) {
  const [cell, setCell] = useState<{
    readonly row: number;
    readonly col: number;
  } | null>(null);
  const { traces, targets } = useMemo(() => {
    const names = Object.keys(matrix);
    return {
      targets: names,
      traces: [
        {
          type: "heatmap",
          z: names.map((row) =>
            names.map((col) => matrix[row]?.[col] ?? null),
          ),
          x: names,
          y: names,
          hovertemplate: "target %{y} × %{x}: r = %{z}<extra></extra>",
          colorscale: [
            [0, "var(--chart-3)"],
            [0.5, "rgba(127, 127, 127, 0.10)"],
            [1, "var(--chart-1)"],
          ],
          zmin: -1,
          zmax: 1,
          colorbar: { title: { text: "r", side: "right" } },
        },
      ] as readonly PlotTrace[],
    };
  }, [matrix]);
  // §5.3 — no stale cell selection across a new matrix
  useEffect(() => {
    setCell(null);
  }, [matrix]);
  // a cell click maps the heatmap [row, col] pair through the target
  // names; an out-of-range pair is ignored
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
      row >= targets.length ||
      col >= targets.length
    ) {
      return;
    }
    setCell({ row, col });
  };
  const detail = useMemo(() => {
    if (cell === null) return null;
    const rowName = targets[cell.row];
    const colName = targets[cell.col];
    // a stale cell against a shrunken target set renders no panel
    // rather than a wrong pair
    if (rowName === undefined || colName === undefined) return null;
    const value = matrix[rowName]?.[colName] ?? null;
    return {
      rowName,
      colName,
      text:
        value === null
          ? `target ${rowName} × target ${colName}: r = null`
          : `target ${rowName} × target ${colName}: r = ${value.toFixed(2)}`,
    };
  }, [cell, targets, matrix]);
  return (
    <div className="mt-2">
      <PlotlyFigure
        data={traces}
        height={280}
        ariaLabel={`the target correlation heatmap over ${targets.length} targets`}
        emptyHint="No targets to correlate yet — run the train to chart the real matrix."
        layout={{
          xaxis: { title: { text: "target" }, constrain: "domain" },
          yaxis: { autorange: "reversed" },
          margin: { l: 64, r: 12, t: 8, b: 48 },
        }}
        onPointSelect={handlePointSelect}
      />
      {detail !== null ? (
        <div
          className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {detail.text}
            </p>
            <Button size="sm" variant="outline" onClick={() => setCell(null)}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * part23 §5.2 — the drift verdicts as a REAL horizontal bar chart
 * (worst PSI at the top — plotly draws y categories bottom-up, so the
 * ascending sort lands the biggest bar first). The marker color rides
 * the verdict on the app's own chart tokens, and the whole row (KS
 * statistic, KS p-value, verdict) rides customdata so the §5.3 hover
 * names the engine's own numbers, never just the bar length. A null
 * KS statistic/p-value is shown as — (missing stays missing).
 */
export function buildDriftPsiTraces(
  features: readonly DriftFeatureRow[],
): readonly PlotTrace[] {
  const ordered = [...features].sort((a, b) => a.psi - b.psi);
  return [
    {
      type: "bar",
      orientation: "h",
      name: "psi",
      x: ordered.map((row) => row.psi),
      y: ordered.map((row) => row.feature),
      customdata: ordered.map((row) => [
        row.feature,
        row.psi,
        row.ks_statistic ?? "—",
        row.ks_pvalue ?? "—",
        row.verdict,
      ]),
      hovertemplate:
        "%{customdata[0]}<br>psi %{x:.4g}" +
        "<br>ks %{customdata[2]} · ks p %{customdata[3]}" +
        "<br>verdict %{customdata[4]}<extra></extra>",
      marker: {
        color: ordered.map((row) =>
          row.verdict === "shifted"
            ? "var(--chart-3)"
            : row.verdict === "moderate"
              ? "var(--chart-2)"
              : "var(--chart-1)",
        ),
      },
    },
  ];
}

/**
 * part23 §5.2 — the split-conformal interval rows as a REAL interval
 * plot: the prediction as markers over the test-row index with the
 * lower/upper bounds as dashed reference lines (interactive: false —
 * a bound is decoration, never a sample point). The bounds and the
 * prediction ride customdata so the §5.3 hover names the whole row.
 */
export function buildConformalIntervalTraces(
  intervals: readonly ConformalIntervalRow[],
): readonly PlotTrace[] {
  const xs = intervals.map((_, i) => i);
  const bounds = {
    type: "scatter",
    mode: "lines",
    x: xs,
    interactive: false,
    line: { color: "var(--chart-4)", width: 1.5, dash: "dot" },
  };
  return [
    {
      type: "scatter",
      mode: "markers",
      name: "prediction",
      x: xs,
      y: intervals.map((row) => row.prediction),
      customdata: intervals.map((row, i) => [
        i,
        row.lower,
        row.prediction,
        row.upper,
      ]),
      hovertemplate:
        "test[%{customdata[0]}]" +
        "<br>prediction %{customdata[2]:.4g}" +
        "<br>interval [%{customdata[1]:.4g}, %{customdata[3]:.4g}]<extra></extra>",
      marker: { color: "var(--chart-1)", size: 7 },
    },
    { ...bounds, name: "lower bound", y: intervals.map((row) => row.lower) },
    { ...bounds, name: "upper bound", y: intervals.map((row) => row.upper) },
  ];
}

/**
 * §24.2.B — the query-distance scatter: every query compound by its
 * kNN distance (x) against the predicted value (y), in-domain and
 * out-of-domain as distinct categories, with the analysis&apos;s own
 * distance threshold drawn as the reference line. §24.2.C rides the
 * same frame when the bootstrap uncertainty ran: the prediction_sd
 * values with their threshold.
 *
 * part23 §5.3 — interactive point inspection: the customdata carries
 * the compound&apos;s stable identity (name, verdicts, kNN distance,
 * predicted value, prediction sd), so a click on EITHER chart opens
 * the compound detail panel under the section — never a plot
 * coordinate. A new frame clears the selection.
 */
export interface AdPointDetail {
  readonly name: string;
  readonly verdict: string;
  readonly knn: number | null;
  readonly predicted: number | null;
  readonly sd: number | null;
}

export function ADQueryScatter({
  analysis,
}: {
  analysis: ADAnalyzeResult["analysis"];
}) {
  const frame = analysis.frame;
  const [detail, setDetail] = useState<AdPointDetail | null>(null);
  const hasUncertainty = frame.some(
    (row) => row.prediction_sd !== null && row.knn_distance !== null,
  );
  // §5.3 — no stale selection across a new analysis frame
  useEffect(() => {
    setDetail(null);
  }, [frame]);
  // §5.3 — a click maps the point's own customdata (the compound's
  // stable identity) into the compound detail panel
  const handlePointSelect = useCallback((point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 7) return;
    const [name, verdict, , , knn, predicted, sd] = data;
    if (typeof name !== "string") return;
    setDetail({
      name,
      verdict: String(verdict),
      knn: asNumberOrNull(knn),
      predicted: asNumberOrNull(predicted),
      sd: asNumberOrNull(sd),
    });
  }, []);
  const domainTraces = useMemo<readonly PlotTrace[]>(() => {
    const inside = frame.filter((row) => row.inside_ad === true);
    const outside = frame.filter((row) => row.inside_ad !== true);
    const point = (row: ADFrameRow): readonly unknown[] => [
      row.name,
      row.inside_ad === true ? "in-domain" : "out-of-domain",
      row.low_uncertainty === null
        ? "—"
        : row.low_uncertainty === true
          ? "low uncertainty"
          : "high uncertainty",
      row.reliable === null ? "—" : row.reliable === true ? "reliable" : "not reliable",
      row.knn_distance,
      row.predicted,
      row.prediction_sd,
    ];
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "in-domain",
        x: inside.map((row) => row.knn_distance),
        y: inside.map((row) => row.predicted),
        customdata: inside.map(point),
        hovertemplate:
          "%{customdata[0]}<br>kNN distance %{x:.4g}" +
          "<br>predicted %{y:.4g}<br>%{customdata[1]} · %{customdata[2]}" +
          "<br>%{customdata[3]}<extra></extra>",
        marker: { color: "var(--chart-1)", size: 7, opacity: 0.85 },
      },
      {
        type: "scatter",
        mode: "markers",
        name: "out-of-domain",
        x: outside.map((row) => row.knn_distance),
        y: outside.map((row) => row.predicted),
        customdata: outside.map(point),
        hovertemplate:
          "%{customdata[0]}<br>kNN distance %{x:.4g}" +
          "<br>predicted %{y:.4g}<br>%{customdata[1]} · %{customdata[2]}" +
          "<br>%{customdata[3]}<extra></extra>",
        marker: { color: "var(--chart-3)", size: 7, opacity: 0.85 },
      },
    ];
  }, [frame]);
  const domainLayout = useMemo(
    () => ({
      xaxis: { title: { text: "kNN distance to the training domain" } },
      yaxis: { title: { text: "predicted value" } },
      shapes: [
        {
          type: "line",
          x0: analysis.distance_threshold,
          x1: analysis.distance_threshold,
          y0: 0,
          y1: 1,
          yref: "paper",
          line: { color: "var(--chart-3)", width: 1, dash: "dash" },
        },
      ],
      annotations: [
        {
          x: analysis.distance_threshold,
          y: 1,
          yref: "paper",
          text: "distance threshold",
          showarrow: false,
          yanchor: "bottom",
          font: { size: 10 },
        },
      ],
      margin: { l: 56, r: 12, t: 8, b: 40 },
    }),
    [analysis.distance_threshold],
  );

  const sdTraces = useMemo<readonly PlotTrace[]>(() => {
    const rows = frame.filter(
      (row) => row.prediction_sd !== null && row.knn_distance !== null,
    );
    const sdPoint = (row: ADFrameRow): readonly unknown[] => [
      row.name,
      row.inside_ad === true ? "in-domain" : "out-of-domain",
      row.low_uncertainty === null
        ? "—"
        : row.low_uncertainty === true
          ? "low uncertainty"
          : "high uncertainty",
      row.reliable === null ? "—" : row.reliable === true ? "reliable" : "not reliable",
      row.knn_distance,
      row.predicted,
      row.prediction_sd,
    ];
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "prediction sd",
        x: rows.map((row) => row.knn_distance),
        y: rows.map((row) => row.prediction_sd),
        customdata: rows.map(sdPoint),
        hovertemplate:
          "%{customdata[0]}<br>kNN distance %{x:.4g}" +
          "<br>prediction sd %{y:.4g}<extra></extra>",
        marker: { color: "var(--chart-2)", size: 7, opacity: 0.85 },
      },
    ];
  }, [frame]);
  const sdLayout = useMemo(
    () => ({
      xaxis: { title: { text: "kNN distance to the training domain" } },
      yaxis: { title: { text: "prediction sd (bootstrap)" } },
      shapes:
        analysis.uncertainty_threshold === null
          ? []
          : [
              {
                type: "line",
                x0: 0,
                x1: 1,
                xref: "paper",
                y0: analysis.uncertainty_threshold,
                y1: analysis.uncertainty_threshold,
                line: { color: "var(--chart-3)", width: 1, dash: "dash" },
              },
            ],
      annotations:
        analysis.uncertainty_threshold === null
          ? []
          : [
              {
                x: 1,
                xref: "paper",
                y: analysis.uncertainty_threshold,
                text: "uncertainty threshold",
                showarrow: false,
                xanchor: "right",
                yanchor: "bottom",
                font: { size: 10 },
              },
            ],
      margin: { l: 56, r: 12, t: 8, b: 40 },
    }),
    [analysis.uncertainty_threshold],
  );

  if (frame.length === 0) {
    return null;
  }
  return (
    <div className="mt-3">
      <p className="mb-2 text-xs font-medium text-[var(--color-foreground)]">
        Query-distance view (Plotly) — the query-distance scatter
        {hasUncertainty ? " with the uncertainty panel" : ""}
      </p>
      <PlotlyFigure
        data={domainTraces}
        layout={domainLayout}
        height={260}
        ariaLabel="the query compounds by kNN distance versus predicted value, in-domain and out-of-domain with the distance threshold"
        onPointSelect={handlePointSelect}
      />
      {hasUncertainty ? (
        <div className="mt-3">
          <p className="mb-2 text-xs font-medium text-[var(--color-foreground)]">
            Prediction uncertainty (bootstrap sd) with the threshold
          </p>
          <PlotlyFigure
            data={sdTraces}
            layout={sdLayout}
            height={220}
            ariaLabel="the bootstrap prediction standard deviation by kNN distance with the uncertainty threshold"
            onPointSelect={handlePointSelect}
          />
        </div>
      ) : null}
      {detail !== null ? (
        <div
          className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {`${detail.name} · ${detail.verdict} · kNN distance ${formatValue(detail.knn)} · predicted ${formatValue(detail.predicted)} · prediction sd ${formatValue(detail.sd)}`}
            </p>
            <Button size="sm" variant="outline" onClick={() => setDetail(null)}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * part30 Phase 4 — the AD-space explanation (§6): the original
 * feature count, the AD-space dimension, the representation kind and
 * the honest limitations, rendered verbatim from the fitted space's
 * own describe() block. The model's predictions never pass through
 * the projection — the chips say so plainly.
 */
export function AdSpaceChips({ block }: { block: AdSpaceBlock }) {
  return (
    <div className="mt-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-2">
      <div className="flex flex-wrap gap-2">
        <span className="rounded-md bg-[var(--color-card)] px-2 py-1 text-[11px] font-medium text-[var(--color-foreground)]">
          ad_space: {block.kind} · {block.ad_dimension} of{" "}
          {block.n_source_features} descriptors
        </span>
        <span className="rounded-md bg-[var(--color-card)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          fitted_on: {block.fitted_on}
        </span>
        {block.n_components !== null ? (
          <span className="rounded-md bg-[var(--color-card)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
            n_components: {block.n_components}
          </span>
        ) : null}
        {block.dataset_id !== null ? (
          <span className="rounded-md bg-[var(--color-card)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
            dataset: {block.dataset_id}
          </span>
        ) : null}
        <span className="rounded-md bg-[var(--color-card)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          training_digest: {block.training_digest?.slice(0, 16) ?? "—"}…
        </span>
      </div>
      {block.limitations.length > 0 ? (
        <ul className="mt-1.5 list-disc pl-5 text-[11px] leading-relaxed text-[var(--color-muted-foreground)]">
          {block.limitations.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function ADResultCard({
  result,
  artifactStatus,
  onDownload,
}: {
  result: ADAnalyzeResult;
  artifactStatus: string | null;
  onDownload: () => void;
}) {
  const analysis = result.analysis;
  const ratio =
    analysis.n_test > 0 ? analysis.inside_ad / analysis.n_test : null;
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap gap-2">
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          inside_ad: {analysis.inside_ad}/{analysis.n_test}
          {ratio !== null ? ` (${(ratio * 100).toFixed(1)}%)` : ""}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          distance_threshold: {analysis.distance_threshold.toFixed(4)}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          k: {analysis.k} · percentile: {analysis.percentile}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          n_train: {analysis.n_train}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          n_models: {analysis.n_models ?? "skipped"}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          uncertainty_threshold:{" "}
          {analysis.uncertainty_threshold === null ? "—" : analysis.uncertainty_threshold.toFixed(4)}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          low_uncertainty: {analysis.low_uncertainty ?? "—"}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          reliable: {analysis.reliable ?? "—"}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          uncertainty_kind: {analysis.uncertainty_kind ?? "skipped"}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          fit_seconds: {analysis.fit_seconds.toFixed(2)}
        </span>
      </div>
      {analysis.ad_space !== null ? (
        <AdSpaceChips block={analysis.ad_space} />
      ) : null}
      <ADQueryScatter analysis={analysis} />
      {analysis.frame.length > 0 ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-64 overflow-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {["name", "predicted", "prediction_sd", "knn_distance", "inside_ad", "low_uncertainty", "reliable"].map((header) => (
                    <th key={header} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {analysis.frame.slice(0, 20).map((row) => (
                  <tr key={row.name} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                    <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">{row.name}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.predicted)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.prediction_sd)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.knn_distance)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.inside_ad)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.low_uncertainty)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.reliable)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-[11px] text-[var(--color-muted-foreground)]">
            20 of {analysis.n_test} query rows shown — the analysis
            dict&apos;s counts above summarize the full query set.
          </p>
        </div>
      ) : null}
      {result.artifact !== null ? (
        <div className="mt-3">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            figure artifact registered: {result.artifact.filename} (
            {result.artifact.size_bytes} bytes · sha256{" "}
            {result.artifact.sha256.slice(0, 16)}…) — the real
            plot_applicability_domain rendering.
          </p>
          <Button size="sm" variant="outline" className="mt-2" onClick={onDownload}>
            <ArrowDownToLine aria-hidden className="h-4 w-4" />
            Download the figure
          </Button>
        </div>
      ) : null}
      {artifactStatus !== null ? (
        <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{artifactStatus}</p>
      ) : null}
    </div>
  );
}

/**
 * The Williams result card (B-4, part12 Phase 2): the analysis chips
 * (h*, residual band, rmse, the outlier counts), the live Plotly
 * Williams scatter + query extrapolation view, the per-row training
 * table and the query verdict table, and the digest-verified
 * plot_williams figure download.
 */
export function WilliamsResultCard({
  result,
  artifactStatus,
  onDownload,
}: {
  result: WilliamsResultPayload;
  artifactStatus: string | null;
  onDownload: () => void;
}) {
  const analysis = result.analysis;
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap gap-2">
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          h* = {analysis.leverage_threshold.toFixed(4)}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          residual band ±{analysis.residual_limit}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          rmse: {analysis.rmse.toFixed(4)}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          n_train: {analysis.n_train} · p: {analysis.n_features}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          inside: {analysis.train_inside}/{analysis.n_train}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          leverage outliers: {analysis.n_train_outlier_leverage}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          residual outliers: {analysis.n_train_outlier_residual}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          queries:{" "}
          {analysis.n_test === null
            ? "none (training-only)"
            : `${analysis.test_inside ?? 0}/${analysis.n_test} inside`}
        </span>
      </div>
      {analysis.ad_space !== null ? (
        <AdSpaceChips block={analysis.ad_space} />
      ) : null}
      <WilliamsScatter analysis={analysis} />
      {analysis.frame.length > 0 ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-64 overflow-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {["name", "leverage", "std_residual", "inside"].map((header) => (
                    <th key={header} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {analysis.frame.slice(0, 20).map((row) => (
                  <tr key={row.name} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                    <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">{row.name}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{row.leverage.toFixed(4)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{row.std_residual.toFixed(4)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.inside)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-[11px] text-[var(--color-muted-foreground)]">
            20 of {analysis.n_train} training rows shown — the table
            scrolls; the trace identity Σh = p+1 underlies the threshold.
          </p>
        </div>
      ) : null}
      {analysis.test_frame.length > 0 ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-64 overflow-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {["query row", "leverage", "inside (leverage-only)", "predicted"].map((header) => (
                    <th key={header} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {analysis.test_frame.slice(0, 20).map((row, i) => (
                  <tr key={`query-${i}`} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                    <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">x_test[{i}]</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{row.leverage.toFixed(4)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.inside)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{row.predicted.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-[11px] text-[var(--color-muted-foreground)]">
            The query rows carry no ground truth — the verdict is
            leverage-only (no residual axis); the predicted column is the
            model&apos;s own extrapolation-axis value.
          </p>
        </div>
      ) : null}
      {result.artifact !== null ? (
        <div className="mt-3">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            figure artifact registered: {result.artifact.filename} (
            {result.artifact.size_bytes} bytes · sha256{" "}
            {result.artifact.sha256.slice(0, 16)}…) — the real
            plot_williams rendering.
          </p>
          <Button size="sm" variant="outline" className="mt-2" onClick={onDownload}>
            <ArrowDownToLine aria-hidden className="h-4 w-4" />
            Download the figure
          </Button>
        </div>
      ) : null}
      {artifactStatus !== null ? (
        <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{artifactStatus}</p>
      ) : null}
    </div>
  );
}

/**
 * The Williams result's two live Plotly lanes: (a) the Williams
 * scatter — training leverage h(i) against standardized residual r(i),
 * the h* vertical line and the ±band; (b) the query extrapolation —
 * the query rows' leverage against the model's own predictions
 * (omitted honestly when no query rows were passed).
 *
 * part23 §5.3 — interactive point inspection: every point carries its
 * stable identity in customdata (the training rows their name, the
 * anonymous query rows their row index, plus the verdict, leverage
 * and the plotted value), so a click on EITHER chart opens the
 * compound detail panel under the grid — never a plot coordinate. A
 * new analysis clears the selection.
 */
export interface WilliamsPointDetail {
  readonly label: string;
  readonly verdict: string;
  readonly leverage: number | null;
  readonly value: number | null;
  readonly valueLabel: string;
}

export function WilliamsScatter({
  analysis,
}: {
  analysis: WilliamsResultPayload["analysis"];
}) {
  const frame = analysis.frame;
  const band = analysis.residual_limit;
  const hStar = analysis.leverage_threshold;
  const [detail, setDetail] = useState<WilliamsPointDetail | null>(null);
  // §5.3 — no stale selection across a new analysis
  useEffect(() => {
    setDetail(null);
  }, [analysis]);
  // §5.3 — a click maps the point's own customdata into the compound
  // detail panel (both charts share one panel)
  const handlePointSelect = useCallback((point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 5) return;
    const [label, verdict, leverage, value, valueLabel] = data;
    if (typeof label !== "string") return;
    setDetail({
      label,
      verdict: String(verdict),
      leverage: asNumberOrNull(leverage),
      value: asNumberOrNull(value),
      valueLabel: String(valueLabel),
    });
  }, []);
  const scatterTraces = useMemo<readonly PlotTrace[]>(() => {
    const inside = frame.filter((row) => row.inside === true);
    const outside = frame.filter((row) => row.inside !== true);
    const point = (row: WilliamsFrameRow): readonly unknown[] => [
      row.name,
      row.inside === true ? "inside domain" : "outside domain",
      row.leverage,
      row.std_residual,
      "std residual",
    ];
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "inside domain",
        x: inside.map((row) => row.leverage),
        y: inside.map((row) => row.std_residual),
        customdata: inside.map(point),
        hovertemplate:
          "%{customdata[0]}<br>leverage h(i) %{x:.4g}" +
          "<br>std residual %{y:.4g}<br>%{customdata[1]}<extra></extra>",
        marker: { color: "var(--chart-1)", size: 7, opacity: 0.85 },
      },
      {
        type: "scatter",
        mode: "markers",
        name: "outside domain",
        x: outside.map((row) => row.leverage),
        y: outside.map((row) => row.std_residual),
        customdata: outside.map(point),
        hovertemplate:
          "%{customdata[0]}<br>leverage h(i) %{x:.4g}" +
          "<br>std residual %{y:.4g}<br>%{customdata[1]}<extra></extra>",
        marker: { color: "var(--chart-3)", size: 8, opacity: 0.9, symbol: "diamond" },
      },
    ];
  }, [frame]);
  const scatterLayout = useMemo(
    () => ({
      xaxis: { title: { text: "leverage h(i)" } },
      yaxis: { title: { text: "standardized residual" } },
      shapes: [
        {
          type: "line",
          x0: hStar,
          x1: hStar,
          y0: 0,
          y1: 1,
          yref: "paper",
          line: { color: "var(--chart-3)", width: 1, dash: "dash" },
        },
        {
          type: "line",
          x0: 0,
          x1: 1,
          xref: "paper",
          y0: band,
          y1: band,
          line: { color: "var(--chart-4)", width: 1, dash: "dot" },
        },
        {
          type: "line",
          x0: 0,
          x1: 1,
          xref: "paper",
          y0: -band,
          y1: -band,
          line: { color: "var(--chart-4)", width: 1, dash: "dot" },
        },
      ],
      annotations: [
        {
          x: hStar,
          y: 1,
          yref: "paper",
          text: `h* = ${hStar.toFixed(3)}`,
          showarrow: false,
          yanchor: "bottom",
          font: { size: 10 },
        },
      ],
      margin: { l: 56, r: 12, t: 8, b: 40 },
    }),
    [hStar, band],
  );
  const queryTraces = useMemo<readonly PlotTrace[]>(() => {
    const rows = analysis.test_frame;
    if (rows.length === 0) {
      return [];
    }
    // the query rows carry no names of their own — the row index is
    // the honest identity, and the customdata carries it with the
    // verdict, leverage and the model's own prediction
    const point = (
      row: WilliamsTestRow,
      index: number,
    ): readonly unknown[] => [
      `query row ${index}`,
      row.inside === true ? "inside domain" : "outside domain",
      row.leverage,
      row.predicted,
      "predicted",
    ];
    const indexed = rows.map((row, index) => ({ row, index }));
    const insideIndexed = indexed.filter((entry) => entry.row.inside === true);
    const outsideIndexed = indexed.filter((entry) => entry.row.inside !== true);
    const hovertemplate =
      "%{customdata[0]}<br>leverage h(i) %{x:.4g}" +
      "<br>predicted %{y:.4g}<br>%{customdata[1]}<extra></extra>";
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "inside domain",
        x: insideIndexed.map((entry) => entry.row.leverage),
        y: insideIndexed.map((entry) => entry.row.predicted),
        customdata: insideIndexed.map((entry) =>
          point(entry.row, entry.index),
        ),
        hovertemplate,
        marker: { color: "var(--chart-1)", size: 8, opacity: 0.85 },
      },
      {
        type: "scatter",
        mode: "markers",
        name: "outside domain",
        x: outsideIndexed.map((entry) => entry.row.leverage),
        y: outsideIndexed.map((entry) => entry.row.predicted),
        customdata: outsideIndexed.map((entry) =>
          point(entry.row, entry.index),
        ),
        hovertemplate,
        marker: { color: "var(--chart-3)", size: 10, opacity: 0.9, symbol: "diamond" },
      },
    ];
  }, [analysis.test_frame]);
  const queryLayout = useMemo(
    () => ({
      xaxis: { title: { text: "leverage h(i) — query compounds" } },
      yaxis: { title: { text: "predicted value" } },
      shapes: [
        {
          type: "line",
          x0: hStar,
          x1: hStar,
          y0: 0,
          y1: 1,
          yref: "paper",
          line: { color: "var(--chart-3)", width: 1, dash: "dash" },
        },
      ],
      annotations: [
        {
          x: hStar,
          y: 1,
          yref: "paper",
          text: `h* = ${hStar.toFixed(3)}`,
          showarrow: false,
          yanchor: "bottom",
          font: { size: 10 },
        },
      ],
      margin: { l: 56, r: 12, t: 8, b: 40 },
    }),
    [hStar],
  );
  return (
    <div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
            (a) Williams plot — h(i) vs standardized residual
          </p>
          <PlotlyFigure
            data={scatterTraces}
            layout={scatterLayout}
            height={300}
            ariaLabel="the Williams plot: training leverage against standardized residual with the warning-leverage line and residual band"
            emptyHint="No training rows to chart."
            onPointSelect={handlePointSelect}
          />
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
            {queryTraces.length > 0
              ? "(b) query extrapolation — leverage vs predicted"
              : "(b) no query rows — the training-only lane"}
          </p>
          {queryTraces.length > 0 ? (
            <PlotlyFigure
              data={queryTraces}
              layout={queryLayout}
              height={300}
              ariaLabel="the query extrapolation view: query compounds' leverage against the model's own predictions"
              emptyHint="No query rows to chart."
              onPointSelect={handlePointSelect}
            />
          ) : (
            <p className="rounded-md border border-dashed border-[var(--color-border)] p-3 text-xs text-[var(--color-muted-foreground)]">
              Assemble x_test in the kNN/bootstrap lane above and re-run —
              the query rows&apos; leverage-only verdicts land here.
            </p>
          )}
        </div>
      </div>
      {detail !== null ? (
        <div
          className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {`${detail.label} · ${detail.verdict} · leverage h(i) ${formatValue(detail.leverage)} · ${detail.valueLabel} ${formatValue(detail.value)}`}
            </p>
            <Button size="sm" variant="outline" onClick={() => setDetail(null)}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}


/** The r426 connect-up — the ledger drill-down's full run record:
 *  the reproducibility block, the per-node table (state, duration,
 *  artifacts, the honest error/skip carries) — the fields the ledger
 *  summary row never carries. */
export function WorkflowRunDetailBlock({ run }: { run: WorkflowRunRecordView }) {
  const { t } = useTranslation();
  const builderStrings = t.mlWorkflowBuilder;
  const [rawBusyKey, setRawBusyKey] = useState<string | null>(null);
  const [rawMessages, setRawMessages] = useState<Record<string, string>>({});
  const hasRawArtifacts = run.nodes.some((node) =>
    node.artifacts.some((artifact) => artifact.raw !== null),
  );
  const handleRawArchiveDownload = async () => {
    const key = "__archive__";
    const fallbackName = `workflow-run-${run.run_id}-raw.zip`;
    setRawBusyKey(key);
    setRawMessages((prev) => ({ ...prev, [key]: "" }));
    try {
      const download = await mlApi.workflowRunRawArchiveDownload(run.run_id);
      const filename = download.filename ?? fallbackName;
      const outcome = await saveDownloadedBlob(download, filename, {
        filename,
        artifact_id: key,
      });
      setRawMessages((prev) => ({
        ...prev,
        [key]: outcome.saved
          ? fmtN(builderStrings.rawDownloadSavedTemplate, [outcome.filename])
          : builderStrings.rawDownloadCancelled,
      }));
    } catch (error) {
      setRawMessages((prev) => ({ ...prev, [key]: describeError(error) }));
    } finally {
      setRawBusyKey(null);
    }
  };
  const handleRawDownload = async (
    nodeId: string,
    artifact: WorkflowArtifactView,
  ) => {
    if (artifact.raw === null) return;
    const key = `${nodeId}:${artifact.port}`;
    setRawBusyKey(key);
    setRawMessages((prev) => ({ ...prev, [key]: "" }));
    try {
      const download = await mlApi.workflowRunRawArtifactDownload(
        run.run_id,
        nodeId,
        artifact.port,
      );
      const outcome = await saveDownloadedBlob(
        download,
        artifact.raw.filename,
        { filename: artifact.raw.filename, artifact_id: key },
      );
      setRawMessages((prev) => ({
        ...prev,
        [key]: outcome.saved
          ? fmtN(builderStrings.rawDownloadSavedTemplate, [outcome.filename])
          : builderStrings.rawDownloadCancelled,
      }));
    } catch (error) {
      setRawMessages((prev) => ({ ...prev, [key]: describeError(error) }));
    } finally {
      setRawBusyKey(null);
    }
  };
  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/30 p-3">
      <p className="text-xs font-medium text-[var(--color-foreground)]">
        {run.workflow_name} · {run.state} · seed {run.seed} · spec digest{" "}
        <span className="font-mono">{run.spec_digest.slice(0, 16)}…</span>
      </p>
      <p className="mt-0.5 text-[11px] text-[var(--color-muted-foreground)]">
        toolkit {run.reproducibility.toolkit_version} · python{" "}
        {run.reproducibility.python} ({run.reproducibility.implementation}) ·{" "}
        {run.reproducibility.platform} · {run.started_at}
        {run.completed_at ? ` → ${run.completed_at}` : ""}
      </p>
      {hasRawArtifacts ? (
        <div className="mt-1 flex items-center gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void handleRawArchiveDownload()}
            disabled={rawBusyKey === "__archive__"}
          >
            {rawBusyKey === "__archive__"
              ? builderStrings.rawArchiveBusyLabel
              : builderStrings.rawArchiveButton}
          </Button>
          {rawMessages["__archive__"] ? (
            <span className="text-[10px] text-[var(--color-muted-foreground)]">
              {rawMessages["__archive__"]}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-[11px]" aria-label={builderStrings.runNodeRecordsAria}>
          <thead className="text-[var(--color-muted-foreground)]">
            <tr>
              <th scope="col" className="py-1 font-normal">node</th>
              <th scope="col" className="font-normal">step</th>
              <th scope="col" className="font-normal">state</th>
              <th scope="col" className="font-normal">duration</th>
              <th scope="col" className="font-normal">artifacts</th>
              <th scope="col" className="font-normal">error / skip</th>
            </tr>
          </thead>
          <tbody>
            {run.nodes.map((node) => (
              <tr key={node.node_id} className="border-t border-[var(--color-border)] align-top">
                <td className="py-1 font-mono">{node.node_id}</td>
                <td className="font-mono">{node.step_id}</td>
                <td className="font-mono">{node.state}</td>
                <td className="font-mono">
                  {node.duration_ms === null ? "—" : `${node.duration_ms} ms`}
                </td>
                <td className="font-mono">
                  {node.artifacts.length > 0 ? (
                    <div className="space-y-0.5">
                      {node.artifacts.map((a) => {
                        const key = `${node.node_id}:${a.port}`;
                        return (
                          <div key={key}>
                            <span>{`${a.kind}:${a.port}`}</span>
                            {a.raw !== null ? (
                              <>
                                {" "}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    void handleRawDownload(node.node_id, a)
                                  }
                                  disabled={rawBusyKey === key}
                                >
                                  {rawBusyKey === key
                                    ? builderStrings.rawDownloadBusyLabel
                                    : builderStrings.rawDownloadButton}
                                </Button>
                                {rawMessages[key] ? (
                                  <span
                                    className="ml-1 text-[10px] text-[var(--color-muted-foreground)]"
                                  >
                                    {rawMessages[key]}
                                  </span>
                                ) : null}
                              </>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="text-[var(--color-muted-foreground)]">
                  {node.error !== null ? (
                    <span className="text-[var(--color-status-error)]">{node.error}</span>
                  ) : node.skipped_reason !== null ? (
                    node.skipped_reason
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}


function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail =
      typeof error.detail === "object" && error.detail !== null
        ? JSON.stringify(error.detail)
        : String(error.detail);
    return `API ${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** The §13 live job card: WS-driven state, progress, cancel, result relay. */
export function JobRunCard({
  jobId,
  resultLabel,
  onResult,
}: {
  jobId: string;
  resultLabel: string;
  onResult: (result: unknown) => void;
}) {
  const { t } = useTranslation();
  const strings = t.datasetsImport;
  const { snapshot, cancel } = useJob(jobId);
  const relayed = useRef(false);
  const [relayError, setRelayError] = useState<string | null>(null);
  const view = snapshot?.view ?? null;

  useEffect(() => {
    if (
      view !== null &&
      view.state === "COMPLETED" &&
      view.result_ready &&
      !relayed.current
    ) {
      relayed.current = true;
      jobsApi
        .result(jobId)
        .then((response) => onResult(response.result))
        .catch((error) => setRelayError(describeError(error)));
    }
  }, [view, jobId, onResult]);

  if (view === null) {
    return <p className="text-sm text-[var(--color-muted-foreground)]">{strings.trackingJob}</p>;
  }
  const terminal = view.state === "COMPLETED" || view.state === "CANCELLED" || view.state === "FAILED";
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[var(--color-muted-foreground)]">
          {view.state}
        </span>
        <span className="text-xs text-[var(--color-muted-foreground)]">
          {view.operation} · {resultLabel}
        </span>
        {!terminal ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void cancel().catch((error) => setRelayError(describeError(error)))
            }
          >
            {strings.cancelJob}
          </Button>
        ) : null}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--color-muted)]">
        <div
          className="h-full rounded-full bg-[var(--color-primary)] transition-[width]"
          style={{ width: `${Math.min(100, Math.max(0, view.progress))}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        {fmt2(strings.progressTemplate, String(view.progress), view.stage || strings.queuedStage)}
      </p>
      {view.error !== null ? (
        <p className="mt-2 text-xs text-[var(--color-destructive)]">{view.error}</p>
      ) : null}
      {relayError !== null ? <ErrorBanner message={relayError} /> : null}
    </div>
  );
}

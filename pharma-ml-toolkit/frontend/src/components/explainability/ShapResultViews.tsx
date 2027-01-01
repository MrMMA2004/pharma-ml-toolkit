/**
 * part26 R15 — the shared SHAP result views, extracted from the ML
 * workspace's stage-19 lane so the workflow RESULT cards render the
 * explainer's answer through the exact same components (one
 * implementation, two surfaces — the EvaluationCharts precedent).
 *
 * * :func:`ShapRankingBar` — the per-feature mean-|SHAP| ranking as a
 *   real Plotly bar chart (the house `var(--chart-*)` tokens).
 * * :func:`ExplainResultCard` — the `/ml/explain` answer: the
 *   provenance badges, the ranking bar, the full ranking table, the
 *   bounded beeswarm preview (:func:`ShapStrip`), the figure-artifact
 *   download rows, and an optional caller-supplied footer (the ML
 *   workspace mounts its workflow-artifacts card there).
 *
 * The components are pure projections of the
 * ``services/ml/client`` `ExplainResult` contract — no invented
 * numbers, every bound the route reports rendered as text.
 */
import { useMemo, type ReactNode } from "react";
import { ArrowDownToLine } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PlotlyFigure, type PlotTrace } from "@/components/charts/PlotlyFigure";
import type { ExplainResult } from "@/services/ml/client";
import { fmtN, useTranslation } from "@/services/i18n";

/**
 * The mean-|SHAP| ranking as a REAL bar chart (top 12 features, the
 * ranking's own descending order) — the interactive face of
 * ``viz/ml_plots.plot_shap_importance``.
 */
export function ShapRankingBar({
  ranking,
}: {
  ranking: readonly {
    readonly feature: string;
    readonly mean_abs_shap: number;
  }[];
}) {
  // (part27 Phase 6, r580 — the chart-family chrome lane) the ranking
  // bar's caption, its instrument aria and its axis title ride the
  // live locale through the ``chartChrome`` branch; the feature names,
  // the mean-|SHAP| figures and the Plotly hovertemplate stay machine.
  const { t } = useTranslation();
  const chartChrome = t.chartChrome;
  const rows = ranking.slice(0, 12);
  const traces = useMemo<readonly PlotTrace[]>(
    () => [
      {
        type: "bar",
        orientation: "h",
        x: rows.map((row) => row.mean_abs_shap),
        y: rows.map((row) => row.feature),
        customdata: rows.map((row) => [row.feature]),
        hovertemplate:
          "%{customdata[0]}<br>mean |SHAP| %{x:.4g}<extra></extra>",
        marker: { color: "var(--chart-1)", opacity: 0.9 },
        showlegend: false,
      },
    ],
    [rows],
  );
  const layout = useMemo(
    () => ({
      xaxis: { title: { text: chartChrome.rankingBarAxisTitle } },
      yaxis: { autorange: "reversed", tickfont: { size: 10 } },
      margin: { l: 120, r: 12, t: 8, b: 40 },
    }),
    [chartChrome.rankingBarAxisTitle],
  );
  if (rows.length === 0) {
    return null;
  }
  const height = Math.max(180, rows.length * 22 + 60);
  return (
    <div className="mt-3">
      <p className="mb-2 text-xs font-medium text-[var(--color-foreground)]">
        {fmtN(chartChrome.rankingCaptionTemplate, [
          String(rows.length),
          String(ranking.length),
        ])}
      </p>
      <PlotlyFigure
        data={traces}
        layout={layout}
        height={height}
        ariaLabel={fmtN(chartChrome.rankingBarAriaTemplate, [
          String(rows.length),
          String(ranking.length),
        ])}
      />
    </div>
  );
}

/**
 * The compact beeswarm preview: one strip per top feature (≤6), one
 * dot per explained sample — the x position is the sample&apos;s SHAP
 * value (normalized within the strip), the colour the feature&apos;s own
 * value on that sample (the house amber→teal ramp: teal = high,
 * amber = low). A preview only — the beeswarm artifact carries the
 * true figure.
 */
function ShapStrip({ result }: { result: ExplainResult }) {
  // (r580) the beeswarm preview's instrument aria and its caption
  // ride the branch; the feature names and the strip geometry stay
  // machine
  const { t } = useTranslation();
  const chartChrome = t.chartChrome;
  const rows = result.preview.features.slice(0, 6);
  const rowHeight = 26;
  const labelWidth = 96;
  const plotWidth = 100;
  return (
    <div className="mt-3">
      <svg
        role="img"
        aria-label={chartChrome.beeswarmAria}
        viewBox={`0 0 100 ${rows.length * rowHeight}`}
        className="w-full"
        style={{ maxHeight: rows.length * rowHeight }}
      >
        {rows.map((feature, featureIndex) => {
          const columnIndex = result.preview.features.indexOf(feature);
          // noUncheckedIndexedAccess: every indexed read is guarded
          const column: number[] = [];
          for (const row of result.preview.values) {
            const value = row[columnIndex];
            if (value !== undefined) {
              column.push(value);
            }
          }
          const colorColumn: number[] = [];
          for (const row of result.preview.feature_values) {
            const value = row[columnIndex];
            if (value !== undefined) {
              colorColumn.push(value);
            }
          }
          let lo = Number.POSITIVE_INFINITY;
          let hi = Number.NEGATIVE_INFINITY;
          for (const value of column) {
            if (Number.isFinite(value)) {
              lo = Math.min(lo, value);
              hi = Math.max(hi, value);
            }
          }
          const span = hi - lo;
          const finiteColors = colorColumn.filter(Number.isFinite);
          const colorLo = finiteColors.length > 0
            ? Math.min(...finiteColors)
            : 0;
          const colorHi = finiteColors.length > 0
            ? Math.max(...finiteColors)
            : 0;
          const colorSpan = colorHi - colorLo;
          const y = featureIndex * rowHeight + rowHeight / 2;
          return (
            <g key={feature}>
              <text
                x={0}
                y={y + 3}
                fontSize={7}
                fill="var(--color-muted-foreground)"
              >
                {feature.length > 14 ? `${feature.slice(0, 13)}…` : feature}
              </text>
              <line
                x1={labelWidth}
                x2={96}
                y1={y}
                y2={y}
                stroke="var(--color-border)"
                strokeWidth={0.4}
              />
              {column.map((value, sampleIndex) => {
                if (!Number.isFinite(value)) {
                  return null;
                }
                const t = span > 0 ? (value - lo) / span : 0.5;
                const x = labelWidth + t * (plotWidth - 8) + 2;
                const colorValue = colorColumn[sampleIndex];
                const colorT =
                  colorSpan > 0 &&
                  colorValue !== undefined &&
                  Number.isFinite(colorValue)
                    ? (colorValue - colorLo) / colorSpan
                    : 0.5;
                // the house ramp: amber (chart-2) for low feature
                // values → teal (chart-1) for high ones
                const fill = `color-mix(in oklch, var(--color-chart-2) ${Math.round((1 - colorT) * 100)}%, var(--color-chart-1))`;
                return (
                  <circle
                    key={sampleIndex}
                    cx={x}
                    cy={y}
                    r={2.2}
                    fill={fill}
                    fillOpacity={0.85}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
      <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
        {fmtN(chartChrome.beeswarmCaptionTemplate, [String(rows.length)])}
      </p>
    </div>
  );
}

/**
 * The `/ml/explain` answer card — the provenance badges, the ranking
 * bar, the full ranking table, the beeswarm preview, and the
 * figure-artifact download rows (the caller owns the verified
 * download lane and the per-artifact status strings).  The optional
 * ``footer`` mounts after everything else (the ML workspace places
 * its workflow-artifacts card there).
 */
export function ExplainResultCard({
  result,
  artifactStatuses,
  onDownload,
  footer,
}: {
  result: ExplainResult;
  artifactStatuses: Record<string, string>;
  onDownload: (artifactId: string) => void;
  footer?: ReactNode;
}) {
  // (r580) the ranking table's headers, the all-features note's
  // singular/plural column forms, the download button and the
  // bytes/sha256 line ride the ``chartChrome`` branch; the six
  // provenance badges (engine:/model:/task:/explained-rows/
  // features:/base value:) stay MACHINE — the r525 explainability
  // twin's adjudication (machine report lines, never dictionary
  // chrome) — as do the feature names, the figures, the artifact
  // identities and the caller's artifact-status strings
  const { t } = useTranslation();
  const chartChrome = t.chartChrome;
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap gap-2">
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          engine: {result.engine}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          model: {result.model_name}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          task: {result.task}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          explained {result.n_samples} of {result.n_rows_available} rows
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          features: {result.n_features}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          base value: {result.base_value === null ? "—" : result.base_value.toFixed(4)}
        </span>
      </div>

      <ShapRankingBar ranking={result.ranking} />

      <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
        <div className="max-h-64 overflow-auto">
          <table className="w-full border-collapse text-[11px]">
            <thead className="sticky top-0 bg-[var(--color-muted)]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                  {chartChrome.rankingHeaderFeature}
                </th>
                <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                  {chartChrome.rankingHeaderMeanAbsShap}
                </th>
              </tr>
            </thead>
            <tbody>
              {result.ranking.map((row) => (
                <tr
                  key={row.feature}
                  className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                >
                  <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">
                    {row.feature}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">
                    {row.mean_abs_shap.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-[11px] text-[var(--color-muted-foreground)]">
          {fmtN(
            result.preview.features.length === 1
              ? chartChrome.rankingNoteOneColumnTemplate
              : chartChrome.rankingNoteColumnsTemplate,
            [
              String(result.ranking.length),
              String(result.preview.features.length),
              String(result.preview.max_features),
            ],
          )}
        </p>
      </div>

      {result.preview.features.length > 0 ? (
        <ShapStrip result={result} />
      ) : null}

      {result.artifacts.length > 0 ? (
        <div className="mt-3 space-y-2">
          {result.artifacts.map((artifact) => (
            <div key={artifact.artifact_id} className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => onDownload(artifact.artifact_id)}
              >
                <ArrowDownToLine aria-hidden className="h-4 w-4" />
                {fmtN(chartChrome.downloadButtonTemplate, [artifact.filename])}
              </Button>
              <span className="text-[11px] text-[var(--color-muted-foreground)]">
                {fmtN(chartChrome.artifactMetaTemplate, [
                  String(artifact.size_bytes),
                  artifact.sha256.slice(0, 16),
                ])}
              </span>
              {artifactStatuses[artifact.artifact_id] !== undefined ? (
                <span className="text-[11px] font-medium text-[var(--color-foreground)]">
                  {artifactStatuses[artifact.artifact_id]}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {footer !== undefined ? footer : null}
    </div>
  );
}

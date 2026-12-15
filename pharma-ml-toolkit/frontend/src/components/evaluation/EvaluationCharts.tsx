/**
 * part21 §3.1 — the shared evaluation-visualization layer.
 *
 * The extracted-and-extended home of the ML workspace's proven
 * evaluation charts (the parity scatter, the confusion-matrix heatmap,
 * the click-through sample inspector — §22.5's identity contract) plus
 * the part21 additions driven by the backend's own sample-derived
 * diagnostics (the residual histogram, the normal Q–Q points, the
 * per-class metrics table, the OvR ROC/PR curves, the binary
 * reliability diagram). BOTH the ML and the DL workspaces render
 * this one component over the SAME `PredictResponse` contract —
 * `POST /api/v1/ml/predict`'s dataset-mode evaluation block — so no
 * duplicate parity/confusion implementation survives anywhere.
 *
 * The scientific rails (part21 §4): the component decides what to
 * render from the task type and the fields the backend actually
 * attached; a missing diagnostic renders an explanatory state (never
 * a fabricated curve); graph/sequence/autoencoder models never flow
 * through this contract at all (the route 422s them to their own
 * lanes); and every chart's data is the evaluation SAMPLE the parity
 * lane already plots, with the sample bound reported on the surface.
 */
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import type {
  EvaluationBlock,
  EvaluationRow,
  PredictResponse,
} from "@/services/ml/client";
import { fmtN, useTranslation } from "@/services/i18n";

import { CalibrationChart } from "./CalibrationChart";
import { ClassMetricsTable } from "./ClassMetricsTable";
import { ConfusionChart } from "./ConfusionChart";
import { EvalRowInspector } from "./EvalRowInspector";
import { ParityChart } from "./ParityChart";
import { PrCurveChart } from "./PrCurveChart";
import { QqPlotChart } from "./QqPlotChart";
import { ResidualHistogramChart } from "./ResidualHistogramChart";
import { RocCurveChart } from "./RocCurveChart";

export { formatEvalValue as formatValue } from "./formatValue";
export {
  buildEvaluationExportRows,
  buildPredictionExportRows,
} from "./exportRows";

export interface EvaluationChartsProps {
  readonly result: PredictResponse;
  readonly modelId: string;
  readonly datasetId: string | null;
}

/** One bordered chart panel with its own caption line. */
function ChartPanel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
      <p className="mb-2 text-xs font-medium text-[var(--color-foreground)]">
        {title}
      </p>
      {children}
    </div>
  );
}

/**
 * The shared ML/DL evaluation visualization (part21 §3.2).
 *
 * Regression answers render the parity scatter plus — when the
 * backend attached them — the residual histogram, the Q–Q points,
 * and the residual summary line. Classification answers render the
 * confusion matrix (raw/normalized) plus the per-class metrics table
 * and, when the pass carried probabilities, the OvR ROC/PR curves
 * and the binary reliability diagram.
 */
export function EvaluationCharts({
  result,
  modelId,
  datasetId,
}: EvaluationChartsProps) {
  // (part27 Phase 6, r580 — the chart-family chrome lane) the shared
  // evaluation visualization rides the live locale through the
  // ``chartChrome`` branch: the six ChartPanel titles, the shared
  // heading with the diagnostics word and the sample-bound templates,
  // the residual summary line, and the explanatory states localize;
  // every VALUE — the task word, the row counts, the residual stats,
  // the class metrics — stays machine (the ChartPanel titles arrive
  // as props from this binding — the wrapper itself stays chrome-free).
  const { t } = useTranslation();
  const chartChrome = t.chartChrome;
  const evaluation: EvaluationBlock | null = result.evaluation;
  const [selected, setSelected] = useState<EvaluationRow | null>(null);
  // part23 §5.3 — the sample rows this answer carries. The identity
  // doubles as the reset key: a NEW evaluation result renders fresh
  // rows, and the stale selection below must not survive it (no
  // cross-answer selection leakage)
  const evaluationRows = evaluation?.rows ?? null;
  useEffect(() => {
    setSelected(null);
  }, [evaluationRows]);
  const numericRows = useMemo(
    () =>
      evaluation === null
        ? []
        : evaluation.rows.filter(
            (row) =>
              typeof row.actual === "number" &&
              typeof row.predicted === "number",
          ),
    [evaluation],
  );

  if (evaluation === null) {
    return (
      <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
        {chartChrome.noEvaluationNote}
      </p>
    );
  }

  const isRegression =
    evaluation.task === "regression" && numericRows.length >= 2;
  const hasClasses =
    evaluation.task === "classification" && evaluation.rows.length > 0;
  const diagnosticsWord = isRegression
    ? chartChrome.regressionDiagnosticsWord
    : hasClasses
      ? chartChrome.classificationDiagnosticsWord
      : chartChrome.noPlottablePairsWord;
  const boundNote =
    evaluation.n_rows_available !== evaluation.n_rows_evaluated
      ? fmtN(chartChrome.boundSampleTemplate, [
          String(evaluation.n_rows_evaluated),
          String(evaluation.n_rows_available),
        ])
      : fmtN(chartChrome.boundAllTemplate, [String(evaluation.n_rows_evaluated)]);

  return (
    <div className="mt-4" data-testid="evaluation-charts">
      <p className="mb-2 text-xs font-medium text-[var(--color-foreground)]">
        {fmtN(chartChrome.sharedHeadingTemplate, [diagnosticsWord])}
        {boundNote}
      </p>
      {isRegression ? (
        <>
          <ParityChart rows={numericRows} onRowSelect={setSelected} />
          {/* part27 Phase 10 — the keyboard path to the same rows: the
              canvas points are pointer-only, so the SAME sample rows
              ride as focusable buttons (each selects the same row the
              point click would — the identical inspector opens; the
              visible text is the accessible name) */}
          <div className="mt-2">
            <p className="text-[11px] text-[var(--color-muted-foreground)]">
              {chartChrome.samplePickerTitle}
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {numericRows.slice(0, 8).map((row, index) => (
                <Button
                  key={`sample-${index}`}
                  size="sm"
                  variant="outline"
                  onClick={() => setSelected(row)}
                >
                  {fmtN(chartChrome.samplePickerRowTemplate, [
                    String(row.name),
                    String(row.actual),
                    String(row.predicted),
                  ])}
                </Button>
              ))}
            </div>
          </div>
          {evaluation.residual_diagnostics !== null ? (
            <>
              <ChartPanel title={chartChrome.residualDistributionTitle}>
                <ResidualHistogramChart
                  diagnostics={evaluation.residual_diagnostics}
                />
              </ChartPanel>
              {evaluation.residual_diagnostics.qq !== null ? (
                <ChartPanel title={chartChrome.qqTitle}>
                  <QqPlotChart
                    qq={evaluation.residual_diagnostics.qq}
                  />
                </ChartPanel>
              ) : null}
              <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                {fmtN(chartChrome.residualSummaryTemplate, [
                  evaluation.residual_diagnostics.stats.mean.toFixed(4),
                  evaluation.residual_diagnostics.stats.median.toFixed(4),
                  evaluation.residual_diagnostics.stats.std.toFixed(4),
                  evaluation.residual_diagnostics.stats.min.toFixed(4),
                  evaluation.residual_diagnostics.stats.max.toFixed(4),
                  String(evaluation.residual_diagnostics.stats.n),
                ])}
              </p>
            </>
          ) : null}
        </>
      ) : hasClasses ? (
        <>
          <ConfusionChart rows={evaluation.rows} />
          {evaluation.class_metrics !== null ? (
            <ChartPanel title={chartChrome.perClassMetricsTitle}>
              <ClassMetricsTable metrics={evaluation.class_metrics} />
            </ChartPanel>
          ) : null}
          {evaluation.roc_curves !== null ? (
            <ChartPanel title={chartChrome.rocCurvesTitle}>
              <RocCurveChart curves={evaluation.roc_curves} />
            </ChartPanel>
          ) : null}
          {evaluation.pr_curves !== null ? (
            <ChartPanel title={chartChrome.prCurvesTitle}>
              <PrCurveChart curves={evaluation.pr_curves} />
            </ChartPanel>
          ) : null}
          {evaluation.calibration !== null ? (
            <ChartPanel title={chartChrome.calibrationTitle}>
              <CalibrationChart calibration={evaluation.calibration} />
            </ChartPanel>
          ) : null}
          {evaluation.roc_curves === null ? (
            <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
              {chartChrome.noCurvesNote}
            </p>
          ) : null}
        </>
      ) : (
        <p className="rounded-md border border-dashed border-[var(--color-border)] px-3 py-4 text-xs text-[var(--color-muted-foreground)]">
          {chartChrome.noPairsEmptyState}
        </p>
      )}
      <EvalRowInspector
        row={selected}
        target={evaluation.target}
        task={evaluation.task}
        modelId={modelId}
        datasetId={datasetId}
        // part27 Phase 10 — the target's own units when the answer
        // carried them (the inspector's unit-labelled values), and the
        // SMILES source column as the structure lane's provenance
        targetUnits={evaluation.target_units}
        smilesColumn={evaluation.smiles_col}
        // part23 §5.3 — the class-probability vector of the selected
        // row, read from the answer's own probabilities block (the
        // backend builds evaluation.rows and probabilities.rows over
        // the same positional range, so the row's position in
        // evaluation.rows is the stable mapping; null when the answer
        // carried no probability block)
        probabilities={result.probabilities}
        rowIndex={
          selected === null || evaluationRows === null
            ? null
            : evaluationRows.indexOf(selected)
        }
        onClear={() => setSelected(null)}
      />
    </div>
  );
}

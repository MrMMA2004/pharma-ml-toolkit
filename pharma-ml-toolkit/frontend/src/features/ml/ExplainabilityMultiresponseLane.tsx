import { ArrowDownToLine, Info, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { HelpTerm } from "@/components/help/HelpTerm";
import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import { ExplainResultCard } from "@/components/explainability/ShapResultViews";
import { WorkflowArtifactsCard } from "@/components/artifacts/WorkflowArtifactsCard";
import { fmtN } from "@/services/i18n";
import type { DatasetView } from "@/services/datasets/client";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import { ConformalEvaluationLane } from "@/features/modelEvaluation/ConformalEvaluationLane";
import { ModelOutputSensitivityLane } from "@/features/modelEvaluation/ModelOutputSensitivityLane";
import { IntegratedGradientsLane } from "@/features/modelEvaluation/IntegratedGradientsLane";
import { EXPLAIN_MAX_ROWS } from "@/services/ml/client";
import {
  ErrorBanner,
  MrCorrelationHeatmap,
  buildMrResidualCustomdata,
} from "@/features/ml/MLPageHelperViews";

type ExplainabilityStageProps = {
  readonly datasets: readonly DatasetView[];
  readonly onConformalResult: (payload: StageResultPayload | null) => void;
  readonly onSensitivityResult: (payload: StageResultPayload | null) => void;
  readonly onIntegratedGradientsResult: (payload: StageResultPayload | null) => void;
  readonly exArtifactStatuses: any;
  readonly exBusy: any;
  readonly exError: any;
  readonly exFigure: any;
  readonly exMaxRows: any;
  readonly exResult: any;
  readonly handleExplain: any;
  readonly handleExplainArtifactDownload: any;
  readonly selectedTrained: any;
  readonly setExFigure: any;
  readonly setExMaxRows: any;
  readonly xaiStrings: any;
};

export function ExplainabilityStage({
  datasets,
  onConformalResult,
  onSensitivityResult,
  onIntegratedGradientsResult,
  exArtifactStatuses,
  exBusy,
  exError,
  exFigure,
  exMaxRows,
  exResult,
  handleExplain,
  handleExplainArtifactDownload,
  selectedTrained,
  setExFigure,
  setExMaxRows,
  xaiStrings,
}: ExplainabilityStageProps) {
  return (
    <>
        <Card>
          <CardContent>
            {selectedTrained === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {xaiStrings.selectFirstNote}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {xaiStrings.maxRowsLabel}
                    <input
                      type="number"
                      min={1}
                      max={EXPLAIN_MAX_ROWS}
                      value={exMaxRows}
                      onChange={(event) => setExMaxRows(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={exFigure}
                      onChange={(event) => setExFigure(event.target.checked)}
                      className="h-4 w-4"
                    />
                    {xaiStrings.figureArtifactsLabel}
                  </label>
                  <Button
                    size="sm"
                    disabled={exBusy}
                    onClick={() => void handleExplain()}
                  >
                    <Info aria-hidden className="h-4 w-4" />
                    {exBusy ? xaiStrings.explainingLabel : xaiStrings.explainButton}
                  </Button>
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(xaiStrings.modelDatasetLineTemplate, [
                      selectedTrained.name,
                      selectedTrained.dataset_id ?? "—",
                    ])}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {xaiStrings.introNote}
                </p>
                {exError !== null ? <div className="mt-3"><ErrorBanner message={exError} /></div> : null}
                {exResult !== null ? (
                  <ExplainResultCard
                    result={exResult}
                    artifactStatuses={exArtifactStatuses}
                    onDownload={(artifactId) => void handleExplainArtifactDownload(artifactId)}
                    footer={
                      /* part25 Phase 8 — the workflow's own artifacts
                          under the workflow (the ownership rule: this
                          card, not the generic Visualization, owns the
                          ml-tagged outputs) */
                      <WorkflowArtifactsCard workflow="ml" title={xaiStrings.workflowArtifactsTitle} />
                    }
                  />
                ) : null}
              </>
            )}
          </CardContent>
        </Card>

        <ConformalEvaluationLane
          model={selectedTrained}
          datasets={datasets}
          onResult={onConformalResult}
          loadCatalog
        />
        <ModelOutputSensitivityLane
          model={selectedTrained}
          datasets={datasets}
          onResult={onSensitivityResult}
        />
        <IntegratedGradientsLane
          model={selectedTrained}
          datasets={datasets}
          onResult={onIntegratedGradientsResult}
        />
      </>
  );
}

type MultiresponseRegressionStageProps = {
  readonly datasets: any;
  readonly handleMrExport: any;
  readonly handleMrPredict: any;
  readonly handleMrTrain: any;
  readonly mrBase: any;
  readonly mrBusy: any;
  readonly mrCvFolds: any;
  readonly mrDatasetId: any;
  readonly mrError: any;
  readonly mrExportArtifact: any;
  readonly mrFeatureColumns: any;
  readonly mrGroupColumn: any;
  readonly mrMissing: any;
  readonly mrModels: any;
  readonly mrPredictBusy: any;
  readonly mrPredictError: any;
  readonly mrPredictModelId: any;
  readonly mrPredictResult: any;
  readonly mrPredictRowsText: any;
  readonly mrPreprocess: any;
  readonly mrRandomState: any;
  readonly mrRegistry: any;
  readonly mrResidualTarget: any;
  readonly mrResult: any;
  readonly mrSelectedStrategy: any;
  readonly mrStrategy: any;
  readonly mrTargetColumns: any;
  readonly mrTargetScaling: any;
  readonly mrTestSize: any;
  readonly mrWeightsText: any;
  readonly mrsStrings: any;
  readonly setMrBase: any;
  readonly setMrCvFolds: any;
  readonly setMrDatasetId: any;
  readonly setMrFeatureColumns: any;
  readonly setMrGroupColumn: any;
  readonly setMrMissing: any;
  readonly setMrPredictModelId: any;
  readonly setMrPredictRowsText: any;
  readonly setMrPreprocess: any;
  readonly setMrRandomState: any;
  readonly setMrResidualTarget: any;
  readonly setMrStrategy: any;
  readonly setMrTargetColumns: any;
  readonly setMrTargetScaling: any;
  readonly setMrTestSize: any;
  readonly setMrWeightsText: any;
};

export function MultiresponseRegressionStage({
  datasets,
  handleMrExport,
  handleMrPredict,
  handleMrTrain,
  mrBase,
  mrBusy,
  mrCvFolds,
  mrDatasetId,
  mrError,
  mrExportArtifact,
  mrFeatureColumns,
  mrGroupColumn,
  mrMissing,
  mrModels,
  mrPredictBusy,
  mrPredictError,
  mrPredictModelId,
  mrPredictResult,
  mrPredictRowsText,
  mrPreprocess,
  mrRandomState,
  mrRegistry,
  mrResidualTarget,
  mrResult,
  mrSelectedStrategy,
  mrStrategy,
  mrTargetColumns,
  mrTargetScaling,
  mrTestSize,
  mrWeightsText,
  mrsStrings,
  setMrBase,
  setMrCvFolds,
  setMrDatasetId,
  setMrFeatureColumns,
  setMrGroupColumn,
  setMrMissing,
  setMrPredictModelId,
  setMrPredictRowsText,
  setMrPreprocess,
  setMrRandomState,
  setMrResidualTarget,
  setMrStrategy,
  setMrTargetColumns,
  setMrTargetScaling,
  setMrTestSize,
  setMrWeightsText,
}: MultiresponseRegressionStageProps) {
  return (
    <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {mrsStrings.introNote}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                strategy
                <select
                  value={mrStrategy}
                  onChange={(event) => setMrStrategy(event.target.value)}
                  aria-label={mrsStrings.strategyAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  {(mrRegistry?.strategies ?? []).map((s: any) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              {mrSelectedStrategy !== null &&
              (mrSelectedStrategy.mechanism === "wrapper" ||
                mrSelectedStrategy.mechanism === "chain") ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {mrsStrings.baseEstimatorLabel}
                  <select
                    value={mrBase}
                    onChange={(event) => setMrBase(event.target.value)}
                    aria-label={mrsStrings.baseEstimatorAria}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                  >
                    {mrSelectedStrategy.base_keys.map((b: any) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.missingStrategyLabel}
                <select
                  value={mrMissing}
                  onChange={(event) =>
                    setMrMissing(
                      event.target.value as
                        | "complete_case"
                        | "per_target",
                    )
                  }
                  aria-label={mrsStrings.missingStrategyAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="complete_case">
                    {mrsStrings.completeCaseOption}
                  </option>
                  <option value="per_target">
                    {mrsStrings.perTargetOption}
                  </option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.datasetLabel}
                <select
                  value={mrDatasetId ?? ""}
                  onChange={(event) => {
                    setMrDatasetId(event.target.value.length > 0 ? event.target.value : null);
                    setMrFeatureColumns([]);
                    setMrTargetColumns([]);
                    setMrGroupColumn("");
                  }}
                  aria-label={mrsStrings.datasetAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="">{mrsStrings.demoOption}</option>
                  {datasets.map((d: any) => (
                    <option key={d.dataset_id} value={d.dataset_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.cvFoldsLabel}
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={mrCvFolds}
                  onChange={(event) => setMrCvFolds(Number(event.target.value))}
                  aria-label={mrsStrings.cvFoldsAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.testSizeLabel}
                <input
                  type="number"
                  min={0.05}
                  max={0.9}
                  step={0.05}
                  value={mrTestSize}
                  onChange={(event) => setMrTestSize(Number(event.target.value))}
                  aria-label={mrsStrings.testSizeAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.randomSeedLabel}
                <input
                  type="number"
                  min={0}
                  max={2147483647}
                  value={mrRandomState}
                  onChange={(event) => setMrRandomState(Number(event.target.value))}
                  aria-label={mrsStrings.randomSeedAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.groupColumnLabel}
                <input
                  type="text"
                  value={mrGroupColumn}
                  onChange={(event) => setMrGroupColumn(event.target.value)}
                  placeholder={mrsStrings.groupColumnPlaceholder}
                  aria-label={mrsStrings.groupColumnAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.targetWeightsLabel}
                <input
                  type="text"
                  value={mrWeightsText}
                  onChange={(event) => setMrWeightsText(event.target.value)}
                  placeholder={mrsStrings.targetWeightsPlaceholder}
                  aria-label={mrsStrings.targetWeightsAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={mrPreprocess}
                  onChange={(event) => setMrPreprocess(event.target.checked)}
                  className="h-4 w-4"
                  aria-label={mrsStrings.preprocessAria}
                />
                {mrsStrings.featurePreprocessLabel}
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={mrTargetScaling}
                  onChange={(event) => setMrTargetScaling(event.target.checked)}
                  className="h-4 w-4"
                  aria-label={mrsStrings.targetScalingAria}
                />
                {mrsStrings.targetScalingLabel}
              </label>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  {fmtN(mrsStrings.featureColumnsTemplate, [
                    String(mrFeatureColumns.length),
                  ])}
                </p>
                <div className="mt-2 max-h-40 overflow-y-auto rounded-md border border-[var(--color-border)] p-2">
                  {(mrDatasetId === null
                    ? mrRegistry?.demo_dataset.features ?? []
                    : datasets.find((d: any) => d.dataset_id === mrDatasetId)?.columns ?? []
                  ).map((col: any) => (
                    <label
                      key={col}
                      className="flex items-center gap-2 py-0.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={mrFeatureColumns.includes(col)}
                        onChange={(event) => {
                          setMrFeatureColumns((prev: any) =>
                            event.target.checked
                              ? [...prev, col]
                              : prev.filter((c: any) => c !== col),
                          );
                        }}
                        aria-label={fmtN(mrsStrings.featureColumnAriaTemplate, [col])}
                      />
                      {col}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  {fmtN(mrsStrings.targetColumnsTemplate, [
                    String(mrTargetColumns.length),
                  ])}
                </p>
                <div className="mt-2 max-h-40 overflow-y-auto rounded-md border border-[var(--color-border)] p-2">
                  {(mrDatasetId === null
                    ? mrRegistry?.demo_dataset.targets ?? []
                    : datasets.find((d: any) => d.dataset_id === mrDatasetId)?.columns ?? []
                  ).map((col: any) => (
                    <label
                      key={col}
                      className="flex items-center gap-2 py-0.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={mrTargetColumns.includes(col)}
                        onChange={(event) => {
                          setMrTargetColumns((prev: any) =>
                            event.target.checked
                              ? [...prev, col]
                              : prev.filter((c: any) => c !== col),
                          );
                        }}
                        aria-label={fmtN(mrsStrings.targetColumnAriaTemplate, [col])}
                      />
                      {col}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                disabled={mrBusy || mrFeatureColumns.length < 1 || mrTargetColumns.length < 2}
                onClick={() => void handleMrTrain()}
              >
                <Sparkles aria-hidden className="h-4 w-4" />
                {mrBusy ? mrsStrings.trainingLabel : mrsStrings.trainButton}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {mrSelectedStrategy !== null
                  ? fmtN(mrsStrings.mechanismLineTemplate, [
                      mrSelectedStrategy.mechanism,
                      mrSelectedStrategy.sample_weight_support
                        ? mrsStrings.sampleWeightsSupportedPhrase
                        : mrsStrings.noSampleWeightsPhrase,
                    ])
                  : mrsStrings.registryLoadingPhrase}
              </span>
            </div>
            {mrError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={mrError} />
              </div>
            ) : null}
            {mrResult !== null ? (
              <div className="mt-4 space-y-4">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {mrResult.provenance.source === "demo"
                    ? mrsStrings.demoProvenancePhrase
                    : fmtN(mrsStrings.datasetProvenanceTemplate, [
                        mrResult.provenance.dataset_name,
                      ])}{" "}
                  {fmtN(mrsStrings.metaLineTemplate, [
                    mrResult.data.split.strategy,
                    String(mrResult.data.split.train_rows),
                    String(mrResult.data.split.test_rows),
                    Object.entries(mrResult.data.usable_rows_per_target)
                      .map(([t, n]) => `${t}: ${n}`)
                      .join(" · "),
                    mrResult.fit_seconds.toFixed(2),
                    mrResult.model.model_id,
                    mrResult.run_id,
                  ])}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(mrResult.per_target_metrics).map(
                    ([target, m]: any) => (
                      <div
                        key={target}
                        className="rounded-md border border-[var(--color-border)] p-3"
                      >
                        <p className="font-mono text-xs font-semibold">
                          {target}
                        </p>
                        <p className="mt-1 text-xs">
                          <HelpTerm term="metric_r2" label="R2" />{" "}
                          <span className="font-mono">
                            {m.r2.toFixed(3)}
                          </span>{" "}
                          · <HelpTerm term="metric_rmse" label="RMSE" />{" "}
                          <span className="font-mono">
                            {m.rmse.toFixed(3)}
                          </span>{" "}
                          · <HelpTerm term="metric_mae" label="MAE" />{" "}
                          <span className="font-mono">
                            {m.mae.toFixed(3)}
                          </span>
                        </p>
                        <p className="text-xs">
                          {mrsStrings.mseLabel}{" "}
                          <span className="font-mono">
                            {m.mse.toFixed(3)}
                          </span>{" "}
                          · {mrsStrings.explainedVarLabel}{" "}
                          <span className="font-mono">
                            {m.explained_variance.toFixed(3)}
                          </span>{" "}
                          · {fmtN(mrsStrings.testRowsSuffixTemplate, [
                            String(m.n_test_rows),
                          ])}
                        </p>
                      </div>
                    ),
                  )}
                </div>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(mrsStrings.aggregatesLineTemplate, [
                    mrResult.aggregate_metrics.uniform.r2?.toFixed(3) ?? "",
                    mrResult.aggregate_metrics.uniform.rmse?.toFixed(3) ?? "",
                    mrResult.aggregate_metrics.weighted.r2?.toFixed(3) ?? "",
                    mrResult.aggregate_metrics.weighted.rmse?.toFixed(3) ?? "",
                    Object.entries(mrResult.cv.per_target as Record<string, any>)
                      .map(
                        ([t, c]: any) =>
                          `${t}: ${c.r2_mean.toFixed(3)}±${c.r2_std.toFixed(3)}`,
                      )
                      .join(" · "),
                  ])}
                  {mrsStrings.aggregatesSuffix}
                </p>
                <div>
                  <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                    {mrsStrings.correlationTitle}
                  </p>
                  <MrCorrelationHeatmap
                    matrix={mrResult.target_correlation_matrix}
                  />
                  <table className="mt-2 w-full text-xs">
                    <thead>
                      <tr>
                        <th className="text-left font-medium"> </th>
                        {Object.keys(mrResult.target_correlation_matrix).map(
                          (t) => (
                            <th key={t} className="text-left font-medium">
                              {t}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(mrResult.target_correlation_matrix).map(
                        ([row, cells]) => (
                          <tr key={row}>
                            <td className="font-mono">{row}</td>
                            {Object.entries(cells as Record<string, any>).map(([col, v]: any) => (
                              <td key={col} className="font-mono">
                                {v === null ? "null" : v.toFixed(2)}
                              </td>
                            ))}
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                      {mrsStrings.residualsTitle}
                    </p>
                    <select
                      value={mrResidualTarget ?? ""}
                      onChange={(event) =>
                        setMrResidualTarget(event.target.value)
                      }
                      aria-label={mrsStrings.residualTargetAria}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                    >
                      {Object.keys(mrResult.residuals.per_target).map(
                        (t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                  {mrResidualTarget !== null &&
                  mrResult.residuals.per_target[mrResidualTarget] !==
                    undefined ? (
                    <PlotlyFigure
                      ariaLabel={`predicted versus actual scatter for ${mrResidualTarget}`}
                      height={260}
                      data={[
                        {
                          type: "scattergl",
                          mode: "markers",
                          name: mrResidualTarget,
                          x: mrResult.residuals.per_target[
                            mrResidualTarget
                          ].actual,
                          y: mrResult.residuals.per_target[
                            mrResidualTarget
                          ].predicted,
                          // §5.3 — the residual sample carries no row
                          // names, so the test-row index is the honest
                          // per-point identity; the residual block's own
                          // arrays ride the rest of the payload
                          customdata: buildMrResidualCustomdata(
                            mrResult.residuals.per_target[mrResidualTarget],
                          ),
                          hovertemplate:
                            "test row %{customdata[0]}" +
                            "<br>actual %{x:.4g}" +
                            "<br>predicted %{y:.4g}" +
                            "<br>residual %{customdata[3]:.4g}<extra></extra>",
                          marker: { size: 5, color: "var(--chart-1)" },
                        },
                        {
                          type: "scattergl",
                          mode: "lines",
                          name: "y = x",
                          x: mrResult.residuals.per_target[
                            mrResidualTarget
                          ].actual,
                          y: mrResult.residuals.per_target[
                            mrResidualTarget
                          ].actual,
                          // the §5.3 reference-trace contract: the y=x
                          // line is decoration, never a sample point
                          // (the neutral chart token, the parity-chart
                          // convention — never a plotly default blue)
                          interactive: false,
                          line: { color: "var(--chart-5)", width: 1, dash: "dot" },
                        },
                      ]}
                    />
                  ) : null}
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    {mrResidualTarget !== null &&
                    mrResult.residuals.per_target[mrResidualTarget] !==
                      undefined
                      ? fmtN(mrsStrings.residualSampleTemplate, [
                          mrResidualTarget,
                          String(
                            mrResult.residuals.per_target[mrResidualTarget]
                              .n_sampled,
                          ),
                          String(
                            mrResult.residuals.per_target[mrResidualTarget]
                              .n_rows,
                          ),
                          String(mrResult.residuals.max_rows),
                        ])
                      : null}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="sm" variant="outline" onClick={() => void handleMrExport()}>
                    <ArrowDownToLine aria-hidden className="h-4 w-4" />
                    {mrsStrings.exportButton}
                  </Button>
                  {mrExportArtifact !== null ? (
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {fmtN(mrsStrings.exportArtifactTemplate, [
                        mrExportArtifact.artifact_id,
                        mrExportArtifact.filename,
                        mrExportArtifact.size_bytes.toLocaleString(),
                      ])}
                    </span>
                  ) : null}
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                    {mrsStrings.predictionsTitle}
                  </p>
                  <textarea
                    value={mrPredictRowsText}
                    onChange={(event) =>
                      setMrPredictRowsText(event.target.value)
                    }
                    aria-label={mrsStrings.predictRowsAria}
                    placeholder={JSON.stringify(
                      [
                        {
                          x1: 0.5,
                          x2: -0.3,
                          x3: 1.0,
                          x4: 0.0,
                          x5: -1.2,
                        },
                      ],
                    )}
                    rows={3}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={mrPredictModelId}
                      onChange={(event) =>
                        setMrPredictModelId(event.target.value)
                      }
                      aria-label={mrsStrings.predictModelIdAria}
                      placeholder={mrsStrings.predictModelIdPlaceholder}
                      className="w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                    />
                    <Button
                      size="sm"
                      disabled={mrPredictBusy}
                      onClick={() => void handleMrPredict()}
                    >
                      {mrPredictBusy ? mrsStrings.predictingLabel : mrsStrings.predictButton}
                    </Button>
                  </div>
                  {mrPredictError !== null ? (
                    <div className="mt-2">
                      <ErrorBanner message={mrPredictError} />
                    </div>
                  ) : null}
                  {mrPredictResult !== null ? (
                    <div className="mt-2 max-h-48 overflow-y-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr>
                            <th className="text-left font-medium">#</th>
                            {mrPredictResult.target_names.map((t: any) => (
                              <th key={t} className="text-left font-medium">
                                {t}
                                {mrPredictResult.target_units[t] !==
                                undefined
                                  ? ` (${mrPredictResult.target_units[t]})`
                                  : ""}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {mrPredictResult.predictions.map((row: any, i: any) => (
                            <tr key={i}>
                              <td className="font-mono">{i}</td>
                              {mrPredictResult.target_names.map((t: any) => (
                                <td key={t} className="font-mono">
                                  {(row[t] ?? 0).toFixed(3)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
            {mrModels.length > 0 ? (
              <div className="mt-4">
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  {mrsStrings.modelsListTitle}
                </p>
                <div className="mt-1 max-h-48 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr>
                        <th className="text-left font-medium">{mrsStrings.headerModel}</th>
                        <th className="text-left font-medium">{mrsStrings.headerStrategy}</th>
                        <th className="text-left font-medium">{mrsStrings.headerTargets}</th>
                        <th className="text-left font-medium">
                          {mrsStrings.headerPerTargetR2}
                        </th>
                        <th className="text-left font-medium">{mrsStrings.headerUniformR2}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mrModels.map((m: any) => (
                        <tr key={m.model_id}>
                          <td className="font-mono">{m.model_id}</td>
                          <td>
                            {m.multiresponse.mechanism} ·{" "}
                            {m.multiresponse.missing_strategy}
                          </td>
                          <td className="font-mono">
                            {m.multiresponse.target_names.join(" | ")}
                          </td>
                          <td className="font-mono">
                            {m.multiresponse.per_target_metrics !== null
                              ? Object.entries(
                                  m.multiresponse.per_target_metrics,
                                )
                                  .map(([t, v]: any) => `${t}: ${v.r2.toFixed(3)}`)
                                  .join(" · ")
                              : "null"}
                          </td>
                          <td className="font-mono">
                            {m.multiresponse.aggregate_metrics?.uniform.r2 !==
                            undefined
                              ? m.multiresponse.aggregate_metrics.uniform.r2.toFixed(
                                  3,
                                )
                              : "null"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
    </>
  );
}

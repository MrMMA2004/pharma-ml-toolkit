import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GitCompare, Radar } from "lucide-react";
import { fmtN } from "@/services/i18n";
import { AD_MAX_FEATURES } from "@/services/ml/client";
import type { KnnMetric } from "@/services/ml/client";
import { formatValue } from "@/components/evaluation/EvaluationCharts";
import { ErrorBanner, JobRunCard, ADResultCard, WilliamsResultCard, buildDriftPsiTraces } from "@/features/ml/MLPageHelperViews";
import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import { RunLineage } from "@/components/runs/RunLineage";
import { ModelRegistry } from "@/components/registry/ModelRegistry";

type CompareStageProps = {
  readonly compareModels: any;
  readonly compareStrings: any;
  readonly refreshTrained: any;
  readonly selectTrainedModel: any;
  readonly selectedTrainedId: any;
  readonly trainedListError: any;
  readonly trainedModels: any;
};

export function CompareStage({
  compareModels,
  compareStrings,
  refreshTrained,
  selectTrainedModel,
  selectedTrainedId,
  trainedListError,
  trainedModels,
}: CompareStageProps) {
  return (
        <>
        <Card>
          <CardContent>
            <div className="flex items-center gap-3">
              <Button size="sm" variant="outline" onClick={() => void refreshTrained()}>
                <GitCompare aria-hidden className="h-4 w-4" />
                {compareStrings.refreshButton}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(compareStrings.sessionCountTemplate, [
                  String(trainedModels.length),
                ])}
              </span>
            </div>
            {trainedListError !== null ? <div className="mt-3"><ErrorBanner message={trainedListError} /></div> : null}
            <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
              <div className="max-h-64 overflow-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      {[compareStrings.headerName, "model_id", compareStrings.headerTask, "CV mean", "CV std", "CV scores", "fit s", "train rows", compareStrings.headerCreated].map((header) => (
                        <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {compareModels.map((model: any) => (
                      <tr
                        key={model.model_id}
                        onClick={() => void selectTrainedModel(model.model_id)}
                        className={`cursor-pointer border-t border-[var(--color-border)] ${
                          model.model_id === selectedTrainedId
                            ? "bg-[var(--color-accent)]"
                            : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                        }`}
                      >
                        <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{model.name}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{model.model_id}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{model.task}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {model.cv_mean === null ? "—" : model.cv_mean.toFixed(4)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {model.cv_std === null ? "—" : model.cv_std.toFixed(4)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {model.cv_scores === null
                            ? "—"
                            : model.cv_scores.map((score: any) => score.toFixed(3)).join(", ")}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{model.fit_seconds.toFixed(2)}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{model.n_train_rows}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{model.created_at}</td>
                      </tr>
                    ))}
                    {compareModels.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-3 py-4 text-center text-[var(--color-muted-foreground)]">
                          {compareStrings.emptyRow}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {compareStrings.sortNote}
            </p>
          </CardContent>
        </Card>
        <RunLineage className="mt-4" />
        <ModelRegistry className="mt-4" />
        </>

  );
}

type ApplicabilityDomainStageProps = {
  readonly adArtifactStatus: any;
  readonly adAssembleBusy: any;
  readonly adAssembly: any;
  readonly adAssemblyError: any;
  readonly adBusy: any;
  readonly adDatasetXTest: any;
  readonly adError: any;
  readonly adFigure: any;
  readonly adJobId: any;
  readonly adK: any;
  readonly adNModels: any;
  readonly adPercentile: any;
  readonly adResult: any;
  readonly adSpaceComponents: any;
  readonly adSpaceFeatures: any;
  readonly adSpaceKind: any;
  readonly adStrings: any;
  readonly adUncertainty: any;
  readonly adXTest: any;
  readonly boxBridgeBusy: any;
  readonly boxBridgeDatasetId: any;
  readonly boxBusy: any;
  readonly boxError: any;
  readonly boxMetadataText: any;
  readonly boxNote: any;
  readonly boxResult: any;
  readonly boxRowsText: any;
  readonly datasets: any;
  readonly driftBusy: any;
  readonly driftCurrentDatasetId: any;
  readonly driftDatasetId: any;
  readonly driftError: any;
  readonly driftModelId: any;
  readonly driftRefKind: any;
  readonly driftResult: any;
  readonly handleAdArtifactDownload: any;
  readonly handleAnalyze: any;
  readonly handleAnalyzeResult: any;
  readonly handleAssembleXTest: any;
  readonly handleBoxBridgeRows: any;
  readonly handleBoxCheck: any;
  readonly handleCancelAssembleXTest: any;
  readonly handleDrift: any;
  readonly handleKnnDomain: any;
  readonly handleWilliams: any;
  readonly handleWilliamsArtifactDownload: any;
  readonly handleWilliamsResult: any;
  readonly isRegressionModel: any;
  readonly knnBusy: any;
  readonly knnError: any;
  readonly knnK: any;
  readonly knnMetric: any;
  readonly knnPercentile: any;
  readonly knnResult: any;
  readonly knnTestText: any;
  readonly knnTrainText: any;
  readonly selectedTrained: any;
  readonly setAdFigure: any;
  readonly setAdK: any;
  readonly setAdNModels: any;
  readonly setAdPercentile: any;
  readonly setAdSpaceComponents: any;
  readonly setAdSpaceFeatures: any;
  readonly setAdSpaceKind: any;
  readonly setAdUncertainty: any;
  readonly setBoxBridgeDatasetId: any;
  readonly setBoxMetadataText: any;
  readonly setBoxRowsText: any;
  readonly setDriftCurrentDatasetId: any;
  readonly setDriftDatasetId: any;
  readonly setDriftModelId: any;
  readonly setDriftRefKind: any;
  readonly setKnnK: any;
  readonly setKnnMetric: any;
  readonly setKnnPercentile: any;
  readonly setKnnTestText: any;
  readonly setKnnTrainText: any;
  readonly setWilliamsFigure: any;
  readonly setWilliamsResidualLimit: any;
  readonly trainedModels: any;
  readonly williamsArtifactStatus: any;
  readonly williamsBusy: any;
  readonly williamsError: any;
  readonly williamsFigure: any;
  readonly williamsJobId: any;
  readonly williamsResidualLimit: any;
  readonly williamsResult: any;
};

export function ApplicabilityDomainStage({
  adArtifactStatus,
  adAssembleBusy,
  adAssembly,
  adAssemblyError,
  adBusy,
  adDatasetXTest,
  adError,
  adFigure,
  adJobId,
  adK,
  adNModels,
  adPercentile,
  adResult,
  adSpaceComponents,
  adSpaceFeatures,
  adSpaceKind,
  adStrings,
  adUncertainty,
  adXTest,
  boxBridgeBusy,
  boxBridgeDatasetId,
  boxBusy,
  boxError,
  boxMetadataText,
  boxNote,
  boxResult,
  boxRowsText,
  datasets,
  driftBusy,
  driftCurrentDatasetId,
  driftDatasetId,
  driftError,
  driftModelId,
  driftRefKind,
  driftResult,
  handleAdArtifactDownload,
  handleAnalyze,
  handleAnalyzeResult,
  handleAssembleXTest,
  handleBoxBridgeRows,
  handleBoxCheck,
  handleCancelAssembleXTest,
  handleDrift,
  handleKnnDomain,
  handleWilliams,
  handleWilliamsArtifactDownload,
  handleWilliamsResult,
  isRegressionModel,
  knnBusy,
  knnError,
  knnK,
  knnMetric,
  knnPercentile,
  knnResult,
  knnTestText,
  knnTrainText,
  selectedTrained,
  setAdFigure,
  setAdK,
  setAdNModels,
  setAdPercentile,
  setAdSpaceComponents,
  setAdSpaceFeatures,
  setAdSpaceKind,
  setAdUncertainty,
  setBoxBridgeDatasetId,
  setBoxMetadataText,
  setBoxRowsText,
  setDriftCurrentDatasetId,
  setDriftDatasetId,
  setDriftModelId,
  setDriftRefKind,
  setKnnK,
  setKnnMetric,
  setKnnPercentile,
  setKnnTestText,
  setKnnTrainText,
  setWilliamsFigure,
  setWilliamsResidualLimit,
  trainedModels,
  williamsArtifactStatus,
  williamsBusy,
  williamsError,
  williamsFigure,
  williamsJobId,
  williamsResidualLimit,
  williamsResult,
}: ApplicabilityDomainStageProps) {
  const supportsModelBasedAd =
    selectedTrained !== null &&
    selectedTrained.dataset_id !== null &&
    selectedTrained.features.length > 0 &&
    (selectedTrained.task === "classification" ||
      selectedTrained.task === "regression");

  return (
        <>
        <Card>
          <CardContent>
            {selectedTrained === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {adStrings.emptyState}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={adAssembleBusy || !supportsModelBasedAd}
                    onClick={() => void handleAssembleXTest()}
                  >
                    {adAssembleBusy
                      ? adStrings.assemblingButton
                      : adStrings.assembleButton}
                  </Button>
                  {adAssembleBusy ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleCancelAssembleXTest}
                    >
                      {adStrings.cancelAssemblyButton}
                    </Button>
                  ) : null}
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(adStrings.modelLineTemplate, [
                      selectedTrained.name,
                      String(selectedTrained.features.length),
                      selectedTrained.dataset_id ?? "—",
                    ])}
                  </span>
                  {!supportsModelBasedAd ? (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      {selectedTrained.dataset_id === null
                        ? adStrings.unpairedModelNote
                        : adStrings.adUnsupportedModelNote}
                    </p>
                  ) : null}
                  {adAssembly !== null ? (
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {fmtN(adStrings.assemblyLineTemplate, [
                        String(adAssembly.rows),
                        String(adAssembly.datasetRows),
                      ])}
                      {adAssembly.truncated ? adStrings.assemblyTruncatedNote : ""}
                      {adAssembly.skipped > 0
                        ? fmtN(adStrings.assemblySkippedSuffixTemplate, [
                            String(adAssembly.skipped),
                          ])
                        : ""}
                    </span>
                  ) : null}
                </div>
                {adAssemblyError !== null ? <div className="mt-3"><ErrorBanner message={adAssemblyError} /></div> : null}

                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    k
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={adK}
                      onChange={(event) => setAdK(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    percentile
                    <input
                      type="number"
                      min={50}
                      max={99.9}
                      step={0.5}
                      value={adPercentile}
                      onChange={(event) => setAdPercentile(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    n_models
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={adNModels}
                      onChange={(event) => setAdNModels(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    ad_space
                    <select
                      value={adSpaceKind}
                      onChange={(event) =>
                        setAdSpaceKind(
                          event.target.value as
                            | "auto"
                            | "full"
                            | "subset"
                            | "pca",
                        )
                      }
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="auto">auto</option>
                      <option value="full">full</option>
                      <option value="subset">subset</option>
                      <option value="pca">pca</option>
                    </select>
                  </label>
                  {adSpaceKind === "subset" ? (
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      features
                      <input
                        type="text"
                        value={adSpaceFeatures}
                        onChange={(event) => setAdSpaceFeatures(event.target.value)}
                        placeholder="f0, f1, f2 (ordered)"
                        className="mt-1 w-48 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      />
                    </label>
                  ) : null}
                  {adSpaceKind === "pca" ? (
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      n_components
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={adSpaceComponents}
                        onChange={(event) =>
                          setAdSpaceComponents(Number(event.target.value))
                        }
                        className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      />
                    </label>
                  ) : null}
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={adUncertainty}
                      onChange={(event) => setAdUncertainty(event.target.checked)}
                      className="h-4 w-4"
                    />
                    {adStrings.uncertaintyToggleLabel}
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={adFigure}
                      onChange={(event) => setAdFigure(event.target.checked)}
                      className="h-4 w-4"
                    />
                    {adStrings.figureToggleLabel}
                  </label>
                  <Button
                    size="sm"
                    disabled={
                      !supportsModelBasedAd ||
                      (adXTest === null && adDatasetXTest === null) ||
                      adBusy
                    }
                    onClick={() => void handleAnalyze()}
                  >
                    <Radar aria-hidden className="h-4 w-4" />
                    {adBusy ? adStrings.submittingLabel : adStrings.analyzeButton}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(adStrings.analyzeNoteTemplate, [String(AD_MAX_FEATURES)])}
                </p>
                {adError !== null ? <div className="mt-3"><ErrorBanner message={adError} /></div> : null}
                {adJobId !== null ? (
                  <div className="mt-3">
                    <JobRunCard jobId={adJobId} resultLabel="the applicability-domain analysis" onResult={handleAnalyzeResult} />
                  </div>
                ) : null}
                {adResult !== null ? (
                  <ADResultCard
                    result={adResult}
                    artifactStatus={adArtifactStatus}
                    onDownload={() => void handleAdArtifactDownload()}
                  />
                ) : null}

                {/* B-4 (part12 Phase 2): the leverage/Williams regression lane */}
                <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-foreground)]">
                      {adStrings.williamsHeader}
                    </span>
                    <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                      {adStrings.williamsBadge}
                    </span>
                  </div>
                  {!isRegressionModel ? (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      {adStrings.williamsNotRegressionNote}
                    </p>
                  ) : !supportsModelBasedAd ? (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      {adStrings.williamsNoTrainingDatasetNote}
                    </p>
                  ) : (
                    <>
                      <div className="mt-3 flex flex-wrap items-end gap-3">
                        <label className="text-xs text-[var(--color-muted-foreground)]">
                          {adStrings.residualLimitLabel}
                          <input
                            type="number"
                            min={0.5}
                            max={10}
                            step={0.5}
                            value={williamsResidualLimit}
                            onChange={(event) => setWilliamsResidualLimit(Number(event.target.value))}
                            className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                          />
                        </label>
                        <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                          <input
                            type="checkbox"
                            checked={williamsFigure}
                            onChange={(event) => setWilliamsFigure(event.target.checked)}
                            className="h-4 w-4"
                          />
                          {adStrings.figureToggleLabel}
                        </label>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={williamsBusy}
                          onClick={() => void handleWilliams()}
                        >
                          {williamsBusy ? adStrings.submittingLabel : adStrings.williamsButton}
                        </Button>
                      </div>
                      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                        {fmtN(adStrings.williamsNoteTemplate, [
                          String(williamsResidualLimit),
                          adXTest !== null || adDatasetXTest !== null
                            ? adStrings.williamsOverXTest
                            : adStrings.williamsOverTrainOnly,
                        ])}
                      </p>
                      {williamsError !== null ? <div className="mt-3"><ErrorBanner message={williamsError} /></div> : null}
                      {williamsJobId !== null ? (
                        <div className="mt-3">
                          <JobRunCard jobId={williamsJobId} resultLabel="the leverage/Williams analysis" onResult={handleWilliamsResult} />
                        </div>
                      ) : null}
                      {williamsResult !== null ? (
                        <WilliamsResultCard
                          result={williamsResult}
                          artifactStatus={williamsArtifactStatus}
                          onDownload={() => void handleWilliamsArtifactDownload()}
                        />
                      ) : null}
                    </>
                  )}
                </div>
              </>
            )}

            {/* ML-2 (the roadmap's row 10): the distance-only kNN
                sub-lane — two raw matrices, no trained model needed
                (the unsupervised case: is the query set inside the
                training space at all?) */}
            <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--color-foreground)]">
                  {adStrings.knnHeader}
                </span>
                <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  {adStrings.knnBadge}
                </span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.knnTrainLabel}
                  <textarea
                    aria-label={adStrings.knnTrainMatrixAria}
                    value={knnTrainText}
                    onChange={(event) => setKnnTrainText(event.target.value)}
                    rows={6}
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.knnTestLabel}
                  <textarea
                    aria-label={adStrings.knnTestMatrixAria}
                    value={knnTestText}
                    onChange={(event) => setKnnTestText(event.target.value)}
                    rows={6}
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  k
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={knnK}
                    onChange={(event) => setKnnK(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  percentile
                  <input
                    type="number"
                    min={50}
                    max={99.9}
                    step={0.5}
                    value={knnPercentile}
                    onChange={(event) => setKnnPercentile(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  metric
                  <select
                    aria-label={adStrings.knnMetricAria}
                    value={knnMetric}
                    onChange={(event) => setKnnMetric(event.target.value as KnnMetric)}
                    className="mt-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="euclidean">euclidean</option>
                    <option value="manhattan">manhattan</option>
                    <option value="cosine">cosine</option>
                  </select>
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={knnBusy}
                  onClick={() => void handleKnnDomain()}
                >
                  {knnBusy ? adStrings.knnRunningLabel : adStrings.knnButton}
                </Button>
              </div>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {adStrings.knnNote}
              </p>
              {knnError !== null ? <div className="mt-3"><ErrorBanner message={knnError} /></div> : null}
              {knnResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-foreground)]">
                    {fmtN(adStrings.knnResultLineTemplate, [
                      String(knnResult.k),
                      formatValue(knnResult.percentile),
                      formatValue(knnResult.distance_threshold),
                      formatValue(knnResult.train_knn_mean),
                      String(knnResult.n_inside),
                      String(knnResult.n_test),
                      String(knnResult.n_train),
                      String(knnResult.n_test),
                    ])}
                  </p>
                  <div className="mt-2 max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full border-collapse text-[11px]">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          <th className="px-2 py-1 text-left font-medium">name</th>
                          <th className="px-2 py-1 text-right font-medium">knn_distance</th>
                          <th className="px-2 py-1 text-left font-medium">inside_ad</th>
                        </tr>
                      </thead>
                      <tbody>
                        {knnResult.frame.map((row: any, i: any) => (
                          <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                            <td className="px-2 py-0.5">{row.name}</td>
                            <td className="px-2 py-0.5 text-right font-mono">{formatValue(row.knn_distance)}</td>
                            <td className="px-2 py-0.5">{row.inside_ad ? adStrings.insideVerdict : adStrings.outsideVerdict}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>

            {/* ML-2: the domain-box check sub-lane — the persisted
                bundle's feature_ranges box vs pasted/bridged rows (the
                cheap per-feature range verdict the full kNN
                overkills) */}
            <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--color-foreground)]">
                  {adStrings.boxHeader}
                </span>
                <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  {adStrings.boxBadge}
                </span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.boxMetadataLabel}
                  <textarea
                    aria-label={adStrings.boxMetadataAria}
                    value={boxMetadataText}
                    onChange={(event) => setBoxMetadataText(event.target.value)}
                    rows={8}
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.boxRowsLabel}
                  <textarea
                    aria-label={adStrings.boxRowsAria}
                    value={boxRowsText}
                    onChange={(event) => setBoxRowsText(event.target.value)}
                    rows={8}
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.boxBridgeLabel}
                  <select
                    aria-label={adStrings.boxBridgeDatasetAria}
                    value={boxBridgeDatasetId}
                    onChange={(event) => setBoxBridgeDatasetId(event.target.value)}
                    className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">{adStrings.boxBridgeNoneOption}</option>
                    {datasets.map((entry: any) => (
                      <option key={entry.dataset_id} value={entry.dataset_id}>
                        {fmtN(adStrings.datasetOptionTemplate, [
                          entry.name,
                          String(entry.shape[0]),
                        ])}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={boxBridgeBusy || boxBridgeDatasetId === ""}
                  onClick={() => void handleBoxBridgeRows()}
                >
                  {boxBridgeBusy ? adStrings.boxAssemblingLabel : adStrings.boxBridgeButton}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={boxBusy}
                  onClick={() => void handleBoxCheck()}
                >
                  {boxBusy ? adStrings.boxCheckingLabel : adStrings.boxButton}
                </Button>
              </div>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {adStrings.boxNote}
              </p>
              {boxNote !== null ? (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {boxNote}
                </p>
              ) : null}
              {boxError !== null ? <div className="mt-3"><ErrorBanner message={boxError} /></div> : null}
              {boxResult !== null ? (
                <div className="mt-3">
                  {!boxResult.checked ? (
                    <p className="text-xs text-[var(--color-foreground)]">
                      {fmtN(adStrings.boxNotCheckedTemplate, [
                        String(boxResult.reason ?? ""),
                        String(boxResult.n_rows),
                      ])}
                    </p>
                  ) : (
                    <div className="text-xs text-[var(--color-foreground)]">
                      <p>
                        {fmtN(adStrings.boxOutsideTemplate, [
                          String(boxResult.n_out),
                          String(boxResult.n_rows),
                          formatValue((boxResult.fraction_out ?? 0) * 100),
                        ])}
                      </p>
                      {boxResult.below !== null &&
                      Object.keys(boxResult.below).length > 0 ? (
                        <p className="mt-1 text-[var(--color-muted-foreground)]">
                          {adStrings.boxBelowLead}
                          {Object.entries(boxResult.below)
                            .map(([name, count]) => `${name} ×${count}`)
                            .join(" · ")}
                        </p>
                      ) : null}
                      {boxResult.above !== null &&
                      Object.keys(boxResult.above).length > 0 ? (
                        <p className="mt-1 text-[var(--color-muted-foreground)]">
                          {adStrings.boxAboveLead}
                          {Object.entries(boxResult.above)
                            .map(([name, count]) => `${name} ×${count}`)
                            .join(" · ")}
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* ML-5: the data-drift lane — the batch-level AD companion
                (score drift before you trust the metrics): the PSI +
                KS table with the credit-risk verdicts, the drifted
                rows highlighted, the engine's own thresholds riding the
                payload (never re-encoded here) */}
            <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--color-foreground)]">
                  {adStrings.driftHeader}
                </span>
                <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  {adStrings.driftBadge}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.driftReferenceLabel}
                  <select
                    aria-label={adStrings.driftReferenceKindAria}
                    value={driftRefKind}
                    onChange={(event) =>
                      setDriftRefKind(event.target.value as "model" | "dataset")
                    }
                    className="mt-1 block w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="model">{adStrings.driftRefModelOption}</option>
                    <option value="dataset">{adStrings.driftRefDatasetOption}</option>
                  </select>
                </label>
                {driftRefKind === "model" ? (
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {adStrings.driftModelLabel}
                    <select
                      aria-label={adStrings.driftReferenceModelAria}
                      value={driftModelId}
                      onChange={(event) => setDriftModelId(event.target.value)}
                      className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">{adStrings.driftNoModelOption}</option>
                      {trainedModels
                        .filter((model: any) => model.dataset_id !== null)
                        .map((model: any) => (
                        <option key={model.model_id} value={model.model_id}>
                          {fmtN(adStrings.datasetOptionTemplate, [
                            model.name,
                            String(model.n_train_rows),
                          ])}
                        </option>
                      ))}
                    </select>
                    <span className="mt-1 block max-w-56 text-[11px] text-[var(--color-muted-foreground)]">
                      {adStrings.driftImportedModelNote}
                    </span>
                  </label>
                ) : (
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {adStrings.driftDatasetLabel}
                    <select
                      aria-label={adStrings.driftReferenceDatasetAria}
                      value={driftDatasetId}
                      onChange={(event) => setDriftDatasetId(event.target.value)}
                      className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">{adStrings.driftNoDatasetOption}</option>
                      {datasets.map((entry: any) => (
                        <option key={entry.dataset_id} value={entry.dataset_id}>
                          {fmtN(adStrings.datasetOptionTemplate, [
                            entry.name,
                            String(entry.shape[0]),
                          ])}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.driftCurrentLabel}
                  <select
                    aria-label={adStrings.driftCurrentDatasetAria}
                    value={driftCurrentDatasetId}
                    onChange={(event) => setDriftCurrentDatasetId(event.target.value)}
                    className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">{adStrings.driftNoDatasetOption}</option>
                    {datasets.map((entry: any) => (
                      <option key={entry.dataset_id} value={entry.dataset_id}>
                        {fmtN(adStrings.datasetOptionTemplate, [
                          entry.name,
                          String(entry.shape[0]),
                        ])}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={driftBusy}
                  onClick={() => void handleDrift()}
                >
                  {driftBusy ? adStrings.driftScoringLabel : adStrings.driftButton}
                </Button>
              </div>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {fmtN(adStrings.driftNoteTemplate, [
                  driftResult === null
                    ? adStrings.driftThresholdsDefault
                    : fmtN(adStrings.driftThresholdsTemplate, [
                        formatValue(driftResult.warn_psi),
                        formatValue(driftResult.warn_psi),
                        formatValue(driftResult.shift_psi),
                        formatValue(driftResult.shift_psi),
                      ]),
                ])}
              </p>
              {driftError !== null ? (
                <div className="mt-3"><ErrorBanner message={driftError} /></div>
              ) : null}
              {driftResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-foreground)]">
                    {driftResult.n_drifted > 0 ? (
                      <>
                        <span className="font-semibold">
                          {fmtN(adStrings.driftShiftedTemplate, [
                            String(driftResult.n_drifted),
                            String(driftResult.n_features),
                          ])}
                        </span>
                        {fmtN(adStrings.driftShareSuffixTemplate, [
                          formatValue(driftResult.drift_share * 100),
                        ])}
                      </>
                    ) : driftResult.n_features === 0 ? (
                      adStrings.driftNoSharedLead
                    ) : (
                      adStrings.driftNoShiftLead
                    )}
                    {driftResult.summary.split("\n")[0]}
                  </p>
                  {driftResult.features.length > 0 ? (
                    <>
                      <div className="mt-2">
                        <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
                          {adStrings.driftPsiChartTitle}
                        </p>
                        <PlotlyFigure
                          ariaLabel={`the per-feature PSI horizontal bars over ${driftResult.features.length} shared numeric features`}
                          height={240}
                          data={buildDriftPsiTraces(driftResult.features)}
                        />
                      </div>
                      <div className="mt-2 max-h-64 overflow-y-auto rounded-md border border-[var(--color-border)]">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="bg-[var(--color-muted)] text-left text-[var(--color-muted-foreground)]">
                              <th className="px-2 py-1.5 font-medium">feature</th>
                              <th className="px-2 py-1.5 font-medium">psi</th>
                              <th className="px-2 py-1.5 font-medium">ks</th>
                              <th className="px-2 py-1.5 font-medium">ks p</th>
                              <th className="px-2 py-1.5 font-medium">ref mean</th>
                              <th className="px-2 py-1.5 font-medium">cur mean</th>
                              <th className="px-2 py-1.5 font-medium">direction</th>
                              <th className="px-2 py-1.5 font-medium">verdict</th>
                            </tr>
                          </thead>
                          <tbody>
                            {driftResult.features.map((row: any) => (
                              <tr
                                key={row.feature}
                                data-verdict={row.verdict}
                                className={`border-t border-[var(--color-border)] ${
                                  row.verdict === "shifted"
                                    ? "bg-[var(--color-destructive)]/15 font-medium text-[var(--color-foreground)]"
                                    : row.verdict === "moderate"
                                      ? "bg-[var(--color-muted)]/60"
                                      : ""
                                }`}
                              >
                                <td className="px-2 py-1.5">{row.feature}</td>
                                <td className="px-2 py-1.5">{formatValue(row.psi)}</td>
                                <td className="px-2 py-1.5">
                                  {row.ks_statistic === null
                                    ? "—"
                                    : formatValue(row.ks_statistic)}
                                </td>
                                <td className="px-2 py-1.5">
                                  {row.ks_pvalue === null
                                    ? "—"
                                    : formatValue(row.ks_pvalue)}
                                </td>
                                <td className="px-2 py-1.5">
                                  {formatValue(row.reference_mean)}
                                </td>
                                <td className="px-2 py-1.5">
                                  {formatValue(row.current_mean)}
                                </td>
                                <td className="px-2 py-1.5">{row.mean_direction}</td>
                                <td className="px-2 py-1.5">{row.verdict}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      {adStrings.driftEmptyNote}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(adStrings.driftReferenceLineTemplate, [
                      driftResult.reference.kind === "model"
                        ? fmtN(adStrings.driftRefModelPhraseTemplate, [
                            String(driftResult.reference.name ?? ""),
                            String(driftResult.reference.n_reference_rows),
                          ])
                        : fmtN(adStrings.driftRefDatasetPhraseTemplate, [
                            String(driftResult.reference.name ?? ""),
                            String(driftResult.reference.n_reference_rows),
                          ]),
                      String(driftResult.current.name ?? ""),
                      String(driftResult.current.n_rows),
                    ])}
                  </p>
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>
        </>

  );
}


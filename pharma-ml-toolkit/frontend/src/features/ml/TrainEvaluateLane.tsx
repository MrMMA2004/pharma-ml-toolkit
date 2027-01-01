import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Brain, ClipboardCheck } from "lucide-react";
import { fmtN, useTranslation } from "@/services/i18n";
import { mlApi } from "@/services/ml/client";
import type { SplitStrategy } from "@/services/datasets/client";
import type { TrainedModelView, TrainSplitBlock, PredictResponse } from "@/services/ml/client";
import type { ArtifactView } from "@/services/artifacts/client";
import { formatValue, EvaluationCharts } from "@/components/evaluation/EvaluationCharts";
import { FigureFamilyLane } from "@/components/charts/FigureFamilyLane";
import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import { ErrorBanner, JobRunCard, TrainedModelCard } from "@/features/ml/MLPageHelperViews";
import { ResultExplainabilityLane } from "@/features/ml/ResultExplainabilityLane";

type TrainStageProps = {
  readonly selectedId: string | null;
  readonly selectedModel: string;
  readonly selectedTask: "classification" | "regression" | null;
  readonly cv: number;
  readonly tune: boolean;
  readonly nJobs: number;
  readonly randomState: number;
  readonly splitStrategy: "none" | SplitStrategy;
  readonly splitGroupColumn: string;
  readonly splitTestSize: number;
  readonly trainBusy: boolean;
  readonly trainError: string | null;
  readonly trainJobId: string | null;
  readonly trainedModel: TrainedModelView | null;
  readonly trainedSplit: TrainSplitBlock | null;
  readonly handleTrain: () => void;
  readonly handleTrainResult: (result: unknown) => void;
  readonly verifiedDownload: (artifact: ArtifactView) => Promise<string>;
};

export function TrainStage({
  selectedId,
  selectedModel,
  selectedTask,
  cv,
  tune,
  nJobs,
  randomState,
  splitStrategy,
  splitGroupColumn,
  splitTestSize,
  trainBusy,
  trainError,
  trainJobId,
  trainedModel,
  trainedSplit,
  handleTrain,
  handleTrainResult,
  verifiedDownload,
}: TrainStageProps) {
  const { t } = useTranslation();
  const mlTrainStrings = t.mlTrain;
  return (
<>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-[var(--color-muted-foreground)]">
                dataset {selectedId ?? "—"} · model {selectedModel || "—"} ·
                task {selectedTask ?? mlTrainStrings.taskInferred} · cv {cv} · tune{" "}
                {tune ? mlTrainStrings.tuneOn : mlTrainStrings.tuneOff} · n_jobs {nJobs} · seed {randomState}
                {splitStrategy !== "none"
                  ? fmtN(mlTrainStrings.splitCarvedSuffixTemplate, [
                      splitStrategy,
                      String(splitTestSize),
                    ])
                  : mlTrainStrings.splitFullFrameSuffix}
              </span>
              <Button
                size="sm"
                disabled={
                  selectedId === null ||
                  selectedModel === "" ||
                  selectedTask === null ||
                  (splitStrategy === "group" && splitGroupColumn === "") ||
                  trainBusy
                }
                onClick={() => void handleTrain()}
              >
                <Brain aria-hidden className="h-4 w-4" />
                {trainBusy ? mlTrainStrings.submittingLabel : mlTrainStrings.trainButton}
              </Button>
            </div>
            {trainError !== null ? <div className="mt-3"><ErrorBanner message={trainError} /></div> : null}
            {trainJobId !== null ? (
              <div className="mt-3">
                <JobRunCard jobId={trainJobId} resultLabel="the trained model view" onResult={handleTrainResult} />
              </div>
            ) : null}
            {trainedModel !== null ? (
              <TrainedModelCard model={trainedModel} />
            ) : (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {mlTrainStrings.resultRelayNote}
              </p>
            )}
            {trainedSplit !== null ? (
              <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(mlTrainStrings.splitSummaryTemplate, [
                    trainedSplit.strategy,
                    String(trainedSplit.test_size),
                    String(trainedSplit.random_state),
                    String(trainedSplit.sides.train.rows),
                    String(trainedSplit.n_rows),
                    String(trainedSplit.sides.heldout.rows),
                  ])}
                  {trainedSplit.group_census !== null
                    ? fmtN(mlTrainStrings.groupCensusSuffixTemplate, [
                        String(trainedSplit.group_census.train.n_groups),
                        String(trainedSplit.group_census.heldout.n_groups),
                      ])
                    : ""}
                </p>
                {trainedSplit.group_census !== null ? (
                  trainedSplit.group_census.shared_groups.length === 0 ? (
                    <p className="mt-1 text-xs font-medium text-[var(--color-foreground)]">
                      {mlTrainStrings.carveZeroSharedLead}
                      {trainedSplit.strategy === "scaffold" &&
                      trainedSplit.smiles_column !== null
                        ? fmtN(mlTrainStrings.carveScaffoldSuffixTemplate, [
                            trainedSplit.smiles_column,
                          ])
                        : trainedSplit.strategy === "group" &&
                            trainedSplit.group_column !== null
                          ? fmtN(mlTrainStrings.carveGroupSuffixTemplate, [
                              trainedSplit.group_column,
                            ])
                          : ""}
                      {mlTrainStrings.carveCvNoteTail}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs font-medium text-destructive">
                      {fmtN(mlTrainStrings.sharedGroupsLeakageTemplate, [
                        String(
                          trainedSplit.group_census.shared_groups.length,
                        ),
                      ])}
                    </p>
                  )
                ) : null}
                {/* part23 §5.2 — the carve's own split sizes as a real
                    bar chart (the response's sides block; no val side
                    exists in this schema, so none is drawn) */}
                <div className="mt-2">
                  <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
                    {mlTrainStrings.carveSizesTitle}
                  </p>
                  <PlotlyFigure
                    ariaLabel={`the carve's split sizes: ${trainedSplit.sides.train.rows} train rows and ${trainedSplit.sides.heldout.rows} held-out rows`}
                    height={160}
                    data={[
                      {
                        type: "bar",
                        name: "rows",
                        x: ["train", "held-out"],
                        y: [
                          trainedSplit.sides.train.rows,
                          trainedSplit.sides.heldout.rows,
                        ],
                        customdata: [
                          [
                            trainedSplit.strategy,
                            trainedSplit.n_rows > 0
                              ? `${((trainedSplit.sides.train.rows / trainedSplit.n_rows) * 100).toFixed(1)}% of ${trainedSplit.n_rows} rows`
                              : "share unknown",
                          ],
                          [
                            trainedSplit.strategy,
                            trainedSplit.n_rows > 0
                              ? `${((trainedSplit.sides.heldout.rows / trainedSplit.n_rows) * 100).toFixed(1)}% of ${trainedSplit.n_rows} rows`
                              : "share unknown",
                          ],
                        ],
                        hovertemplate:
                          "%{x}: %{y} rows · %{customdata[1]}" +
                          " · strategy %{customdata[0]}<extra></extra>",
                        marker: {
                          color: ["var(--chart-1)", "var(--chart-4)"],
                        },
                      },
                    ]}
                  />
                </div>
              </div>
            ) : null}
            {/* part26 R15 — the completed run's own explainability +
                chart-gallery lane: the SHAP explainer over the model
                this answer just registered, and the engine's chart
                families restricted to the data this run produced */}
            {trainedModel !== null ? (
              <ResultExplainabilityLane
                model={trainedModel}
                onDownloadArtifact={verifiedDownload}
              />
            ) : null}
          </CardContent>
        </Card>
        </>
  );
}

type EvaluateStageProps = {
  readonly predictDatasetId: string | null;
  readonly selectedTrainedId: string | null;
  readonly selectedTrained: TrainedModelView | null;
  readonly trainedModels: readonly TrainedModelView[];
  readonly predictProba: boolean;
  readonly probaCapable: boolean;
  readonly setPredictProba: (value: boolean) => void;
  readonly predictBusy: boolean;
  readonly predictError: string | null;
  readonly predictResult: PredictResponse | null;
  readonly selectTrainedModel: (modelId: string) => void;
  readonly handlePredict: () => void;
  readonly gpYTrue: string;
  readonly setGpYTrue: (value: string) => void;
  readonly gpYPred: string;
  readonly setGpYPred: (value: string) => void;
  readonly gpYSigma: string;
  readonly setGpYSigma: (value: string) => void;
  readonly gpYLower: string;
  readonly setGpYLower: (value: string) => void;
  readonly gpYUpper: string;
  readonly setGpYUpper: (value: string) => void;
};

export function EvaluateStage({
  predictDatasetId,
  selectedTrainedId,
  selectedTrained,
  trainedModels,
  predictProba,
  probaCapable,
  setPredictProba,
  predictBusy,
  predictError,
  predictResult,
  selectTrainedModel,
  handlePredict,
  gpYTrue,
  setGpYTrue,
  gpYPred,
  setGpYPred,
  gpYSigma,
  setGpYSigma,
  gpYLower,
  setGpYLower,
  gpYUpper,
  setGpYUpper,
}: EvaluateStageProps) {
  const { t } = useTranslation();
  const mlEvalStrings = t.mlEvaluate;
  return (
<>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-[var(--color-foreground)]">{mlEvalStrings.modelSelectLabel}</span>
                <select
                  value={selectedTrainedId ?? ""}
                  onChange={(event) => {
                    const modelId = event.target.value;
                    if (modelId !== "") {
                      void selectTrainedModel(modelId);
                    }
                  }}
                  className="w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="">{mlEvalStrings.modelSelectPlaceholder}</option>
                  {trainedModels.map((model) => (
                    <option key={model.model_id} value={model.model_id}>
                      {model.name} · {model.model_id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={probaCapable ? predictProba : false}
                  disabled={!probaCapable}
                  onChange={(event) => setPredictProba(event.target.checked)}
                  className="h-4 w-4"
                />
                predict_proba
              </label>
              <Button
                size="sm"
                disabled={
                  predictDatasetId === null ||
                  selectedTrainedId === null ||
                  predictBusy
                }
                onClick={() => void handlePredict()}
              >
                <ClipboardCheck aria-hidden className="h-4 w-4" />
                {predictBusy ? mlEvalStrings.predictingLabel : mlEvalStrings.predictButton}
              </Button>
            </div>
            {selectedTrained !== null && predictDatasetId === null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {mlEvalStrings.selectDatasetFirstNote}
              </p>
            ) : null}
            {selectedTrained !== null && !probaCapable ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {mlEvalStrings.probabilityUnavailableNote}
              </p>
            ) : null}
            {predictError !== null ? <div className="mt-3"><ErrorBanner message={predictError} /></div> : null}
            {predictResult !== null ? (
              <div className="mt-4">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(mlEvalStrings.resultLineTemplate, [
                    predictResult.model_id,
                    predictDatasetId ?? "—",
                    String(predictResult.n_rows),
                  ])}
                </p>
                <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          <th scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">{mlEvalStrings.headerRow}</th>
                          <th scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">{mlEvalStrings.headerPrediction}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {predictResult.predictions.slice(0, 20).map((prediction, i) => (
                          <tr key={i} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{i}</td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{formatValue(prediction)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <p className="border-t border-transparent px-0 py-2 text-[11px] text-[var(--color-muted-foreground)]">
                  {fmtN(mlEvalStrings.rowsShownNoteTemplate, [
                    String(predictResult.n_rows),
                  ])}
                </p>
                <EvaluationCharts
                  result={predictResult}
                  modelId={selectedTrainedId ?? predictResult.model_id}
                  datasetId={predictDatasetId}
                />
                <FigureFamilyLane
                  title={t.figureFamilyLane.lanes.mlExtendedEvaluation.title}
                  description={t.figureFamilyLane.lanes.mlExtendedEvaluation.description}
                  families={[
                    { id: "decision-curve", label: "Decision curve" },
                    { id: "subgroup-performance", label: "Subgroup performance" },
                    { id: "gp-uncertainty", label: "GP uncertainty" },
                    { id: "prediction-intervals", label: "Prediction intervals" },
                  ]}
                  extraControls={(family) => {
                    if (family !== "gp-uncertainty" && family !== "prediction-intervals") return null;
                    return (
                      <div className="mt-3 space-y-2 text-xs">
                        <label className="block">
                          <span className="text-[var(--color-muted-foreground)]">y_true (comma or space separated)</span>
                          <textarea className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent p-1" rows={2} value={gpYTrue} onChange={(event) => setGpYTrue(event.target.value)} />
                        </label>
                        <label className="block">
                          <span className="text-[var(--color-muted-foreground)]">y_pred</span>
                          <textarea className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent p-1" rows={2} value={gpYPred} onChange={(event) => setGpYPred(event.target.value)} />
                        </label>
                        {family === "gp-uncertainty" ? (
                          <label className="block">
                            <span className="text-[var(--color-muted-foreground)]">y_sigma</span>
                            <textarea className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent p-1" rows={2} value={gpYSigma} onChange={(event) => setGpYSigma(event.target.value)} />
                          </label>
                        ) : (
                          <>
                            <label className="block">
                              <span className="text-[var(--color-muted-foreground)]">y_lower</span>
                              <textarea className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent p-1" rows={2} value={gpYLower} onChange={(event) => setGpYLower(event.target.value)} />
                            </label>
                            <label className="block">
                              <span className="text-[var(--color-muted-foreground)]">y_upper</span>
                              <textarea className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent p-1" rows={2} value={gpYUpper} onChange={(event) => setGpYUpper(event.target.value)} />
                            </label>
                          </>
                        )}
                      </div>
                    );
                  }}
                  onRender={async (family) => {
                    const parse = (value: string) =>
                      value
                        .split(/[\s,;]+/)
                        .map((item) => item.trim())
                        .filter((item) => item.length > 0)
                        .map((item) => Number(item))
                        .filter((item) => Number.isFinite(item));
                    const payload: Record<string, unknown> = {
                      family,
                      model_id: selectedTrainedId ?? predictResult.model_id,
                      ...(predictDatasetId === null ? {} : { dataset_id: predictDatasetId }),
                    };
                    if (family === "gp-uncertainty") {
                      payload.y_true = parse(gpYTrue);
                      payload.y_pred = parse(gpYPred);
                      payload.y_sigma = parse(gpYSigma);
                    } else if (family === "prediction-intervals") {
                      payload.y_true = parse(gpYTrue);
                      payload.y_pred = parse(gpYPred);
                      payload.y_lower = parse(gpYLower);
                      payload.y_upper = parse(gpYUpper);
                    }
                    const response = await mlApi.figure(payload as any);
                    return response.artifact;
                  }}
                />
                {predictResult.probabilities ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      {mlEvalStrings.probabilitiesTitle}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {predictResult.probabilities.classes.map((cls, i) => (
                        <span key={i} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          {fmtN(mlEvalStrings.classChipTemplate, [String(cls)])}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
                      <div className="max-h-48 overflow-auto">
                        <table className="w-full border-collapse text-[11px]">
                          <thead className="sticky top-0 bg-[var(--color-muted)]">
                            <tr>
                              <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">{mlEvalStrings.headerRow}</th>
                              {predictResult.probabilities.classes.slice(0, 6).map((cls, i) => (
                                <th key={i} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">
                                  p({String(cls)})
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {predictResult.probabilities.rows.slice(0, 20).map((row, i) => (
                              <tr key={i} className="border-t border-[var(--color-border)]">
                                <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{i}</td>
                                {row.slice(0, 6).map((value, j) => (
                                  <td key={j} className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">
                                    {typeof value === "number" ? value.toFixed(4) : formatValue(value)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                      {fmtN(mlEvalStrings.probabilitiesRowsNoteTemplate, [
                        String(predictResult.probabilities.rows.length),
                        String(
                          Math.min(
                            6,
                            predictResult.probabilities.classes.length,
                          ),
                        ),
                        String(predictResult.probabilities.classes.length),
                      ])}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {mlEvalStrings.noProbabilitiesNote}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {mlEvalStrings.emptyState}
              </p>
            )}
          </CardContent>
        </Card>
        </>
  );
}

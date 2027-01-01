import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import type { DatasetView } from "@/services/datasets/client";
import {
  mlApi,
  parseMLCrossValidationResult,
  type MLCrossValidationResult,
  type MLCrossValidationStrategy,
  type TrainedModelView,
} from "@/services/ml/client";
import { jobsApi } from "@/services/jobs/client";
import { useJob } from "@/hooks/useJobTracking";

type MLCrossValidationLaneProps = {
  readonly model: TrainedModelView | null;
  readonly datasets: readonly DatasetView[];
  readonly onResult?: (payload: StageResultPayload | null) => void;
};

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatMetric(value: number): string {
  return Number.isFinite(value) ? value.toFixed(5) : "—";
}

function metricId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function MLCrossValidationLane({
  model,
  datasets,
  onResult,
}: MLCrossValidationLaneProps) {
  const supportedModel =
    model !== null &&
    model.name.trim().length > 0 &&
    (model.task === "classification" || model.task === "regression") &&
    model.features.length > 0;

  const compatibleDatasets = useMemo(
    () =>
      !supportedModel || model === null
        ? []
        : datasets.filter((dataset) => {
            const columns = Array.isArray(dataset.columns) ? dataset.columns : [];
            const featureNames = Array.isArray(dataset.feature_names)
              ? dataset.feature_names
              : [];
            return (
              dataset.deleted_at == null &&
              dataset.task === model.task &&
              (model.target === null || model.target.length === 0 || dataset.target === model.target) &&
              model.features.every(
                (feature) =>
                  columns.includes(feature) && featureNames.includes(feature),
              )
            );
          }),
    [datasets, model, supportedModel],
  );

  const [datasetId, setDatasetId] = useState("");
  const [foldsText, setFoldsText] = useState("5");
  const [strategy, setStrategy] = useState<MLCrossValidationStrategy>("auto");
  const [groupColumn, setGroupColumn] = useState("");
  const [smilesColumn, setSmilesColumn] = useState("");
  const [seedText, setSeedText] = useState("42");
  const [preprocess, setPreprocess] = useState(true);
  const [jobId, setJobId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MLCrossValidationResult | null>(null);
  const relayed = useRef(false);

  const { snapshot, cancel } = useJob(jobId);
  const jobView = snapshot?.view ?? null;
  const jobActive =
    jobView !== null &&
    (jobView.state === "QUEUED" ||
      jobView.state === "RUNNING" ||
      jobView.state === "CANCELLATION_REQUESTED");

  const selectedDataset = useMemo(
    () =>
      compatibleDatasets.find((dataset) => dataset.dataset_id === datasetId) ??
      null,
    [compatibleDatasets, datasetId],
  );

  const groupColumns = useMemo(
    () =>
      selectedDataset === null || model === null
        ? []
        : selectedDataset.columns.filter(
            (column) =>
              column !== selectedDataset.target &&
              !model.features.includes(column),
          ),
    [model, selectedDataset],
  );
  const smilesColumns = useMemo(
    () => groupColumns.filter((column) => /smiles/i.test(column)),
    [groupColumns],
  );

  useEffect(() => {
    setDatasetId((current) => {
      if (compatibleDatasets.some((dataset) => dataset.dataset_id === current)) {
        return current;
      }
      return (
        compatibleDatasets.find(
          (dataset) => dataset.dataset_id === model?.dataset_id,
        )?.dataset_id ??
        compatibleDatasets[0]?.dataset_id ??
        ""
      );
    });
  }, [compatibleDatasets, model?.dataset_id]);

  useEffect(() => {
    setResult(null);
    setError(null);
    setJobId(null);
    relayed.current = false;
  }, [model?.model_id, datasetId]);

  useEffect(() => {
    setGroupColumn("");
    setSmilesColumn("");
  }, [datasetId]);

  useEffect(() => {
    if (result === null) {
      onResult?.(null);
      return;
    }
    const metricSummary: Record<string, number | null> = {};
    for (const [name, mean] of Object.entries(result.metric_mean)) {
      metricSummary[name] = mean;
      metricSummary[`sd_${name}`] = result.metric_std[name] ?? null;
    }
    const rows: Array<Record<string, unknown>> = [
      {
        kind: "cross_validation_summary",
        dataset_id: result.dataset_id,
        model: result.model,
        task: result.task,
        strategy: result.strategy,
        folds: result.folds,
        seed: result.seed,
        ...metricSummary,
        outer_validation_isolated:
          result.protocol["outer_validation_used_for_fitting_or_preprocessing"] === false,
        hyperparameter_policy: String(
          result.protocol["hyperparameter_policy"] ?? "not reported",
        ),
        selection_warning: String(result.protocol["selection_warning"] ?? ""),
      },
      ...result.fold_results.map((fold) => ({
        kind: "cross_validation_fold",
        fold: fold.fold,
        seed: fold.seed,
        train_rows: fold.train_rows,
        validation_rows: fold.validation_rows,
        fit_seconds: fold.fit_seconds,
        ...fold.metrics,
        device_used: String(fold.training["device_used"] ?? "cpu"),
        group_count_train: fold.group_count_train ?? null,
        group_count_validation: fold.group_count_validation ?? null,
        groups_disjoint: fold.groups_disjoint ?? null,
      })),
    ];
    const figures = Object.keys(result.metric_mean).map((name) => ({
      id: `ml-cv-${metricId(name)}`,
      label: `${name.replaceAll("_", " ")} by fold`,
      description:
        `Per-fold ${name.replaceAll("_", " ")} scores. The aggregate mean and sample standard deviation are shown in the result summary.`,
      plotly: {
        data: [
          {
            type: "bar",
            name,
            x: result.fold_results.map((fold) => `Fold ${fold.fold}`),
            y: result.fold_results.map((fold) => fold.metrics[name] ?? null),
            marker: { color: "var(--chart-1)" },
            hovertemplate: "%{x}: %{y:.5f}<extra></extra>",
          },
        ],
        layout: {
          xaxis: { title: { text: "Outer validation fold" } },
          yaxis: { title: { text: name.replaceAll("_", " ") } },
        },
      },
    }));
    onResult?.({ title: "ML cross-validation", rows, figures });
  }, [onResult, result]);

  useEffect(() => () => onResult?.(null), [onResult]);

  useEffect(() => {
    if (
      jobId === null ||
      jobView === null ||
      jobView.state !== "COMPLETED" ||
      !jobView.result_ready ||
      relayed.current
    ) {
      if (jobView?.state === "FAILED") {
        setError(jobView.error ?? "Cross-validation job failed.");
      } else if (jobView?.state === "CANCELLED") {
        setError("Cross-validation job was cancelled.");
      }
      return;
    }
    relayed.current = true;
    jobsApi
      .result(jobId)
      .then((response) =>
        setResult(
          parseMLCrossValidationResult(
            response.result,
            "ML cross-validation job result",
          ),
        ),
      )
      .catch((caught) => setError(describeError(caught)));
  }, [jobId, jobView]);

  const run = async () => {
    if (model === null || !supportedModel) {
      setError("Select a fitted classical ML model before running cross-validation.");
      return;
    }
    if (selectedDataset === null) {
      setError(
        "Select a registered dataset with the model's task, target and ordered input features.",
      );
      return;
    }
    const folds = Number(foldsText);
    const seed = Number(seedText);
    if (!Number.isInteger(folds) || folds < 2 || folds > 10) {
      setError("Fold count must be an integer between 2 and 10.");
      return;
    }
    if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647) {
      setError("Seed must be an integer between 0 and 2147483647.");
      return;
    }
    if (strategy === "group" && !groupColumns.includes(groupColumn)) {
      setError("Select a metadata column for Group K-Fold.");
      return;
    }
    if (strategy === "scaffold" && !smilesColumns.includes(smilesColumn)) {
      setError("Select a SMILES column for scaffold K-Fold.");
      return;
    }

    setBusy(true);
    setError(null);
    setResult(null);
    setJobId(null);
    relayed.current = false;
    try {
      const response = await mlApi.crossValidate({
        datasetId: selectedDataset.dataset_id,
        model: model.name,
        modelParams:
          Object.keys(model.best_params).length > 0 ? model.best_params : null,
        preprocess,
        folds,
        strategy,
        groupColumn: strategy === "group" ? groupColumn : null,
        smilesColumn: strategy === "scaffold" ? smilesColumn : null,
        seed,
        mode: "job",
      });
      if (response.mode === "sync") {
        setResult(response.result);
      } else {
        setJobId(response.job.job_id);
      }
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4" data-testid="ml-cross-validation-lane">
      <CardHeader>
        <CardTitle className="text-base">
          Cross-Validation — Fold-isolated ML evaluation
        </CardTitle>
        <CardDescription>
          The selected model supplies the estimator family and saved parameter
          configuration. A fresh estimator is fitted in each outer fold; this
          does not score the already-fitted model object. When preprocessing is enabled, it is
          learned from the outer training fold only; the held-out fold is
          used only for scoring. Hyperparameters remain fixed throughout this
          evaluation.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!supportedModel ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Select a fitted classical ML classifier or regressor to configure
            fixed-parameter cross-validation.
          </p>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Dataset
                <select
                  aria-label="ML CV dataset"
                  value={datasetId}
                  onChange={(event) => setDatasetId(event.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm"
                >
                  {compatibleDatasets.map((dataset) => (
                    <option key={dataset.dataset_id} value={dataset.dataset_id}>
                      {dataset.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Folds (2–10)
                <input
                  aria-label="ML CV folds"
                  type="number"
                  min={2}
                  max={10}
                  value={foldsText}
                  onChange={(event) => setFoldsText(event.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Split strategy
                <select
                  aria-label="ML CV strategy"
                  value={strategy}
                  onChange={(event) =>
                    setStrategy(event.target.value as MLCrossValidationStrategy)
                  }
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm"
                >
                  <option value="auto">Automatic (task-aware)</option>
                  {model.task === "classification" ? (
                    <option value="stratified">Stratified K-Fold</option>
                  ) : (
                    <option value="kfold">K-Fold</option>
                  )}
                  <option value="group">Group K-Fold</option>
                  <option value="scaffold">Bemis–Murcko scaffold K-Fold</option>
                </select>
              </label>
              {strategy === "group" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  Group metadata column
                  <select
                    aria-label="ML CV group column"
                    value={groupColumn}
                    onChange={(event) => setGroupColumn(event.target.value)}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm"
                  >
                    <option value="">Select column</option>
                    {groupColumns.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {strategy === "scaffold" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  SMILES column
                  <select
                    aria-label="ML CV SMILES column"
                    value={smilesColumn}
                    onChange={(event) => setSmilesColumn(event.target.value)}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm"
                  >
                    <option value="">Select SMILES column</option>
                    {smilesColumns.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Random seed
                <input
                  aria-label="ML CV seed"
                  type="number"
                  min={0}
                  max={2147483647}
                  value={seedText}
                  onChange={(event) => setSeedText(event.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  aria-label="ML CV preprocessing"
                  type="checkbox"
                  checked={preprocess}
                  onChange={(event) => setPreprocess(event.target.checked)}
                  className="h-4 w-4 accent-[var(--color-primary)]"
                />
                Fit preprocessing inside each training fold
              </label>
            </div>

            <p className="text-xs text-[var(--color-muted-foreground)]">
              Saved hyperparameters are held fixed. When those parameters were
              selected after inspecting the same data, use nested CV for an
              unbiased post-selection estimate. This lane does not perform
              hyperparameter search. Group/scaffold strategies require intact,
              disjoint groups; the backend refuses folds with incomplete class
              coverage rather than reporting non-comparable metrics.
            </p>

            {compatibleDatasets.length === 0 ? (
              <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
                No registered dataset matches the model's task, target and
                ordered input features.
              </p>
            ) : null}
            {strategy === "group" && groupColumns.length === 0 ? (
              <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
                The selected dataset has no eligible metadata column for Group K-Fold.
              </p>
            ) : null}
            {strategy === "scaffold" && smilesColumns.length === 0 ? (
              <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
                The selected dataset has no SMILES metadata column for scaffold K-Fold.
              </p>
            ) : null}

            {error !== null ? (
              <div
                role="alert"
                className="rounded-md border border-[var(--color-destructive)] px-3 py-2 text-sm"
              >
                {error}
              </div>
            ) : null}

            {jobView !== null && jobActive ? (
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--color-border)] p-3">
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-medium">
                    Cross-validation {jobView.state.toLowerCase()}
                  </div>
                  <div className="text-xs text-[var(--color-muted-foreground)]">
                    {jobView.stage} · {jobView.progress}%
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded bg-[var(--color-muted)]">
                    <div
                      className="h-full bg-[var(--color-primary)]"
                      style={{ width: `${jobView.progress}%` }}
                    />
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => void cancel()}>
                  Cancel
                </Button>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                disabled={
                  busy ||
                  jobActive ||
                  compatibleDatasets.length === 0 ||
                  (strategy === "group" && groupColumns.length === 0) ||
                  (strategy === "scaffold" && smilesColumns.length === 0)
                }
                onClick={() => void run()}
              >
                {busy ? "Submitting…" : "Run cross-validation"}
              </Button>
              {jobId !== null && jobView?.state === "COMPLETED" ? (
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  All folds completed.
                </span>
              ) : null}
            </div>

            {result !== null ? (
              <div className="space-y-3" data-testid="ml-cv-result">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="text-sm font-semibold">
                    {result.folds}-fold {result.strategy} results
                  </div>
                  <div className="text-xs text-[var(--color-muted-foreground)]">
                    {result.model} · seed {result.seed}
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                  {Object.entries(result.metric_mean).map(([name, mean]) => (
                    <div
                      key={name}
                      className="rounded-md border border-[var(--color-border)] p-3"
                    >
                      <div className="text-xs text-[var(--color-muted-foreground)]">
                        {name.replaceAll("_", " ")}
                      </div>
                      <div className="mt-1 text-lg font-semibold tabular-nums">
                        {formatMetric(mean)}
                      </div>
                      <div className="text-xs text-[var(--color-muted-foreground)]">
                        SD {formatMetric(result.metric_std[name] ?? 0)}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] text-left">
                        <th className="px-2 py-2">Fold</th>
                        <th className="px-2 py-2">Train rows</th>
                        <th className="px-2 py-2">Validation rows</th>
                        {Object.keys(result.metric_mean).map((name) => (
                          <th key={name} className="px-2 py-2">{name}</th>
                        ))}
                        <th className="px-2 py-2">Fit (s)</th>
                        <th className="px-2 py-2">Group split</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.fold_results.map((fold) => (
                        <tr
                          key={fold.fold}
                          className="border-b border-[var(--color-border)]/60"
                        >
                          <td className="px-2 py-2">{fold.fold}</td>
                          <td className="px-2 py-2 tabular-nums">{fold.train_rows}</td>
                          <td className="px-2 py-2 tabular-nums">
                            {fold.validation_rows}
                          </td>
                          {Object.keys(result.metric_mean).map((name) => (
                            <td key={name} className="px-2 py-2 tabular-nums">
                              {formatMetric(fold.metrics[name] ?? Number.NaN)}
                            </td>
                          ))}
                          <td className="px-2 py-2 tabular-nums">
                            {formatMetric(fold.fit_seconds)}
                          </td>
                          <td className="px-2 py-2">
                            {fold.groups_disjoint === true
                              ? "Disjoint"
                              : fold.groups_disjoint === false
                                ? "Overlap"
                                : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {String(result.protocol["selection_warning"] ?? "")}
                </p>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

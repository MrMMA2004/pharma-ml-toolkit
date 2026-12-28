import { useEffect, useMemo, useState } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { DatasetView } from "@/services/datasets/client";
import {
  mlApi,
  type MultitaskAnalyzeResponse,
  type MultiTaskTaskType,
} from "@/services/ml/client";

type MultiTaskLearningLaneProps = {
  readonly datasets: readonly DatasetView[];
};

const DEFAULT_TEST_SIZE = "0.25";
const DEFAULT_RANDOM_STATE = "42";

function formatMetric(value: number | null): string {
  return value === null ? "—" : value.toFixed(4);
}

function formatPercent(value: number): string {
  return (value * 100).toFixed(1) + "%";
}

/**
 * This independent masked-label evaluator lives inside the existing
 * Multi-Response Regression stage. It is not the MultiOutputRegressor
 * per-target missing strategy: this route fits one estimator per task.
 */
export function MultiTaskLearningLane({
  datasets,
}: MultiTaskLearningLaneProps) {
  const liveDatasets = useMemo(
    () => datasets.filter((dataset) => dataset.deleted_at == null),
    [datasets],
  );
  const [datasetId, setDatasetId] = useState(
    () => liveDatasets[0]?.dataset_id ?? "",
  );
  const [featureColumns, setFeatureColumns] = useState<string[]>([]);
  const [taskColumns, setTaskColumns] = useState<string[]>([]);
  const [taskTypes, setTaskTypes] = useState<Record<string, MultiTaskTaskType>>(
    {},
  );
  const [testSize, setTestSize] = useState(DEFAULT_TEST_SIZE);
  const [randomState, setRandomState] = useState(DEFAULT_RANDOM_STATE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MultitaskAnalyzeResponse | null>(null);

  useEffect(() => {
    if (datasetId === "" && liveDatasets.length > 0) {
      setDatasetId(liveDatasets[0]?.dataset_id ?? "");
      return;
    }
    if (
      datasetId !== "" &&
      !liveDatasets.some((dataset) => dataset.dataset_id === datasetId)
    ) {
      setDatasetId(liveDatasets[0]?.dataset_id ?? "");
      setFeatureColumns([]);
      setTaskColumns([]);
      setTaskTypes({});
      setResult(null);
      setError(null);
    }
  }, [datasetId, liveDatasets]);

  const selectedDataset = liveDatasets.find(
    (dataset) => dataset.dataset_id === datasetId,
  );
  const categoricalColumns = new Set(
    selectedDataset?.categorical_columns ?? [],
  );
  const taskCandidates = (selectedDataset?.columns ?? []).filter(
    (column) =>
      !categoricalColumns.has(column) && !featureColumns.includes(column),
  );
  const featureCandidates = (
    selectedDataset?.feature_names ?? []
  ).filter((column) => !taskColumns.includes(column));

  const numericTestSize = Number(testSize);
  const numericRandomState = Number(randomState);
  const settingsValid =
    Number.isFinite(numericTestSize) &&
    numericTestSize > 0 &&
    numericTestSize < 1 &&
    Number.isInteger(numericRandomState) &&
    numericRandomState >= 0 &&
    numericRandomState <= 2_147_483_647;
  const canRun =
    selectedDataset !== undefined &&
    featureColumns.length > 0 &&
    taskColumns.length >= 2 &&
    !featureColumns.some((column) => taskColumns.includes(column)) &&
    settingsValid;

  function clearPreviousResult() {
    setResult(null);
    setError(null);
  }

  function toggleFeature(column: string, checked: boolean) {
    clearPreviousResult();
    setFeatureColumns((current) =>
      checked
        ? [...current, column]
        : current.filter((entry) => entry !== column),
    );
  }

  function toggleTask(column: string, checked: boolean) {
    clearPreviousResult();
    setTaskColumns((current) =>
      checked
        ? [...current, column]
        : current.filter((entry) => entry !== column),
    );
  }

  async function handleAnalyze() {
    if (!canRun || selectedDataset === undefined) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await mlApi.multitaskAnalyze({
        dataset_id: selectedDataset.dataset_id,
        feature_columns: [...featureColumns],
        task_columns: [...taskColumns],
        task_types: Object.fromEntries(
          taskColumns.map((task) => [
            task,
            taskTypes[task] ?? "regression",
          ]),
        ),
        test_size: numericTestSize,
        random_state: numericRandomState,
      });
      setResult(response);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The multi-task analysis failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Masked-label multi-task analysis</CardTitle>
        <CardDescription>
          Evaluate several numeric endpoints over one shared feature block.
          Each task is fitted independently using only its own observed
          training labels.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/30 px-3 py-2 text-xs text-[var(--color-muted-foreground)]">
          Missing, blank, non-numeric, NaN, and infinite task labels are
          treated as missing; they are never imputed. Feature imputation and
          scaling are fitted on each task's training rows only. Classification
          labels must be integer class codes. This endpoint uses one seeded
          random row split, not scaffold-, group-, temporal-, or external
          validation.
        </p>

        {liveDatasets.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Import a dataset with at least one numeric feature and two numeric
            task columns to use this analysis.
          </p>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium">Dataset</span>
                <select
                  aria-label="Dataset"
                  value={datasetId}
                  onChange={(event) => {
                    setDatasetId(event.target.value);
                    setFeatureColumns([]);
                    setTaskColumns([]);
                    setTaskTypes({});
                    clearPreviousResult();
                  }}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2"
                >
                  {liveDatasets.map((dataset) => (
                    <option key={dataset.dataset_id} value={dataset.dataset_id}>
                      {dataset.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium">
                  Test fraction (0–1)
                </span>
                <input
                  aria-label="Test fraction"
                  type="number"
                  step="0.01"
                  value={testSize}
                  onChange={(event) => {
                    setTestSize(event.target.value);
                    clearPreviousResult();
                  }}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium">Random seed</span>
                <input
                  aria-label="Random seed"
                  type="number"
                  min="0"
                  max="2147483647"
                  step="1"
                  value={randomState}
                  onChange={(event) => {
                    setRandomState(event.target.value);
                    clearPreviousResult();
                  }}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2"
                />
              </label>
            </div>

            {selectedDataset !== undefined ? (
              <>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {selectedDataset.shape[0].toLocaleString()} rows ·{" "}
                  {selectedDataset.columns.length} columns · feature and task
                  selections must not overlap.
                </p>
                <div className="grid gap-4 lg:grid-cols-2">
                  <fieldset className="min-w-0 space-y-2 rounded-md border border-[var(--color-border)] p-3">
                    <legend className="px-1 text-sm font-medium">
                      Numeric feature columns
                    </legend>
                    {featureCandidates.length === 0 ? (
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        No unassigned feature columns are available.
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {featureCandidates.map((column) => (
                          <label
                            key={column}
                            className="flex items-center gap-2 text-sm"
                          >
                            <input
                              type="checkbox"
                              aria-label={"Feature: " + column}
                              checked={featureColumns.includes(column)}
                              onChange={(event) =>
                                toggleFeature(column, event.target.checked)
                              }
                              className="h-4 w-4"
                            />
                            <span className="break-all">{column}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </fieldset>

                  <fieldset className="min-w-0 space-y-2 rounded-md border border-[var(--color-border)] p-3">
                    <legend className="px-1 text-sm font-medium">
                      Task / endpoint columns
                    </legend>
                    {taskCandidates.length === 0 ? (
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        No unassigned task columns are available.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {taskCandidates.map((column) => (
                          <div
                            key={column}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <label className="flex min-w-0 items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                aria-label={"Task: " + column}
                                checked={taskColumns.includes(column)}
                                onChange={(event) =>
                                  toggleTask(column, event.target.checked)
                                }
                                className="h-4 w-4"
                              />
                              <span className="break-all">{column}</span>
                            </label>
                            {taskColumns.includes(column) ? (
                              <select
                                aria-label={"Task type: " + column}
                                value={taskTypes[column] ?? "regression"}
                                onChange={(event) => {
                                  setTaskTypes((current) => ({
                                    ...current,
                                    [column]: event.target
                                      .value as MultiTaskTaskType,
                                  }));
                                  clearPreviousResult();
                                }}
                                className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-xs"
                              >
                                <option value="regression">Regression</option>
                                <option value="classification">
                                  Classification
                                </option>
                              </select>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </fieldset>
                </div>
              </>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                type="button"
                onClick={() => void handleAnalyze()}
                disabled={!canRun || busy}
              >
                {busy ? "Analyzing…" : "Analyze masked-label tasks"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                Select at least one feature and two task columns.
              </span>
            </div>
          </>
        )}

        {error !== null ? (
          <div
            role="alert"
            className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-destructive)]"
          >
            {error}
          </div>
        ) : null}

        {result !== null ? (
          <section
            aria-label="Multi-task analysis result"
            className="space-y-3 rounded-md border border-[var(--color-border)] px-3 py-3"
          >
            <div>
              <h3 className="text-sm font-semibold">Masked-label summary</h3>
              <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                {result.mask.n_labeled_total.toLocaleString()} observed labels ·{" "}
                {result.mask.n_missing_total.toLocaleString()} missing labels ·{" "}
                {result.mask.n_rows_complete.toLocaleString()} rows complete
                across all tasks · {result.mask.n_rows_any.toLocaleString()}{" "}
                rows with any labels · {result.mask.n_rows_none.toLocaleString()}{" "}
                rows with no labels.
              </p>
              <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                Split: {result.split.n_rows_train} training rows /{" "}
                {result.split.n_rows_test} test rows · fraction{" "}
                {result.split.test_size} · seed {result.split.random_state}.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <caption className="pb-2 text-left font-medium">
                  Label availability by task
                </caption>
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted-foreground)]">
                    <th scope="col" className="py-2 pr-3">Task</th>
                    <th scope="col" className="py-2 pr-3 text-right">Labelled</th>
                    <th scope="col" className="py-2 pr-3 text-right">Missing</th>
                    <th scope="col" className="py-2 text-right">Label rate</th>
                  </tr>
                </thead>
                <tbody>
                  {result.mask.per_task.map((task) => (
                    <tr
                      key={task.task}
                      className="border-b border-[var(--color-border)] last:border-0"
                    >
                      <th scope="row" className="py-2 pr-3 text-left font-medium">
                        {task.task}
                      </th>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {task.n_labeled}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {task.n_missing}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {formatPercent(task.label_rate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <caption className="pb-2 text-left font-medium">
                  Independent per-task evaluation
                </caption>
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted-foreground)]">
                    <th scope="col" className="py-2 pr-3">Task</th>
                    <th scope="col" className="py-2 pr-3">Type / model</th>
                    <th scope="col" className="py-2 pr-3 text-right">Train labels</th>
                    <th scope="col" className="py-2 pr-3 text-right">Train missing</th>
                    <th scope="col" className="py-2 pr-3 text-right">Test labels</th>
                    <th scope="col" className="py-2 pr-3 text-right">Test missing</th>
                    <th scope="col" className="py-2">Metrics</th>
                  </tr>
                </thead>
                <tbody>
                  {result.per_task.map((task) => {
                    const metricNames =
                      task.task_type === "classification"
                        ? ["roc_auc", "accuracy", "f1"]
                        : ["r2", "rmse", "mae"];
                    return (
                      <tr
                        key={task.task}
                        className="border-b border-[var(--color-border)] last:border-0 align-top"
                      >
                        <th scope="row" className="py-2 pr-3 text-left font-medium">
                          {task.task}
                        </th>
                        <td className="py-2 pr-3">
                          <div>{task.task_type}</div>
                          <div className="text-[var(--color-muted-foreground)]">
                            {task.model}
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {task.n_train_labeled}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {task.n_train_missing}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {task.n_test_labeled}
                          {task.n_test_labeled === 0 ? (
                            <div className="max-w-40 text-right text-[var(--color-muted-foreground)]">
                              No labelled test rows — metrics not computed.
                            </div>
                          ) : null}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {task.n_test_missing}
                        </td>
                        <td className="py-2">
                          <div className="flex flex-wrap gap-x-3 gap-y-1">
                            {metricNames.map((name) => (
                              <span key={name}>
                                {name}:{" "}
                                {formatMetric(task.metrics[name] ?? null)}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-[var(--color-muted-foreground)]">
              The models are independent baselines, not a shared-trunk network
              and not evidence of cross-task label transfer. Metrics are
              computed only on each task's own labelled test rows.
            </p>
            {result.notes.length > 0 ? (
              <details className="text-xs">
                <summary className="cursor-pointer font-medium">
                  Engine notes
                </summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--color-muted-foreground)]">
                  {result.notes.map((note, index) => (
                    <li key={index}>{note}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}

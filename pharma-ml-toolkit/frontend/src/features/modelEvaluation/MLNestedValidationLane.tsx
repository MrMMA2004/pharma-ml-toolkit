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
import { jobsApi } from "@/services/jobs/client";
import { useJob } from "@/hooks/useJobTracking";
import {
  mlApi,
  parseMLNestedValidationResult,
  type MLNestedValidationResult,
} from "@/services/ml/client";

type Props = {
  readonly dataset: DatasetView | null;
  readonly onResult?: (payload: StageResultPayload | null) => void;
};

const EMPTY_FEATURE_COLUMNS: readonly string[] = [];

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function formatMetric(value: number | null): string {
  return value === null ? "—" : value.toFixed(5);
}

function foldMetric(result: MLNestedValidationResult, fold: Readonly<Record<string, unknown>>): number | null {
  return finite(result.task === "regression" ? fold["mae"] : fold["balanced_accuracy"]);
}

export function MLNestedValidationLane({ dataset, onResult }: Props) {
  const [featuresText, setFeaturesText] = useState("");
  const [groupColumn, setGroupColumn] = useState("");
  const [outerText, setOuterText] = useState("3");
  const [innerText, setInnerText] = useState("3");
  const [seedText, setSeedText] = useState("42");
  const [jobId, setJobId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MLNestedValidationResult | null>(null);
  const relayed = useRef(false);

  const { snapshot, cancel } = useJob(jobId);
  const jobView = snapshot?.view ?? null;
  const jobActive = jobView !== null && (
    jobView.state === "QUEUED" ||
    jobView.state === "RUNNING" ||
    jobView.state === "CANCELLATION_REQUESTED"
  );

  const featureColumns = dataset?.feature_names ?? EMPTY_FEATURE_COLUMNS;
  const metadataColumns = useMemo(
    () => dataset === null
      ? []
      : dataset.columns.filter((column) =>
          column !== dataset.target && !featureColumns.includes(column),
        ),
    [dataset, featureColumns],
  );

  useEffect(() => {
    setFeaturesText(featureColumns.length <= 200 ? featureColumns.join("\n") : "");
    setGroupColumn(
      metadataColumns.find((column) => /scaffold|group|batch|patient|series/i.test(column)) ?? "",
    );
    setResult(null);
    setError(null);
    setJobId(null);
    relayed.current = false;
  }, [dataset?.dataset_id, featureColumns, metadataColumns]);

  useEffect(() => {
    if (
      jobId === null ||
      jobView === null ||
      jobView.state !== "COMPLETED" ||
      !jobView.result_ready ||
      relayed.current
    ) {
      if (jobView?.state === "FAILED") {
        setError(jobView.error ?? "Nested validation job failed.");
      } else if (jobView?.state === "CANCELLED") {
        setError("Nested validation job was cancelled.");
      }
      return;
    }
    relayed.current = true;
    jobsApi
      .result(jobId)
      .then((response) =>
        setResult(parseMLNestedValidationResult(response.result, "ML nested-validation job result")),
      )
      .catch((caught) => setError(describeError(caught)));
  }, [jobId, jobView]);

  useEffect(() => {
    if (result === null) {
      onResult?.(null);
      return;
    }
    const rows: Array<Record<string, unknown>> = [
      {
        kind: "nested_validation_summary",
        dataset_id: result.dataset_id,
        task: result.task,
        model: result.model,
        metric: result.metric_name,
        mean_metric: result.mean_metric,
        outer_folds: result.outer_folds,
        inner_folds: result.inner_folds,
        seed: result.seed,
        target: result.target,
        group_column: result.group,
        features: result.features.join(", "),
        split_strategy: result.group === null ? "row-based" : "group-disjoint",
        limitations: result.limitations,
      },
      ...result.folds.map((fold) => ({ kind: "nested_validation_fold", ...fold })),
    ];
    const figures = [{
      id: "ml-nested-validation-fold-metrics",
      label: "Nested validation — outer-fold scores",
      description: "One score per untouched outer evaluation fold. The mean is reported separately; this is not a final fitted model.",
      plotly: {
        data: [{
          type: "bar",
          name: result.metric_name,
          x: result.folds.map((fold) => `Fold ${String(fold["fold"])}`),
          y: result.folds.map((fold) => foldMetric(result, fold)),
          marker: { color: "var(--chart-1)" },
          hovertemplate: "%{x}: %{y:.5f}<extra></extra>",
        }],
        layout: {
          xaxis: { title: { text: "Outer validation fold" } },
          yaxis: { title: { text: result.metric_name.replaceAll("_", " ") } },
        },
      },
    }];
    onResult?.({ title: "ML nested validation", rows, figures });
  }, [onResult, result]);

  useEffect(() => () => onResult?.(null), [onResult]);

  const run = async () => {
    if (dataset === null || dataset.target === null ||
        (dataset.task !== "regression" && dataset.task !== "classification")) {
      setError("Select a registered regression or classification dataset first.");
      return;
    }
    const features = featuresText.split(/[\n,]/).map((value) => value.trim()).filter(Boolean);
    const outerFolds = Number(outerText);
    const innerFolds = Number(innerText);
    const seed = Number(seedText);
    if (features.length < 1 || features.length > 200 ||
        new Set(features).size !== features.length ||
        features.some((feature) => !featureColumns.includes(feature))) {
      setError("Select 1–200 unique feature columns from the dataset feature list.");
      return;
    }
    if (!Number.isInteger(outerFolds) || outerFolds < 2 || outerFolds > 10 ||
        !Number.isInteger(innerFolds) || innerFolds < 2 || innerFolds > 10) {
      setError("Outer and inner fold counts must each be integers between 2 and 10.");
      return;
    }
    if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647) {
      setError("Seed must be an integer between 0 and 2147483647.");
      return;
    }
    if (groupColumn !== "" && !metadataColumns.includes(groupColumn)) {
      setError("Choose a metadata column that is not a model feature or target.");
      return;
    }
    setBusy(true);
    setError(null);
    setResult(null);
    setJobId(null);
    relayed.current = false;
    try {
      const response = await mlApi.nestedValidate({
        datasetId: dataset.dataset_id,
        features,
        groupColumn: groupColumn === "" ? null : groupColumn,
        outerFolds,
        innerFolds,
        seed,
        mode: "job",
      });
      if (response.mode === "sync") setResult(response.result);
      else setJobId(response.job.job_id);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4" data-testid="ml-nested-validation-lane">
      <CardHeader>
        <CardTitle className="text-base">Nested Validation — Post-selection estimate</CardTitle>
        <CardDescription>
          Nested cross-validation evaluates a fixed tuning procedure: Ridge regression for regression datasets
          and logistic regression for classification datasets. Preprocessing and hyperparameter selection are
          fitted inside the inner training folds; each outer fold is held out for scoring. This does not produce
          a final model and does not replace an untouched external test set.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {dataset === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Select a registered dataset in the Machine Learning workflow to configure nested validation.
          </p>
        ) : dataset.task !== "regression" && dataset.task !== "classification" ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Nested validation currently supports regression and classification datasets only.
          </p>
        ) : (
          <>
            <div className="rounded-md border border-[var(--color-border)] p-3 text-xs">
              <div className="font-medium">{dataset.name}</div>
              <div className="mt-1 text-[var(--color-muted-foreground)]">
                {dataset.task} · {dataset.shape[0].toLocaleString("en-US")} rows · target: {dataset.target}
              </div>
            </div>
            {featureColumns.length > 200 ? (
              <p className="rounded-md border border-[var(--color-border)] px-3 py-2 text-xs text-[var(--color-muted-foreground)]">
                This dataset has {featureColumns.length.toLocaleString("en-US")} feature columns. No arbitrary first-N subset is selected. Choose up to 200 features using a scientifically justified selection before running nested validation.
              </p>
            ) : null}
            <label className="block space-y-1 text-xs text-[var(--color-muted-foreground)]">
              Numeric feature columns (one per line; maximum 200)
              <textarea
                aria-label="Nested validation features"
                rows={4}
                value={featuresText}
                onChange={(event) => setFeaturesText(event.target.value)}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
              />
            </label>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Group / leakage-unit column (optional)
                <select
                  aria-label="Nested validation group column"
                  value={groupColumn}
                  onChange={(event) => setGroupColumn(event.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm"
                >
                  <option value="">Row-based folds</option>
                  {metadataColumns.map((column) => <option key={column} value={column}>{column}</option>)}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Outer folds (2–10)
                <input aria-label="Nested validation outer folds" type="number" min={2} max={10}
                  value={outerText} onChange={(event) => setOuterText(event.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm" />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Inner folds (2–10)
                <input aria-label="Nested validation inner folds" type="number" min={2} max={10}
                  value={innerText} onChange={(event) => setInnerText(event.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm" />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Nested validation seed
                <input aria-label="Nested validation seed" type="number" min={0} max={2147483647}
                  value={seedText} onChange={(event) => setSeedText(event.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm" />
              </label>
            </div>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {groupColumn === ""
                ? "Row-based folds do not prevent leakage between related compounds, scaffolds, patients, or batches. Choose a metadata group when rows are not independent."
                : "Group folds keep the selected metadata groups disjoint at both validation levels. GroupKFold is not stratified and may reject folds with incomplete class coverage."}
              {" "}The current fixed search grids are Ridge alpha = 0.1, 1, 10 and logistic C = 0.1, 1, 10.
            </p>
            {error ? <p role="alert" className="rounded-md border border-[var(--color-destructive)] px-3 py-2 text-sm">{error}</p> : null}
            {jobView !== null && jobActive ? (
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--color-border)] p-3">
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-medium">Nested validation {jobView.state.toLowerCase()}</div>
                  <div className="text-xs text-[var(--color-muted-foreground)]">{jobView.stage} · {jobView.progress}%</div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded bg-[var(--color-muted)]">
                    <div className="h-full bg-[var(--color-primary)]" style={{ width: `${jobView.progress}%` }} />
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => void cancel()}>Cancel</Button>
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={busy || jobActive || featuresText.trim() === ""} onClick={() => void run()}>
                {busy ? "Submitting…" : "Run nested validation"}
              </Button>
              {jobId !== null && jobView?.state === "COMPLETED" ? (
                <span className="text-xs text-[var(--color-muted-foreground)]">All outer folds completed.</span>
              ) : null}
            </div>
            {result !== null ? (
              <div className="space-y-3" data-testid="ml-nested-validation-result">
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-md border border-[var(--color-border)] p-3">
                    <div className="text-xs text-[var(--color-muted-foreground)]">{result.metric_name.replaceAll("_", " ")}</div>
                    <div className="mt-1 text-lg font-semibold tabular-nums">{formatMetric(result.mean_metric)}</div>
                  </div>
                  <div className="rounded-md border border-[var(--color-border)] p-3">
                    <div className="text-xs text-[var(--color-muted-foreground)]">Model</div>
                    <div className="mt-1 text-sm font-semibold">{result.model}</div>
                  </div>
                  <div className="rounded-md border border-[var(--color-border)] p-3">
                    <div className="text-xs text-[var(--color-muted-foreground)]">Nested folds</div>
                    <div className="mt-1 text-sm font-semibold">{result.outer_folds} outer × {result.inner_folds} inner</div>
                  </div>
                  <div className="rounded-md border border-[var(--color-border)] p-3">
                    <div className="text-xs text-[var(--color-muted-foreground)]">Group policy</div>
                    <div className="mt-1 text-sm font-semibold">{result.group ?? "Row-based"}</div>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="border-b border-[var(--color-border)] text-left">
                      <th className="px-2 py-2">Outer fold</th>
                      <th className="px-2 py-2">Train rows</th>
                      <th className="px-2 py-2">Test rows</th>
                      <th className="px-2 py-2">{result.metric_name}</th>
                      <th className="px-2 py-2">Selected parameter</th>
                    </tr></thead>
                    <tbody>
                      {result.folds.map((fold, index) => (
                        <tr key={index} className="border-b border-[var(--color-border)]/60">
                          <td className="px-2 py-2">{String(fold["fold"] ?? "—")}</td>
                          <td className="px-2 py-2 tabular-nums">{String(fold["train_rows"] ?? "—")}</td>
                          <td className="px-2 py-2 tabular-nums">{String(fold["test_rows"] ?? "—")}</td>
                          <td className="px-2 py-2 tabular-nums">{formatMetric(foldMetric(result, fold))}</td>
                          <td className="px-2 py-2 tabular-nums">{String(fold[result.task === "regression" ? "selected_alpha" : "selected_C"] ?? "—")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-[var(--color-muted-foreground)]">{result.limitations}</p>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

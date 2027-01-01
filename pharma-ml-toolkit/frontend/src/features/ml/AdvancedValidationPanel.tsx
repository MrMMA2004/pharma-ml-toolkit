import { useEffect, useMemo, useState } from "react";
import { ShieldCheck, Sigma } from "lucide-react";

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
import { parseMLNestedValidationResult } from "@/services/ml/client";
import {
  compareUncertaintyReports,
  comparisonDeltas,
  crossRunVerdict,
  type UncertaintyReportComparison,
} from "@/features/ml/uncertaintyReportComparison";
import {
  advancedValidationApi,
  nestedValidationJobsApi,
  type AdvancedValidationResult,
} from "@/services/ml/advancedValidation";

type AnalysisMode = "nested" | "uncertainty" | "probability-calibration";
type ValidationTask = "classification" | "regression";

const INPUT_CLASS =
  "mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]";
const LABEL_CLASS =
  "block min-w-0 text-xs font-medium text-[var(--color-muted-foreground)]";

const MAX_UNCERTAINTY_REPORT_BYTES = 5 * 1024 * 1024;

async function readUncertaintyReportFile(file: File, label: string): Promise<unknown> {
  if (file.size > MAX_UNCERTAINTY_REPORT_BYTES) {
    throw new Error(`${label} exceeds the 5 MiB local comparison limit.`);
  }
  let content: string;
  try {
    content = await file.text();
  } catch {
    throw new Error(`${label} could not be read.`);
  }
  try {
    return JSON.parse(content) as unknown;
  } catch {
    throw new Error(`${label} is not valid JSON.`);
  }
}

function uncertaintyComparisonRows(
  comparison: UncertaintyReportComparison,
): Record<string, unknown>[] {
  const verdict = crossRunVerdict(comparison);
  const deltas = comparisonDeltas(comparison);
  return [
    { section: "verdict", metric: "Cross-run summary", value: verdict.summary },
    { section: "provenance", metric: "Train input bytes match", value: comparison.same_input_bytes_by_partition.train },
    { section: "provenance", metric: "Calibration input bytes match", value: comparison.same_input_bytes_by_partition.calibration },
    { section: "provenance", metric: "Test input bytes match", value: comparison.same_input_bytes_by_partition.test },
    { section: "provenance", metric: "Workflow matches", value: comparison.same_workflow },
    { section: "provenance", metric: "Parameters match", value: comparison.same_parameters },
    { section: "provenance", metric: "Environment matches", value: comparison.same_environment },
    ...(comparison.metrics === null ? [] : Object.entries(comparison.metrics).map(([metric, values]) => {
      const delta = deltas.find((row) => row.metric === metric);
      return {
        section: "metrics", metric, first: values.first, second: values.second,
        delta: delta?.delta ?? null, direction: delta?.direction ?? "unknown",
        nominal_coverage_target_first: delta?.nominal_target?.first ?? null,
        nominal_coverage_target_second: delta?.nominal_target?.second ?? null,
      };
    })),
    { section: "limitations", notice: comparison.notice },
  ];
}

function splitColumns(text: string): string[] {
  return text.split(",").map((part) => part.trim()).filter(Boolean);
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function resultRows(result: AdvancedValidationResult): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  for (const [section, value] of Object.entries(result)) {
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) {
        const item = value[index];
        rows.push({
          section,
          index,
          ...(typeof item === "object" && item !== null && !Array.isArray(item)
            ? asRecord(item)
            : { value: item }),
        });
      }
    } else if (typeof value === "object" && value !== null) {
      rows.push({ section, details: JSON.stringify(value) });
    } else {
      rows.push({ section, value });
    }
  }
  return rows;
}

function resultFigures(
  mode: AnalysisMode,
  result: AdvancedValidationResult,
): NonNullable<StageResultPayload["figures"]> {
  if (mode === "nested") {
    const folds = Array.isArray(result["folds"])
      ? result["folds"].map(asRecord)
      : [];
    const key =
      result["metric"] === "mean_absolute_error"
        ? "mae"
        : "balanced_accuracy";
    const scores = folds
      .map((fold) => numeric(fold[key]))
      .filter((value): value is number => value !== null);
    if (scores.length === 0) return [];
    return [{
      id: "advanced-validation-nested-folds",
      label: "Nested cross-validation fold scores",
      description: "Outer-fold scores from the fixed nested tuning procedure.",
      plotly: {
        data: [{
          type: "bar",
          x: folds.map((_, index) => `Fold ${index + 1}`),
          y: scores,
          name: key,
        }],
        layout: {
          title: { text: "Outer-fold validation scores" },
          yaxis: { title: { text: key } },
        },
      },
    }];
  }
  if (mode === "uncertainty") {
    const coverage = numeric(result["coverage"]);
    if (coverage === null) return [];
    const alpha = numeric(result["alpha"]);
    const expected = alpha === null ? null : 1 - alpha;
    const metricRows = [
      { metric: "Empirical coverage", value: coverage },
      ...(expected === null ? [] : [{ metric: "Nominal target", value: expected }]),
    ];
    return [{
      id: "advanced-validation-conformal-coverage",
      label: "Conformal coverage",
      description: "Empirical test coverage versus the nominal marginal target.",
      plotly: {
        data: [{
          type: "bar",
          x: metricRows.map((row) => row.metric),
          y: metricRows.map((row) => row.value),
          name: "Coverage",
        }],
        layout: {
          title: { text: "Held-out marginal coverage" },
          yaxis: { title: { text: "Coverage" }, range: [0, 1] },
        },
      },
    }];
  }
  const uncalibrated = asRecord(result["uncalibrated"]);
  const recalibrated = asRecord(result["recalibrated"]);
  const values = [
    { label: "Uncalibrated", brier: numeric(uncalibrated["binary_brier"]), logLoss: numeric(uncalibrated["log_loss"]) },
    { label: "Recalibrated", brier: numeric(recalibrated["binary_brier"]), logLoss: numeric(recalibrated["log_loss"]) },
  ].filter((row) => row.brier !== null && row.logLoss !== null);
  if (values.length !== 2) return [];
  return [{
    id: "advanced-validation-probability-calibration",
    label: "Probability quality before and after recalibration",
    description: "Brier score and log loss on the independent test partition; lower is better.",
    plotly: {
      data: [
        { type: "bar", name: "Brier score", x: values.map((row) => row.label), y: values.map((row) => row.brier ?? 0) },
        { type: "bar", name: "Log loss", x: values.map((row) => row.label), y: values.map((row) => row.logLoss ?? 0) },
      ],
      layout: { title: { text: "Held-out probability metrics" }, barmode: "group", yaxis: { title: { text: "Loss (lower is better)" } } },
    },
  }];
}

function finiteInteger(text: string, label: string, min: number, max: number): number {
  const value = Number(text);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${label} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

function finiteNumber(text: string, label: string, minExclusive: number, maxExclusive: number): number {
  const value = Number(text);
  if (!Number.isFinite(value) || value <= minExclusive || value >= maxExclusive) {
    throw new Error(`${label} must be greater than ${minExclusive} and less than ${maxExclusive}.`);
  }
  return value;
}

export function AdvancedValidationPanel({
  datasets,
  selected,
  onResult,
}: {
  readonly datasets: readonly DatasetView[];
  readonly selected: DatasetView | null;
  readonly onResult: (result: StageResultPayload | null) => void;
}) {
  const [mode, setMode] = useState<AnalysisMode>("nested");
  const [datasetId, setDatasetId] = useState(selected?.dataset_id ?? "");
  const [featuresText, setFeaturesText] = useState(selected?.feature_names.join(", ") ?? "");
  const [target, setTarget] = useState(selected?.target ?? "");
  const [task, setTask] = useState<ValidationTask>(
    selected?.task === "classification" ? "classification" : "regression",
  );
  const [group, setGroup] = useState("");
  const [outerFolds, setOuterFolds] = useState("3");
  const [innerFolds, setInnerFolds] = useState("3");
  const [seed, setSeed] = useState("42");
  const [trainId, setTrainId] = useState("");
  const [calibrationId, setCalibrationId] = useState("");
  const [testId, setTestId] = useState("");
  const [key, setKey] = useState("");
  const [alpha, setAlpha] = useState("0.1");
  const [diagnostics, setDiagnostics] = useState(false);
  const [positiveLabel, setPositiveLabel] = useState("");
  const [result, setResult] = useState<AdvancedValidationResult | null>(null);
  const [resultMode, setResultMode] = useState<AnalysisMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [nestedRunId, setNestedRunId] = useState<string | null>(null);
  const [nestedRecentRuns, setNestedRecentRuns] = useState<readonly AdvancedValidationResult[]>([]);
  const [nestedRunStatus, setNestedRunStatus] = useState<AdvancedValidationResult | null>(null);
  const [nestedActionBusy, setNestedActionBusy] = useState(false);
  const [nestedPollVersion, setNestedPollVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [firstReportFile, setFirstReportFile] = useState<File | null>(null);
  const [secondReportFile, setSecondReportFile] = useState<File | null>(null);
  const [comparison, setComparison] = useState<UncertaintyReportComparison | null>(null);
  const [comparisonError, setComparisonError] = useState<string | null>(null);
  const [comparisonBusy, setComparisonBusy] = useState(false);

  const selectedDataset =
    datasets.find((entry) => entry.dataset_id === datasetId) ?? null;
  const nestedState = typeof nestedRunStatus?.["state"] === "string"
    ? nestedRunStatus["state"] as string
    : "";
  const nestedRunLive = ["QUEUED", "RUNNING", "CANCELLATION_REQUESTED"].includes(nestedState);
  const nestedRunResumable = ["CANCELLED", "FAILED", "INTERRUPTED"].includes(nestedState);

  useEffect(() => {
    if (mode !== "nested") return;
    let active = true;
    void nestedValidationJobsApi.list()
      .then((runs) => {
        if (active) setNestedRecentRuns(runs);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : String(caught));
      });
    return () => {
      active = false;
    };
  }, [mode, nestedRunId, nestedPollVersion]);

  useEffect(() => {
    if (mode !== "nested" || nestedRunId === null) return;
    let active = true;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const snapshot = await nestedValidationJobsApi.status(nestedRunId);
        if (!active) return;
        setNestedRunStatus(snapshot);
        setError(null);
        const state = typeof snapshot["state"] === "string" ? snapshot["state"] : "";
        if (["COMPLETED", "CANCELLED", "FAILED", "INTERRUPTED"].includes(state)) {
          const runs = await nestedValidationJobsApi.list();
          if (active) setNestedRecentRuns(runs);
        }
        if (state === "COMPLETED") {
          let completedResult: AdvancedValidationResult;
          try {
            completedResult = parseMLNestedValidationResult(snapshot["result"]);
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : String(caught));
            return;
          }
          if (Object.keys(completedResult).length > 0) {
            setResult(completedResult);
            setResultMode("nested");
            onResult({
              title: "Nested validation",
              rows: resultRows(completedResult),
              figures: resultFigures("nested", completedResult),
            });
          }
          return;
        }
        if (["CANCELLED", "FAILED", "INTERRUPTED"].includes(state)) return;
        timer = window.setTimeout(() => void poll(), 1000);
      } catch (caught) {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : String(caught));
        timer = window.setTimeout(() => void poll(), 1500);
      }
    };
    void poll();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [nestedRunId, nestedPollVersion, mode, onResult]);

  useEffect(() => {
    setDatasetId(selected?.dataset_id ?? "");
    setFeaturesText(selected?.feature_names.join(", ") ?? "");
    setTarget(selected?.target ?? "");
    setResult(null);
    setResultMode(null);
    setError(null);
    onResult(null);
  }, [selected?.dataset_id, onResult]);

  const uniqueDatasetChoices = useMemo(
    () => datasets,
    [datasets],
  );

  const invalidate = () => {
    setResult(null);
    setResultMode(null);
    setError(null);
    onResult(null);
  };

  const updateMode = (next: AnalysisMode) => {
    setMode(next);
    invalidate();
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const features = splitColumns(featuresText);
      if (features.length === 0) throw new Error("Select at least one feature column.");
      let response: AdvancedValidationResult;
      if (mode === "nested") {
        if (!datasetId) throw new Error("Select the dataset for nested validation.");
        if (!target) throw new Error("Select the target column.");
        const started = await nestedValidationJobsApi.start({
          dataset_id: datasetId,
          features,
          target,
          task,
          group: group || null,
          outer_folds: finiteInteger(outerFolds, "Outer folds", 2, 5),
          inner_folds: finiteInteger(innerFolds, "Inner folds", 2, 5),
          seed: finiteInteger(seed, "Seed", 0, 4_294_967_295),
        });
        const runId = typeof started["run_id"] === "string" ? started["run_id"] : "";
        if (!runId) throw new Error("The backend did not return a nested-validation run ID.");
        setResult(null);
        setResultMode(null);
        onResult(null);
        setNestedRunStatus(started);
        setNestedRunId(runId);
        return;
      }
      if (!trainId || !calibrationId || !testId) {
          throw new Error("Select distinct train, calibration and test datasets.");
        }
        if (new Set([trainId, calibrationId, testId]).size !== 3) {
          throw new Error("Train, calibration and test datasets must be distinct.");
        }
        if (!target || !key) throw new Error("Select a target and a leakage-unit key column.");
        if (mode === "uncertainty") {
          response = await advancedValidationApi.uncertainty({
            train_dataset_id: trainId,
            calibration_dataset_id: calibrationId,
            test_dataset_id: testId,
            features,
            target,
            key,
            group: group || null,
            task,
            alpha: finiteNumber(alpha, "Alpha", 0, 0.5),
            diagnostics,
          });
        } else {
          if (!positiveLabel.trim()) throw new Error("Choose the positive class label.");
          response = await advancedValidationApi.probabilityCalibration({
            train_dataset_id: trainId,
            calibration_dataset_id: calibrationId,
            test_dataset_id: testId,
            features,
            target,
            key,
            positive_label: positiveLabel.trim(),
          });
        }
      setResult(response);
      setResultMode(mode);
      onResult({
        title:
          mode === "uncertainty"
            ? "Held-out conformal uncertainty"
            : "Binary probability recalibration",
        rows: resultRows(response),
        figures: resultFigures(mode, response),
      });
    } catch (caught) {
      setResult(null);
      setResultMode(null);
      onResult(null);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const cancelNestedRun = async () => {
    if (!nestedRunId) return;
    setNestedActionBusy(true);
    setError(null);
    try {
      const snapshot = await nestedValidationJobsApi.cancel(nestedRunId);
      setNestedRunStatus(snapshot);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setNestedActionBusy(false);
    }
  };

  const resumeNestedRun = async () => {
    if (!nestedRunId) return;
    setNestedActionBusy(true);
    setError(null);
    try {
      const started = await nestedValidationJobsApi.resume(nestedRunId);
      setNestedRunStatus(started);
      setNestedPollVersion((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setNestedActionBusy(false);
    }
  };

  const compareSavedReports = async () => {
    if (firstReportFile === null || secondReportFile === null) {
      setComparisonError("Select both uncertainty report JSON files.");
      return;
    }
    setComparisonBusy(true);
    setComparisonError(null);
    setComparison(null);
    onResult(null);
    try {
      const [first, second] = await Promise.all([
        readUncertaintyReportFile(firstReportFile, "First report"),
        readUncertaintyReportFile(secondReportFile, "Second report"),
      ]);
      const compared = compareUncertaintyReports(first, second);
      setComparison(compared);
      onResult({
        title: "Saved uncertainty report comparison",
        rows: uncertaintyComparisonRows(compared),
      });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setComparisonError(message);
      onResult(null);
    } finally {
      setComparisonBusy(false);
    }
  };

  const renderPartitionSelect = (
    label: string,
    value: string,
    setter: (next: string) => void,
    excluded: readonly string[],
  ) => (
    <label className={LABEL_CLASS}>{label}
      <select className={INPUT_CLASS} value={value} onChange={(event) => {
        setter(event.target.value);
        invalidate();
      }}>
        <option value="">Select registered dataset</option>
        {uniqueDatasetChoices.filter((entry) => !excluded.includes(entry.dataset_id)).map((entry) => (
          <option key={entry.dataset_id} value={entry.dataset_id}>
            {entry.name} · {entry.shape[0].toLocaleString()} rows
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck aria-hidden className="h-4 w-4" />
          Advanced validation, calibration and uncertainty
        </CardTitle>
        <CardDescription>
          Nested validation estimates a fixed tuning procedure. Held-out uncertainty and probability recalibration require separate registered train, calibration and test datasets with disjoint leakage-unit IDs. These methods do not prove independence or exchangeability.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className={LABEL_CLASS}>Analysis
          <select className={INPUT_CLASS} value={mode} disabled={nestedRunLive} onChange={(event) => updateMode(event.target.value as AnalysisMode)}>
            <option value="nested">Nested cross-validation</option>
            <option value="uncertainty">Split-conformal uncertainty</option>
            <option value="probability-calibration">Binary probability recalibration</option>
          </select>
        </label>
        {mode === "nested" ? (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <label className={LABEL_CLASS}>Saved nested-CV runs
                <select
                  className={INPUT_CLASS}
                  value={nestedRunId ?? ""}
                  disabled={nestedRunLive}
                  onChange={(event) => {
                    const nextRunId = event.target.value || null;
                    setNestedRunId(nextRunId);
                    setNestedRunStatus(null);
                    setResult(null);
                    setResultMode(null);
                    onResult(null);
                    setError(null);
                  }}
                >
                  <option value="">Select a saved run to inspect or resume</option>
                  {nestedRecentRuns.map((savedRun) => (
                    <option key={String(savedRun["run_id"])} value={String(savedRun["run_id"])}>
                      {String(savedRun["state"])} · {String(savedRun["completed_folds"])}/{String(savedRun["total_folds"])} folds · {String(savedRun["run_id"])}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                size="sm"
                variant="outline"
                disabled={nestedRunLive}
                onClick={() => setNestedPollVersion((value) => value + 1)}
              >
                Refresh saved runs
              </Button>
            </div>
            <label className={LABEL_CLASS}>Registered dataset
              <select className={INPUT_CLASS} value={datasetId} disabled={nestedRunLive} onChange={(event) => { setDatasetId(event.target.value); invalidate(); }}>
                <option value="">Select dataset</option>
                {datasets.map((entry) => <option key={entry.dataset_id} value={entry.dataset_id}>{entry.name} · {entry.shape[0]} rows</option>)}
              </select>
            </label>
            <label className={LABEL_CLASS}>Numeric feature columns (comma-separated)
              <input className={INPUT_CLASS} value={featuresText} disabled={nestedRunLive} onChange={(event) => { setFeaturesText(event.target.value); invalidate(); }} placeholder="descriptor_1, descriptor_2" />
            </label>
            <div className="grid gap-3 md:grid-cols-3">
              <label className={LABEL_CLASS}>Target
                <select className={INPUT_CLASS} value={target} disabled={nestedRunLive} onChange={(event) => { setTarget(event.target.value); invalidate(); }}>
                  <option value="">Select target</option>
                  {selectedDataset?.columns.map((column) => <option key={column} value={column}>{column}</option>)}
                </select>
              </label>
              <label className={LABEL_CLASS}>Task
                <select className={INPUT_CLASS} value={task} disabled={nestedRunLive} onChange={(event) => { setTask(event.target.value as ValidationTask); invalidate(); }}>
                  <option value="classification">Classification</option>
                  <option value="regression">Regression</option>
                </select>
              </label>
              <label className={LABEL_CLASS}>Group column (optional)
                <select className={INPUT_CLASS} value={group} disabled={nestedRunLive} onChange={(event) => { setGroup(event.target.value); invalidate(); }}>
                  <option value="">Row-stratified / row KFold</option>
                  {selectedDataset?.columns.filter((column) => column !== target).map((column) => <option key={column} value={column}>{column}</option>)}
                </select>
              </label>
              <label className={LABEL_CLASS}>Outer folds
                <input className={INPUT_CLASS} inputMode="numeric" value={outerFolds} disabled={nestedRunLive} onChange={(event) => { setOuterFolds(event.target.value); invalidate(); }} />
              </label>
              <label className={LABEL_CLASS}>Inner folds
                <input className={INPUT_CLASS} inputMode="numeric" value={innerFolds} disabled={nestedRunLive} onChange={(event) => { setInnerFolds(event.target.value); invalidate(); }} />
              </label>
              <label className={LABEL_CLASS}>Seed
                <input className={INPUT_CLASS} inputMode="numeric" value={seed} disabled={nestedRunLive} onChange={(event) => { setSeed(event.target.value); invalidate(); }} />
              </label>
            </div>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Nested Ridge regression or Logistic classification is fixed to a small declared grid. Preprocessing is fitted inside every training fold. Row splits do not prevent related-compound leakage; choose a group key where appropriate.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-3">
              {renderPartitionSelect("Training dataset", trainId, setTrainId, [calibrationId, testId])}
              {renderPartitionSelect("Calibration dataset", calibrationId, setCalibrationId, [trainId, testId])}
              {renderPartitionSelect("Test dataset", testId, setTestId, [trainId, calibrationId])}
            </div>
            <label className={LABEL_CLASS}>Numeric feature columns (comma-separated)
              <input className={INPUT_CLASS} value={featuresText} onChange={(event) => { setFeaturesText(event.target.value); invalidate(); }} placeholder="descriptor_1, descriptor_2" />
            </label>
            <div className="grid gap-3 md:grid-cols-3">
              <label className={LABEL_CLASS}>Target
                <input className={INPUT_CLASS} value={target} onChange={(event) => { setTarget(event.target.value); invalidate(); }} placeholder="pIC50 or class" />
              </label>
              <label className={LABEL_CLASS}>Leakage-unit key
                <input className={INPUT_CLASS} value={key} onChange={(event) => { setKey(event.target.value); invalidate(); }} placeholder="compound_id / patient_id" />
              </label>
              {mode === "uncertainty" ? (
                <>
                  <label className={LABEL_CLASS}>Task
                    <select className={INPUT_CLASS} value={task} onChange={(event) => { setTask(event.target.value as ValidationTask); invalidate(); }}>
                      <option value="regression">Regression</option>
                      <option value="classification">Classification</option>
                    </select>
                  </label>
                  <label className={LABEL_CLASS}>Subgroup column (optional)
                    <input className={INPUT_CLASS} value={group} onChange={(event) => { setGroup(event.target.value); invalidate(); }} placeholder="cell_line / scaffold" />
                  </label>
                  <label className={LABEL_CLASS}>Alpha
                    <input className={INPUT_CLASS} inputMode="decimal" value={alpha} onChange={(event) => { setAlpha(event.target.value); invalidate(); }} />
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={diagnostics} onChange={(event) => { setDiagnostics(event.target.checked); invalidate(); }} />
                    Include probability / applicability diagnostics
                  </label>
                </>
              ) : (
                <label className={LABEL_CLASS}>Positive class label
                  <input className={INPUT_CLASS} value={positiveLabel} onChange={(event) => { setPositiveLabel(event.target.value); invalidate(); }} placeholder="active" />
                </label>
              )}
            </div>
          </div>
        )}
        <Button size="sm" onClick={() => void run()} disabled={busy || nestedRunLive}>
          <Sigma aria-hidden className="h-3.5 w-3.5" />
          {busy ? "Submitting validation…" : nestedRunLive ? "Nested validation running…" : "Run analysis"}
        </Button>
        {mode === "nested" && nestedRunId !== null && nestedRunStatus !== null ? (
          <div className="space-y-2 rounded-md border border-[var(--color-border)] p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">Nested CV run: {nestedState}</span>
              <span className="tabular-nums">{numeric(asRecord(nestedRunStatus["progress"])["completed"]) ?? numeric(nestedRunStatus["completed_folds"]) ?? 0} / {numeric(asRecord(nestedRunStatus["progress"])["total"]) ?? numeric(nestedRunStatus["total_folds"]) ?? 0} outer folds</span>
            </div>
            <div className="h-2 overflow-hidden rounded bg-[var(--color-muted)]">
              <div className="h-full bg-[var(--color-primary)] transition-all" style={{ width: `${numeric(asRecord(nestedRunStatus["progress"])["percent"]) ?? 0}%` }} />
            </div>
            <p className="break-all text-[var(--color-muted-foreground)]">Run ID: {nestedRunId}</p>
            <p className="text-[var(--color-muted-foreground)]">Each completed outer fold is committed to SQLite. Cancellation waits for the current outer fold; resume verifies the dataset SHA-256 and full analysis configuration.</p>
            {nestedRunLive ? (
              <Button size="sm" variant="outline" onClick={() => void cancelNestedRun()} disabled={nestedActionBusy}>
                {nestedActionBusy ? "Updating…" : "Cancel after current fold"}
              </Button>
            ) : null}
            {nestedRunResumable ? (
              <Button size="sm" variant="outline" onClick={() => void resumeNestedRun()} disabled={nestedActionBusy}>
                {nestedActionBusy ? "Submitting…" : "Resume from last checkpoint"}
              </Button>
            ) : null}
            {nestedState === "COMPLETED" ? <p className="font-medium">All outer folds completed and the result is persisted.</p> : null}
            {typeof nestedRunStatus["error"] === "string" ? <p role="alert" className="text-[var(--color-destructive)]">{nestedRunStatus["error"]}</p> : null}
          </div>
        ) : null}
        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/5 px-3 py-2 text-sm text-[var(--color-destructive)]">
            {error}
          </div>
        ) : null}
        {result !== null && resultMode === mode ? (
          <div className="rounded-md border border-[var(--color-border)] p-3 text-xs">
            <p className="font-semibold">Analysis completed</p>
            <p className="mt-1 text-[var(--color-muted-foreground)]">
              {Object.entries(result).filter(([key]) => ["mean_mae", "mean_balanced_accuracy", "coverage", "mean_width", "threshold"].includes(key)).map(([key, value]) => `${key}: ${String(value)}`).join(" · ") || "Full report is available in the ML stage result and export section."}
            </p>
          </div>
        ) : null}
        {result !== null && resultMode === mode && typeof result["provenance"] === "object" && result["provenance"] !== null && !Array.isArray(result["provenance"]) ? (
          <details className="rounded-md border border-[var(--color-border)] p-3" role="group" aria-label="Run provenance details">
            <summary className="cursor-pointer text-sm font-semibold">
              Run provenance (schema, inputs, environment)
            </summary>
            <div className="mt-3 space-y-2 text-xs">
              {Object.entries(result["provenance"] as Record<string, unknown>).map(([lane, value]) => (
                <div key={lane} className="break-all">
                  <span className="font-medium capitalize">{lane.replace(/_/g, " ")}: </span>
                  {typeof value === "object" && value !== null
                    ? JSON.stringify(value)
                    : String(value)}
                </div>
              ))}
              <p className="text-[var(--color-muted-foreground)]">
                Unsigned records captured by the backend at run time; matching metadata does not prove reproducibility, independence or validity.
              </p>
            </div>
          </details>
        ) : null}
        <details className="rounded-md border border-[var(--color-border)] p-3">
          <summary className="cursor-pointer text-sm font-semibold">
            Compare saved uncertainty reports (JSON)
          </summary>
          <div className="mt-3 space-y-3">
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Select two reports created by PharmaML's held-out uncertainty workflow. Comparison is performed locally in this desktop window; files are not uploaded. Each file is limited to 5 MiB.
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <label className={LABEL_CLASS}>First uncertainty report (JSON)
                <input
                  aria-label="First uncertainty report (JSON)"
                  className={INPUT_CLASS}
                  type="file"
                  accept=".json,application/json"
                  disabled={comparisonBusy}
                  onChange={(event) => {
                    setFirstReportFile(event.currentTarget.files?.[0] ?? null);
                    setComparison(null);
                    setComparisonError(null);
                    onResult(null);
                  }}
                />
                <span className="mt-1 block break-all text-[var(--color-muted-foreground)]">
                  {firstReportFile?.name ?? "No file selected"}
                </span>
              </label>
              <label className={LABEL_CLASS}>Second uncertainty report (JSON)
                <input
                  aria-label="Second uncertainty report (JSON)"
                  className={INPUT_CLASS}
                  type="file"
                  accept=".json,application/json"
                  disabled={comparisonBusy}
                  onChange={(event) => {
                    setSecondReportFile(event.currentTarget.files?.[0] ?? null);
                    setComparison(null);
                    setComparisonError(null);
                    onResult(null);
                  }}
                />
                <span className="mt-1 block break-all text-[var(--color-muted-foreground)]">
                  {secondReportFile?.name ?? "No file selected"}
                </span>
              </label>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void compareSavedReports()}
              disabled={comparisonBusy || firstReportFile === null || secondReportFile === null}
            >
              {comparisonBusy ? "Comparing reports…" : "Compare reports"}
            </Button>
            {comparisonError !== null ? (
              <p role="alert" className="text-sm text-[var(--color-destructive)]">{comparisonError}</p>
            ) : null}
            {comparison !== null ? (
              <div role="status" className="space-y-3 rounded-md bg-[var(--color-muted)]/30 p-3 text-xs">
                <p className="font-semibold">Comparison complete</p>
                <p className="rounded-md bg-[var(--color-background)]/60 px-2 py-1">
                  {crossRunVerdict(comparison).summary}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <p>Train input SHA-256: <strong>{comparison.same_input_bytes_by_partition.train ? "Match" : "Different"}</strong></p>
                  <p>Calibration input SHA-256: <strong>{comparison.same_input_bytes_by_partition.calibration ? "Match" : "Different"}</strong></p>
                  <p>Test input SHA-256: <strong>{comparison.same_input_bytes_by_partition.test ? "Match" : "Different"}</strong></p>
                  <p>Workflow: <strong>{comparison.same_workflow ? "Match" : "Different"}</strong></p>
                  <p>Parameters: <strong>{comparison.same_parameters ? "Match" : "Different"}</strong></p>
                  <p>Environment: <strong>{comparison.same_environment ? "Match" : "Different"}</strong></p>
                </div>
                {comparison.metrics !== null ? (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <caption className="sr-only">Cross-run uncertainty metric comparison with per-metric deltas</caption>
                      <thead>
                        <tr className="border-b border-[var(--color-border)]">
                          <th scope="col" className="px-2 py-1">Metric</th>
                          <th scope="col" className="px-2 py-1">First</th>
                          <th scope="col" className="px-2 py-1">Second</th>
                          <th scope="col" className="px-2 py-1">Delta</th>
                          <th scope="col" className="px-2 py-1">Direction</th>
                          <th scope="col" className="px-2 py-1">Nominal coverage target</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comparisonDeltas(comparison).map((row) => (
                          <tr key={row.metric} className="border-b border-[var(--color-border)]/60">
                            <td className="px-2 py-1 font-medium">{row.metric}</td>
                            <td className="px-2 py-1 tabular-nums">{String(row.first ?? "—")}</td>
                            <td className="px-2 py-1 tabular-nums">{String(row.second ?? "—")}</td>
                            <td className="px-2 py-1 tabular-nums">{row.delta === null ? "—" : `${row.delta > 0 ? "+" : ""}${row.delta}`}</td>
                            <td className="px-2 py-1">{row.direction}</td>
                            <td className="px-2 py-1 tabular-nums">
                              {row.nominal_target === null
                                ? "—"
                                : `${row.nominal_target.first.toFixed(3)} / ${row.nominal_target.second.toFixed(3)}`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-[var(--color-muted-foreground)]">
                    Metric values are omitted because the reports use different uncertainty workflows.
                  </p>
                )}
                <p className="text-[var(--color-muted-foreground)]">{comparison.notice}</p>
              </div>
            ) : null}
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

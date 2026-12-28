import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { PlotlyFigure, type PlotTrace } from "@/components/charts/PlotlyFigure";
import type {
  StageFigureItem,
  StageResultPayload,
  StageResultRow,
} from "@/components/workflow/StageVisualizationDownload";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DatasetView } from "@/services/datasets/client";
import { datasetsApi } from "@/services/datasets/client";
import {
  modelEvaluationApi,
  type ConformalClassificationResult,
  type ConformalRegressionResult,
  type CoverageDiagnosticsBlock,
  type ConformalIntervalRow,
  type TrainedModelView,
} from "@/services/ml/client";

type ConformalModelReference = Pick<
  TrainedModelView,
  "model_id" | "dataset_id" | "name" | "task" | "target" | "features"
>;

type ConformalEvaluationLaneProps = {
  readonly model: ConformalModelReference | null;
  readonly datasets: readonly DatasetView[];
  readonly onResult?: (payload: StageResultPayload | null) => void;
};

type PreparedRow = {
  readonly x: number[];
  readonly y: number | string;
  readonly smiles: string | null;
};

type SliceSummary = {
  readonly calibrationRows: number;
  readonly testRows: number;
  readonly skippedRows: number;
  readonly availableRows: number;
  readonly datasetRows: number;
  readonly truncated: boolean;
  readonly samplingMethod: string;
  readonly smilesDiagnostics: boolean;
};

const MAX_CALIBRATION_ROWS = 2000;
const MAX_TEST_ROWS = 1000;

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function finiteNumber(value: string | number | null): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Deterministic Fisher–Yates shuffle; no ambient Math.random dependency. */
function shuffledIndices(length: number, seed: number): number[] {
  const indices = Array.from({ length }, (_, index) => index);
  let state = seed >>> 0;
  for (let index = indices.length - 1; index > 0; index -= 1) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const swap = state % (index + 1);
    const current = indices[index]!;
    indices[index] = indices[swap]!;
    indices[swap] = current;
  }
  return indices;
}

function formatNumber(value: number | null | undefined, digits = 4): string {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toFixed(digits)
    : "—";
}

function buildConformalIntervalTraces(
  intervals: readonly ConformalIntervalRow[],
): readonly PlotTrace[] {
  const x = intervals.map((_, index) => index);
  const bounds = {
    type: "scatter" as const,
    mode: "lines" as const,
    x,
    interactive: false,
    line: { color: "var(--chart-4)", width: 1.5, dash: "dot" },
  };
  return [
    {
      type: "scatter",
      mode: "markers",
      name: "prediction",
      x,
      y: intervals.map((row) => row.prediction),
      customdata: intervals.map((row, index) => [
        index,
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

function CoverageDiagnosticsTable({
  diagnostics,
  title,
}: {
  readonly diagnostics: CoverageDiagnosticsBlock;
  readonly title: string;
}) {
  const rows = [diagnostics.overall, ...diagnostics.groups];
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium text-[var(--color-foreground)]">{title}</p>
      <div className="max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
        <table className="w-full text-xs" aria-label="Conformal coverage diagnostics">
          <thead className="sticky top-0 bg-[var(--color-muted)]">
            <tr>
              {["Group", "Test rows", "Covered", "Coverage", "Lower bound", "Upper bound", "Mean size"].map((heading) => (
                <th key={heading} className="whitespace-nowrap px-3 py-2 text-left">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} className="border-t border-[var(--color-border)]">
                <td className="px-3 py-1.5 font-medium">{String(row.group)}</td>
                <td className="px-3 py-1.5 tabular-nums">{row.n_test}</td>
                <td className="px-3 py-1.5 tabular-nums">{row.n_covered}</td>
                <td className="px-3 py-1.5 tabular-nums">{formatNumber(row.coverage, 3)}</td>
                <td className="px-3 py-1.5 tabular-nums">{formatNumber(row.lower, 3)}</td>
                <td className="px-3 py-1.5 tabular-nums">{formatNumber(row.upper, 3)}</td>
                <td className="px-3 py-1.5 tabular-nums">{formatNumber(row.mean_size, 3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[var(--color-muted-foreground)]">
        Wilson confidence level: {(diagnostics.confidence * 100).toFixed(1)}% · grouping mode: {diagnostics.mode}
      </p>
    </div>
  );
}

/**
 * Shared conformal evaluation for classical ML and tabular DL estimators.
 *
 * The calibration/test source is deliberately required to differ from the
 * dataset recorded on the fitted model. The user must also attest that the
 * selected external dataset was not used indirectly for fitting or tuning.
 */
export function ConformalEvaluationLane({
  model,
  datasets,
  onResult,
}: ConformalEvaluationLaneProps) {
  const eligibleDatasets = useMemo(
    () =>
      model === null
        ? []
        : datasets.filter(
            (dataset) =>
              dataset.deleted_at == null &&
              dataset.dataset_id !== model.dataset_id,
          ),
    [datasets, model],
  );

  const [calibrationDatasetId, setCalibrationDatasetId] = useState("");
  const [labelColumn, setLabelColumn] = useState("");
  const [smilesColumn, setSmilesColumn] = useState("");
  const [alpha, setAlpha] = useState("0.1");
  const [calibrationRows, setCalibrationRows] = useState("200");
  const [testRows, setTestRows] = useState("100");
  const [randomSeed, setRandomSeed] = useState("42");
  const [conditional, setConditional] = useState<"split" | "label">("split");
  const [independenceConfirmed, setIndependenceConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [regressionResult, setRegressionResult] =
    useState<ConformalRegressionResult | null>(null);
  const [classificationResult, setClassificationResult] =
    useState<ConformalClassificationResult | null>(null);
  const [slice, setSlice] = useState<SliceSummary | null>(null);

  const selectedDataset = useMemo(
    () =>
      eligibleDatasets.find(
        (dataset) => dataset.dataset_id === calibrationDatasetId,
      ) ?? null,
    [eligibleDatasets, calibrationDatasetId],
  );

  useEffect(() => {
    setCalibrationDatasetId((current) =>
      eligibleDatasets.some((dataset) => dataset.dataset_id === current)
        ? current
        : (eligibleDatasets[0]?.dataset_id ?? ""),
    );
  }, [eligibleDatasets]);

  useEffect(() => {
    if (selectedDataset === null || model === null) {
      setLabelColumn("");
      setSmilesColumn("");
      return;
    }
    setLabelColumn((current) => {
      if (
        current !== "" &&
        selectedDataset.columns.includes(current) &&
        !model.features.includes(current)
      ) {
        return current;
      }
      if (
        selectedDataset.target !== null &&
        selectedDataset.columns.includes(selectedDataset.target) &&
        !model.features.includes(selectedDataset.target)
      ) {
        return selectedDataset.target;
      }
      return "";
    });
    setSmilesColumn((current) =>
      current !== "" &&
      selectedDataset.columns.includes(current) &&
      !model.features.includes(current) &&
      current !== labelColumn
        ? current
        : (selectedDataset.columns.find(
            (name) =>
              name.toLowerCase().includes("smiles") &&
              !model.features.includes(name) &&
              name !== labelColumn,
          ) ?? ""),
    );
  }, [selectedDataset, model, labelColumn]);

  useEffect(() => {
    setRegressionResult(null);
    setClassificationResult(null);
    setSlice(null);
    setError(null);
    setIndependenceConfirmed(false);
  }, [model?.model_id, calibrationDatasetId]);

  useEffect(() => {
    if (regressionResult === null && classificationResult === null) {
      onResult?.(null);
      return;
    }
    const rows: StageResultRow[] = [];
    const figures: StageFigureItem[] = [];
    const appendCoverage = (
      diagnostics: CoverageDiagnosticsBlock | null,
      prefix: string,
    ) => {
      if (diagnostics === null) return;
      rows.push({
        kind: `${prefix}_coverage_overall`,
        ...diagnostics.overall,
        mode: diagnostics.mode,
        confidence: diagnostics.confidence,
      });
      diagnostics.groups.forEach((group) => {
        rows.push({
          kind: `${prefix}_coverage_group`,
          ...group,
          mode: diagnostics.mode,
          confidence: diagnostics.confidence,
        });
      });
    };

    if (regressionResult !== null) {
      rows.push({
        kind: "conformal_regression",
        alpha: regressionResult.alpha,
        radius: regressionResult.radius,
        n_calibration: regressionResult.n_calibration,
        rank: regressionResult.rank,
        mean_width: regressionResult.mean_width,
        empirical: regressionResult.empirical,
      });
      regressionResult.intervals?.forEach((interval, index) => {
        rows.push({
          kind: "conformal_interval",
          index,
          prediction: interval.prediction,
          lower: interval.lower,
          upper: interval.upper,
        });
      });
      if (regressionResult.intervals !== null && regressionResult.intervals.length > 0) {
        figures.push({
          id: "shared-conformal-intervals",
          label: "Conformal prediction intervals",
          description: "The estimator's predictions and split-conformal lower/upper bounds.",
          plotly: {
            data: buildConformalIntervalTraces(regressionResult.intervals),
            layout: {
              xaxis: { title: { text: "independent test row" } },
              yaxis: { title: { text: "prediction and interval bounds" } },
            },
          },
        });
      }
      appendCoverage(regressionResult.coverage_diagnostics, "regression");
    }

    if (classificationResult !== null) {
      rows.push({
        kind: "conformal_classification",
        alpha: classificationResult.alpha,
        conditional: classificationResult.conditional,
        classes: classificationResult.classes.map(String).join(", "),
        n_calibration: classificationResult.n_calibration,
        threshold: classificationResult.threshold,
        empirical: classificationResult.empirical,
      });
      classificationResult.sets?.forEach((set, index) => {
        rows.push({
          kind: "conformal_prediction_set",
          index,
          prediction_set: set.prediction_set.map(String).join(", "),
          set_size: set.set_size,
          covered: set.covered,
        });
      });
      appendCoverage(classificationResult.per_class, "classification");
    }

    onResult?.({
      title: "Conformal prediction and coverage evaluation",
      rows,
      figures,
    });
  }, [regressionResult, classificationResult, onResult]);

  useEffect(() => () => onResult?.(null), [onResult]);

  const run = async () => {
    if (model === null || selectedDataset === null) {
      setError("Select a model and an independent calibration dataset.");
      return;
    }
    if (model.task !== "regression" && model.task !== "classification") {
      setError("Conformal evaluation supports regression or classification models only.");
      return;
    }
    if (model.features.length === 0) {
      setError("The trained model does not expose a feature list.");
      return;
    }
    const absentFeatures = model.features.filter(
      (feature) => !selectedDataset.columns.includes(feature),
    );
    if (absentFeatures.length > 0) {
      setError(
        "The independent dataset is missing model features: " +
          absentFeatures.join(", "),
      );
      return;
    }
    if (
      labelColumn === "" ||
      !selectedDataset.columns.includes(labelColumn) ||
      model.features.includes(labelColumn)
    ) {
      setError("Choose a label column that is present and is not a model feature.");
      return;
    }
    if (!independenceConfirmed) {
      setError(
        "Confirm that this dataset was not used for model fitting, tuning, or feature selection.",
      );
      return;
    }

    const alphaValue = Number(alpha);
    const calibrationCount = Number(calibrationRows);
    const testCount = Number(testRows);
    const seedValue = Number(randomSeed);
    if (!Number.isFinite(alphaValue) || alphaValue <= 0 || alphaValue >= 1) {
      setError("Alpha must be strictly between 0 and 1.");
      return;
    }
    if (
      !Number.isInteger(calibrationCount) ||
      calibrationCount < 2 ||
      calibrationCount > MAX_CALIBRATION_ROWS
    ) {
      setError("Calibration rows must be an integer between 2 and 2000.");
      return;
    }
    if (
      !Number.isInteger(testCount) ||
      testCount < 1 ||
      testCount > MAX_TEST_ROWS
    ) {
      setError("Test rows must be an integer between 1 and 1000.");
      return;
    }
    if (
      !Number.isInteger(seedValue) ||
      seedValue < 0 ||
      seedValue > 2147483647
    ) {
      setError("Random seed must be an integer between 0 and 2147483647.");
      return;
    }

    setBusy(true);
    setError(null);
    setRegressionResult(null);
    setClassificationResult(null);
    setSlice(null);
    try {
      const columns = [
        ...model.features,
        labelColumn,
        ...(smilesColumn !== "" && model.task === "regression"
          ? [smilesColumn]
          : []),
      ];
      const requestedRows = calibrationCount + testCount;
      const batch = await datasetsApi.columns(
        selectedDataset.dataset_id,
        columns,
        { limit: requestedRows, sampling: "evenly" },
      );
      const featureSchemas = model.features.map((feature) =>
        batch.columns.find((column) => column.name === feature),
      );
      const nonNumeric = model.features.filter(
        (_feature, index) => featureSchemas[index]?.numeric !== true,
      );
      if (nonNumeric.length > 0) {
        throw new Error(
          "The independent dataset contains non-numeric model features: " +
            nonNumeric.join(", "),
        );
      }
      const labelSchema = batch.columns.find((column) => column.name === labelColumn);
      if (model.task === "regression" && labelSchema?.numeric !== true) {
        throw new Error("Regression conformal calibration requires a numeric target column.");
      }
      const labelValues = batch.values[labelColumn];
      if (labelValues === undefined) {
        throw new Error("The selected label column was not returned by the dataset bridge.");
      }
      const featureValues = model.features.map((feature) => {
        const values = batch.values[feature];
        if (values === undefined) {
          throw new Error(`The model feature ${feature} was not returned by the dataset bridge.`);
        }
        return values;
      });
      const smilesValues =
        smilesColumn !== "" && model.task === "regression"
          ? batch.values[smilesColumn] ?? null
          : null;

      const prepared: PreparedRow[] = [];
      let skippedRows = 0;
      for (let rowIndex = 0; rowIndex < batch.returned; rowIndex += 1) {
        const features = featureValues.map((values) =>
          finiteNumber(values[rowIndex] ?? null),
        );
        const label = labelValues[rowIndex] ?? null;
        const validLabel =
          model.task === "regression"
            ? finiteNumber(label)
            : typeof label === "number" && Number.isInteger(label)
              ? label
              : typeof label === "string" && label.trim() !== ""
                ? label
                : null;
        if (
          features.some((value) => value === null) ||
          validLabel === null
        ) {
          skippedRows += 1;
          continue;
        }
        const smilesValue = smilesValues?.[rowIndex] ?? null;
        prepared.push({
          x: features as number[],
          y: validLabel,
          smiles:
            typeof smilesValue === "string" && smilesValue.trim() !== ""
              ? smilesValue.trim()
              : null,
        });
      }

      if (prepared.length < 3) {
        throw new Error(
          `Only ${prepared.length} complete rows were available after excluding missing/non-numeric values; at least 3 are required.`,
        );
      }
      const shuffled = shuffledIndices(prepared.length, seedValue).map(
        (index) => prepared[index]!,
      );
      // When fewer complete rows are available than requested, preserve the
      // requested calibration:test ratio while reserving both disjoint sides.
      const calibrationTarget =
        shuffled.length >= requestedRows
          ? calibrationCount
          : Math.max(
              2,
              Math.floor((calibrationCount / requestedRows) * shuffled.length),
            );
      const calibrationSize = Math.min(
        calibrationTarget,
        MAX_CALIBRATION_ROWS,
        shuffled.length - 1,
      );
      const testSize = Math.min(
        testCount,
        MAX_TEST_ROWS,
        shuffled.length - calibrationSize,
      );
      if (calibrationSize < 2 || testSize < 1) {
        throw new Error(
          "The selected independent dataset cannot supply at least 2 calibration rows and 1 disjoint test row.",
        );
      }
      const calibration = shuffled.slice(0, calibrationSize);
      const testing = shuffled.slice(calibrationSize, calibrationSize + testSize);
      const xCal = calibration.map((row) => row.x);
      const xTest = testing.map((row) => row.x);
      const smilesForTest =
        smilesValues !== null && testing.every((row) => row.smiles !== null)
          ? testing.map((row) => row.smiles as string)
          : null;

      setSlice({
        calibrationRows: calibration.length,
        testRows: testing.length,
        skippedRows,
        availableRows: prepared.length,
        datasetRows: batch.n_rows,
        truncated: batch.truncated,
        samplingMethod: batch.sampling_method,
        smilesDiagnostics: smilesForTest !== null,
      });

      if (model.task === "regression") {
        const yCal = calibration.map((row) => row.y as number);
        const yTest = testing.map((row) => row.y as number);
        const result = await modelEvaluationApi.conformalRegression({
          modelId: model.model_id,
          xCal,
          yCal,
          xTest,
          yTest,
          alpha: alphaValue,
          groups: null,
          smiles: smilesForTest,
        });
        setRegressionResult(result);
      } else {
        const result = await modelEvaluationApi.conformalClassification({
          modelId: model.model_id,
          xCal,
          yCal: calibration.map((row) => row.y),
          xTest,
          yTest: testing.map((row) => row.y),
          alpha: alphaValue,
          conditional,
        });
        setClassificationResult(result);
      }
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4" data-testid="shared-conformal-evaluation">
      <CardHeader>
        <CardTitle className="text-base">Conformal Prediction &amp; Coverage Evaluation</CardTitle>
        <CardDescription>
          Shared calibration and coverage evaluation for compatible ML and DL models.
          Calibration and test rows are sampled from a separate registered dataset
          and are disjoint after the seeded shuffle.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {model === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Train or select a compatible model before running conformal evaluation.
          </p>
        ) : eligibleDatasets.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            No independent dataset is available. Register a separate dataset that
            contains the model&apos;s feature columns and an observed target; the
            model&apos;s training dataset is deliberately excluded.
          </p>
        ) : (
          <>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Model: {model.name} · task: {model.task} · training dataset: {model.dataset_id}
            </p>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Independent calibration/test dataset
                <select
                  aria-label="Independent calibration dataset"
                  value={calibrationDatasetId}
                  onChange={(event) => setCalibrationDatasetId(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                >
                  {eligibleDatasets.map((dataset) => (
                    <option key={dataset.dataset_id} value={dataset.dataset_id}>
                      {dataset.name} · {dataset.shape[0]} rows
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Observed target column
                <select
                  aria-label="Conformal target column"
                  value={labelColumn}
                  onChange={(event) => setLabelColumn(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                >
                  <option value="">Select target</option>
                  {selectedDataset?.columns
                    .filter((column) => !model.features.includes(column))
                    .map((column) => (
                      <option key={column} value={column}>{column}</option>
                    ))}
                </select>
              </label>
              {model.task === "regression" ? (
                <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                  SMILES column (optional)
                  <select
                    aria-label="Conformal SMILES column"
                    value={smilesColumn}
                    onChange={(event) => setSmilesColumn(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                  >
                    <option value="">No scaffold diagnostics</option>
                    {selectedDataset?.columns
                      .filter((column) => !model.features.includes(column) && column !== labelColumn)
                      .map((column) => (
                        <option key={column} value={column}>{column}</option>
                      ))}
                  </select>
                </label>
              ) : null}
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Alpha
                <input
                  aria-label="Conformal alpha"
                  type="number"
                  min="0.001"
                  max="0.999"
                  step="0.01"
                  value={alpha}
                  onChange={(event) => setAlpha(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                />
              </label>
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Calibration rows (max 2000)
                <input
                  aria-label="Calibration rows"
                  type="number"
                  min="2"
                  max={MAX_CALIBRATION_ROWS}
                  value={calibrationRows}
                  onChange={(event) => setCalibrationRows(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                />
              </label>
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Test rows (max 1000)
                <input
                  aria-label="Conformal test rows"
                  type="number"
                  min="1"
                  max={MAX_TEST_ROWS}
                  value={testRows}
                  onChange={(event) => setTestRows(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                />
              </label>
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Random seed
                <input
                  aria-label="Conformal random seed"
                  type="number"
                  min="0"
                  max="2147483647"
                  value={randomSeed}
                  onChange={(event) => setRandomSeed(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                />
              </label>
              {model.task === "classification" ? (
                <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                  Classification mode
                  <select
                    aria-label="Conformal classification mode"
                    value={conditional}
                    onChange={(event) => setConditional(event.target.value as "split" | "label")}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                  >
                    <option value="split">Marginal split conformal</option>
                    <option value="label">Label-conditional conformal</option>
                  </select>
                </label>
              ) : null}
            </div>
            <label className="flex items-start gap-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              <input
                type="checkbox"
                checked={independenceConfirmed}
                onChange={(event) => setIndependenceConfirmed(event.target.checked)}
                className="mt-0.5 h-4 w-4"
              />
              I confirm this dataset was not used for model fitting, tuning, feature
              selection, or prior model selection, and does not duplicate training
              observations.
            </label>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              The batch bridge may evenly sample the source dataset to the requested
              row cap. Complete rows in that returned sample are then randomly
              partitioned into disjoint calibration and test subsets using the seed
              above. The finite-sample guarantee relies on exchangeability; this
              interface cannot verify that assumption or detect duplicated
              observations under different dataset IDs. Empirical test coverage is
              not itself the conformal guarantee.
            </p>
            {selectedDataset !== null ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                Feature contract: {model.features.length} ordered model features ·
                target: {labelColumn || "not selected"} · independent source: {selectedDataset.name}
              </p>
            ) : null}
            <div>
              <Button
                size="sm"
                disabled={busy || !independenceConfirmed || selectedDataset === null}
                onClick={() => void run()}
              >
                {busy ? "Calibrating…" : "Calibrate and evaluate"}
              </Button>
            </div>
          </>
        )}

        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-destructive)] px-3 py-2 text-sm text-[var(--color-destructive)]">
            {error}
          </div>
        ) : null}

        {slice !== null ? (
          <p className="text-xs text-[var(--color-muted-foreground)]" data-testid="conformal-slice-summary">
            {slice.calibrationRows} calibration + {slice.testRows} disjoint test rows;
            {slice.skippedRows} incomplete rows skipped; {slice.availableRows} complete
            rows available from {slice.datasetRows} source rows; sampling={slice.samplingMethod};
            {slice.truncated ? " source sample truncated." : " source sample not truncated."}
            {smilesColumn !== "" && model?.task === "regression" && !slice.smilesDiagnostics
              ? " Scaffold diagnostics omitted because one or more test SMILES values were missing."
              : ""}
          </p>
        ) : null}

        {regressionResult !== null ? (
          <section className="grid gap-2" aria-label="Conformal regression result">
            <p className="text-sm font-medium text-[var(--color-foreground)]">
              Split-conformal regression · alpha {regressionResult.alpha} ·
              calibration n={regressionResult.n_calibration} · rank={regressionResult.rank}
            </p>
            <p className="text-sm text-[var(--color-muted-foreground)]">
              Radius: {formatNumber(regressionResult.radius)} · mean interval width: {formatNumber(regressionResult.mean_width)}
            </p>
            {regressionResult.empirical !== null ? (
              <p className="text-sm text-[var(--color-foreground)]">
                Independent test coverage: {regressionResult.empirical.n_covered ?? "—"}/
                {regressionResult.empirical.n_test} ·{" "}
                {regressionResult.empirical.coverage === null
                  ? "—"
                  : `${(regressionResult.empirical.coverage * 100).toFixed(2)}%`}
              </p>
            ) : null}
            {regressionResult.intervals !== null ? (
              <>
                <div>
                  <PlotlyFigure
                    ariaLabel={`split-conformal prediction intervals over ${regressionResult.intervals.length} independent test rows`}
                    height={260}
                    data={buildConformalIntervalTraces(regressionResult.intervals)}
                    emptyHint="No interval rows to chart."
                    layout={{
                      xaxis: { title: { text: "independent test row" } },
                      yaxis: { title: { text: "prediction and interval bounds" } },
                    }}
                  />
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    The conformal response does not include per-row test actuals; no actual points are drawn.
                  </p>
                </div>
                <div className="max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th className="px-3 py-2 text-left">Test row</th>
                      <th className="px-3 py-2 text-left">Prediction</th>
                      <th className="px-3 py-2 text-left">Lower</th>
                      <th className="px-3 py-2 text-left">Upper</th>
                    </tr>
                  </thead>
                  <tbody>
                    {regressionResult.intervals.slice(0, 20).map((interval, index) => (
                      <tr key={index} className="border-t border-[var(--color-border)]">
                        <td className="px-3 py-1.5">{index + 1}</td>
                        <td className="px-3 py-1.5 tabular-nums">{formatNumber(interval.prediction)}</td>
                        <td className="px-3 py-1.5 tabular-nums">{formatNumber(interval.lower)}</td>
                        <td className="px-3 py-1.5 tabular-nums">{formatNumber(interval.upper)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            ) : (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                Calibration completed without test intervals.
              </p>
            )}
            {regressionResult.coverage_diagnostics !== null ? (
              <CoverageDiagnosticsTable
                diagnostics={regressionResult.coverage_diagnostics}
                title="Scaffold / group coverage diagnostics"
              />
            ) : null}
          </section>
        ) : null}

        {classificationResult !== null ? (
          <section className="grid gap-2" aria-label="Conformal classification result">
            <p className="text-sm font-medium text-[var(--color-foreground)]">
              Split-conformal classification · mode {classificationResult.conditional} ·
              alpha {classificationResult.alpha} · calibration n={classificationResult.n_calibration}
            </p>
            {classificationResult.empirical !== null ? (
              <p className="text-sm text-[var(--color-foreground)]">
                Independent test coverage: {classificationResult.empirical.n_covered ?? "—"}/
                {classificationResult.empirical.n_test} ·{" "}
                {classificationResult.empirical.coverage === null
                  ? "—"
                  : `${(classificationResult.empirical.coverage * 100).toFixed(2)}%`} ·
                mean set size {formatNumber(classificationResult.empirical.mean_set_size)}
              </p>
            ) : null}
            {classificationResult.sets !== null ? (
              <div className="max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th className="px-3 py-2 text-left">Test row</th>
                      <th className="px-3 py-2 text-left">Prediction set</th>
                      <th className="px-3 py-2 text-left">Set size</th>
                      <th className="px-3 py-2 text-left">Covered</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classificationResult.sets.slice(0, 20).map((row, index) => (
                      <tr key={index} className="border-t border-[var(--color-border)]">
                        <td className="px-3 py-1.5">{index + 1}</td>
                        <td className="px-3 py-1.5">{row.prediction_set.map(String).join(", ")}</td>
                        <td className="px-3 py-1.5 tabular-nums">{row.set_size}</td>
                        <td className="px-3 py-1.5">{row.covered === null ? "—" : row.covered ? "Yes" : "No"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {classificationResult.per_class !== null ? (
              <CoverageDiagnosticsTable
                diagnostics={classificationResult.per_class}
                title="Per-class coverage diagnostics"
              />
            ) : null}
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}

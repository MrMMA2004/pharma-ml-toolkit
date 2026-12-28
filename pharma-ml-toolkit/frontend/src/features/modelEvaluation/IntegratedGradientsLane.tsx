import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DatasetView } from "@/services/datasets/client";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import {
  mlApi,
  type IntegratedGradientsResult,
  type TrainedModelView,
} from "@/services/ml/client";

type ModelReference = Pick<
  TrainedModelView,
  "model_id" | "dataset_id" | "name" | "task" | "features"
>;

type IntegratedGradientsLaneProps = {
  readonly model: ModelReference | null;
  readonly datasets: readonly DatasetView[];
  readonly onResult?: (payload: StageResultPayload | null) => void;
};

const TORCH_TABULAR_MODELS = new Set([
  "deep_mlp_classifier",
  "deep_mlp_regressor",
  "residual_mlp_classifier",
  "residual_mlp_regressor",
  "tabular_transformer_classifier",
  "tabular_transformer_regressor",
]);
const MAX_FEATURES = 4096;
const MAX_VISIBLE_ROWS = 100;

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatNumber(value: number): string {
  return Number.isFinite(value) ? value.toFixed(6) : "—";
}

/**
 * Local Integrated Gradients for the six supervised tabular Torch
 * estimators. The backend computes gradients through the estimator's
 * public output function: class probability or original-scale target.
 *
 * The lane intentionally does not offer graph, sequence, D-MPNN or
 * autoencoder models. Their input representations and attribution
 * semantics differ from the tabular feature contract.
 */
export function IntegratedGradientsLane({
  model,
  datasets,
  onResult,
}: IntegratedGradientsLaneProps) {
  const supportedModel =
    model !== null &&
    TORCH_TABULAR_MODELS.has(model.name) &&
    (model.task === "regression" || model.task === "classification") &&
    model.features.length > 0 &&
    model.features.length <= MAX_FEATURES;

  const compatibleDatasets = useMemo(() => {
    if (!supportedModel || model === null) return [];
    return datasets.filter((dataset) => {
      const columns = Array.isArray(dataset.columns) ? dataset.columns : [];
      const featureNames = Array.isArray(dataset.feature_names)
        ? dataset.feature_names
        : [];
      return (
        dataset.deleted_at == null &&
        model.features.every(
          (feature) => columns.includes(feature) && featureNames.includes(feature),
        )
      );
    });
  }, [datasets, model, supportedModel]);

  const [datasetId, setDatasetId] = useState("");
  const [rowIndexText, setRowIndexText] = useState("0");
  const [stepsText, setStepsText] = useState("64");
  const [baseline, setBaseline] = useState<"dataset_median" | "zero">(
    "dataset_median",
  );
  const [baselineRowsText, setBaselineRowsText] = useState("256");
  const [seedText, setSeedText] = useState("42");
  const [outputIndexText, setOutputIndexText] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<IntegratedGradientsResult | null>(null);

  const selectedDataset = useMemo(
    () =>
      compatibleDatasets.find((dataset) => dataset.dataset_id === datasetId) ??
      null,
    [compatibleDatasets, datasetId],
  );

  useEffect(() => {
    setDatasetId((current) => {
      if (compatibleDatasets.some((dataset) => dataset.dataset_id === current)) {
        return current;
      }
      const trainingDataset = compatibleDatasets.find(
        (dataset) => dataset.dataset_id === model?.dataset_id,
      );
      return (
        trainingDataset?.dataset_id ??
        compatibleDatasets[0]?.dataset_id ??
        ""
      );
    });
  }, [compatibleDatasets, model?.dataset_id]);

  useEffect(() => {
    setRowIndexText("0");
    setOutputIndexText("0");
    setResult(null);
    setError(null);
  }, [model?.model_id]);

  useEffect(() => {
    setResult(null);
    setError(null);
  }, [datasetId]);

  useEffect(() => {
    if (result === null) {
      onResult?.(null);
      return;
    }
    const summary = {
      kind: "integrated_gradients_summary",
      model_id: result.model_id,
      model_name: result.model_name,
      task: result.task,
      dataset_id: result.dataset_id,
      dataset_name: result.dataset_name,
      row_index: result.row_index,
      score_kind: result.score_kind,
      output_index: result.output_index,
      output_label: result.output_label,
      output_value: result.output_value,
      baseline_output_value: result.baseline_output_value,
      baseline_strategy: result.baseline_strategy,
      convergence_delta: result.convergence_delta,
      steps: result.steps,
      n_features: result.n_features,
      baseline_rows_sampled: result.baseline_rows_sampled,
      baseline_rows_complete: result.baseline_rows_complete,
      baseline_rows_skipped: result.baseline_rows_skipped,
      method: result.method,
      method_note: result.method_note,
      interpretation_note: result.interpretation_note,
    };
    const rows = [
      summary,
      ...result.ranking.map((row) => ({
        kind: "integrated_gradient_feature",
        feature: row.feature,
        input_value: row.input_value,
        baseline_value: row.baseline_value,
        attribution: row.attribution,
        absolute_attribution: row.absolute_attribution,
      })),
    ];
    onResult?.({
      title: "Integrated Gradients attribution",
      rows,
    });
  }, [result, onResult]);

  useEffect(() => () => onResult?.(null), [onResult]);

  const run = async () => {
    if (model === null || !supportedModel) {
      setError(
        "Select a fitted DeepMLP, ResidualMLP or TabularTransformer classifier/regressor first.",
      );
      return;
    }
    if (selectedDataset === null) {
      setError(
        "Select a registered dataset that contains all ordered model input features.",
      );
      return;
    }
    const rowIndex = Number(rowIndexText);
    const steps = Number(stepsText);
    const baselineRows = Number(baselineRowsText);
    const seed = Number(seedText);
    const outputIndex = Number(outputIndexText);
    if (
      !Number.isInteger(rowIndex) ||
      rowIndex < 0 ||
      rowIndex >= selectedDataset.shape[0]
    ) {
      setError(
        `Row position must be an integer from 0 to ${Math.max(0, selectedDataset.shape[0] - 1)}.`,
      );
      return;
    }
    if (!Number.isInteger(steps) || steps < 2 || steps > 256) {
      setError("Integrated Gradients steps must be an integer between 2 and 256.");
      return;
    }
    if (
      baseline === "dataset_median" &&
      (!Number.isInteger(baselineRows) || baselineRows < 2 || baselineRows > 512)
    ) {
      setError("Baseline sample rows must be an integer between 2 and 512.");
      return;
    }
    if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647) {
      setError("Seed must be an integer between 0 and 2147483647.");
      return;
    }
    if (
      !Number.isInteger(outputIndex) ||
      outputIndex < 0 ||
      outputIndex > 255 ||
      (model.task === "regression" && outputIndex !== 0)
    ) {
      setError(
        "Output index must be 0 for regression or between 0 and 255 for classification.",
      );
      return;
    }

    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await mlApi.integratedGradients({
        modelId: model.model_id,
        datasetId: selectedDataset.dataset_id,
        rowIndex,
        steps,
        baseline,
        maxBaselineRows: baselineRows,
        seed,
        outputIndex,
      });
      setResult(response);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4" data-testid="integrated-gradients-lane">
      <CardHeader>
        <CardTitle className="text-base">
          Integrated Gradients — Local Feature Attribution
        </CardTitle>
        <CardDescription>
          Autograd attribution for fitted tabular Torch models. The explanation
          follows a straight-line path from the selected baseline to one row
          and scores the public model output: class probability or original-scale
          regression prediction.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {model === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Train or select a supported tabular Torch model to compute local
            feature attributions.
          </p>
        ) : !supportedModel ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            This method supports DeepMLP, ResidualMLP and TabularTransformer
            classifiers/regressors only. Graph, sequence-CNN, D-MPNN and
            autoencoder models require their own explanation methods.
          </p>
        ) : compatibleDatasets.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            No registered dataset contains all {model.features.length} ordered
            input features of this model. Register a compatible numeric
            tabular dataset to continue.
          </p>
        ) : (
          <>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Model: {model.name} · task: {model.task} · input features:{" "}
              {model.features.length}
            </p>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Dataset for the row and baseline
                <select
                  aria-label="Integrated Gradients dataset"
                  value={datasetId}
                  onChange={(event) => setDatasetId(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                >
                  {compatibleDatasets.map((dataset) => (
                    <option key={dataset.dataset_id} value={dataset.dataset_id}>
                      {dataset.name} · {dataset.shape[0]} rows
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Row position (zero-based)
                <input
                  aria-label="Integrated Gradients row position"
                  type="number"
                  min="0"
                  max={Math.max(0, (selectedDataset?.shape[0] ?? 1) - 1)}
                  value={rowIndexText}
                  onChange={(event) => setRowIndexText(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                />
              </label>
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Integration steps (2–256)
                <input
                  aria-label="Integrated Gradients steps"
                  type="number"
                  min="2"
                  max="256"
                  value={stepsText}
                  onChange={(event) => setStepsText(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                />
              </label>
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Baseline strategy
                <select
                  aria-label="Integrated Gradients baseline"
                  value={baseline}
                  onChange={(event) => setBaseline(event.target.value as typeof baseline)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                >
                  <option value="dataset_median">Dataset feature medians</option>
                  <option value="zero">Zero in original feature units</option>
                </select>
              </label>
              {baseline === "dataset_median" ? (
                <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                  Baseline rows to sample (2–512)
                  <input
                    aria-label="Integrated Gradients baseline sample rows"
                    type="number"
                    min="2"
                    max="512"
                    value={baselineRowsText}
                    onChange={(event) => setBaselineRowsText(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                  />
                </label>
              ) : null}
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Random seed
                <input
                  aria-label="Integrated Gradients seed"
                  type="number"
                  min="0"
                  max="2147483647"
                  value={seedText}
                  onChange={(event) => setSeedText(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                />
              </label>
              {model.task === "classification" ? (
                <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                  Class probability output index
                  <input
                    aria-label="Integrated Gradients output index"
                    type="number"
                    min="0"
                    max="255"
                    value={outputIndexText}
                    onChange={(event) => setOutputIndexText(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                  />
                </label>
              ) : null}
            </div>

            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              Positive attribution pushes the selected output above its baseline
              value; negative attribution pushes it below. The convergence
              delta is the completeness residual, not an accuracy metric.
              Attributions depend on the chosen baseline and are not causal
              effects. In QSAR/descriptor space, the straight-line path and
              feature-wise median may leave the valid descriptor/fingerprint
              manifold and need not correspond to a real molecule.
            </p>
            <div>
              <Button
                size="sm"
                disabled={busy || selectedDataset === null}
                onClick={() => void run()}
              >
                {busy ? "Computing attributions…" : "Run Integrated Gradients"}
              </Button>
            </div>
          </>
        )}

        {error !== null ? (
          <div
            role="alert"
            className="rounded-md border border-[var(--color-destructive)] px-3 py-2 text-sm text-[var(--color-destructive)]"
          >
            {error}
          </div>
        ) : null}

        {result !== null ? (
          <section
            className="grid gap-2"
            aria-label="Integrated Gradients attribution result"
          >
            <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--color-foreground)]">
              <span className="font-medium">Local attribution ranking</span>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {result.dataset_name} · row {result.row_index} · {result.n_features} features ·{" "}
                {result.steps} steps
              </span>
            </div>
            <div className="grid gap-1 rounded-md border border-[var(--color-border)] p-3 text-xs sm:grid-cols-2">
              <p>
                Model output:{" "}
                <span className="font-mono tabular-nums">
                  {formatNumber(result.output_value)}
                </span>
              </p>
              <p>
                Baseline output:{" "}
                <span className="font-mono tabular-nums">
                  {formatNumber(result.baseline_output_value)}
                </span>
              </p>
              <p>
                Completeness residual:{" "}
                <span className="font-mono tabular-nums">
                  {formatNumber(result.convergence_delta)}
                </span>
              </p>
              <p>
                Baseline: {result.baseline_strategy}
                {result.baseline_strategy === "dataset_median"
                  ? ` · ${result.baseline_rows_complete}/${result.baseline_rows_sampled} complete`
                  : ""}
              </p>
            </div>
            <div className="overflow-auto rounded-md border border-[var(--color-border)]">
              <table
                className="w-full text-xs"
                aria-label="Integrated Gradients feature attributions"
              >
                <thead className="bg-[var(--color-muted)]">
                  <tr>
                    {[
                      "Feature",
                      "Input value",
                      "Baseline value",
                      "Attribution",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="whitespace-nowrap px-3 py-2 text-left"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.ranking.slice(0, MAX_VISIBLE_ROWS).map((row) => (
                    <tr
                      key={row.feature}
                      className="border-t border-[var(--color-border)]"
                    >
                      <td className="px-3 py-1.5 font-mono">{row.feature}</td>
                      <td className="px-3 py-1.5 tabular-nums">
                        {formatNumber(row.input_value)}
                      </td>
                      <td className="px-3 py-1.5 tabular-nums">
                        {formatNumber(row.baseline_value)}
                      </td>
                      <td className="px-3 py-1.5 tabular-nums">
                        {formatNumber(row.attribution)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {result.ranking.length > MAX_VISIBLE_ROWS ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                Showing the top {MAX_VISIBLE_ROWS} of {result.ranking.length} features.
                The complete ranking is included in the stage export.
              </p>
            ) : null}
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {result.interpretation_note}
            </p>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Engine: {result.method} · {result.method_note}
            </p>
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}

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
import type {
  StageResultPayload,
  StageResultRow,
} from "@/components/workflow/StageVisualizationDownload";
import {
  mlApi,
  type FeaturePermutationResult,
  type TrainedModelView,
} from "@/services/ml/client";

type ModelReference = Pick<
  TrainedModelView,
  "model_id" | "dataset_id" | "name" | "task" | "features" | "capabilities"
>;

type ModelOutputSensitivityLaneProps = {
  readonly model: ModelReference | null;
  readonly datasets: readonly DatasetView[];
  readonly onResult?: (payload: StageResultPayload | null) => void;
};

const MAX_PROBED_FEATURES = 64;
const MAX_VISIBLE_FEATURE_OPTIONS = 100;

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatNumber(value: number): string {
  return Number.isFinite(value) ? value.toFixed(5) : "—";
}

/**
 * Shared model-output sensitivity for compatible tabular ML and DL estimators.
 *
 * This invokes the existing pharmaml.ml.xai.feature_permutation engine.
 * It measures the change in mean prediction/probability after shuffling
 * selected columns; it does not calculate labelled predictive performance.
 */
export function ModelOutputSensitivityLane({
  model,
  datasets,
  onResult,
}: ModelOutputSensitivityLaneProps) {
  const compatibleDatasets = useMemo(
    () =>
      model === null ||
      (model.task !== "regression" && model.task !== "classification")
        ? []
        : datasets.filter((dataset) => {
            // The dataset list can briefly contain partial views while the
            // registry refreshes. Treat absent column metadata as
            // incompatible instead of crashing the whole Evaluate stage.
            const columns = Array.isArray(dataset.columns) ? dataset.columns : [];
            const featureNames = Array.isArray(dataset.feature_names)
              ? dataset.feature_names
              : [];
            return (
              dataset.deleted_at == null &&
              model.features.length > 0 &&
              model.features.every(
                (feature) =>
                  columns.includes(feature) && featureNames.includes(feature),
              )
            );
          }),
    [datasets, model],
  );

  const [datasetId, setDatasetId] = useState("");
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [featureSearch, setFeatureSearch] = useState("");
  const [maxRows, setMaxRows] = useState("128");
  const [nRepeats, setNRepeats] = useState("5");
  const [seed, setSeed] = useState("42");
  const [outputIndex, setOutputIndex] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FeaturePermutationResult | null>(null);

  const selectedDataset = useMemo(
    () => compatibleDatasets.find((dataset) => dataset.dataset_id === datasetId) ?? null,
    [compatibleDatasets, datasetId],
  );

  useEffect(() => {
    setDatasetId((current) => {
      if (compatibleDatasets.some((dataset) => dataset.dataset_id === current)) {
        return current;
      }
      const modelDataset = compatibleDatasets.find(
        (dataset) => dataset.dataset_id === model?.dataset_id,
      );
      return modelDataset?.dataset_id ?? compatibleDatasets[0]?.dataset_id ?? "";
    });
  }, [compatibleDatasets, model?.dataset_id]);

  useEffect(() => {
    const features = model?.features ?? [];
    setSelectedFeatures(
      features.length > 0 && features.length <= MAX_PROBED_FEATURES
        ? [...features]
        : [],
    );
    setFeatureSearch("");
    setOutputIndex("0");
    setResult(null);
    setError(null);
  }, [model?.model_id]);

  useEffect(() => {
    setResult(null);
    setError(null);
  }, [datasetId]);

  const matchingFeatures = useMemo(() => {
    const query = featureSearch.trim().toLocaleLowerCase();
    const filtered = (model?.features ?? []).filter((feature) =>
      query === "" ? true : feature.toLocaleLowerCase().includes(query),
    );
    return {
      total: filtered.length,
      visible: filtered.slice(0, MAX_VISIBLE_FEATURE_OPTIONS),
    };
  }, [featureSearch, model?.features]);

  useEffect(() => {
    if (result === null) {
      onResult?.(null);
      return;
    }
    const rows: StageResultRow[] = [
      {
        kind: "feature_permutation_summary",
        model_id: result.model_id,
        model_name: result.model_name,
        task: result.task,
        dataset_id: result.dataset_id,
        dataset_name: result.dataset_name,
        score_kind: result.score_kind,
        output_index: result.output_index,
        output_label: result.output_label,
        n_rows_available: result.n_rows_available,
        n_rows_sampled: result.n_rows_sampled,
        n_rows_complete: result.n_rows_complete,
        n_rows_skipped: result.n_rows_skipped,
        n_samples: result.n_samples,
        n_features_total: result.n_features_total,
        n_features_probed: result.n_features_probed,
        n_repeats: result.n_repeats,
        seed: result.seed,
        method: result.method,
        method_note: result.method_note,
        interpretation_note: result.interpretation_note,
      },
      ...result.ranking.map((row) => ({
        kind: "feature_output_sensitivity",
        feature: row.feature,
        mean_output_drop: row.mean_output_drop,
        absolute_mean_output_change: row.absolute_mean_output_change,
      })),
    ];
    onResult?.({
      title: "Prediction output sensitivity",
      rows,
    });
  }, [result, onResult]);

  useEffect(() => () => onResult?.(null), [onResult]);

  const run = async () => {
    if (model === null) {
      setError("Select or train a compatible supervised model first.");
      return;
    }
    if (selectedDataset === null) {
      setError("Select a registered dataset that contains all model input features.");
      return;
    }
    if (model.task !== "regression" && model.task !== "classification") {
      setError("Model-output sensitivity supports supervised tabular regression/classification only.");
      return;
    }
    if (
      model.task === "classification" &&
      model.capabilities?.predict_proba !== true
    ) {
      setError(
        "This fitted classifier does not expose predict_proba; probability-output sensitivity is unavailable.",
      );
      return;
    }
    if (
      selectedFeatures.length < 1 ||
      selectedFeatures.length > MAX_PROBED_FEATURES ||
      selectedFeatures.some((feature) => !model.features.includes(feature))
    ) {
      setError("Select between 1 and 64 unique input features from the trained model.");
      return;
    }
    const rows = Number(maxRows);
    const repeats = Number(nRepeats);
    const seedValue = Number(seed);
    const output = Number(outputIndex);
    if (!Number.isInteger(rows) || rows < 2 || rows > 256) {
      setError("Rows must be an integer between 2 and 256.");
      return;
    }
    if (!Number.isInteger(repeats) || repeats < 1 || repeats > 10) {
      setError("Permutation repeats must be an integer between 1 and 10.");
      return;
    }
    if (!Number.isInteger(seedValue) || seedValue < 0 || seedValue > 2147483647) {
      setError("Seed must be an integer between 0 and 2147483647.");
      return;
    }
    if (
      !Number.isInteger(output) ||
      output < 0 ||
      (model.task === "regression" && output !== 0) ||
      output > 255
    ) {
      setError("Output index must be 0 for regression or between 0 and 255 for classification.");
      return;
    }

    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await mlApi.featurePermutation({
        modelId: model.model_id,
        datasetId: selectedDataset.dataset_id,
        featureColumns: [...selectedFeatures],
        maxRows: rows,
        nRepeats: repeats,
        seed: seedValue,
        outputIndex: output,
      });
      setResult(response);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4" data-testid="model-output-sensitivity">
      <CardHeader>
        <CardTitle className="text-base">Prediction Output Sensitivity — Feature Permutation</CardTitle>
        <CardDescription>
          Shared model-agnostic sensitivity analysis for compatible tabular ML and DL models.
          Columns are shuffled across a bounded input sample; the model&apos;s mean output change is measured.
          No target labels are used.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {model === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Train or select a supervised tabular model to inspect its prediction sensitivity.
          </p>
        ) : model.task !== "regression" && model.task !== "classification" ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            This model family does not expose a compatible supervised tabular output for permutation sensitivity.
            Use the model family&apos;s dedicated explanation workflow where available.
          </p>
        ) : compatibleDatasets.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            No registered dataset contains all {model.features.length} numeric ordered input features of this model.
            Register a compatible numeric tabular dataset to continue.
          </p>
        ) : (
          <>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Model: {model.name} · task: {model.task} · total input features: {model.features.length}
            </p>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Input-distribution dataset
                <select
                  aria-label="Sensitivity dataset"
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
                Rows to sample (2–256)
                <input
                  aria-label="Sensitivity sample rows"
                  type="number"
                  min="2"
                  max="256"
                  value={maxRows}
                  onChange={(event) => setMaxRows(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                />
              </label>
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Permutation repeats (1–10)
                <input
                  aria-label="Sensitivity repeats"
                  type="number"
                  min="1"
                  max="10"
                  value={nRepeats}
                  onChange={(event) => setNRepeats(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                />
              </label>
              <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                Random seed
                <input
                  aria-label="Sensitivity random seed"
                  type="number"
                  min="0"
                  max="2147483647"
                  value={seed}
                  onChange={(event) => setSeed(event.target.value)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                />
              </label>
              {model.task === "classification" ? (
                <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                  Probability output index
                  <input
                    aria-label="Sensitivity output index"
                    type="number"
                    min="0"
                    max="255"
                    value={outputIndex}
                    onChange={(event) => setOutputIndex(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                  />
                </label>
              ) : null}
            </div>

            <div className="grid gap-2 rounded-md border border-[var(--color-border)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[var(--color-foreground)]">
                  Input features to probe ({selectedFeatures.length}/{MAX_PROBED_FEATURES})
                </p>
                {model.features.length <= MAX_PROBED_FEATURES ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setSelectedFeatures(
                        selectedFeatures.length === model.features.length
                          ? []
                          : [...model.features],
                      )
                    }
                  >
                    {selectedFeatures.length === model.features.length ? "Clear all" : "Select all"}
                  </Button>
                ) : null}
              </div>
              {model.features.length > MAX_PROBED_FEATURES ? (
                <label className="grid gap-1 text-xs text-[var(--color-muted-foreground)]">
                  Filter model features
                  <input
                    aria-label="Filter sensitivity features"
                    value={featureSearch}
                    onChange={(event) => setFeatureSearch(event.target.value)}
                    placeholder="Search descriptor or feature name"
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
                  />
                </label>
              ) : null}
              <div className="grid max-h-52 gap-1 overflow-auto sm:grid-cols-2 lg:grid-cols-3">
                {matchingFeatures.visible.map((feature) => {
                  const checked = selectedFeatures.includes(feature);
                  const atLimit = selectedFeatures.length >= MAX_PROBED_FEATURES;
                  return (
                    <label key={feature} className="flex min-w-0 items-center gap-2 text-xs text-[var(--color-foreground)]">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!checked && atLimit}
                        onChange={(event) => {
                          setSelectedFeatures((current) =>
                            event.target.checked
                              ? [...current, feature]
                              : current.filter((value) => value !== feature),
                          );
                        }}
                        aria-label={`Probe feature: ${feature}`}
                        className="h-4 w-4 shrink-0"
                      />
                      <span className="truncate font-mono">{feature}</span>
                    </label>
                  );
                })}
              </div>
              {matchingFeatures.total > MAX_VISIBLE_FEATURE_OPTIONS ? (
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  Showing the first {MAX_VISIBLE_FEATURE_OPTIONS} of {matchingFeatures.total} matches. Refine the filter to locate other features.
                </p>
              ) : null}
              {model.features.length > MAX_PROBED_FEATURES && selectedFeatures.length === 0 ? (
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  This model has more than 64 inputs. Choose the exact subset to evaluate; no arbitrary first-N feature selection is applied.
                </p>
              ) : null}
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              Positive mean output drop means the selected model output decreased after permutation; negative values mean it increased.
              For classification, output index selects a probability column in the estimator&apos;s class order.
              The dataset defines the input distribution only: this is not an accuracy metric, not a causal effect, and correlated features can share or distort permutation effects.
            </p>
            <div>
              <Button
                size="sm"
                disabled={busy || selectedDataset === null || selectedFeatures.length === 0}
                onClick={() => void run()}
              >
                {busy ? "Measuring sensitivity…" : "Run permutation sensitivity"}
              </Button>
            </div>
          </>
        )}

        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-destructive)] px-3 py-2 text-sm text-[var(--color-destructive)]">
            {error}
          </div>
        ) : null}

        {result !== null ? (
          <section className="grid gap-2" aria-label="Feature permutation sensitivity result">
            <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--color-foreground)]">
              <span className="font-medium">Output sensitivity ranking</span>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {result.dataset_name} · {result.n_samples}/{result.n_rows_sampled} sampled rows complete ·
                {result.n_rows_skipped} skipped · {result.n_rows_available} source rows ·
                {result.n_repeats} repeats · seed {result.seed}
              </span>
            </div>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Measured output: {result.score_kind}
              {result.task === "classification" ? ` · output ${result.output_index} · class ${String(result.output_label ?? "unknown")}` : ""}
            </p>
            <div className="overflow-auto rounded-md border border-[var(--color-border)]">
              <table className="w-full text-xs" aria-label="Feature permutation output sensitivity">
                <thead className="bg-[var(--color-muted)]">
                  <tr>
                    {["Feature", "Mean output drop", "Absolute output change"].map((heading) => (
                      <th key={heading} className="whitespace-nowrap px-3 py-2 text-left">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.ranking.map((row) => (
                    <tr key={row.feature} className="border-t border-[var(--color-border)]">
                      <td className="px-3 py-1.5 font-mono">{row.feature}</td>
                      <td className="px-3 py-1.5 tabular-nums">{formatNumber(row.mean_output_drop)}</td>
                      <td className="px-3 py-1.5 tabular-nums">{formatNumber(row.absolute_mean_output_change)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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

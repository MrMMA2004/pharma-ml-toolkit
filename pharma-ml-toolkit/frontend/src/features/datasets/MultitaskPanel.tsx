/**
 * part35 follow-up — the multi-task learning panel in the Datasets Clean
 * stage.
 *
 * Thin UI over `POST /api/v1/ml/multitask/train`: one registered dataset
 * carries a feature block and at least two task columns whose labels are
 * sparsely observed. Missing labels are never imputed or guessed; each task
 * is fit on its own labelled rows only and reports its own metrics.
 */

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/api/client";
import { downloadJson } from "@/services/downloadJson";
import type { DatasetView } from "@/services/datasets/client";
import { mlApi } from "@/services/ml/client";

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail =
      typeof error.detail === "object" && error.detail !== null
        ? JSON.stringify(error.detail)
        : String(error.detail);
    return `API ${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}

export interface MultitaskPanelProps {
  readonly datasets: readonly DatasetView[];
  readonly selectedId: string | null;
}

export function MultitaskPanel({ datasets, selectedId }: MultitaskPanelProps) {
  const [datasetChoice, setDatasetChoice] = useState("");
  const [featureColumns, setFeatureColumns] = useState<readonly string[]>([]);
  const [taskColumnsText, setTaskColumnsText] = useState("");
  const [testSize, setTestSize] = useState("0.25");
  const [randomState, setRandomState] = useState("42");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  const datasetId = datasetChoice || selectedId || datasets[0]?.dataset_id || "";
  const dataset = datasets.find((entry) => entry.dataset_id === datasetId) ?? null;
  const features = dataset?.feature_names ?? [];
  const selectedFeatures = featureColumns.filter((name) => features.includes(name));
  const taskColumns = taskColumnsText
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value !== "");

  const disabled =
    busy ||
    dataset === null ||
    selectedFeatures.length === 0 ||
    taskColumns.length < 2;

  function toggleFeature(name: string): void {
    setFeatureColumns((current) =>
      current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name],
    );
  }

  async function handleRun(): Promise<void> {
    if (dataset === null) return;
    setBusy(true);
    setError(null);
    setResult(null);
    const parsedTestSize = Number(testSize);
    const parsedSeed = Number(randomState);
    try {
      const answer = await mlApi.multitaskTrain({
        dataset_id: dataset.dataset_id,
        feature_columns: selectedFeatures,
        task_columns: taskColumns,
        task_types: undefined,
        test_size: Number.isFinite(parsedTestSize) ? parsedTestSize : 0.25,
        random_state: Number.isFinite(parsedSeed) ? Math.trunc(parsedSeed) : 42,
      });
      setResult(answer);
    } catch (caught: unknown) {
      setError(describeError(caught));
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  if (datasets.length === 0) {
    return <p className="text-sm text-[var(--color-muted-foreground)]">No datasets available.</p>;
  }

  return (
    <section aria-label="Multi-task learning" className="rounded-lg border border-[var(--color-border)] p-4">
      <h3 className="text-sm font-medium text-[var(--color-foreground)]">Multi-task learning</h3>
      <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        One dataset, sparse labels per task. Missing labels are never imputed; each task trains on its own rows.
      </p>

      <label className="mt-3 block text-xs text-[var(--color-muted-foreground)]">
        Dataset
        <select
          value={datasetId}
          onChange={(event) => {
            setDatasetChoice(event.target.value);
            setFeatureColumns([]);
          }}
          className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
        >
          {datasets.map((entry) => (
            <option key={entry.dataset_id} value={entry.dataset_id}>
              {entry.name}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="mt-3 rounded-md border border-[var(--color-border)] p-3">
        <legend className="px-1 text-xs text-[var(--color-muted-foreground)]">Feature columns</legend>
        {features.length === 0 ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">No features.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {features.map((name) => (
              <label key={name} className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={featureColumns.includes(name)}
                  onChange={() => toggleFeature(name)}
                />
                <span className="font-mono">{name}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <label className="mt-3 block text-xs text-[var(--color-muted-foreground)]">
        Task columns (comma separated, at least two)
        <input
          type="text"
          value={taskColumnsText}
          onChange={(event) => setTaskColumnsText(event.target.value)}
          className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
        />
      </label>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          Test size
          <input
            type="number"
            step="0.01"
            min="0.01"
            max="0.99"
            value={testSize}
            onChange={(event) => setTestSize(event.target.value)}
            className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          Random state
          <input
            type="number"
            step="1"
            min="0"
            value={randomState}
            onChange={(event) => setRandomState(event.target.value)}
            className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button size="sm" disabled={disabled} onClick={() => void handleRun()}>
          {busy ? "Running..." : "Train multi-task"}
        </Button>
      </div>

      {error !== null ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}

      {result !== null ? (
        <div className="mt-3 space-y-2">
          {/* the route's answer wraps the engine's schema under `result`:
              { dataset_id, result: { schema, per_task, ... }, engine } */}
          <p className="text-[11px] text-[var(--color-muted-foreground)]">
            {String((result as { result?: { schema?: unknown } }).result?.schema ?? "")}
          </p>
          {Array.isArray(
            (result as { result?: { per_task?: unknown } }).result?.per_task,
          ) ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[var(--color-muted-foreground)]">
                  <th className="py-1">Task</th>
                  <th className="py-1">Type</th>
                  <th className="py-1">Train labelled</th>
                  <th className="py-1">Test labelled</th>
                  <th className="py-1">Metrics</th>
                </tr>
              </thead>
              <tbody>
                {(
                  (result as {
                    result: { per_task: Array<Record<string, unknown>> };
                  }).result.per_task
                ).map((row) => (
                  <tr key={String(row.task)} className="border-t border-[var(--color-border)]">
                    <td className="py-1 font-mono">{String(row.task)}</td>
                    <td className="py-1">{String(row.task_type)}</td>
                    <td className="py-1">{String(row.n_train_labeled)}</td>
                    <td className="py-1">{String(row.n_test_labeled)}</td>
                    <td className="py-1 font-mono">
                      {JSON.stringify(row.metrics)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => downloadJson("multitask-result.json", result)}
            >
              Download JSON
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

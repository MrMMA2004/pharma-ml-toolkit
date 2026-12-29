/**
 * part35 follow-up — the multi-task learning panel in the Datasets Clean
 * stage, bilingual since r776 (the i18n follow-up item).
 *
 * Two thin lanes over the masked multi-task engine:
 * `POST /api/v1/ml/multitask/train` — one registered dataset carries a
 * feature block and at least two task columns whose labels are sparsely
 * observed; and `POST /api/v1/ml/multitask/analyze` (the r773-registered
 * SPA panel) — the masked-label verdict: the per-task labelled/missing
 * counts, the row coverage and one estimator per task scored on its own
 * labelled rows. Missing labels are never imputed or guessed.
 */

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/api/client";
import { downloadJson } from "@/services/downloadJson";
import { useTranslation } from "@/services/i18n";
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

/** The analyze answer's mask block (the engine's own summary). */
interface MaskView {
  readonly n_rows: number;
  readonly n_tasks: number;
  readonly n_rows_complete: number;
  readonly n_rows_any: number;
  readonly n_rows_none: number;
  readonly per_task: readonly {
    readonly task: string;
    readonly n_labeled: number;
    readonly n_missing: number;
    readonly label_rate: number;
  }[];
}

function asMask(raw: unknown): MaskView | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const perTask = Array.isArray(record["per_task"]) ? record["per_task"] : [];
  return {
    n_rows: typeof record["n_rows"] === "number" ? record["n_rows"] : 0,
    n_tasks: typeof record["n_tasks"] === "number" ? record["n_tasks"] : 0,
    n_rows_complete:
      typeof record["n_rows_complete"] === "number" ? record["n_rows_complete"] : 0,
    n_rows_any: typeof record["n_rows_any"] === "number" ? record["n_rows_any"] : 0,
    n_rows_none: typeof record["n_rows_none"] === "number" ? record["n_rows_none"] : 0,
    per_task: perTask.map((row) => {
      const cell = row as Record<string, unknown>;
      return {
        task: String(cell["task"] ?? ""),
        n_labeled: typeof cell["n_labeled"] === "number" ? cell["n_labeled"] : 0,
        n_missing: typeof cell["n_missing"] === "number" ? cell["n_missing"] : 0,
        label_rate:
          typeof cell["label_rate"] === "number" ? cell["label_rate"] : 0,
      };
    }),
  };
}

/** The analyze answer's split record (shared with the train lane). */
interface SplitView {
  readonly test_size: number;
  readonly random_state: number;
  readonly n_rows_train: number;
  readonly n_rows_test: number;
}

function asSplit(raw: unknown): SplitView | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  return {
    test_size: typeof record["test_size"] === "number" ? record["test_size"] : 0,
    random_state:
      typeof record["random_state"] === "number" ? record["random_state"] : 0,
    n_rows_train:
      typeof record["n_rows_train"] === "number" ? record["n_rows_train"] : 0,
    n_rows_test:
      typeof record["n_rows_test"] === "number" ? record["n_rows_test"] : 0,
  };
}

export interface MultitaskPanelProps {
  readonly datasets: readonly DatasetView[];
  readonly selectedId: string | null;
}

export function MultitaskPanel({ datasets, selectedId }: MultitaskPanelProps) {
  const { t } = useTranslation();
  const strings = t.multitaskPanel;
  const [datasetChoice, setDatasetChoice] = useState("");
  const [featureColumns, setFeatureColumns] = useState<readonly string[]>([]);
  const [taskColumnsText, setTaskColumnsText] = useState("");
  const [testSize, setTestSize] = useState("0.25");
  const [randomState, setRandomState] = useState("42");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [analyzeBusy, setAnalyzeBusy] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [analyzeResult, setAnalyzeResult] = useState<Record<
    string,
    unknown
  > | null>(null);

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
  const analyzeDisabled = analyzeBusy || disabled;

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

  async function handleAnalyze(): Promise<void> {
    if (dataset === null) return;
    setAnalyzeBusy(true);
    setAnalyzeError(null);
    setAnalyzeResult(null);
    const parsedTestSize = Number(testSize);
    const parsedSeed = Number(randomState);
    try {
      const answer = await mlApi.multitaskAnalyze({
        dataset_id: dataset.dataset_id,
        feature_columns: selectedFeatures,
        task_columns: taskColumns,
        task_types: undefined,
        test_size: Number.isFinite(parsedTestSize) ? parsedTestSize : 0.25,
        random_state: Number.isFinite(parsedSeed) ? Math.trunc(parsedSeed) : 42,
      });
      setAnalyzeResult(answer);
    } catch (caught: unknown) {
      setAnalyzeError(describeError(caught));
      setAnalyzeResult(null);
    } finally {
      setAnalyzeBusy(false);
    }
  }

  if (datasets.length === 0) {
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {strings.noDatasets}
      </p>
    );
  }

  const trainAnswer = (result ?? null) as {
    result?: { schema?: unknown; per_task?: unknown };
  } | null;
  const trainPerTask = Array.isArray(trainAnswer?.result?.per_task)
    ? (trainAnswer?.result?.per_task as Array<Record<string, unknown>>)
    : [];
  const analyzeMask = asMask(analyzeResult?.["mask"]);
  const analyzeSplit = asSplit(analyzeResult?.["split"]);
  const analyzePerTask = Array.isArray(analyzeResult?.["per_task"])
    ? (analyzeResult?.["per_task"] as Array<Record<string, unknown>>)
    : [];
  const analyzeNotes = Array.isArray(analyzeResult?.["notes"])
    ? (analyzeResult?.["notes"] as unknown[])
    : [];

  return (
    <section
      aria-label={strings.title}
      className="rounded-lg border border-[var(--color-border)] p-4"
    >
      <h3 className="text-sm font-medium text-[var(--color-foreground)]">
        {strings.title}
      </h3>
      <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {strings.intro}
      </p>

      <label className="mt-3 block text-xs text-[var(--color-muted-foreground)]">
        {strings.datasetLabel}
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
        <legend className="px-1 text-xs text-[var(--color-muted-foreground)]">
          {strings.featureColumnsLegend}
        </legend>
        {features.length === 0 ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">
            {strings.noFeatures}
          </p>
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
        {strings.taskColumnsLabel}
        <input
          type="text"
          value={taskColumnsText}
          onChange={(event) => setTaskColumnsText(event.target.value)}
          className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
        />
      </label>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {strings.testSizeLabel}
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
          {strings.randomStateLabel}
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
          {busy ? strings.trainBusyLabel : strings.trainButton}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={analyzeDisabled}
          onClick={() => void handleAnalyze()}
        >
          {analyzeBusy ? strings.analyzeBusyLabel : strings.analyzeButton}
        </Button>
      </div>

      {error !== null ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}
      {analyzeError !== null ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
          {analyzeError}
        </p>
      ) : null}

      {result !== null ? (
        <div className="mt-3 space-y-2">
          {/* the route's answer wraps the engine's schema under `result`:
              { dataset_id, result: { schema, per_task, ... }, engine } */}
          <p className="text-[11px] text-[var(--color-muted-foreground)]">
            {String(trainAnswer?.result?.schema ?? "")}
          </p>
          {trainPerTask.length > 0 ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[var(--color-muted-foreground)]">
                  <th className="py-1">{strings.tableTask}</th>
                  <th className="py-1">{strings.tableType}</th>
                  <th className="py-1">{strings.tableTrainLabeled}</th>
                  <th className="py-1">{strings.tableTestLabeled}</th>
                  <th className="py-1">{strings.tableMetrics}</th>
                </tr>
              </thead>
              <tbody>
                {trainPerTask.map((row) => (
                  <tr
                    key={String(row.task)}
                    className="border-t border-[var(--color-border)]"
                  >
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
              {strings.downloadJsonButton}
            </Button>
          </div>
        </div>
      ) : null}

      {analyzeResult !== null ? (
        <div
          className="mt-3 space-y-2 rounded-md border border-[var(--color-border)] p-3"
          data-testid="multitask-analyze"
        >
          <h4 className="text-xs font-medium text-[var(--color-foreground)]">
            {strings.analyzeMaskTitle}
          </h4>
          {analyzeMask !== null ? (
            <>
              <p className="text-[11px] text-[var(--color-muted-foreground)]">
                {`${analyzeMask.n_rows} × ${analyzeMask.n_tasks} — ${analyzeMask.n_rows_complete} / ${analyzeMask.n_rows_any} / ${analyzeMask.n_rows_none}`}
              </p>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[var(--color-muted-foreground)]">
                    <th className="py-1">{strings.analyzePerTaskTask}</th>
                    <th className="py-1">{strings.analyzePerTaskLabelled}</th>
                    <th className="py-1">{strings.analyzePerTaskMissing}</th>
                    <th className="py-1">{strings.analyzePerTaskRate}</th>
                  </tr>
                </thead>
                <tbody>
                  {analyzeMask.per_task.map((row) => (
                    <tr
                      key={row.task}
                      className="border-t border-[var(--color-border)]"
                    >
                      <td className="py-1 font-mono">{row.task}</td>
                      <td className="py-1">{row.n_labeled}</td>
                      <td className="py-1">{row.n_missing}</td>
                      <td className="py-1 font-mono">
                        {(row.label_rate * 100).toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}
          {analyzeSplit !== null ? (
            <p className="text-[11px] text-[var(--color-muted-foreground)]">
              {`test size ${analyzeSplit.test_size} · seed ${analyzeSplit.random_state} · ${analyzeSplit.n_rows_train} train / ${analyzeSplit.n_rows_test} test`}
            </p>
          ) : null}
          {analyzePerTask.length > 0 ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[var(--color-muted-foreground)]">
                  <th className="py-1">{strings.tableTask}</th>
                  <th className="py-1">{strings.tableType}</th>
                  <th className="py-1">{strings.tableTrainLabeled}</th>
                  <th className="py-1">{strings.tableTestLabeled}</th>
                  <th className="py-1">{strings.tableMetrics}</th>
                </tr>
              </thead>
              <tbody>
                {analyzePerTask.map((row) => (
                  <tr
                    key={String(row.task)}
                    className="border-t border-[var(--color-border)]"
                  >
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
          {analyzeNotes.length > 0 ? (
            <div>
              <p className="text-[11px] text-[var(--color-muted-foreground)]">
                {strings.analyzeNotesTitle}
              </p>
              <ul className="mt-1 list-disc pl-4 text-[11px]">
                {analyzeNotes.map((line, index) => (
                  <li key={index} className="font-mono">
                    {String(line)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                downloadJson("multitask-analyze.json", analyzeResult)
              }
            >
              {strings.downloadJsonButton}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * part35 Phase 4 — the active-learning panel in the Datasets Clean
 * stage.
 *
 * One lane over the existing `pharmaml.ml.active_learning` engine:
 * `POST /api/v1/ml/active-learning/query` ranks unlabeled pool
 * candidates by a query strategy over a labeled dataset. The route
 * only ranks candidates and returns the per-molecule rationale; it
 * never fabricates experimental labels. The engine runs without
 * RDKit, and validation errors arrive as typed 422s.
 *
 * The component keeps only form state and the last answer; every
 * scientific value comes from the backend response.
 */

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/api/client";
import type { DatasetView } from "@/services/datasets/client";
import {
  mlApi,
  type ActiveLearningQueryResult,
  type ActiveLearningStrategy,
} from "@/services/ml/client";
import { fmt3, useTranslation } from "@/services/i18n";

export interface ActiveLearningPanelProps {
  /** The live dataset registry (labeled + pool selectors). */
  readonly datasets: readonly DatasetView[];
  /** The Clean stage's selected dataset (default labeled dataset). */
  readonly selectedId: string | null;
}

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

function Cell({ value }: { readonly value: unknown }) {
  if (value === null || value === undefined || value === "") return <>—</>;
  if (typeof value === "number") {
    return <>{Number.isInteger(value) ? String(value) : value.toFixed(3)}</>;
  }
  return <>{String(value)}</>;
}

export function ActiveLearningPanel({
  datasets,
  selectedId,
}: ActiveLearningPanelProps) {
  const { t } = useTranslation();
  const s = t.datasetsActiveLearning;
  const [labeledChoice, setLabeledChoice] = useState("");
  const [poolId, setPoolId] = useState("");
  const [featureColumns, setFeatureColumns] = useState<readonly string[]>([]);
  const [targetChoice, setTargetChoice] = useState("");
  const [smilesColumn, setSmilesColumn] = useState("");
  const [idColumn, setIdColumn] = useState("");
  const [strategy, setStrategy] = useState<ActiveLearningStrategy>("uncertainty");
  const [nQuery, setNQuery] = useState("10");
  const [randomState, setRandomState] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ActiveLearningQueryResult | null>(null);

  const labeledId =
    labeledChoice || selectedId || datasets[0]?.dataset_id || "";
  const labeledDataset =
    datasets.find((entry) => entry.dataset_id === labeledId) ?? null;
  const poolDataset =
    datasets.find((entry) => entry.dataset_id === poolId) ?? null;
  const targetColumn =
    targetChoice || labeledDataset?.target || "";
  const labeledFeatures = labeledDataset?.feature_names ?? [];
  const selectedFeatures = featureColumns.filter((name) =>
    labeledFeatures.includes(name),
  );

  const disabled =
    busy ||
    labeledDataset === null ||
    poolDataset === null ||
    selectedFeatures.length === 0 ||
    targetColumn === "";

  function toggleFeature(name: string): void {
    setFeatureColumns((current) =>
      current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name],
    );
  }

  async function handleRun(): Promise<void> {
    if (labeledDataset === null || poolDataset === null) return;
    setBusy(true);
    setError(null);
    const nQueryNumber = Number(nQuery);
    const seedNumber = Number(randomState);
    try {
      const answer = await mlApi.activeLearningQuery({
        labeledDatasetId: labeledDataset.dataset_id,
        poolDatasetId: poolDataset.dataset_id,
        featureColumns: selectedFeatures,
        targetColumn,
        smilesColumn: smilesColumn === "" ? null : smilesColumn,
        idColumn: idColumn === "" ? null : idColumn,
        strategy,
        nQuery: Number.isFinite(nQueryNumber)
          ? Math.min(1000, Math.max(1, Math.trunc(nQueryNumber)))
          : 10,
        randomState: Number.isFinite(seedNumber)
          ? Math.min(2_147_483_647, Math.max(0, Math.trunc(seedNumber)))
          : 0,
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
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {s.needDatasets}
      </p>
    );
  }

  return (
    <section
      aria-label={s.title}
      className="rounded-lg border border-[var(--color-border)] p-4"
    >
      <h3 className="text-sm font-medium text-[var(--color-foreground)]">
        {s.title}
      </h3>
      <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {s.methodNote}
      </p>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.labeledDatasetLabel}
          <select
            value={labeledId}
            onChange={(event) => {
              setLabeledChoice(event.target.value);
              setTargetChoice("");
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
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.poolDatasetLabel}
          <select
            value={poolId}
            onChange={(event) => setPoolId(event.target.value)}
            className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="">{s.selectDatasetOption}</option>
            {datasets.map((entry) => (
              <option key={entry.dataset_id} value={entry.dataset_id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="mt-3 rounded-md border border-[var(--color-border)] p-3">
        <legend className="px-1 text-xs text-[var(--color-muted-foreground)]">
          {s.featureColumnsLabel}
        </legend>
        {labeledDataset === null || labeledFeatures.length === 0 ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">
            {s.noFeaturesNote}
          </p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {labeledFeatures.map((name) => (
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

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.targetColumnLabel}
          <select
            value={targetColumn}
            onChange={(event) => setTargetChoice(event.target.value)}
            className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="">{s.selectDatasetOption}</option>
            {(labeledDataset?.columns ?? []).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.smilesColumnLabel}
          <select
            value={smilesColumn}
            onChange={(event) => setSmilesColumn(event.target.value)}
            className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="">{s.optionalNoneOption}</option>
            {(poolDataset?.columns ?? []).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.idColumnLabel}
          <select
            value={idColumn}
            onChange={(event) => setIdColumn(event.target.value)}
            className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="">{s.optionalNoneOption}</option>
            {(poolDataset?.columns ?? []).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.strategyLabel}
          <select
            value={strategy}
            onChange={(event) =>
              setStrategy(event.target.value as ActiveLearningStrategy)
            }
            className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="uncertainty">{s.strategyUncertaintyOption}</option>
            <option value="margin">{s.strategyMarginOption}</option>
            <option value="entropy">{s.strategyEntropyOption}</option>
            <option value="committee">{s.strategyCommitteeOption}</option>
            <option value="diversity">{s.strategyDiversityOption}</option>
            <option value="representative">{s.strategyRepresentativeOption}</option>
          </select>
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.nQueryLabel}
          <input
            type="number"
            step="1"
            min="1"
            max="1000"
            value={nQuery}
            onChange={(event) => setNQuery(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.randomStateLabel}
          <input
            type="number"
            step="1"
            min="0"
            value={randomState}
            onChange={(event) => setRandomState(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button size="sm" disabled={disabled} onClick={() => void handleRun()}>
          {busy ? s.runningLabel : s.runButton}
        </Button>
        <span className="max-w-xl text-[11px] leading-snug text-[var(--color-muted-foreground)]">
          {s.noFabricationNote}
        </span>
      </div>

      {error !== null ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}

      {result !== null ? (
        <div className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-3">
          <p className="text-xs text-[var(--color-muted-foreground)]" role="status">
            {fmt3(
              s.summaryTemplate,
              String(result.counts.nSelected),
              String(result.counts.nLabeled),
              String(result.counts.nPool),
            )}
          </p>
          <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">
            {s.candidatesTitle}
          </p>
          {result.candidates.length === 0 ? (
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {s.noRows}
            </p>
          ) : (
            <div className="mt-1 overflow-hidden rounded-md border border-[var(--color-border)]">
              <div className="max-h-48 overflow-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.idColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.smilesColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.predictedClassColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.maxProbabilityColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.uncertaintyColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.rationaleColumn}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.candidates.slice(0, 25).map((row, index) => (
                      <tr
                        key={`${row.id}-${index}`}
                        className="border-t border-[var(--color-border)]"
                      >
                        <td className="whitespace-nowrap px-2 py-1 font-mono">
                          {row.id}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1 font-mono">
                          <Cell value={row.smiles} />
                        </td>
                        <td className="whitespace-nowrap px-2 py-1">
                          <Cell value={row.predictedClass} />
                        </td>
                        <td className="whitespace-nowrap px-2 py-1">
                          <Cell value={row.maxProbability} />
                        </td>
                        <td className="whitespace-nowrap px-2 py-1">
                          <Cell value={row.uncertainty} />
                        </td>
                        <td className="px-2 py-1">{row.rationale}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

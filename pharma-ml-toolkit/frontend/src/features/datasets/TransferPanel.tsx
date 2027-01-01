/**
 * part35 Phase 4 — the transfer / domain-adaptation panel in the
 * Datasets Clean stage.
 *
 * One lane over the existing `pharmaml.ml.metalearn` engine:
 * `POST /api/v1/ml/transfer/evaluate` runs a first-order MAML
 * meta-model over a family of related datasets (one per task, sharing
 * one feature space) and scores a held-out task zero-shot, K-shot
 * (after inner-loop adaptation) and from-scratch — the honest
 * three-arm transfer verdict. The engine is pure NumPy and needs no
 * RDKit; validation errors arrive as typed 422s.
 *
 * The component keeps only form state and the last answer; every
 * scientific value comes from the backend response.
 */

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/api/client";
import type { DatasetView } from "@/services/datasets/client";
import { mlApi, type TransferEvaluateResult } from "@/services/ml/client";

export interface TransferPanelProps {
  /** The live dataset registry (task selectors). */
  readonly datasets: readonly DatasetView[];
  /** The Clean stage's selected dataset (default first task). */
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

export function TransferPanel({ selectedId }: TransferPanelProps) {
  const [taskIdsText, setTaskIdsText] = useState(
    selectedId ? selectedId : "",
  );
  const [featureColumns, setFeatureColumns] = useState("");
  const [targetColumn, setTargetColumn] = useState("");
  const [heldOutIndex, setHeldOutIndex] = useState("-1");
  const [nSupport, setNSupport] = useState("24");
  const [nQuery, setNQuery] = useState("24");
  const [k, setK] = useState("4");
  const [hidden, setHidden] = useState("16");
  const [epochs, setEpochs] = useState("50");
  const [innerSteps, setInnerSteps] = useState("2");
  const [innerLr, setInnerLr] = useState("0.02");
  const [metaLr, setMetaLr] = useState("0.01");
  const [scratchSteps] = useState("100");
  const [randomState] = useState("42");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TransferEvaluateResult | null>(null);

  async function handleRun(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const taskIds = taskIdsText
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter((s) => s !== "");
      const features = featureColumns
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter((s) => s !== "");
      const parsed = await mlApi.transferEvaluate({
        taskDatasetIds: taskIds,
        featureColumns: features,
        targetColumn: targetColumn.trim(),
        heldOutIndex: Number(heldOutIndex),
        nSupport: Number(nSupport),
        nQuery: Number(nQuery),
        k: Number(k),
        hidden: Number(hidden),
        epochs: Number(epochs),
        innerSteps: Number(innerSteps),
        innerLr: Number(innerLr),
        metaLr: Number(metaLr),
        scratchSteps: Number(scratchSteps),
        randomState: Number(randomState),
      });
      setResult(parsed);
    } catch (err) {
      setError(describeError(err));
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  const disabled =
    busy ||
    taskIdsText.trim() === "" ||
    featureColumns.trim() === "" ||
    targetColumn.trim() === "";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Task dataset ids (comma/space separated)</span>
          <textarea
            value={taskIdsText}
            onChange={(e) => setTaskIdsText(e.target.value)}
            rows={2}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Feature columns (comma/space separated)</span>
          <input
            value={featureColumns}
            onChange={(e) => setFeatureColumns(e.target.value)}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Target column</span>
          <input
            value={targetColumn}
            onChange={(e) => setTargetColumn(e.target.value)}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Held-out index (-1 = last)</span>
          <input
            value={heldOutIndex}
            onChange={(e) => setHeldOutIndex(e.target.value)}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <label className="text-sm">
          <span className="mb-1 block font-medium">n_support</span>
          <input value={nSupport} onChange={(e) => setNSupport(e.target.value)} className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">n_query</span>
          <input value={nQuery} onChange={(e) => setNQuery(e.target.value)} className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">k (K-shot)</span>
          <input value={k} onChange={(e) => setK(e.target.value)} className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">hidden</span>
          <input value={hidden} onChange={(e) => setHidden(e.target.value)} className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">epochs</span>
          <input value={epochs} onChange={(e) => setEpochs(e.target.value)} className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">inner_steps</span>
          <input value={innerSteps} onChange={(e) => setInnerSteps(e.target.value)} className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">inner_lr</span>
          <input value={innerLr} onChange={(e) => setInnerLr(e.target.value)} className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">meta_lr</span>
          <input value={metaLr} onChange={(e) => setMetaLr(e.target.value)} className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm" />
        </label>
      </div>
      <Button size="sm" onClick={() => void handleRun()} disabled={disabled || busy}>
        {busy ? "Running..." : "Run transfer evaluation"}
      </Button>
      {error !== null ? (
        <div className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-destructive)]">
          {error}
        </div>
      ) : null}
      {result !== null ? (
        <div className="space-y-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/30 px-3 py-3 text-sm">
          <div>
            tasks {result.nTasks} (train {result.nTrainTasks}), held-out index{" "}
            {result.heldOutIndex} ({result.heldOutDatasetId})
          </div>
          <div>
            zero-shot Pearson {result.report.pearsonZeroShot.toFixed(3)} · K-shot{" "}
            {result.report.pearsonKShot.toFixed(3)} · from-scratch{" "}
            {result.report.pearsonScratch.toFixed(3)} · gain{" "}
            {result.report.transferGain.toFixed(3)}
          </div>
          <div>
            meta final loss {result.meta.finalLoss.toFixed(3)} over{" "}
            {result.meta.nEpochs} epochs · hidden {result.meta.hidden}
          </div>
        </div>
      ) : null}
    </div>
  );
}

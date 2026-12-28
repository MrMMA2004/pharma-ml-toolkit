import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { datasetsApi, type DatasetView } from "@/services/datasets/client";
import {
  modelEvaluationApi,
  type ConformalClassificationResult,
  type ConformalRegressionResult,
} from "@/services/ml/client";
import type { DLModelView } from "@/services/dl/client";

type Props = {
  readonly model: DLModelView | null;
  readonly dataset: DatasetView | null;
};

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function seededOrder(length: number, seed: number): number[] {
  const order = Array.from({ length }, (_, index) => index);
  let state = seed >>> 0;
  for (let i = order.length - 1; i > 0; i -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Shared model-evaluation backend, surfaced in the DL workflow.
 * Only tabular DL models with a registered dataset/feature contract are
 * eligible. Graph, sequence and autoencoder models do not enter this lane.
 */
export function DLConformalEvaluationLane({ model, dataset }: Props) {
  const [alpha, setAlpha] = useState(0.1);
  const [calibrationRows, setCalibrationRows] = useState(100);
  const [testRows, setTestRows] = useState(100);
  const [seed, setSeed] = useState(42);
  const [conditional, setConditional] = useState<"split" | "label">("split");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [regression, setRegression] = useState<ConformalRegressionResult | null>(null);
  const [classification, setClassification] = useState<ConformalClassificationResult | null>(null);
  const eligible = model !== null && dataset !== null &&
    model.dataset_id === dataset.dataset_id &&
    model.features.length > 0 && model.target !== "";

  const taskLabel = useMemo(() => model?.task ?? "unknown", [model]);

  const run = async () => {
    if (!eligible || model === null || dataset === null) return;
    if (!Number.isFinite(alpha) || alpha <= 0 || alpha >= 1) {
      setError("Alpha must be strictly between 0 and 1.");
      return;
    }
    if (!Number.isInteger(calibrationRows) || calibrationRows < 2 ||
        !Number.isInteger(testRows) || testRows < 1) {
      setError("Use at least 2 calibration rows and 1 test row.");
      return;
    }
    if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647) {
      setError("Seed must be an integer from 0 to 2147483647.");
      return;
    }
    setBusy(true);
    setError(null);
    setRegression(null);
    setClassification(null);
    try {
      const requested = Math.min(calibrationRows + testRows, 5000);
      const columns = [...model.features, model.target];
      const batch = await datasetsApi.columns(model.dataset_id, columns, { limit: requested });
      const rowCount = batch.returned;
      const order = seededOrder(rowCount, seed);
      const matrix = model.features.map((name) => batch.values[name]);
      const labels = batch.values[model.target];
      if (matrix.some((column) => !Array.isArray(column)) || !Array.isArray(labels)) {
        throw new Error("The dataset column bridge returned an incomplete feature/target matrix.");
      }
      const valid: { x: number[]; y: number | string }[] = [];
      for (const index of order) {
        const x: number[] = [];
        let validFeatures = true;
        for (const column of matrix) {
          const value = column[index];
          if (typeof value !== "number" || !Number.isFinite(value)) {
            validFeatures = false;
            break;
          }
          x.push(value);
        }
        const label = labels[index];
        const validLabel = model.task === "regression"
          ? typeof label === "number" && Number.isFinite(label)
          : (typeof label === "number" && Number.isFinite(label)) ||
            (typeof label === "string" && label.trim().length > 0);
        if (validFeatures && validLabel) valid.push({ x, y: label as number | string });
      }
      const actualCalibration = Math.min(calibrationRows, Math.max(0, valid.length - 1));
      const actualTest = Math.min(testRows, Math.max(0, valid.length - actualCalibration));
      if (actualCalibration < 2 || actualTest < 1) {
        throw new Error(`Only ${valid.length} complete rows were available; at least 3 are required.`);
      }
      const calibration = valid.slice(0, actualCalibration);
      const test = valid.slice(actualCalibration, actualCalibration + actualTest);
      const xCal = calibration.map((row) => row.x);
      const yCal = calibration.map((row) => row.y);
      const xTest = test.map((row) => row.x);
      const yTest = test.map((row) => row.y);
      if (model.task === "regression") {
        const result = await modelEvaluationApi.conformalRegression({
          modelId: model.model_id,
          xCal,
          yCal: yCal as number[],
          xTest,
          yTest: yTest as number[],
          alpha,
          groups: null,
          smiles: null,
        });
        setRegression(result);
      } else if (model.task === "classification") {
        const result = await modelEvaluationApi.conformalClassification({
          modelId: model.model_id,
          xCal,
          yCal,
          xTest,
          yTest,
          alpha,
          conditional,
        });
        setClassification(result);
      } else {
        throw new Error(`Conformal evaluation is not supported for task: ${model.task}.`);
      }
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-4 rounded-lg border border-[var(--color-border)] p-4" aria-label="Conformal evaluation">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--color-foreground)]">Conformal prediction and coverage</h3>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">Shared ML/DL evaluation API</span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
        Calibrates the selected tabular DL model on a deterministic, seeded calibration slice and evaluates on a separate held-out slice. Empirical test coverage is descriptive; it is not the conformal guarantee.
      </p>
      {!eligible ? (
        <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
          Train a tabular model on the currently selected dataset first. Graph, sequence CNN and autoencoder models do not have this tabular column contract.
        </p>
      ) : (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs text-[var(--color-muted-foreground)]">Alpha
              <input aria-label="Conformal alpha" type="number" min="0.001" max="0.999" step="0.01" value={alpha} onChange={(event) => setAlpha(Number(event.target.value))} className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5" />
            </label>
            <label className="text-xs text-[var(--color-muted-foreground)]">Calibration rows
              <input aria-label="Calibration rows" type="number" min="2" max="4999" value={calibrationRows} onChange={(event) => setCalibrationRows(Number(event.target.value))} className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5" />
            </label>
            <label className="text-xs text-[var(--color-muted-foreground)]">Test rows
              <input aria-label="Conformal test rows" type="number" min="1" max="4998" value={testRows} onChange={(event) => setTestRows(Number(event.target.value))} className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5" />
            </label>
            <label className="text-xs text-[var(--color-muted-foreground)]">Random seed
              <input aria-label="Conformal random seed" type="number" min="0" max="2147483647" value={seed} onChange={(event) => setSeed(Number(event.target.value))} className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5" />
            </label>
            {taskLabel === "classification" ? (
              <label className="text-xs text-[var(--color-muted-foreground)]">Classification mode
                <select aria-label="Conformal classification mode" value={conditional} onChange={(event) => setConditional(event.target.value as "split" | "label")} className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5">
                  <option value="split">Marginal split</option>
                  <option value="label">Label-conditional</option>
                </select>
              </label>
            ) : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={busy || (model?.task !== "regression" && model?.task !== "classification")} onClick={() => void run()}>
              {busy ? "Calibrating…" : "Run conformal evaluation"}
            </Button>
            <span className="text-xs text-[var(--color-muted-foreground)]">Model {model?.model_id} · {model?.features.length} features · target {model?.target}</span>
          </div>
        </>
      )}
      {error !== null ? <p role="alert" className="mt-3 text-xs text-[var(--color-destructive)]">{error}</p> : null}
      {regression !== null ? (
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
          <p>Calibration n: <strong>{regression.n_calibration}</strong></p>
          <p>Conformal radius: <strong>{regression.radius.toPrecision(5)}</strong></p>
          <p>Mean interval width: <strong>{regression.mean_width.toPrecision(5)}</strong></p>
          <p>Empirical test coverage: <strong>{regression.empirical?.coverage === null || regression.empirical === null ? "n/a" : `${(regression.empirical.coverage * 100).toFixed(1)}%`}</strong></p>
        </div>
      ) : null}
      {classification !== null ? (
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
          <p>Calibration n: <strong>{classification.n_calibration}</strong></p>
          <p>Threshold: <strong>{classification.threshold === null ? "class-specific" : classification.threshold.toPrecision(5)}</strong></p>
          <p>Empirical test coverage: <strong>{classification.empirical?.coverage === null || classification.empirical === null ? "n/a" : `${(classification.empirical.coverage * 100).toFixed(1)}%`}</strong></p>
          <p>Mean prediction-set size: <strong>{classification.empirical?.mean_set_size.toFixed(2) ?? "n/a"}</strong></p>
        </div>
      ) : null}
    </section>
  );
}

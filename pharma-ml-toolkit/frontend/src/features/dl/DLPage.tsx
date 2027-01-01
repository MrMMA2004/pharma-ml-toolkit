import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import type {
  StageFigureItem,
  StageResultPayload,
  StageResultRow,
} from "@/components/workflow/StageVisualizationDownload";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useJob } from "@/hooks/useJobTracking";
import { jobsApi } from "@/services/jobs/client";
import { api, ApiError, formatApiErrorDetail } from "@/services/api/client";
import {
  datasetsApi,
  type DatasetView,
} from "@/services/datasets/client";
import {
  artifactsApi,
  parseArtifactView,
  type ArtifactView,
} from "@/services/artifacts/client";
import { saveArtifact, saveDownloadedBlob, type SavedArtifact } from "@/services/artifacts/download";
import { mlApi, type PredictResponse } from "@/services/ml/client";
import { FigureFamilyLane } from "@/components/charts/FigureFamilyLane";
import {
  systemApi,
  type ComputeDevicesReport,
  type DeviceOption,
} from "@/services/system/client";
import {
  dlDeviceOptions,
  unmeasuredDlDeviceOptions,
} from "@/services/system/compute";
import { DeviceSelector } from "@/components/inputs/DeviceSelector";
import { getEventStream } from "@/services/websocket/client";
import { fmtN, useTranslation } from "@/services/i18n";
import { LossCurveChart } from "@/components/training/LossCurveChart";
import {
  EvaluationCharts,
  buildPredictionExportRows,
  buildEvaluationExportRows,
} from "@/components/evaluation/EvaluationCharts";
import {
  PlotlyFigure,
  type PlotPoint,
  type PlotTrace,
} from "@/components/charts/PlotlyFigure";
import {
  DL_ACTIVATIONS,
  DL_HYPERPARAM_KEYS,
  dlApi,
  parseDLTuneResult,
  parseTrainingMetricsPayload,
  parseGnnInlineGraphs,
  parseGnnTrainResult,
  parseMpnnTrainResult,
  parseCnnTrainResult,
  parseAutoencoderTrainResult,
  type AutoencoderEncodeResponse,
  type AutoencoderTrainResult,
  type CnnPredictResponse,
  type CnnTrainResult,
  type DLEfficiencyResult,
  type DLModelView,
  type DLNetworkName,
  type DLTrainingSummary,
  type DLTrainOptionsTune,
  type DLTuneReport,
  type GnnConv,
  type GnnExplainGraphRow,
  type GnnExplainResult,
  type GnnInlineSource,
  type GnnPool,
  type GnnPredictResponse,
  type GnnTrainResult,
  type MpnnPredictResponse,
  type MpnnTrainResult,
  type NetworkCatalogEntry,
  type NetworkCatalogGnn,
  type TrainingMetricsPoint,
} from "@/services/dl/client";
import type { components } from "@/types/api.d";

import { WorkflowArtifactsCard } from "@/components/artifacts/WorkflowArtifactsCard";
import { ModelRegistry } from "@/components/registry/ModelRegistry";
import { ResultExplainabilityLane } from "@/features/dl/ResultExplainabilityLane";
import { FeatureSelectionLane } from "@/features/ml/FeatureSelectionLane";
import { DLCrossValidationLane } from "@/features/modelEvaluation/DLCrossValidationLane";
import { ConformalEvaluationLane } from "@/features/modelEvaluation/ConformalEvaluationLane";
import { ModelOutputSensitivityLane } from "@/features/modelEvaluation/ModelOutputSensitivityLane";
import { IntegratedGradientsLane } from "@/features/modelEvaluation/IntegratedGradientsLane";
/**
 * The Deep Learning workspace — part11 §11.3's complete sequential
 * workflow:
 *
 * Select Dataset → Validate → Preprocess → Select Architecture →
 * Configure Model → Configure Training → Train → Monitor → Evaluate
 * → Visualize → Save Checkpoint / Export
 *
 * Every control below executes the REAL backend through the typed
 * service layer (no fabricated data, no disabled pretend buttons):
 * the architecture catalog rides routes/dl.py's live signature
 * defaults; the train lane runs the torch network's own
 * `fit(X, y, on_epoch=…)` as a managed job whose per-epoch
 * `training.metrics` envelopes drive the Monitor stage's live
 * loss/validation curves; predictions ride the SINGLE session
 * prediction path (`POST /api/v1/ml/predict` — the model registers in
 * the same session model store, never a second path); the checkpoint
 * stage persists the fitted estimator as the standard joblib bundle
 * with the full provenance metadata sidecar (`POST
 * /api/v1/artifacts/model`); the curve visualisation registers a REAL
 * figure artifact through the §17 four-format export stack; the
 * predictions export rides the rows-based table lane with the
 * backend's own 5000-row cap mirrored client-side. The two honest
 * exceptions are stated where they live: the DL train route carries
 * no preprocess toggle (the torch estimator standardises per-feature
 * inside its own fit — that note sits in the Preprocess stage), and
 * the trained view carries no CV scores (routes/dl.py: "no CV in
 * this path — honest, not faked" — the Compare lane that owns
 * cv_mean lives in the Machine Learning workspace).
 */

type VisualizationTableRequest = components["schemas"]["VisualizationTableRequest"];

/** The backend's own table-export row cap (visualization.py's `_MAX_ROWS`). */
const TABLE_EXPORT_MAX_ROWS = 5000;

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return formatApiErrorDetail(error.detail, error.status);
  }
  return error instanceof Error ? error.message : String(error);
}

function ErrorBanner({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">{t.dlSelectDataset.requestFailedPrefix}</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

/** The §13 live job card: WS-driven state, progress, cancel, result relay. */
function JobRunCard({
  jobId,
  resultLabel,
  onResult,
}: {
  jobId: string;
  resultLabel: string;
  onResult: (result: unknown) => void;
}) {
  const { snapshot, cancel } = useJob(jobId);
  const relayed = useRef(false);
  const [relayError, setRelayError] = useState<string | null>(null);
  const view = snapshot?.view ?? null;

  useEffect(() => {
    if (
      view !== null &&
      view.state === "COMPLETED" &&
      view.result_ready &&
      !relayed.current
    ) {
      relayed.current = true;
      jobsApi
        .result(jobId)
        .then((response) => onResult(response.result))
        .catch((error) => setRelayError(describeError(error)));
    }
  }, [view, jobId, onResult]);

  if (view === null) {
    return <p className="text-sm text-[var(--color-muted-foreground)]">Tracking job…</p>;
  }
  const terminal = view.state === "COMPLETED" || view.state === "CANCELLED" || view.state === "FAILED";
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[var(--color-muted-foreground)]">
          {view.state}
        </span>
        <span className="text-xs text-[var(--color-muted-foreground)]">
          {view.operation} · {resultLabel}
        </span>
        {!terminal ? (
          <Button size="sm" variant="outline" onClick={() => void cancel()}>
            Cancel
          </Button>
        ) : null}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--color-muted)]">
        <div
          className="h-full rounded-full bg-[var(--color-primary)] transition-[width]"
          style={{ width: `${Math.min(100, Math.max(0, view.progress))}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        {view.progress}% · {view.stage || "queued"}
      </p>
      {view.error !== null ? (
        <p className="mt-2 text-xs text-[var(--color-destructive)]">{view.error}</p>
      ) : null}
      {relayError !== null ? <ErrorBanner message={relayError} /> : null}
    </div>
  );
}


/** One table cell's honest rendering (§17.3: type-aware, bounded). */
function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return "—";
    }
    return Number.isInteger(value) ? String(value) : value.toFixed(4);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => formatValue(v)).join(", ")}]`;
  }
  return String(value);
}

function formatLoss(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }
  return value.toFixed(4);
}

/**
 * Validate the hidden_layers overrides BEFORE any request fires
 * (§8.1): empty → null (the signature's own default); a JSON list of
 * positive ints → the list; anything else → the thrown reason the
 * inline error renders verbatim.
 */
function validateHiddenLayers(text: string): number[] | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (error) {
    throw new Error(
      `invalid JSON — ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error(
      "hidden_layers must be a non-empty JSON list of positive integers, e.g. [64, 32]",
    );
  }
  for (const item of parsed) {
    if (typeof item !== "number" || !Number.isInteger(item) || item <= 0) {
      throw new Error(
        "hidden_layers must be a non-empty JSON list of positive integers, e.g. [64, 32]",
      );
    }
  }
  return parsed as number[];
}

/** The DL-1 search-block sample — the same paste-lane pattern. */
const TUNE_SEARCH_SAMPLE = `{
  "learning_rate": {"low": 0.001, "high": 0.3, "log": true},
  "dropout": {"low": 0.05, "high": 0.5},
  "hidden_layers": {"choices": [[32], [64, 32], [128, 64]]}
}`;

/**
 * DL-1 — parse + pre-flight the search block: the client mirrors
 * the route's own contract (each key over the constructor vocabulary,
 * each entry choices or low/high) so a doomed search is refused
 * here, honestly, never fired.
 */
function parseTuneSearch(text: string): Record<string, Record<string, unknown>> {
  const trimmed = text.trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (error) {
    throw new Error(
      `invalid JSON — ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(
      "the search block must be a JSON object of {key: {choices: [...]} or {low, high}}",
    );
  }
  const accepted = new Set(DL_HYPERPARAM_KEYS);
  const clean: Record<string, Record<string, unknown>> = {};
  for (const [key, spec] of Object.entries(parsed)) {
    if (!accepted.has(key)) {
      throw new Error(
        `unknown search key ${JSON.stringify(key)}; the route's own ` +
          `vocabulary is ${DL_HYPERPARAM_KEYS.join(", ")}`,
      );
    }
    if (typeof spec !== "object" || spec === null || Array.isArray(spec)) {
      throw new Error(
        `the search entry for ${JSON.stringify(key)} must be an object with ` +
          "either choices: [...] or low/high bounds",
      );
    }
    const entry = spec as Record<string, unknown>;
    if ("choices" in entry) {
      if (!Array.isArray(entry["choices"]) || entry["choices"].length === 0) {
        throw new Error(
          `the search entry for ${JSON.stringify(key)} carries an empty ` +
            "or non-list choices block",
        );
      }
    } else if ("low" in entry && "high" in entry) {
      const low = entry["low"];
      const high = entry["high"];
      if (
        typeof low !== "number" ||
        !Number.isFinite(low) ||
        typeof high !== "number" ||
        !Number.isFinite(high)
      ) {
        throw new Error(
          `the search bounds for ${JSON.stringify(key)} must be numbers`,
        );
      }
      if (!(low < high)) {
        throw new Error(
          `the search bounds for ${JSON.stringify(key)} must satisfy low < high`,
        );
      }
    } else {
      throw new Error(
        `the search entry for ${JSON.stringify(key)} carries neither ` +
          "choices nor low/high bounds",
      );
    }
    clean[key] = entry;
  }
  if (Object.keys(clean).length === 0) {
    throw new Error("the search block is empty — the tune lane needs at least one key");
  }
  return clean;
}

/** The model-metadata card — the train job's relayed result view. */
function DLModelCard({ model }: { model: DLModelView }) {
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--color-foreground)]">{model.name}</span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.task}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          engine {model.engine}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.model_id}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.n_train_rows} train rows
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          fit {model.fit_seconds.toFixed(2)} s
        </span>
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        dataset {model.dataset_id} · target {model.target} ·{" "}
        {model.features.length} features · trained at {model.created_at}
      </p>
      <div className="mt-3 flex flex-wrap gap-1">
        {Object.entries(model.best_params).map(([key, value]) => (
          <span
            key={key}
            className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]"
          >
            {key}: {formatValue(value)}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        The authoritative REST result of the train job, parsed at
        runtime — the fitted torch estimator itself stays server-side
        in the session model store; no CV scores ride this view (the DL
        train path carries none — honest, not faked).
      </p>
    </div>
  );
}

/**
 * part23 §2.3 — the complete training bundle card: the estimator's
 * own summary (optimizer, loss function, the device requested vs the
 * one ACTUALLY used — the resolved string, never merely the requested
 * token — the epochs requested vs run, the parameter count, the
 * early-stopping outcome) plus the FULL bounded per-epoch history
 * table (the same points the live Monitor stream carried, now in the
 * final answer).
 */
function TrainingSummaryCard({ training }: { training: DLTrainingSummary }) {
  const early = training.early_stopping;
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--color-foreground)]">
          Training summary
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          optimizer {training.optimizer}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          loss {training.loss_function}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          device:{" "}
          {training.device_requested === training.device_used
            ? training.device_used
            : `${training.device_requested} → ${training.device_used}`}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          epochs {training.epochs_requested} requested ·{" "}
          {training.epochs_run} run
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {training.n_parameters} parameters
        </span>
      </div>
      <p className="mt-2 text-xs text-[var(--color-foreground)]">
        {early.stopped_early ? (
          <>
            early stopping: stopped early at epoch{" "}
            {early.stopped_at_epoch} — best validation loss{" "}
            {formatLoss(early.best_val_loss)} (patience {early.patience})
          </>
        ) : (
          <>
            early stopping: never triggered — ran the full{" "}
            {training.epochs_requested}-epoch budget (patience{" "}
            {early.patience})
            {early.best_val_loss !== null
              ? ` · best validation loss ${formatLoss(early.best_val_loss)}`
              : ""}
          </>
        )}
      </p>
      <div className="mt-2 max-h-64 overflow-y-auto rounded-md border border-[var(--color-border)]">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-[var(--color-muted)]">
            <tr className="text-left text-[var(--color-muted-foreground)]">
              <th scope="col" className="px-2 py-1.5 font-medium">epoch</th>
              <th scope="col" className="px-2 py-1.5 font-medium">train loss</th>
              <th scope="col" className="px-2 py-1.5 font-medium">val loss</th>
            </tr>
          </thead>
          <tbody>
            {training.history.map((row) => (
              <tr
                key={row.epoch}
                className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
              >
                <td className="px-2 py-1 text-[var(--color-muted-foreground)]">
                  {row.epoch}
                </td>
                <td className="px-2 py-1 text-[var(--color-muted-foreground)]">
                  {formatLoss(row.train_loss)}
                </td>
                <td className="px-2 py-1 text-[var(--color-muted-foreground)]">
                  {formatLoss(row.val_loss)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        The complete §2.3 training bundle, written by the loop that owns
        the facts: `device` above reports the device ACTUALLY used (the
        resolved string, not merely the requested token) and the table
        is the FULL per-epoch history the estimator recorded — the same
        points the Monitor stage&apos;s live stream carried, bounded by
        the request schema&apos;s own epochs cap (never a silent
        truncation).
      </p>
    </div>
  );
}

/** The gnn-train result card — the graph model's own honest view. */
function GnnModelCard({ result }: { result: GnnTrainResult }) {
  const model = result.model;
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--color-foreground)]">{model.name}</span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.task}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          engine {model.engine}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          graph model
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.model_id}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {result.n_graphs} graphs
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          fit {model.fit_seconds.toFixed(2)} s
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          conv {result.conv} · pool {result.pool}
        </span>
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        classes {result.classes.map((c) => formatValue(c)).join(" / ")} · no
        tabular dataset behind a graph model — the node features are
        per-graph matrices, never columns (honest, not faked)
      </p>
      <div className="mt-3 flex flex-wrap gap-1">
        {Object.entries(model.best_params).map(([key, value]) => (
          <span
            key={key}
            className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]"
          >
            {key}: {formatValue(value)}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--color-foreground)]">
        train accuracy {result.train_accuracy.toFixed(4)} · loss history
        (tail) {result.loss_history_tail.map((v) => v.toFixed(3)).join(" → ")}
      </p>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        The authoritative REST result of the gnn-train job, parsed at
        runtime — the fitted GraphClassifier stays server-side in the
        session model store as a GRAPH model. The loss history is the
        trainer&apos;s own `loss_history_` tail (the last five entries),
        surfaced AFTER the fit — the torch GNN trainer exposes no live
        per-epoch callback, so this lane never fabricates an epoch
        stream (the honest stage-level telemetry the job card shows).
      </p>
    </div>
  );
}

/** DL-4 — the D-MPNN lane's result card: the held-out carve's own
 *  verdicts (the roadmap's own validation step) + the honest
 *  rejected-rows accounting. */
function MpnnModelCard({ result }: { result: MpnnTrainResult }) {
  const model = result.model;
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--color-foreground)]">{model.name}</span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.task}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          engine {model.engine}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          molecular model
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.model_id}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {result.n_rows} molecules
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {result.n_parameters} parameters
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          fit {model.fit_seconds.toFixed(2)} s
        </span>
      </div>
      <p className="mt-2 text-xs text-[var(--color-foreground)]">
        held-out RMSE {result.val_rmse.toFixed(3)} over {result.val_n} rows ·{" "}
        {result.val_correlation !== null
          ? `correlation ${result.val_correlation.toFixed(3)}`
          : "correlation n/a (the carve too small or degenerate — honestly null)"}
        {" "}· train loss (tail){" "}
        {result.train_history_tail.map((v) => v.toFixed(3)).join(" → ")}
      </p>
      {result.n_rejected > 0 ? (
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          {result.n_rejected} rejected row(s):{" "}
          {result.rejected
            .map((row) => `#${row.index} — ${row.error}`)
            .join("; ")}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-1">
        {Object.entries(model.best_params).map(([key, value]) => (
          <span
            key={key}
            className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]"
          >
            {key}: {formatValue(value)}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        {result.held_out_note}
      </p>
    </div>
  );
}

/** DL-2 — one explained graph: the fidelity line + the edge table
 *  (top rows highlighted) + the sized-edge scatter over the
 *  backend's own circular layout.
 *
 *  part23 §5.3 — the sized-edge markers carry their edge identity in
 *  customdata (edge index, endpoints, score, top flag), so a click
 *  names the real edge under the chart; the edges/nodes decoration
 *  traces are interactive: false (a click on a plain line or node
 *  marker is never misattributed as an edge). */
function buildGnnExplainTraces(row: GnnExplainGraphRow): PlotTrace[] {
  const topSet = new Set(row.top_edges);
  const nodes = row.layout.nodes;
  const segX: (number | null)[] = [];
  const segY: (number | null)[] = [];
  const midX: number[] = [];
  const midY: number[] = [];
  const midSize: number[] = [];
  const midColor: string[] = [];
  const midData: (readonly unknown[])[] = [];
  for (let i = 0; i < row.edge_index.length; i++) {
    const endpoints = row.edge_index[i];
    if (endpoints === undefined || endpoints.length < 2) {
      continue;
    }
    const [src, dst] = [endpoints[0], endpoints[1]];
    const srcPos = nodes[src ?? 0];
    const dstPos = nodes[dst ?? 0];
    if (srcPos === undefined || dstPos === undefined) {
      continue;
    }
    segX.push(srcPos[0] ?? 0, dstPos[0] ?? 0, null);
    segY.push(srcPos[1] ?? 0, dstPos[1] ?? 0, null);
    const score = row.scores[i] ?? 0;
    midX.push(((srcPos[0] ?? 0) + (dstPos[0] ?? 0)) / 2);
    midY.push(((srcPos[1] ?? 0) + (dstPos[1] ?? 0)) / 2);
    midSize.push(4 + 36 * score);
    midColor.push(topSet.has(i) ? "#d97706" : "#a8a29e");
    midData.push([i, src ?? null, dst ?? null, score, topSet.has(i)]);
  }
  return [
    {
      type: "scatter",
      mode: "lines",
      name: "edges",
      x: segX,
      y: segY,
      line: { color: "#d6d3d1", width: 1 },
      showlegend: false,
      interactive: false,
    },
    {
      type: "scatter",
      mode: "markers",
      name: "nodes",
      x: nodes.map((pos) => pos[0] ?? 0),
      y: nodes.map((pos) => pos[1] ?? 0),
      marker: { color: "#57534e", size: 8, symbol: "circle" },
      showlegend: false,
      interactive: false,
    },
    {
      type: "scatter",
      mode: "markers",
      name: "edge importance",
      x: midX,
      y: midY,
      customdata: midData,
      marker: {
        color: midColor,
        size: midSize,
        sizemode: "area",
        sizeref: 2.5,
      },
      text: row.scores.map(
        (score, i) =>
          `edge ${i} (${row.edge_index[i]?.[0]}→${row.edge_index[i]?.[1]}): ${score.toFixed(3)}${topSet.has(i) ? " (top)" : ""}`,
      ),
      hovertemplate: "%{text}<extra></extra>",
      showlegend: false,
    },
  ];
}

function GnnExplainRow({ row }: { row: GnnExplainGraphRow }) {
  const topSet = new Set(row.top_edges);
  const [selected, setSelected] = useState<readonly unknown[] | null>(null);
  // §5.3 — no stale selection across a new explained graph
  useEffect(() => {
    setSelected(null);
  }, [row]);
  const traces = buildGnnExplainTraces(row);
  // §5.3 — a click maps the marker's own customdata into the detail
  // line (the edge identity, never the midpoint coordinates)
  const handlePointSelect = (point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 5) return;
    setSelected(data);
  };
  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
      <p className="text-xs text-[var(--color-foreground)]">
        graph {row.index} · {row.n_nodes} nodes · {row.n_edges} edges ·
        method {row.method} · target class {row.target_class} ·
        fidelity+ {formatValue(row.fidelity_plus)} · fidelity−{" "}
        {formatValue(row.fidelity_minus)} · sparsity{" "}
        {formatValue(row.sparsity)}
      </p>
      <div className="mt-2 grid gap-3 lg:grid-cols-2">
        <div className="max-h-64 overflow-y-auto rounded-md border border-[var(--color-border)]">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[var(--color-muted)] text-left text-[var(--color-muted-foreground)]">
                <th className="px-2 py-1.5 font-medium">edge</th>
                <th className="px-2 py-1.5 font-medium">importance</th>
                <th className="px-2 py-1.5 font-medium">top</th>
              </tr>
            </thead>
            <tbody>
              {row.scores.map((score, i) => {
                const isTop = topSet.has(i);
                return (
                  <tr
                    key={i}
                    data-top={isTop ? "true" : undefined}
                    className={`border-t border-[var(--color-border)] ${
                      isTop
                        ? "bg-[var(--color-accent)]/40 font-medium text-[var(--color-foreground)]"
                        : ""
                    }`}
                  >
                    <td className="px-2 py-1.5 font-mono">
                      {row.edge_index[i]?.[0]}→{row.edge_index[i]?.[1]}
                    </td>
                    <td className="px-2 py-1.5">{formatValue(score)}</td>
                    <td className="px-2 py-1.5">{isTop ? "top" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="rounded-md border border-[var(--color-border)] p-2">
          <PlotlyFigure
            data={traces}
            layout={{
              showlegend: false,
              margin: { t: 8, r: 8, b: 8, l: 8 },
              xaxis: { zeroline: false, showgrid: false },
              yaxis: { zeroline: false, showgrid: false, scaleanchor: "x" },
            }}
            ariaLabel={`graph ${row.index} — the sized-edge scatter over the backend's own circular layout (the marker size rides the edge importance)`}
            onPointSelect={handlePointSelect}
          />
          {selected !== null ? (
            <div
              className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3"
              aria-live="polite"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {`edge ${String(selected[0])} (${String(selected[1])}→${String(selected[2])}): importance ${formatValue(selected[3])}${selected[4] === true ? " · top edge" : ""}`}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelected(null)}
                >
                  Clear
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * part23 §5.3 — one customdata slot as a number-or-null (a missing
 * value stays missing, never a fabricated 0).
 */
function asNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}

/**
 * part23 §5.2 — the tune report's trial scores as a REAL chart: one
 * marker per trial (x = the trial number, y = the study's own
 * smaller-is-better objective) with the best trial marked by its own
 * diamond marker. The params ride customdata so a §5.3 click names
 * the trial's own configuration; a new report clears the selection.
 * The trial table below stays the precise view (the defect was the
 * JSON text as the chart's substitute).
 */
function TuneTrialsChart({ report }: { report: DLTuneReport }) {
  const [selected, setSelected] = useState<{
    readonly number: unknown;
    readonly params: unknown;
    readonly value: number | null;
  } | null>(null);
  // §5.3 — no stale selection across a new search report
  useEffect(() => {
    setSelected(null);
  }, [report]);
  const traces = useMemo<readonly PlotTrace[]>(() => {
    const point = (trial: DLTuneReport["trials"][number]) => [
      trial.number,
      JSON.stringify(trial.params),
    ];
    const hovertemplate =
      "trial %{customdata[0]} · objective %{y:.4g}" +
      " · %{customdata[1]}<extra></extra>";
    const trials: PlotTrace = {
      type: "scatter",
      mode: "markers",
      name: "trial objective",
      x: report.trials.map((trial) => trial.number),
      y: report.trials.map((trial) => trial.value),
      customdata: report.trials.map(point),
      hovertemplate,
      marker: { color: "var(--chart-1)", size: 8 },
    };
    // the study's own convention: the best is the argmin objective
    const bestValue =
      report.trials.length > 0
        ? Math.min(...report.trials.map((trial) => trial.value))
        : null;
    const best =
      bestValue === null
        ? []
        : [
            {
              type: "scatter",
              mode: "markers",
              name: "best trial",
              x: report.trials
                .filter((trial) => trial.value === bestValue)
                .map((trial) => trial.number),
              y: report.trials
                .filter((trial) => trial.value === bestValue)
                .map((trial) => trial.value),
              customdata: report.trials
                .filter((trial) => trial.value === bestValue)
                .map(point),
              hovertemplate,
              marker: { color: "var(--chart-2)", size: 13, symbol: "diamond" },
            } as PlotTrace,
          ];
    return [trials, ...best];
  }, [report]);
  // §5.3 — a click maps the point's own customdata (trial number +
  // params) plus the clicked y (the objective) into the detail line
  const handlePointSelect = (point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 2) return;
    setSelected({
      number: data[0],
      params: data[1],
      value: asNumberOrNull(point.y),
    });
  };
  return (
    <div className="mt-2">
      <PlotlyFigure
        data={traces}
        height={220}
        ariaLabel={`the tune search's objective value over ${report.n_trials} trials (smaller is better — the study's own convention)`}
        emptyHint="No trials to chart — run the search first."
        layout={{
          xaxis: { title: { text: "trial number" } },
          yaxis: { title: { text: "objective (smaller is better)" } },
        }}
        onPointSelect={handlePointSelect}
      />
      {selected !== null ? (
        <div
          className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {`trial ${String(selected.number)} · objective ${selected.value === null ? "—" : formatValue(selected.value)} · params ${String(selected.params)}`}
            </p>
            <Button size="sm" variant="outline" onClick={() => setSelected(null)}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * part27 Phase 5 (r447) — the shared-workflow-shell migration: the
 * 15 stage lanes (the 11 numbered workflow sections + the four
 * annex lanes) ride the generic WorkflowShell. The stage
 * ids/labels/descriptions mirror the workflows/definitions.ts
 * registry verbatim (the parity pin in definitions.test.ts fails
 * the suite if either side drifts); every domain lane, input, API
 * call and result type stays in this page exactly as it shipped —
 * the shell owns only the chrome.
 */
/** Real per-epoch loss history as the shared loss-curve Plotly traces. */
function dlLossTraces(
  points: readonly TrainingMetricsPoint[],
): PlotTrace[] {
  const series = (key: "train_loss" | "val_loss") =>
    points
      .filter((p) => {
        const value = p[key];
        return value !== null && Number.isFinite(value);
      })
      .map((p) => ({ epoch: p.epoch, value: p[key] as number }));
  const train = series("train_loss");
  const val = series("val_loss");
  const traces: PlotTrace[] = [];
  if (train.length > 0) {
    traces.push({
      type: "scatter",
      mode: "lines+markers",
      name: "train loss",
      x: train.map((p) => p.epoch),
      y: train.map((p) => p.value),
      hovertemplate: "epoch %{x} · train %{y:.4g}<extra></extra>",
      line: { color: "var(--chart-1)", width: 2 },
      marker: { size: 4 },
    });
  }
  if (val.length > 0) {
    traces.push({
      type: "scatter",
      mode: "lines+markers",
      name: "val loss",
      x: val.map((p) => p.epoch),
      y: val.map((p) => p.value),
      hovertemplate: "epoch %{x} · val %{y:.4g}<extra></extra>",
      line: { color: "var(--chart-3)", width: 2, dash: "dash" },
      marker: { size: 4 },
    });
  }
  return traces;
}

/** The training bundle's history as the shared chart's point contract. */
function dlHistoryPoints(
  model: DLModelView,
): readonly TrainingMetricsPoint[] {
  const history = model.training?.history ?? [];
  const epochs = model.training?.epochs_run ?? history.length;
  let best: number | null = null;
  let bestEpoch = 0;
  return history.map((row) => {
    if (row.val_loss !== null && Number.isFinite(row.val_loss)) {
      if (best === null || row.val_loss < best) {
        best = row.val_loss;
        bestEpoch = row.epoch;
      }
    }
    return {
      epoch: row.epoch,
      epochs,
      train_loss: row.train_loss,
      val_loss: row.val_loss,
      best_val: best,
      stale: row.epoch - bestEpoch,
    };
  });
}

/** The stage rows of one prediction answer (evaluation rows first). */
function dlPredictRows(result: PredictResponse): StageResultRow[] {
  const evaluation = buildEvaluationExportRows(result);
  if (evaluation.rows.length > 0) {
    return evaluation.rows;
  }
  return buildPredictionExportRows(result).rows;
}

/** The real evaluation figures: parity scatter or confusion heatmap. */
function dlEvaluationFigures(result: PredictResponse): StageFigureItem[] {
  const evaluation = result.evaluation;
  if (evaluation === null) {
    return [];
  }
  const figures: StageFigureItem[] = [];
  const confusion = evaluation.class_metrics?.confusion;
  if (confusion !== undefined && confusion.labels.length > 0) {
    figures.push({
      id: "dl-confusion",
      label: "Confusion matrix",
      description: "Actual against predicted class counts from the evaluation block.",
      plotly: {
        data: [
          {
            type: "heatmap",
            z: confusion.matrix.map((row) => [...row]),
            x: [...confusion.labels],
            y: [...confusion.labels],
            colorscale: "Viridis",
            hovertemplate:
              "actual %{y} · predicted %{x}: %{z}<extra></extra>",
          },
        ],
        layout: {
          xaxis: { title: { text: "predicted" } },
          yaxis: { title: { text: "actual" } },
        },
      },
    });
  }
  const points = evaluation.rows
    .map((row) => ({
      actual: typeof row.actual === "number" ? row.actual : null,
      predicted: typeof row.predicted === "number" ? row.predicted : null,
    }))
    .filter(
      (p): p is { actual: number; predicted: number } =>
        p.actual !== null &&
        p.predicted !== null &&
        Number.isFinite(p.actual) &&
        Number.isFinite(p.predicted),
    );
  if (points.length > 0) {
    const values = points.flatMap((p) => [p.actual, p.predicted]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    figures.push({
      id: "dl-parity",
      label: "Actual vs predicted",
      description: "One point per evaluated sample, with the identity line.",
      plotly: {
        data: [
          {
            type: "scatter",
            mode: "markers",
            name: "samples",
            x: points.map((p) => p.actual),
            y: points.map((p) => p.predicted),
            hovertemplate:
              "actual %{x:.4g} · predicted %{y:.4g}<extra></extra>",
            marker: { color: "var(--chart-1)", size: 6 },
          },
          {
            type: "scatter",
            mode: "lines",
            name: "identity",
            x: [min, max],
            y: [min, max],
            line: { color: "var(--chart-3)", width: 1, dash: "dash" },
            interactive: false,
          },
        ],
        layout: {
          xaxis: { title: { text: "actual" } },
          yaxis: { title: { text: "predicted" } },
        },
      },
    });
  }
  return figures;
}

const DL_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "select-dataset",
    label: "Select Dataset",
    description: "The session registry, one dataset selected.",
  },
  {
    id: "validate",
    label: "Validate",
    description: "Read-only, from the registered dataset's own loader policy.",
  },
  {
    id: "preprocess",
    label: "Preprocess",
    description: "The torch estimator's own standardisation, fitted on the training rows.",
  },
  {
    id: "select-architecture",
    label: "Select Architecture",
    description: "The live torch catalog, task-matched.",
  },
  {
    id: "configure-model",
    label: "Configure Model",
    description: "The architecture overrides (hidden layers, dropout, activation, batchnorm).",
  },
  {
    id: "configure-training",
    label: "Configure Training",
    description:
      "Epochs, batch size, optimiser, early stopping, " +
      "the validation split, seed, device.",
  },
  {
    id: "train",
    label: "Train",
    description: "Job mode — the torch network's own fit, tracked live.",
  },
  {
    id: "monitor",
    label: "Monitor",
    description: "The live loss and validation curves — the REAL per-epoch telemetry.",
  },
  {
    id: "evaluate-predictions",
    label: "Evaluate — Inspect Predictions",
    description: "The SINGLE session prediction path, dataset mode, sync.",
  },
  {
    id: "visualize",
    label: "Visualize",
    description: "The loss-curve figure artifact through the real export stack.",
  },
  {
    id: "save-checkpoint",
    label: "Save Checkpoint / Export",
    description: "Save or import trusted tabular, graph, sequence-CNN, D-MPNN, autoencoder and multi-response bundles. Each imported family keeps its own inference contract (multi-response bundles preserve their ordered targets); dataset-based application validates the selected feature or SMILES schema, and every export is digest-verified.",
  },
  {
    id: "graph-neural-network",
    label: "GNN / MPNN — the graph lane",
    description:
      "The REAL GraphClassifier (conv stack → pool → linear head) " +
      "over inline graphs or the synthetic motif fixture.",
  },
  {
    id: "directed-mpnn",
    label: "D-MPNN — the molecular lane",
    description: "The REAL numpy chemprop-style directed message passing — SMILES in, property out.",
  },
  {
    id: "sequence-cnn",
    label: "Sequence CNN — the convolutional lane",
    description:
      "The REAL 1-D temporal conv (kernel → batch-norm → ReLU, " +
      "avg+max pool) over 3-D sequences or the motif fixture.",
  },
  {
    id: "tabular-autoencoder",
    label: "Tabular autoencoder — the representation lane",
    description:
      "The REAL encoder/decoder pair — latent representation, reconstruction, " +
      "dimensionality reduction, anomaly ranking by reconstruction error.",
  },
];

type DLStageId = "overview" | (typeof DL_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r447): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface DLStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface DLPageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: DLStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function DLPage({
  stageRequest = null,
  onStageRequestConsumed,
}: DLPageProps) {
  const { t } = useTranslation();
  // (part27 Phase 6, flight 17 — the second workspace of the standing
  // two-workspaces directive opening) the DL page-body's Select
  // Dataset lane rides the live locale through the ``dlSelectDataset``
  // branch: the §6.2 orientation prose pair (the caller-owned honesty
  // statement, the mlSelectDataset precedent) plus the stage's
  // empty-registry pointer. The registry table's chrome rides the
  // SHARED ``datasetsInspect`` branch (the r491 shared-branch
  // precedent — the same six headers the Datasets/ML registries
  // render, read cross-page so the chrome can never fork). Every
  // VALUE stays machine — only the chrome localizes.
  const dlStrings = t.dlSelectDataset;
  const registryStrings = t.datasetsInspect;
  // (part27 Phase 6, flight 18 — the first workspace of the standing
  // two-workspaces directive continuing) the DL page-body's Validate
  // lane rides the live locale through the ``dlValidate`` branch: the
  // empty-state pointer, the shape/dropped/categorical chip templates,
  // the task-mismatch warning, and the loader-policy note. The
  // target/task/numeric-features chips ride the SHARED
  // ``mlTargetFeatures`` branch (the r492 lane's own vocabulary, read
  // cross-page so the chip chrome can never fork between the ML/DL
  // pages — the r491/r493 shared-branch precedent carried to the chip
  // vocabulary). Every VALUE stays machine — the shapes, the counts,
  // the backend's target/task vocabulary — so only the chrome
  // localizes.
  const validateStrings = t.dlValidate;
  const chipStrings = t.mlTargetFeatures;
  // (part27 Phase 6, flight 20 — the Deep Learning workspace continuing,
  // the four-rounds firing opening) the DL page-body's Preprocess lane
  // rides the live locale through the ``dlPreprocess`` branch: the
  // empty-state pointer and the no-toggle honesty note (whose {0}
  // slot carries the machine column count). The machine tokens —
  // POST /api/v1/dl/train, fit, torch — stay Latin inside the Persian
  // prose; the column-count VALUE stays machine.
  const preprocessStrings = t.dlPreprocess;
  // (part27 Phase 6, flight 22 — the Deep Learning workspace continuing,
  // the third round of the four-rounds firing) the DL page-body's Select
  // Architecture lane rides the live locale through the
  // ``dlArchitecture`` branch: the catalog table's six column headers,
  // the GPU cell's template and fallback, the selected-row marker, the
  // task-mismatch cell with its tooltip template, the two empty-catalog
  // rows, the table note, and the selected-entry card's description/
  // GPU/signature templates. Every VALUE stays machine — the network/
  // class/task/engine/defaults vocabulary, the GPU classification and
  // device param, the catalog notes, the hyperparameter key vocabulary
  // — so only the chrome localizes (the GPU header and the GPU cell
  // template keep the canonical Latin token form in both locales).
  const archStrings = t.dlArchitecture;
  // (part27 Phase 6, flights 24-36 — the thirty-rounds firing
  // continuing on the Deep Learning workspace's page body) the seven
  // remaining DL body stages ride the live locale through their own
  // branches: the Configure Model lane (``dlConfigureModel``), the
  // Configure Training lane (``dlConfigureTraining``), the Train lane
  // (``dlTrain``), the Monitor lane (``dlMonitor``), the Evaluate lane
  // (``dlEvaluate``), the Visualize lane (``dlVisualize``), and the
  // Save Checkpoint/Export lane (``dlSaveCheckpoint`` — its three
  // sub-cards). Every VALUE stays machine — only the chrome localizes
  // (the established lane rule; the architecture-key labels and the
  // device/tune vocabularies stay page-local machine).
  const cfgModelStrings = t.dlConfigureModel;
  const cfgTrainStrings = t.dlConfigureTraining;
  const trainStrings = t.dlTrain;
  const monitorStrings = t.dlMonitor;
  const evaluateStrings = t.dlEvaluate;
  const visualizeStrings = t.dlVisualize;
  const saveStrings = t.dlSaveCheckpoint;
  // (part27 Phase 6, flights 38/40/42/44 — the thirty-rounds firing
  // continuing) the four representation-annex card lanes ride the live
  // locale through their own branches (``dlGnn``/``dlMpnn``/
  // ``dlSequence``/``dlAutoencoder``): the graph annex's three cards
  // (train/predict/edge-attribution), the molecular annex's two cards
  // (train/predict), the convolutional annex's two cards (train/
  // predict), and the representation annex's card — their headers,
  // descriptions, knobs, notes, buttons, status lines and table
  // chrome. Every VALUE stays machine — the route-vocabulary labels
  // (seed/conv/pool/hidden/layers/epochs/lr, method/top_k/iters, the
  // option token ids), the aria-labels, the JSON placeholders, the job
  // result labels, and the result-card report lines stay page-local
  // machine (the established lane rule).
  const gnnStrings = t.dlGnn;
  const mpnnStrings = t.dlMpnn;
  const seqStrings = t.dlSequence;
  const aeStrings = t.dlAutoencoder;
  const [stage, setStage] = useState<DLStageId>("overview");

  // part27 Phase 5 (r447) — the global subsection search's
  // exact-section routing: consume the pending request once (the
  // nonce lets repeated requests to the same stage re-fire), and
  // only honor stage ids the shipped registry actually contains —
  // an unknown id degrades to the Overview, never a silent
  // wrong-section jump.
  useEffect(() => {
    if (stageRequest === null) {
      return;
    }
    const requested = stageRequest.stageId;
    const known =
      requested !== null && DL_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as DLStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);
  // stage 1: the dataset registry + selection
  const [datasets, setDatasets] = useState<readonly DatasetView[]>([]);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<DatasetView | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  // stage 4: the architecture catalog (the live signature defaults)
  const [networks, setNetworks] = useState<readonly NetworkCatalogEntry[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedNetwork, setSelectedNetwork] = useState<DLNetworkName | "">("");

  // part26 R16 — the host's own measured compute-device capability
  // (the /system/compute-devices lane, fetched once): the
  // capability-aware device selector renders from THIS report, never
  // a fabricated availability. A failed fetch is stated honestly and
  // never blocks the page (auto+cpu stay selectable; cuda is never
  // offered unverified — the train answer's device_used reports what
  // actually ran).
  const [computeReport, setComputeReport] =
    useState<ComputeDevicesReport | null>(null);
  const [computeError, setComputeError] = useState<string | null>(null);

  // stage 5: the model (architecture) configuration
  const [hiddenLayersText, setHiddenLayersText] = useState("");
  const [hiddenLayersError, setHiddenLayersError] = useState<string | null>(null);
  const [dropout, setDropout] = useState(0.1);
  const [activation, setActivation] = useState<string>("relu");
  const [batchnorm, setBatchnorm] = useState(false);

  // stage 6: the training configuration
  const [epochs, setEpochs] = useState(40);
  const [batchSize, setBatchSize] = useState(32);
  const [learningRate, setLearningRate] = useState(0.001);
  const [weightDecay, setWeightDecay] = useState(0.0001);
  const [patience, setPatience] = useState(10);
  const [valSplit, setValSplit] = useState(0.15);
  const [randomState, setRandomState] = useState(42);
  const [device, setDevice] = useState<string>("auto");

  // stage 7: train (job mode — the route's default lane)
  const [trainJobId, setTrainJobId] = useState<string | null>(null);
  const [trainError, setTrainError] = useState<string | null>(null);
  const [trainBusy, setTrainBusy] = useState(false);
  const [trainedModel, setTrainedModel] = useState<DLModelView | null>(null);

  // stage 7b (DL-1): the hyperparameter search lane — tune instead
  // of one fixed configuration (the same route, `tune: true`, the
  // in-house TPE/Random engine under it)
  const [tuneEnabled, setTuneEnabled] = useState(false);
  const [tuneSearchText, setTuneSearchText] = useState(TUNE_SEARCH_SAMPLE);
  const [tuneNTrials, setTuneNTrials] = useState(12);
  const [tuneSampler, setTuneSampler] = useState<"tpe" | "random">("tpe");
  const [tuneSeed, setTuneSeed] = useState(0);
  const [tuneResult, setTuneResult] = useState<DLTuneReport | null>(null);

  // stage 8: monitor (the live per-epoch telemetry)
  const [metricsPoints, setMetricsPoints] = useState<readonly TrainingMetricsPoint[]>([]);
  const [monitorError, setMonitorError] = useState<string | null>(null);

  // stage 9: evaluate (predict, dataset mode, sync — the single path)
  const [predictProba, setPredictProba] = useState(true);
  const [predictBusy, setPredictBusy] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [predictResult, setPredictResult] = useState<PredictResponse | null>(null);

  const [conformalStageResult, setConformalStageResult] =
    useState<StageResultPayload | null>(null);
  const [sensitivityStageResult, setSensitivityStageResult] =
    useState<StageResultPayload | null>(null);
  const [integratedGradientsStageResult, setIntegratedGradientsStageResult] =
    useState<StageResultPayload | null>(null);
  const [crossValidationStageResult, setCrossValidationStageResult] =
    useState<StageResultPayload | null>(null);

  // stage 10: visualize (the loss-curve figure artifact)
  const [figureFormat, setFigureFormat] = useState<"PNG" | "SVG" | "TIFF" | "JPEG">("PNG");
  const [figureArtifact, setFigureArtifact] = useState<ArtifactView | null>(null);
  const [figureError, setFigureError] = useState<string | null>(null);
  const [figureBusy, setFigureBusy] = useState(false);
  const [figureDigestStatus, setFigureDigestStatus] = useState<string | null>(null);

  // stage 11: save checkpoint / export
  const [checkpointArtifact, setCheckpointArtifact] = useState<ArtifactView | null>(null);
  const [checkpointError, setCheckpointError] = useState<string | null>(null);
  const [checkpointBusy, setCheckpointBusy] = useState(false);
  const [checkpointDigestStatus, setCheckpointDigestStatus] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<"csv" | "tsv" | "xlsx">("csv");
  const [exportSource, setExportSource] = useState<"predictions" | "evaluation">("predictions");
  const [exportArtifact, setExportArtifact] = useState<ArtifactView | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [digestStatus, setDigestStatus] = useState<string | null>(null);
  // r734 (part31 §4.8): the one-click export's save outcome -- registered,
  // then IMMEDIATELY saved through the verified lane (mirrors the ML page).
  const [exportSaveOutcome, setExportSaveOutcome] = useState<SavedArtifact | null>(null);

  // stage 11c: the efficiency lab (DL-3 — the roadmap's row 15, the
  // weight engines' own lane over the trained tabular model)
  const [efficiencyMode, setEfficiencyMode] = useState<
    "quantize_int8" | "quantize_nf4" | "prune"
  >("quantize_int8");
  const [efficiencyLevelText, setEfficiencyLevelText] = useState("0.5");
  const [efficiencyScope, setEfficiencyScope] = useState<"local" | "global">("local");
  const [efficiencyResult, setEfficiencyResult] = useState<DLEfficiencyResult | null>(null);
  const [efficiencyError, setEfficiencyError] = useState<string | null>(null);
  const [efficiencyBusy, setEfficiencyBusy] = useState(false);
  const [efficiencyDigestStatus, setEfficiencyDigestStatus] = useState<string | null>(null);

  // the GNN/MPNN lane (part13 Phase 5 — the graph models' own lane,
  // parallel to the tabular §11.3 chain above)
  const [gnnSource, setGnnSource] = useState<"synthetic" | "inline">("synthetic");
  const [gnnSyntheticN, setGnnSyntheticN] = useState(18);
  const [gnnSeed, setGnnSeed] = useState(11);
  const [gnnGraphsText, setGnnGraphsText] = useState("");
  const [gnnGraphsError, setGnnGraphsError] = useState<string | null>(null);
  const [gnnVocab, setGnnVocab] = useState<NetworkCatalogGnn | null>(null);
  const [gnnConv, setGnnConv] = useState<GnnConv>("gcn");
  const [gnnPool, setGnnPool] = useState<GnnPool>("mean");
  const [gnnHidden, setGnnHidden] = useState(16);
  const [gnnLayers, setGnnLayers] = useState(2);
  const [gnnEpochs, setGnnEpochs] = useState(120);
  const [gnnLr, setGnnLr] = useState(0.08);
  const [gnnWeightDecay, setGnnWeightDecay] = useState(0);
  const [gnnHeads, setGnnHeads] = useState(1);
  const [gnnRatio, setGnnRatio] = useState(0.5);
  const [gnnTrainJobId, setGnnTrainJobId] = useState<string | null>(null);
  const [gnnTrainError, setGnnTrainError] = useState<string | null>(null);
  const [gnnTrainBusy, setGnnTrainBusy] = useState(false);
  const [gnnTrainResult, setGnnTrainResult] = useState<GnnTrainResult | null>(null);
  const [gnnPredictText, setGnnPredictText] = useState("");
  const [gnnPredictError, setGnnPredictError] = useState<string | null>(null);
  const [gnnPredictProba, setGnnPredictProba] = useState(true);
  const [gnnPredictBusy, setGnnPredictBusy] = useState(false);
  const [gnnPredictResult, setGnnPredictResult] = useState<GnnPredictResponse | null>(null);

  // DL-2: the GNN lane's edge-attribution card — the explainability
  // state (the same inline-graphs paste lane the predict card rides)
  const [gnnExplainText, setGnnExplainText] = useState("");
  const [gnnExplainMethod, setGnnExplainMethod] = useState<
    "gnnexplainer" | "pgexplainer" | "attention" | "subgraphx"
  >("gnnexplainer");
  const [gnnExplainTopK, setGnnExplainTopK] = useState(8);
  const [gnnExplainSeed, setGnnExplainSeed] = useState(0);
  const [gnnExplainItersText, setGnnExplainItersText] = useState("");
  const [gnnExplainTargetText, setGnnExplainTargetText] = useState("");
  const [gnnExplainLabelsText, setGnnExplainLabelsText] = useState("");
  const [gnnExplainBusy, setGnnExplainBusy] = useState(false);
  const [gnnExplainError, setGnnExplainError] = useState<string | null>(null);
  const [gnnExplainResult, setGnnExplainResult] = useState<GnnExplainResult | null>(null);

  // the sequence-CNN lane (part18 §5.2 — the convolutional lane over
  // 3-D sequences or the backend's motif fixture, its OWN predict path)
  const [cnnSource, setCnnSource] = useState<"synthetic" | "inline">("synthetic");
  const [cnnSyntheticN, setCnnSyntheticN] = useState(40);
  const [cnnSeed, setCnnSeed] = useState(0);
  const [cnnTask, setCnnTask] = useState<"classification" | "regression">("classification");
  const [cnnChannels, setCnnChannels] = useState(8);
  const [cnnKernel, setCnnKernel] = useState(3);
  const [cnnLayers, setCnnLayers] = useState(2);
  const [cnnEpochs, setCnnEpochs] = useState(25);
  const [cnnLr, setCnnLr] = useState(3e-3);
  const [cnnInlineText, setCnnInlineText] = useState("");
  const [cnnInlineError, setCnnInlineError] = useState<string | null>(null);
  const [cnnTrainJobId, setCnnTrainJobId] = useState<string | null>(null);
  const [cnnTrainError, setCnnTrainError] = useState<string | null>(null);
  const [cnnTrainBusy, setCnnTrainBusy] = useState(false);
  const [cnnTrainResult, setCnnTrainResult] = useState<CnnTrainResult | null>(null);
  const [cnnPredictText, setCnnPredictText] = useState("");
  const [cnnPredictError, setCnnPredictError] = useState<string | null>(null);
  const [cnnPredictProba, setCnnPredictProba] = useState(true);
  const [cnnPredictBusy, setCnnPredictBusy] = useState(false);
  const [cnnPredictResult, setCnnPredictResult] = useState<CnnPredictResponse | null>(null);

  // the tabular-autoencoder lane (part18 §5.5 — the representation /
  // reconstruction / anomaly lane over the selected dataset)
  const [aeLatentDim, setAeLatentDim] = useState(2);
  const [aeHiddenText, setAeHiddenText] = useState("[16]");
  const [aeEpochs, setAeEpochs] = useState(40);
  const [aeTrainJobId, setAeTrainJobId] = useState<string | null>(null);
  const [aeTrainError, setAeTrainError] = useState<string | null>(null);
  const [aeTrainBusy, setAeTrainBusy] = useState(false);
  const [aeTrainResult, setAeTrainResult] = useState<AutoencoderTrainResult | null>(null);
  const [aeEncodeBusy, setAeEncodeBusy] = useState(false);
  const [aeEncodeError, setAeEncodeError] = useState<string | null>(null);
  const [aeEncodeResult, setAeEncodeResult] = useState<AutoencoderEncodeResponse | null>(null);

  // the D-MPNN lane (DL-4 — the roadmap's row 16: the molecular
  // property predictor over a registered dataset's own SMILES column;
  // its own dataset pick so the tabular chain's selection stands alone)
  const [mpnnDatasetId, setMpnnDatasetId] = useState<string | null>(null);
  const [mpnnView, setMpnnView] = useState<DatasetView | null>(null);
  const [mpnnViewError, setMpnnViewError] = useState<string | null>(null);
  const [mpnnSmilesColumn, setMpnnSmilesColumn] = useState<string>("");
  const [mpnnHidden, setMpnnHidden] = useState(32);
  const [mpnnDepth, setMpnnDepth] = useState(3);
  const [mpnnEpochs, setMpnnEpochs] = useState(200);
  const [mpnnLr, setMpnnLr] = useState(0.02);
  const [mpnnSeed, setMpnnSeed] = useState(0);
  const [mpnnTrainBusy, setMpnnTrainBusy] = useState(false);
  const [mpnnTrainJobId, setMpnnTrainJobId] = useState<string | null>(null);
  const [mpnnTrainError, setMpnnTrainError] = useState<string | null>(null);
  const [mpnnTrainResult, setMpnnTrainResult] = useState<MpnnTrainResult | null>(null);
  const [mpnnPredictText, setMpnnPredictText] = useState("");
  const [mpnnPredictBusy, setMpnnPredictBusy] = useState(false);
  const [mpnnPredictError, setMpnnPredictError] = useState<string | null>(null);
  const [mpnnPredictResult, setMpnnPredictResult] = useState<MpnnPredictResponse | null>(null);

  // the tabular Transformer's architecture controls (part18 §5.4 — the
  // family rides the SAME tabular train lane, its own keys compose here)
  const [ttrDModel, setTtrDModel] = useState(32);
  const [ttrHeads, setTtrHeads] = useState(4);
  const [ttrBlocks, setTtrBlocks] = useState(2);
  const [ttrFeedforward, setTtrFeedforward] = useState(64);
  // the tabular Transformer rides the same lane with its OWN architecture
  // keys — the Configure Model stage swaps its controls on this flag
  const isTransformerNetwork = selectedNetwork.startsWith("tabular_transformer");

  const datasetTask = selected?.task;
  const selectedTask: "classification" | "regression" | null =
    datasetTask === "classification" || datasetTask === "regression"
      ? datasetTask
      : null;

  const refreshRegistry = useCallback(async () => {
    try {
      const response = await datasetsApi.list();
      setDatasets(response.datasets);
      setRegistryError(null);
    } catch (error) {
      setRegistryError(describeError(error));
    }
  }, []);

  useEffect(() => {
    void refreshRegistry();
  }, [refreshRegistry]);

  // stage 4: the live network catalog (one fetch — the signature
  // defaults are the backend's own, never re-declared here; since
  // part13 Phase 5 the same response carries the live GNN vocabulary)
  useEffect(() => {
    let cancelled = false;
    dlApi
      .networks()
      .then((response) => {
        if (!cancelled) {
          setNetworks(response.networks);
          setGnnVocab(response.gnn);
          setCatalogError(null);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setCatalogError(describeError(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // part26 R16 — the measured compute-device capability, once (the
  // same one-shot pattern the catalog fetch rides): the honest
  // evidence for the device selector. A failed fetch is an honest
  // NOTE, never a blocked page.
  useEffect(() => {
    let cancelled = false;
    systemApi
      .computeDevices()
      .then((report) => {
        if (!cancelled) {
          setComputeReport(report);
          setComputeError(null);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setComputeReport(null);
          setComputeError(describeError(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the R16 device selector's own honest surfaces: the option list
  // BUILT from the measured report (a CUDA-less host yields auto+cpu
  // — no cuda row at all), and the report's own words as the note
  // (or the fetch failure's, never a page-side invention)
  const deviceOptions = useMemo<readonly DeviceOption[]>(() => {
    if (computeReport !== null) {
      return dlDeviceOptions(computeReport);
    }
    // pending or failed: only the tokens safe without a measurement
    // — cuda is never offered unverified
    return unmeasuredDlDeviceOptions();
  }, [computeReport]);

  const deviceNote = useMemo<string | null>(() => {
    if (computeError !== null) {
      return (
        `Capability report unavailable (${computeError}) — only auto and ` +
        "cpu are offered; cuda is never offered unverified. The train " +
        "answer's device_used reports the device that actually ran."
      );
    }
    if (computeReport === null) {
      return null;
    }
    return computeReport.computeDevices.dl.reason;
  }, [computeReport, computeError]);

  const selectDataset = useCallback(async (datasetId: string) => {
    setSelectedId(datasetId);
    setSelectionError(null);
    // dataset-bound stage state resets with the selection
    setTrainedModel(null);
    setTrainJobId(null);
    setTrainError(null);
    setMetricsPoints([]);
    setMonitorError(null);
    setPredictResult(null);
    setPredictError(null);
    setFigureArtifact(null);
    setFigureError(null);
    setFigureDigestStatus(null);
    setCheckpointArtifact(null);
    setCheckpointError(null);
    setCheckpointDigestStatus(null);
    setExportArtifact(null);
    setDigestStatus(null);
    setSelectedNetwork("");
    try {
      const view = await datasetsApi.view(datasetId);
      setSelected(view);
    } catch (error) {
      setSelected(null);
      setSelectionError(describeError(error));
    }
  }, []);

  // stage 7: the assembled hyperparameters (the page's controls →
  // the backend's own vocabulary, validated before any request)
  const buildHyperparams = useCallback(():
    Record<string, unknown> | null => {
    let hiddenLayers: number[] | null = null;
    try {
      hiddenLayers = validateHiddenLayers(hiddenLayersText);
      setHiddenLayersError(null);
    } catch (error) {
      setHiddenLayersError(
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
    if (hiddenLayers === null && hiddenLayersText.trim() !== "") {
      return null;
    }
    const params: Record<string, unknown> = {
      epochs,
      batch_size: batchSize,
      learning_rate: learningRate,
      weight_decay: weightDecay,
      patience,
      val_split: valSplit,
      random_state: randomState,
      device,
    };
    // part18 §5.4 — the tabular Transformer family rides the same lane
    // with its OWN architecture keys (d_model/heads/n_blocks/
    // dim_feedforward); the MLP-only keys never ride its requests (the
    // backend validates per-network and 422s an unknown key honestly)
    if (selectedNetwork.startsWith("tabular_transformer")) {
      params["d_model"] = ttrDModel;
      params["heads"] = ttrHeads;
      params["n_blocks"] = ttrBlocks;
      params["dim_feedforward"] = ttrFeedforward;
      return params;
    }
    if (hiddenLayers !== null) {
      params["hidden_layers"] = hiddenLayers;
    }
    // the architecture overrides ride the same dict the backend
    // validates (dropout/activation/batchnorm ARE the Configure
    // Model stage's controls)
    params["dropout"] = dropout;
    params["activation"] = activation;
    params["batchnorm"] = batchnorm;
    return params;
  }, [
    hiddenLayersText,
    epochs,
    batchSize,
    learningRate,
    weightDecay,
    patience,
    valSplit,
    randomState,
    device,
    dropout,
    activation,
    batchnorm,
    selectedNetwork,
    ttrDModel,
    ttrHeads,
    ttrBlocks,
    ttrFeedforward,
  ]);

  // stage 7: train (job mode — the backend's default lane); with the
  // DL-1 search lane armed, the SAME route rides `tune: true` with
  // the parsed search block (the client pre-flight above mirrors the
  // route's own contract so a doomed search is refused here)
  const handleTrain = useCallback(async () => {
    if (selectedId === null || selectedNetwork === "") {
      return;
    }
    let hyperparams: Record<string, unknown> | null = null;
    try {
      hyperparams = buildHyperparams();
      if (hyperparams === null) {
        return;
      }
      setHiddenLayersError(null);
    } catch (error) {
      setHiddenLayersError(
        error instanceof Error ? error.message : String(error),
      );
      return;
    }
    let tune: DLTrainOptionsTune | null = null;
    if (tuneEnabled) {
      try {
        const search = parseTuneSearch(tuneSearchText);
        tune = {
          search,
          nTrials: tuneNTrials,
          sampler: tuneSampler,
          seed: tuneSeed,
        };
      } catch (error) {
        setTrainError(
          error instanceof Error ? error.message : String(error),
        );
        return;
      }
    }
    setTrainBusy(true);
    setTrainError(null);
    setTrainJobId(null);
    setTrainedModel(null);
    setTuneResult(null);
    setMetricsPoints([]);
    setMonitorError(null);
    try {
      const response = await dlApi.train({
        datasetId: selectedId,
        network: selectedNetwork,
        hyperparams,
        tune,
        mode: "job",
      });
      if (response.mode === "job") {
        setTrainJobId(response.job.job_id);
      }
    } catch (error) {
      setTrainError(describeError(error));
    } finally {
      setTrainBusy(false);
    }
  }, [selectedId, selectedNetwork, buildHyperparams, tuneEnabled, tuneSearchText, tuneNTrials, tuneSampler, tuneSeed]);

  // the train job's result IS `{model: DLModelView}` on the
  // fixed-config lane and `{model, tune}` on the DL-1 search lane —
  // the authoritative REST relay, parsed at runtime
  const handleTrainResult = useCallback((result: unknown) => {
    try {
      const parsed = parseDLTuneResult(result, "dl train result");
      setTrainedModel(parsed.model);
      setTuneResult(parsed.tune);
    } catch (error) {
      setTrainError(describeError(error));
    }
  }, []);

  // stage 8: the Monitor — the REAL per-epoch telemetry envelopes
  // (training.metrics / training.progress) for THIS train job, on the
  // live WS bus; a malformed envelope counts, it is never faked
  useEffect(() => {
    if (trainJobId === null) {
      return;
    }
    const stream = getEventStream();
    const unsubscribe = stream.subscribe((envelope) => {
      if (envelope.job_id !== trainJobId) {
        return;
      }
      if (envelope.event_type === "training.metrics") {
        try {
          const point = parseTrainingMetricsPayload(
            envelope.payload,
            "training.metrics",
          );
          // r762 — capped to the last 400 points (a 200-epoch run's
          // plotting tail at 2 points per epoch): the loss-curve chart
          // re-renders per envelope, so the unbounded array was pure
          // growth with an ever-larger re-render — the freeze class
          setMetricsPoints((prev) => [...prev, point].slice(-400));
        } catch (error) {
          setMonitorError(describeError(error));
        }
      }
    });
    return unsubscribe;
  }, [trainJobId]);

  // stage 9: predict (dataset mode, sync — the SINGLE session
  // prediction path; a model without predict_proba answers the
  // backend's own 422, surfaced verbatim, no invented probabilities).
  // Imported models have no claimed training dataset; the user's
  // current dataset selection takes precedence, with the training
  // dataset retained only as the fallback for models trained here.
  const predictDatasetId = selectedId ?? trainedModel?.dataset_id ?? null;
  const handlePredict = useCallback(async () => {
    if (trainedModel === null || predictDatasetId === null) {
      return;
    }
    setPredictBusy(true);
    setPredictError(null);
    setPredictResult(null);
    try {
      setPredictResult(
        await mlApi.predict({
          modelId: trainedModel.model_id,
          datasetId: predictDatasetId,
          predictProba,
        }),
      );
    } catch (error) {
      setPredictError(describeError(error));
    } finally {
      setPredictBusy(false);
    }
  }, [trainedModel, predictDatasetId, predictProba]);

  // the shared digest-verified download lane (the artifacts client's
  // own raw lane — reused by the figure, the checkpoint and the export)
  const verifiedDownload = useCallback(
    async (artifact: ArtifactView): Promise<string> => {
      const download = await artifactsApi.download(artifact.artifact_id);
      let status: string;
      if (download.digest_verified === true) {
        status = `digest verified: ${download.actual_sha256?.slice(0, 16)}…`;
      } else if (download.digest_verified === null) {
        status =
          "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received";
      } else {
        status =
          "DIGEST MISMATCH — the downloaded bytes differ from the route's promise";
      }
      // part30 Phase 5 — the view-first trusted name + the format
      // signature verification ride saveDownloadedBlob itself
      await saveDownloadedBlob(download, download.filename, artifact);
      return status;
    },
    [],
  );

  // stage 10: the loss-curve figure artifact (the REAL §17 export
  // stack — the telemetry the Monitor actually accumulated)
  const handleFigure = useCallback(async () => {
    setFigureBusy(true);
    setFigureError(null);
    setFigureArtifact(null);
    setFigureDigestStatus(null);
    try {
      const trainLoss = metricsPoints.map((p) => p.train_loss);
      const valLoss = metricsPoints.map((p) => p.val_loss);
      setFigureArtifact(
        await dlApi.lossCurveFigure({
          trainLoss,
          valLoss,
          format: figureFormat,
        }),
      );
    } catch (error) {
      setFigureError(describeError(error));
    } finally {
      setFigureBusy(false);
    }
  }, [metricsPoints, figureFormat]);

  const handleFigureDownload = useCallback(async () => {
    if (figureArtifact === null) {
      return;
    }
    setFigureDigestStatus(null);
    try {
      setFigureDigestStatus(await verifiedDownload(figureArtifact));
    } catch (error) {
      setFigureDigestStatus(describeError(error));
    }
  }, [figureArtifact, verifiedDownload]);

  // stage 11a: the checkpoint (the joblib bundle + metadata sidecar)
  const handleSaveCheckpoint = useCallback(async () => {
    if (trainedModel === null) {
      return;
    }
    setCheckpointBusy(true);
    setCheckpointError(null);
    setCheckpointArtifact(null);
    setCheckpointDigestStatus(null);
    try {
      // the metrics the checkpoint's sidecar carries: the best
      // validation loss the Monitor actually saw (never invented)
      const bestVals = metricsPoints
        .map((p) => p.best_val)
        .filter((v): v is number => v !== null && Number.isFinite(v));
      const metrics: Record<string, unknown> =
        bestVals.length > 0 ? { best_val_loss: Math.min(...bestVals) } : {};
      setCheckpointArtifact(
        await dlApi.saveCheckpoint(trainedModel.model_id, metrics),
      );
    } catch (error) {
      setCheckpointError(describeError(error));
    } finally {
      setCheckpointBusy(false);
    }
  }, [trainedModel, metricsPoints]);

  const handleCheckpointDownload = useCallback(async () => {
    if (checkpointArtifact === null) {
      return;
    }
    setCheckpointDigestStatus(null);
    try {
      setCheckpointDigestStatus(await verifiedDownload(checkpointArtifact));
    } catch (error) {
      setCheckpointDigestStatus(describeError(error));
    }
  }, [checkpointArtifact, verifiedDownload]);

  // stage 11b: the predictions export over the LAST predictions block.
  // r734 (part31 §4.8): the ONE-CLICK flow -- the export registers the
  // table artifact AND immediately invokes the verified save lane (a
  // digest mismatch refuses the write; a cancelled dialog resolves
  // neutral and the artifact stays registered for the retry button).
  const handleExport = useCallback(async () => {
    if (predictResult === null) {
      return;
    }
    setExportBusy(true);
    setExportError(null);
    setExportArtifact(null);
    setExportSaveOutcome(null);
    setDigestStatus(null);
    try {
      const built = exportSource === "evaluation"
        ? buildEvaluationExportRows(predictResult)
        : buildPredictionExportRows(predictResult);
      if (built.rows.length > TABLE_EXPORT_MAX_ROWS) {
        throw new Error(
          `the export set carries ${built.rows.length} rows; the table export route's own cap is ${TABLE_EXPORT_MAX_ROWS}`,
        );
      }
      if (built.rows.length === 0) {
        throw new Error(
          exportSource === "evaluation"
            ? "the evaluation block carries no rows to export (dataset-mode answers only)"
            : "the prediction block carries no rows to export",
        );
      }
      const request: VisualizationTableRequest = {
        rows: built.rows,
        format: exportFormat,
        filename: exportSource === "evaluation" ? "dl-evaluation-sample" : "dl-predictions",
      };
      const raw = await api.post<Record<string, unknown>>(
        "/api/v1/visualization/table",
        request,
      );
      const artifact = raw["artifact"];
      const parsed =
        typeof artifact === "object" && artifact !== null
          ? parseArtifactView(artifact, "export artifact")
          : null;
      setExportArtifact(parsed);
      if (parsed !== null) {
        // the immediate save -- the full view+download+verify+save
        // contract (a digest mismatch refuses the write; a cancelled
        // dialog resolves neutral)
        const outcome = await saveArtifact({
          artifact_id: parsed.artifact_id,
          filename: parsed.filename,
          sha256: parsed.sha256,
        });
        setExportSaveOutcome(outcome);
        setDigestStatus(
          outcome.digest_verified === true
            ? `digest verified: ${outcome.actual_sha256?.slice(0, 16)}…`
            : outcome.digest_verified === null
              ? "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received"
              : "DIGEST MISMATCH — the downloaded bytes differ from the route's promise",
        );
      }
    } catch (error) {
      setExportError(describeError(error));
    } finally {
      setExportBusy(false);
    }
  }, [predictResult, exportFormat, exportSource]);

  const handleDownload = useCallback(async () => {
    if (exportArtifact === null) {
      return;
    }
    setDigestStatus(null);
    try {
      setDigestStatus(await verifiedDownload(exportArtifact));
    } catch (error) {
      setDigestStatus(describeError(error));
    }
  }, [exportArtifact, verifiedDownload]);

  // stage 11c: the efficiency lab (DL-3 — the roadmap's row 15).
  // The honest pre-flight mirrors the route's own guards: the prune
  // lane's level must PARSE and land in [0, 1) (never a silent
  // default), the quantize lanes never carry one; only then does the
  // request ride.  The report renders per-layer with the mode's own
  // fields, and the artifact downloads through the same
  // digest-verified lane every other artifact rides.
  const handleEfficiency = useCallback(async () => {
    if (trainedModel === null) {
      return;
    }
    let level: number | null = null;
    if (efficiencyMode === "prune") {
      const parsed = Number(efficiencyLevelText);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed >= 1) {
        setEfficiencyError(
          `the prune lane's level must land in [0, 1) — "${efficiencyLevelText}" does not parse there`,
        );
        return;
      }
      level = parsed;
    }
    setEfficiencyBusy(true);
    setEfficiencyError(null);
    setEfficiencyResult(null);
    setEfficiencyDigestStatus(null);
    try {
      const result = await dlApi.efficiency({
        modelId: trainedModel.model_id,
        mode: efficiencyMode,
        level,
        scope: efficiencyScope,
        artifact: true,
      });
      setEfficiencyResult(result);
    } catch (error) {
      setEfficiencyError(describeError(error));
    } finally {
      setEfficiencyBusy(false);
    }
  }, [trainedModel, efficiencyMode, efficiencyLevelText, efficiencyScope]);

  const handleEfficiencyDownload = useCallback(async () => {
    const artifact = efficiencyResult?.artifact ?? null;
    if (artifact === null) {
      return;
    }
    setEfficiencyDigestStatus(null);
    try {
      setEfficiencyDigestStatus(await verifiedDownload(artifact));
    } catch (error) {
      setEfficiencyDigestStatus(describeError(error));
    }
  }, [efficiencyResult, verifiedDownload]);

  // the GNN lane's train (job mode — the graph trainer's own lane):
  // the inline block parses + validates client-side BEFORE any
  // request; the synthetic fixture rides the backend's own generator
  const handleGnnTrain = useCallback(async () => {
    setGnnTrainBusy(true);
    setGnnTrainError(null);
    setGnnTrainJobId(null);
    setGnnTrainResult(null);
    try {
      let inline: GnnInlineSource | null = null;
      if (gnnSource === "inline") {
        inline = parseGnnInlineGraphs(gnnGraphsText);
        if (inline === null) {
          throw new Error(
            "the inline source needs a graphs block — {\"graphs\": " +
              '[{"x": [[…]], "edge_index": [[…], […]}], "labels": […]}',
          );
        }
        setGnnGraphsError(null);
      }
      const response = await dlApi.gnnTrain({
        syntheticN: gnnSource === "synthetic" ? gnnSyntheticN : undefined,
        seed: gnnSeed,
        inline,
        conv: gnnConv,
        pool: gnnPool,
        hidden: gnnHidden,
        layers: gnnLayers,
        lr: gnnLr,
        epochs: gnnEpochs,
        weightDecay: gnnWeightDecay,
        heads: gnnHeads,
        ratio: gnnRatio,
        mode: "job",
      });
      if (response.mode === "job") {
        setGnnTrainJobId(response.job.job_id);
      }
    } catch (error) {
      setGnnTrainError(describeError(error));
    } finally {
      setGnnTrainBusy(false);
    }
  }, [
    gnnSource,
    gnnSyntheticN,
    gnnSeed,
    gnnGraphsText,
    gnnConv,
    gnnPool,
    gnnHidden,
    gnnLayers,
    gnnLr,
    gnnEpochs,
    gnnWeightDecay,
    gnnHeads,
    gnnRatio,
  ]);

  // the gnn-train job's COMPLETED result is the full train body —
  // the authoritative REST relay, parsed at runtime
  const handleGnnTrainResult = useCallback((result: unknown) => {
    try {
      setGnnTrainResult(parseGnnTrainResult(result, "dl gnn-train result"));
    } catch (error) {
      setGnnTrainError(describeError(error));
    }
  }, []);

  // the GNN lane's predict — the graph models' OWN prediction path
  // (never the tabular /ml/predict, which refuses graph models)
  const handleGnnPredict = useCallback(async () => {
    if (gnnTrainResult === null) {
      return;
    }
    setGnnPredictBusy(true);
    setGnnPredictError(null);
    setGnnPredictResult(null);
    try {
      const inline = parseGnnInlineGraphs(gnnPredictText, "predict");
      if (inline === null) {
        throw new Error(
          "the predict lane needs an inline graphs block — the same " +
            '{"graphs": […]} JSON the train lane accepts',
        );
      }
      setGnnPredictResult(
        await dlApi.gnnPredict({
          modelId: gnnTrainResult.model.model_id,
          graphs: inline.graphs,
          probabilities: gnnPredictProba,
        }),
      );
    } catch (error) {
      setGnnPredictError(describeError(error));
    } finally {
      setGnnPredictBusy(false);
    }
  }, [gnnTrainResult, gnnPredictText, gnnPredictProba]);

  // DL-4: the D-MPNN lane's own dataset pick — the molecular lane
  // reads a registered dataset's own SMILES column (its own selection
  // so the tabular chain's selected dataset stands untouched)
  const handleMpnnDatasetPick = useCallback(async (datasetId: string) => {
    setMpnnDatasetId(datasetId);
    setMpnnView(null);
    setMpnnViewError(null);
    setMpnnSmilesColumn("");
    try {
      const view = await datasetsApi.view(datasetId);
      setMpnnView(view);
    } catch (error) {
      setMpnnViewError(describeError(error));
    }
  }, []);

  // DL-4: the D-MPNN train — the REAL numpy chemprop-style engine
  // over the dataset's own SMILES column (job mode with HONEST
  // stage-level telemetry; the held-out carve rides the result)
  const handleMpnnTrain = useCallback(async () => {
    if (mpnnDatasetId === null || mpnnSmilesColumn === "") {
      return;
    }
    setMpnnTrainBusy(true);
    setMpnnTrainError(null);
    setMpnnTrainJobId(null);
    setMpnnTrainResult(null);
    try {
      const response = await dlApi.mpnnTrain({
        datasetId: mpnnDatasetId,
        smilesColumn: mpnnSmilesColumn,
        hiddenSize: mpnnHidden,
        depth: mpnnDepth,
        epochs: mpnnEpochs,
        lr: mpnnLr,
        seed: mpnnSeed,
        mode: "job",
      });
      if (response.mode === "job") {
        setMpnnTrainJobId(response.job.job_id);
      }
    } catch (error) {
      setMpnnTrainError(describeError(error));
    } finally {
      setMpnnTrainBusy(false);
    }
  }, [mpnnDatasetId, mpnnSmilesColumn, mpnnHidden, mpnnDepth, mpnnEpochs, mpnnLr, mpnnSeed]);

  // the mpnn-train job's COMPLETED result is the full train body —
  // the authoritative REST relay, parsed at runtime
  const handleMpnnTrainResult = useCallback((result: unknown) => {
    try {
      setMpnnTrainResult(parseMpnnTrainResult(result, "dl mpnn-train result"));
    } catch (error) {
      setMpnnTrainError(describeError(error));
    }
  }, []);

  // DL-4: the molecular models' OWN prediction path over raw SMILES
  // (one per line; the honest pre-flight: the block needs at least
  // one non-empty line before any request rides)
  const handleMpnnPredict = useCallback(async () => {
    if (mpnnTrainResult === null) {
      return;
    }
    setMpnnPredictBusy(true);
    setMpnnPredictError(null);
    setMpnnPredictResult(null);
    try {
      const smiles = mpnnPredictText
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      if (smiles.length === 0) {
        throw new Error(
          "the predict lane needs at least one SMILES line — one per row",
        );
      }
      setMpnnPredictResult(
        await dlApi.mpnnPredict({
          modelId: mpnnTrainResult.model.model_id,
          smiles,
        }),
      );
    } catch (error) {
      setMpnnPredictError(describeError(error));
    } finally {
      setMpnnPredictBusy(false);
    }
  }, [mpnnTrainResult, mpnnPredictText]);

  // DL-2: the edge-attribution lane — the same inline-graphs paste
  // the predict card rides, through the gnnxai engine; the
  // pre-flight mirrors the route's own contract (labels ride the
  // pgexplainer lane only, one label per graph, the iters knob on
  // the optimizer explainers only) so a doomed request is refused
  // here, honestly, never fired
  const handleGnnExplain = useCallback(async () => {
    if (gnnTrainResult === null) {
      return;
    }
    setGnnExplainBusy(true);
    setGnnExplainError(null);
    setGnnExplainResult(null);
    try {
      const parsed = parseGnnInlineGraphs(gnnExplainText, "predict");
      if (parsed === null || parsed.graphs.length === 0) {
        throw new Error(
          'the explain lane needs a graphs block — {"graphs": [...]} ' +
            "(the same shape the predict card rides, no labels)",
        );
      }
      let labels: number[] | null = null;
      const labelsTrimmed = gnnExplainLabelsText.trim();
      if (labelsTrimmed !== "") {
        if (gnnExplainMethod !== "pgexplainer") {
          throw new Error(
            "labels ride the pgexplainer lane only (its scorer trains " +
              "over the request's own labeled graphs)",
          );
        }
        let parsedLabels: unknown;
        try {
          parsedLabels = JSON.parse(labelsTrimmed);
        } catch (error) {
          throw new Error(
            `the labels block is not valid JSON — ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
        if (
          !Array.isArray(parsedLabels) ||
          parsedLabels.some(
            (label) =>
              typeof label !== "number" || !Number.isInteger(label),
          )
        ) {
          throw new Error(
            "the labels block must be a JSON list of integers",
          );
        }
        labels = parsedLabels as number[];
        if (labels.length !== parsed.graphs.length) {
          throw new Error(
            `labels carries ${labels.length} entries for ` +
              `${parsed.graphs.length} graphs — exactly one per graph`,
          );
        }
      }
      const itersText = gnnExplainItersText.trim();
      let iters: number | null = null;
      if (itersText !== "") {
        if (
          gnnExplainMethod !== "gnnexplainer" &&
          gnnExplainMethod !== "pgexplainer"
        ) {
          throw new Error(
            "the iters knob rides the optimizer explainers only " +
              "(gnnexplainer/pgexplainer); subgraphx/attention carry " +
              "their own sampling scales",
          );
        }
        iters = Number(itersText);
        if (!Number.isInteger(iters) || (iters ?? 0) < 10 || (iters ?? 0) > 2000) {
          throw new Error(
            "iters must be an integer in [10, 2000] (the route's own bound)",
          );
        }
      }
      const targetText = gnnExplainTargetText.trim();
      let target: number | null = null;
      if (targetText !== "") {
        target = Number(targetText);
        if (!Number.isInteger(target) || target < 0) {
          throw new Error(
            "the target class must be a non-negative integer (the model's own class index)",
          );
        }
      }
      const response = await dlApi.gnnExplain({
        modelId: gnnTrainResult.model.model_id,
        graphs: parsed.graphs,
        method: gnnExplainMethod,
        topK: gnnExplainTopK,
        seed: gnnExplainSeed,
        target,
        labels,
        iters,
      });
      setGnnExplainResult(response);
    } catch (error) {
      setGnnExplainError(describeError(error));
    } finally {
      setGnnExplainBusy(false);
    }
  }, [
    gnnTrainResult,
    gnnExplainText,
    gnnExplainMethod,
    gnnExplainTopK,
    gnnExplainSeed,
    gnnExplainItersText,
    gnnExplainTargetText,
    gnnExplainLabelsText,
  ]);

  // the sequence-CNN lane's train (job mode — the estimator's own
  // on_epoch drives the per-epoch training.metrics stream)
  const handleCnnTrain = useCallback(async () => {
    setCnnTrainBusy(true);
    setCnnTrainError(null);
    setCnnTrainJobId(null);
    setCnnTrainResult(null);
    setCnnInlineError(null);
    try {
      let inline: { sequences: (number[][])[]; labels: number[] } | undefined;
      if (cnnSource === "inline") {
        inline = parseCnnInlineSequences(cnnInlineText, "train");
        if (inline === undefined) {
          throw new Error(
            "the inline lane needs a sequences block — " +
              '{"sequences": [[[…steps…], …], …], "labels": [...]}',
          );
        }
      }
      const response = await dlApi.cnnTrain({
        syntheticN: cnnSource === "synthetic" ? cnnSyntheticN : undefined,
        seed: cnnSeed,
        inline,
        task: cnnTask,
        channels: cnnChannels,
        kernel: cnnKernel,
        nLayers: cnnLayers,
        epochs: cnnEpochs,
        batchSize: 32,
        learningRate: cnnLr,
        weightDecay: 1e-4,
        patience: 15,
        valSplit: 0.15,
        randomState: cnnSeed,
      });
      if (response.mode === "job") {
        setCnnTrainJobId(response.job.job_id);
      } else {
        setCnnTrainResult(response.result);
      }
    } catch (error) {
      setCnnTrainError(describeError(error));
      if (error instanceof Error && error.message.includes("inline")) {
        setCnnInlineError(error.message);
      }
    } finally {
      setCnnTrainBusy(false);
    }
  }, [
    cnnSource, cnnSyntheticN, cnnSeed, cnnTask, cnnChannels, cnnKernel,
    cnnLayers, cnnEpochs, cnnLr, cnnInlineText,
  ]);

  // the cnn-train job's COMPLETED result relays into the sequence
  // model card (the same one-DTO parser as the sync lane)
  const handleCnnTrainResult = useCallback((result: unknown) => {
    try {
      setCnnTrainResult(parseCnnTrainResult(result, "dl cnn-train result"));
    } catch (error) {
      setCnnTrainError(describeError(error));
    }
  }, []);

  // the CNN lane's predict — the sequence models' OWN prediction path
  // (never the tabular /ml/predict, which refuses sequence models)
  const handleCnnPredict = useCallback(async () => {
    if (cnnTrainResult === null) {
      return;
    }
    setCnnPredictBusy(true);
    setCnnPredictError(null);
    setCnnPredictResult(null);
    try {
      const sequences = parseCnnInlineSequences(cnnPredictText, "predict");
      if (sequences === undefined) {
        throw new Error(
          "the predict lane needs a sequences block — " +
            '{"sequences": [[[…steps…], …], …]}',
        );
      }
      setCnnPredictResult(
        await dlApi.cnnPredict({
          modelId: cnnTrainResult.model.model_id,
          sequences: sequences.sequences,
          probabilities: cnnPredictProba,
        }),
      );
    } catch (error) {
      setCnnPredictError(describeError(error));
    } finally {
      setCnnPredictBusy(false);
    }
  }, [cnnTrainResult, cnnPredictText, cnnPredictProba]);

  // the autoencoder lane's train (job mode over the SELECTED dataset)
  const handleAeTrain = useCallback(async () => {
    if (selectedId === null) {
      return;
    }
    let hidden: number[];
    try {
      hidden = parseAeHidden(aeHiddenText);
    } catch (error) {
      setAeTrainError(
        error instanceof Error ? error.message : String(error),
      );
      return;
    }
    setAeTrainBusy(true);
    setAeTrainError(null);
    setAeTrainJobId(null);
    setAeTrainResult(null);
    setAeEncodeResult(null);
    try {
      const response = await dlApi.autoencoderTrain({
        datasetId: selectedId,
        hiddenLayers: hidden,
        latentDim: aeLatentDim,
        epochs: aeEpochs,
        batchSize: 32,
        learningRate: 1e-3,
        weightDecay: 1e-4,
        patience: 15,
        valSplit: 0.15,
        randomState: 42,
      });
      if (response.mode === "job") {
        setAeTrainJobId(response.job.job_id);
      } else {
        setAeTrainResult(response.result);
      }
    } catch (error) {
      setAeTrainError(describeError(error));
    } finally {
      setAeTrainBusy(false);
    }
  }, [selectedId, aeHiddenText, aeLatentDim, aeEpochs]);

  // the autoencoder-train job's COMPLETED result relay
  const handleAeTrainResult = useCallback((result: unknown) => {
    try {
      setAeTrainResult(
        parseAutoencoderTrainResult(result, "dl autoencoder-train result"),
      );
    } catch (error) {
      setAeTrainError(describeError(error));
    }
  }, []);

  // the autoencoder's encode lane over the SAME selected dataset
  const handleAeEncode = useCallback(async () => {
    if (aeTrainResult === null || selectedId === null) {
      return;
    }
    setAeEncodeBusy(true);
    setAeEncodeError(null);
    try {
      setAeEncodeResult(
        await dlApi.autoencoderEncode({
          modelId: aeTrainResult.model.model_id,
          datasetId: selectedId,
          topK: 10,
        }),
      );
    } catch (error) {
      setAeEncodeError(describeError(error));
    } finally {
      setAeEncodeBusy(false);
    }
  }, [aeTrainResult, selectedId]);

  // the task gate: a network of the other task is disabled with the
  // backend's own reason (the honest 422 becomes a visible row)
  const networkRows = useMemo(
    () =>
      networks.map((entry) => ({
        entry,
        usable: selectedTask === null || entry.task === selectedTask,
      })),
    [networks, selectedTask],
  );

  const monitorStats = useMemo(() => {
    if (metricsPoints.length === 0) {
      return null;
    }
    const last = metricsPoints[metricsPoints.length - 1];
    if (last === undefined) {
      return null;
    }
    const bestVals = metricsPoints
      .map((p) => p.best_val)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const lastStale =
      metricsPoints.reduce((acc, p) => acc + (p.epoch === last.epoch ? p.stale : 0), 0);
    return {
      epochsSeen: metricsPoints.length,
      lastEpoch: last.epoch,
      totalEpochs: last.epochs,
      bestVal: bestVals.length > 0 ? Math.min(...bestVals) : null,
      stale: lastStale,
    };
  }, [metricsPoints]);

  const usableNetworks = networkRows.filter((row) => row.usable);
  const selectedEntry =
    networks.find((entry) => entry.network === selectedNetwork) ?? null;

  const dlStageResult = useMemo<StageResultPayload | null>(() => {
    const rows: StageResultRow[] = [];
    const figures: StageFigureItem[] = [];
    const artifacts: ArtifactView[] = [];
    let title: string | undefined;

    const historyPoints =
      trainedModel !== null ? dlHistoryPoints(trainedModel) : [];
    const historyTraces =
      historyPoints.length >= 2 ? dlLossTraces(historyPoints) : [];

    switch (stage) {
      case "select-dataset": {
        if (datasets.length === 0) return null;
        title = "Dataset registry";
        for (const ds of datasets) {
          rows.push({
            dataset_id: ds.dataset_id,
            name: ds.name,
            rows: ds.shape[0],
            columns: ds.shape[1],
            target: ds.target,
            task: ds.task,
            created_at: ds.created_at,
          });
        }
        break;
      }
      case "validate": {
        if (selected === null) return null;
        title = "Dataset validation";
        rows.push({
          dataset_id: selected.dataset_id,
          name: selected.name,
          rows: selected.shape[0],
          columns: selected.shape[1],
          target: selected.target,
          task: selected.task,
          n_features: selected.n_features,
          dropped_columns: selected.dropped_columns.join(", "),
          categorical_columns: selected.categorical_columns.join(", "),
        });
        break;
      }
      case "preprocess": {
        if (selected === null) return null;
        title = "Preprocessing policy";
        rows.push({
          dataset: selected.name,
          task: selected.task,
          n_features: selected.n_features,
          dropped_columns: selected.dropped_columns.join(", "),
          categorical_columns: selected.categorical_columns.join(", "),
          policy: "standardisation fitted on the training rows",
        });
        break;
      }
      case "select-architecture": {
        if (networkRows.length === 0) return null;
        title = "Torch architecture catalog";
        for (const { entry, usable } of networkRows) {
          rows.push({
            network: entry.network,
            class: entry.class,
            task: entry.task,
            engine: entry.engine,
            usable,
          });
        }
        break;
      }
      case "configure-model": {
        title = "Model configuration";
        rows.push({
          network: selectedNetwork === "" ? "default" : selectedNetwork,
          hidden_layers: hiddenLayersText.trim() === "" ? "default" : hiddenLayersText,
          dropout,
          activation,
          batchnorm,
          ttr_d_model: ttrDModel,
          ttr_n_heads: ttrHeads,
          ttr_n_blocks: ttrBlocks,
        });
        break;
      }
      case "configure-training": {
        title = "Training configuration";
        rows.push({
          epochs,
          batch_size: batchSize,
          learning_rate: learningRate,
          weight_decay: weightDecay,
          patience,
          val_split: valSplit,
          random_state: randomState,
          device,
        });
        break;
      }
      case "train": {
        if (trainedModel === null && tuneResult === null) return null;
        title = "Training result";
        if (trainedModel !== null) {
          rows.push({
            kind: "model",
            model_id: trainedModel.model_id,
            name: trainedModel.name,
            task: trainedModel.task,
            engine: trainedModel.engine,
            n_train_rows: trainedModel.n_train_rows,
            cv_mean: trainedModel.cv_mean,
            cv_std: trainedModel.cv_std,
            fit_seconds: trainedModel.fit_seconds,
          });
        }
        if (tuneResult !== null) {
          for (const trial of tuneResult.trials) {
            rows.push({
              kind: "tune_trial",
              trial: trial.number,
              value: trial.value,
              params: JSON.stringify(trial.params),
            });
          }
          const trialNumbers = tuneResult.trials.map((t) => t.number);
          const trialValues = tuneResult.trials.map((t) => t.value);
          if (trialNumbers.length > 0) {
            figures.push({
              id: "dl-tune-trials",
              label: "Tune trials",
              description: "The study's own trial values.",
              plotly: {
                data: [
                  {
                    type: "scatter",
                    mode: "markers+lines",
                    name: "trial value",
                    x: trialNumbers,
                    y: trialValues,
                    hovertemplate:
                      "trial %{x} · value %{y:.4g}<extra></extra>",
                    marker: { color: "var(--chart-1)", size: 6 },
                  },
                ],
                layout: {
                  xaxis: { title: { text: "trial" } },
                  yaxis: { title: { text: "value" } },
                },
              },
            });
          }
        }
        if (historyTraces.length > 0) {
          figures.push({
            id: "dl-loss-curve",
            label: "Training loss curve",
            description: "The fit's own per-epoch train and validation loss.",
            plotly: {
              data: historyTraces,
              layout: {
                xaxis: { title: { text: "epoch" } },
                yaxis: { title: { text: "loss" } },
              },
            },
          });
        }
        break;
      }
      case "monitor": {
        if (metricsPoints.length === 0) return null;
        title = "Training telemetry";
        for (const point of metricsPoints) {
          rows.push({
            epoch: point.epoch,
            epochs: point.epochs,
            train_loss: point.train_loss,
            val_loss: point.val_loss,
            best_val: point.best_val,
            stale: point.stale,
          });
        }
        if (metricsPoints.length >= 2) {
          figures.push({
            id: "dl-monitor-loss",
            label: "Live loss curve",
            description: "The real per-epoch telemetry points.",
            plotly: {
              data: dlLossTraces(metricsPoints),
              layout: {
                xaxis: { title: { text: "epoch" } },
                yaxis: { title: { text: "loss" } },
              },
            },
          });
        }
        break;
      }
      case "evaluate-predictions": {
        if (
          predictResult === null &&
          conformalStageResult === null &&
          sensitivityStageResult === null &&
          integratedGradientsStageResult === null &&
          crossValidationStageResult === null
        ) {
          return null;
        }
        title = "Evaluation and predictions";
        if (predictResult !== null) {
          rows.push(...dlPredictRows(predictResult));
          figures.push(...dlEvaluationFigures(predictResult));
        }
        for (const payload of [
          conformalStageResult,
          sensitivityStageResult,
          integratedGradientsStageResult,
          crossValidationStageResult,
        ]) {
          if (payload === null) continue;
          rows.push(...(payload.rows ?? []));
          figures.push(...(payload.figures ?? []));
          artifacts.push(...(payload.artifacts ?? []));
        }
        break;
      }
      case "visualize": {
        if (metricsPoints.length === 0 && figureArtifact === null) return null;
        title = "Visualize result";
        for (const point of metricsPoints) {
          rows.push({
            epoch: point.epoch,
            train_loss: point.train_loss,
            val_loss: point.val_loss,
            best_val: point.best_val,
          });
        }
        if (metricsPoints.length >= 2) {
          figures.push({
            id: "dl-visualize-loss",
            label: "Loss curve",
            description: "The per-epoch train and validation loss.",
            plotly: {
              data: dlLossTraces(metricsPoints),
              layout: {
                xaxis: { title: { text: "epoch" } },
                yaxis: { title: { text: "loss" } },
              },
            },
          });
        }
        if (figureArtifact !== null) {
          figures.push({
            id: "dl-figure-artifact",
            label: `${figureFormat} loss-curve figure`,
            artifact: figureArtifact,
          });
          artifacts.push(figureArtifact);
        }
        break;
      }
      case "save-checkpoint": {
        title = "Checkpoint and export";
        if (checkpointArtifact !== null) {
          rows.push({
            kind: "checkpoint",
            filename: checkpointArtifact.filename,
            content_type: checkpointArtifact.content_type,
            size_bytes: checkpointArtifact.size_bytes,
            sha256: checkpointArtifact.sha256,
          });
          artifacts.push(checkpointArtifact);
        }
        if (exportArtifact !== null) {
          rows.push({
            kind: "export",
            source: exportSource,
            format: exportFormat,
            filename: exportArtifact.filename,
            content_type: exportArtifact.content_type,
            size_bytes: exportArtifact.size_bytes,
            sha256: exportArtifact.sha256,
          });
          artifacts.push(exportArtifact);
        }
        if (efficiencyResult !== null) {
          rows.push({
            kind: "efficiency",
            network: efficiencyResult.network,
            efficiency_mode: efficiencyResult.efficiencyMode,
            n_weights: efficiencyResult.nWeights,
            method: efficiencyResult.method,
            bits_per_weight: efficiencyResult.bitsPerWeight,
            memory_savings: efficiencyResult.memorySavings,
            target_sparsity: efficiencyResult.targetSparsity,
            achieved_sparsity: efficiencyResult.achievedSparsity,
            n_zeroed: efficiencyResult.nZeroed,
            note: efficiencyResult.note,
          });
          if (efficiencyResult.artifact !== null) {
            artifacts.push(efficiencyResult.artifact);
          }
        }
        if (rows.length === 0 && artifacts.length === 0) return null;
        break;
      }
      case "graph-neural-network": {
        if (
          gnnTrainResult === null &&
          gnnPredictResult === null &&
          gnnExplainResult === null
        ) {
          return null;
        }
        title = "Graph neural network result";
        if (gnnTrainResult !== null) {
          rows.push({
            kind: "train",
            model_id: gnnTrainResult.model.model_id,
            name: gnnTrainResult.model.name,
            train_accuracy: gnnTrainResult.train_accuracy,
            n_graphs: gnnTrainResult.n_graphs,
            classes: gnnTrainResult.classes.join(", "),
            conv: gnnTrainResult.conv,
            pool: gnnTrainResult.pool,
            loss_history_tail: gnnTrainResult.loss_history_tail.join(", "),
          });
        }
        if (gnnPredictResult !== null) {
          gnnPredictResult.predictions.forEach((prediction, index) => {
            rows.push({
              kind: "prediction",
              model_id: gnnPredictResult.model_id,
              index,
              prediction,
              probabilities:
                gnnPredictResult.probabilities?.[index]?.join(", ") ?? null,
            });
          });
        }
        if (gnnExplainResult !== null) {
          for (const graph of gnnExplainResult.graphs) {
            rows.push({
              kind: "explain_graph",
              model_id: gnnExplainResult.model_id,
              index: graph.index,
              method: graph.method,
              n_nodes: graph.n_nodes,
              n_edges: graph.n_edges,
              target_class: graph.target_class,
              fidelity_plus: graph.fidelity_plus,
              fidelity_minus: graph.fidelity_minus,
              sparsity: graph.sparsity,
              top_edges: graph.top_edges.join(","),
            });
            figures.push({
              id: `dl-gnn-explain-${graph.index}`,
              label: `Explained graph ${graph.index}`,
              description:
                "The sized-edge scatter over the backend's own node layout.",
              plotly: {
                data: buildGnnExplainTraces(graph),
                layout: {
                  showlegend: false,
                  margin: { t: 8, r: 8, b: 8, l: 8 },
                  xaxis: { zeroline: false, showgrid: false },
                  yaxis: {
                    zeroline: false,
                    showgrid: false,
                    scaleanchor: "x",
                  },
                },
              },
            });
          }
        }
        break;
      }
      case "directed-mpnn": {
        if (mpnnTrainResult === null && mpnnPredictResult === null) {
          return null;
        }
        title = "D-MPNN result";
        if (mpnnTrainResult !== null) {
          rows.push({
            kind: "train",
            model_id: mpnnTrainResult.model.model_id,
            name: mpnnTrainResult.model.name,
            val_rmse: mpnnTrainResult.val_rmse,
            val_n: mpnnTrainResult.val_n,
            val_correlation: mpnnTrainResult.val_correlation,
            n_rows: mpnnTrainResult.n_rows,
            n_rejected: mpnnTrainResult.n_rejected,
            n_parameters: mpnnTrainResult.n_parameters,
            train_history_tail: mpnnTrainResult.train_history_tail.join(", "),
          });
          for (const rejected of mpnnTrainResult.rejected) {
            rows.push({
              kind: "train_rejected",
              index: rejected.index,
              smiles: rejected.smiles,
              error: rejected.error,
            });
          }
        }
        if (mpnnPredictResult !== null) {
          for (const prediction of mpnnPredictResult.predictions) {
            rows.push({
              kind: "prediction",
              model_id: mpnnPredictResult.model_id,
              index: prediction.index,
              smiles: prediction.smiles,
              prediction: prediction.prediction,
            });
          }
          for (const rejected of mpnnPredictResult.rejected) {
            rows.push({
              kind: "predict_rejected",
              index: rejected.index,
              smiles: rejected.smiles,
              error: rejected.error,
            });
          }
        }
        break;
      }
      case "sequence-cnn": {
        if (cnnTrainResult === null && cnnPredictResult === null) return null;
        title = "Sequence CNN result";
        if (cnnTrainResult !== null) {
          rows.push({
            kind: "train",
            model_id: cnnTrainResult.model.model_id,
            name: cnnTrainResult.model.name,
            seq_len: cnnTrainResult.seqLen,
            n_channels: cnnTrainResult.nChannels,
            n_iter: cnnTrainResult.nIter,
            classes: cnnTrainResult.classes?.join(", ") ?? null,
            train_accuracy: cnnTrainResult.trainAccuracy,
            train_mae: cnnTrainResult.trainMae,
          });
        }
        if (cnnPredictResult !== null) {
          cnnPredictResult.predictions.forEach((prediction, index) => {
            rows.push({
              kind: "prediction",
              model_id: cnnPredictResult.modelId,
              index,
              prediction,
              probabilities:
                cnnPredictResult.probabilities?.[index]?.join(", ") ?? null,
            });
          });
        }
        break;
      }
      case "tabular-autoencoder": {
        if (aeTrainResult === null && aeEncodeResult === null) return null;
        title = "Tabular autoencoder result";
        if (aeTrainResult !== null) {
          rows.push({
            kind: "train",
            model_id: aeTrainResult.model.model_id,
            name: aeTrainResult.model.name,
            latent_dim: aeTrainResult.latentDim,
            n_iter: aeTrainResult.nIter,
            mean_reconstruction_error: aeTrainResult.meanReconstructionError,
          });
        }
        if (aeEncodeResult !== null) {
          const top = new Set(aeEncodeResult.topOutliers.map((o) => o.index));
          aeEncodeResult.latent.forEach((latent, index) => {
            rows.push({
              kind: "encode",
              index,
              latent: latent.join(", "),
              reconstruction_error:
                aeEncodeResult.reconstructionErrors[index] ?? null,
              top_outlier: top.has(index),
            });
          });
          if (aeEncodeResult.latentDim === 2) {
            figures.push({
              id: "dl-ae-latent",
              label: "Latent projection",
              description:
                "The 2-D latent coordinates with the top reconstruction errors marked.",
              plotly: {
                data: buildLatentTraces(aeEncodeResult),
                layout: {
                  xaxis: { title: { text: "latent 1" } },
                  yaxis: { title: { text: "latent 2" } },
                },
              },
            });
          }
        }
        break;
      }
      default:
        return null;
    }

    if (rows.length === 0 && figures.length === 0 && artifacts.length === 0) {
      return null;
    }
    return { title, rows, figures, artifacts };
  }, [
    stage,
    datasets,
    selected,
    networkRows,
    selectedNetwork,
    hiddenLayersText,
    dropout,
    activation,
    batchnorm,
    ttrDModel,
    ttrHeads,
    ttrBlocks,
    epochs,
    batchSize,
    learningRate,
    weightDecay,
    patience,
    valSplit,
    randomState,
    device,
    trainedModel,
    tuneResult,
    metricsPoints,
    predictResult,
    conformalStageResult,
    sensitivityStageResult,
    integratedGradientsStageResult,
    crossValidationStageResult,
    figureArtifact,
    figureFormat,
    checkpointArtifact,
    exportArtifact,
    exportSource,
    exportFormat,
    efficiencyResult,
    gnnTrainResult,
    gnnPredictResult,
    gnnExplainResult,
    mpnnTrainResult,
    mpnnPredictResult,
    cnnTrainResult,
    cnnPredictResult,
    aeTrainResult,
    aeEncodeResult,
  ]);

  return (
    <WorkflowShell
      workflowId="deep-learning"
      stageResult={dlStageResult ?? undefined}
      title="Deep Learning"
      purpose="Select Dataset → Validate → Preprocess → Select Architecture → Configure Model → Configure Training → Train → Monitor → Evaluate → Visualize → Save Checkpoint / Export — with the representation annexes (GNN/MPNN, D-MPNN, Sequence CNN, the tabular autoencoder)."
      boundaryNotice="Research modeling only — a deep model is only as good as its split and its domain: treat a small-molecule network's gains over tuned classical models as real only when the split and the domain say so, and never use these outputs for clinical or regulatory decisions."
      stages={DL_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as DLStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5): the workspace's demo-data entry point */}
          <DemoDataSection
            workflow="deep-learning"
            onDatasetLoaded={() => void refreshRegistry()}
          />
          {/* the §6.2 prose lane — the page's own orientation,
              verbatim from the pre-migration header (the shell
              owns the h1 + purpose; this honesty statement stays
              caller-owned) */}
          <div className="max-w-3xl">
                  <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                    {dlStrings.orientationWorkflow}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                    {dlStrings.orientationHonesty}
                  </p>
          </div>
        </div>
      }
    >
      {stage === "select-dataset" && (
        <>
        {registryError !== null ? <ErrorBanner message={registryError} /> : null}
        <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-48 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {[
                    registryStrings.headerName,
                    registryStrings.headerRows,
                    registryStrings.headerColumns,
                    registryStrings.headerTarget,
                    registryStrings.headerTask,
                    registryStrings.headerCreated,
                  ].map((header) => (
                    <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {datasets.map((entry) => (
                  <tr
                    key={entry.dataset_id}
                    onClick={() => void selectDataset(entry.dataset_id)}
                    className={`cursor-pointer border-t border-[var(--color-border)] ${
                      entry.dataset_id === selectedId
                        ? "bg-[var(--color-accent)]"
                        : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                    }`}
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{entry.name}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.shape[0]}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.shape[1]}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.target ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.task ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.created_at}</td>
                  </tr>
                ))}
                {datasets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-[var(--color-muted-foreground)]">
                      {dlStrings.emptyRegistry}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
        {selectionError !== null ? <div className="mt-3"><ErrorBanner message={selectionError} /></div> : null}
        </>
      )}

      {stage === "validate" && (
        <>
        <Card>
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {validateStrings.emptyState}
              </p>
            ) : (
              <div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(validateStrings.shapeTemplate, [
                      String(selected.shape[0]),
                      String(selected.shape[1]),
                    ])}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(chipStrings.targetChipTemplate, [
                      selected.target ?? chipStrings.targetFallback,
                    ])}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(chipStrings.taskChipTemplate, [
                      selected.task ?? chipStrings.taskFallback,
                    ])}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(chipStrings.numericFeaturesTemplate, [
                      String(selected.n_features),
                    ])}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(validateStrings.droppedChipTemplate, [
                      String(selected.dropped_columns.length),
                    ])}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(validateStrings.categoricalChipTemplate, [
                      String(selected.categorical_columns.length),
                    ])}
                  </span>
                </div>
                {selectedTask === null ? (
                  <p className="mt-3 text-xs text-[var(--color-destructive)]">
                    {validateStrings.taskMismatch}
                  </p>
                ) : null}
                <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                  {validateStrings.loaderPolicy}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "preprocess" && (
        <>
        <Card>
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {preprocessStrings.emptyState}
              </p>
            ) : (
              <p className="text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                {fmtN(preprocessStrings.policyNoteTemplate, [
                  String(selected.n_features),
                ])}
              </p>
            )}
          </CardContent>
        </Card>
        {selected !== null ? (
          <div className="mt-4 space-y-2">
            <Card>
              <CardContent>
                <p className="text-sm font-medium text-[var(--color-foreground)]">
                  ML feature-selection methods for tabular deep learning
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  Reuses the Machine Learning workflow's leakage-aware Top-K
                  selector. This is a diagnostic report: it does not silently
                  alter the registered dataset or the DL model's input columns.
                  Apply a chosen feature set by creating a derived dataset
                  before training. This lane is for tabular datasets; it is not
                  applied to graph, sequence, or image representations.
                </p>
              </CardContent>
            </Card>
            <FeatureSelectionLane selected={selected} />
          </div>
        ) : null}
        </>
      )}

      {stage === "select-architecture" && (
        <>
        {catalogError !== null ? <ErrorBanner message={catalogError} /> : null}
        <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-72 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {[
                    archStrings.headerNetwork,
                    archStrings.headerClass,
                    archStrings.headerTask,
                    archStrings.headerEngine,
                    archStrings.headerSignatureDefaults,
                    archStrings.headerGpu,
                    "",
                  ].map((header) => (
                    <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {networkRows.map(({ entry, usable }) => (
                  <tr
                    key={entry.network}
                    className={`border-t border-[var(--color-border)] bg-[var(--color-card)] ${
                      usable
                        ? "cursor-pointer hover:bg-[var(--color-accent)]/50"
                        : "opacity-60"
                    } ${entry.network === selectedNetwork ? "bg-[var(--color-accent)]" : ""}`}
                    onClick={usable ? () => setSelectedNetwork(entry.network) : undefined}
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{entry.network}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.class}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.task}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.engine}</td>
                    <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                      <span className="text-[10px]">
                        {Object.entries(entry.defaults)
                          .slice(0, 6)
                          .map(([k, v]) => `${k}=${formatValue(v)}`)
                          .join(" · ")}
                      </span>
                    </td>
                    {/* §2.2 — the entry's own honest GPU classification,
                        straight off the catalog (never a page-side guess);
                        the full note rides the selected entry's card below */}
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                      {entry.gpu_support ? (
                        <span
                          className="text-[10px]"
                          title={entry.gpu_support.note}
                        >
                          {fmtN(archStrings.gpuCellTemplate, [
                            entry.gpu_support.classification,
                            entry.gpu_support.device_param,
                          ])}
                        </span>
                      ) : (
                        <span className="text-[10px]">
                          {archStrings.gpuNotStated}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[11px] text-[var(--color-muted-foreground)]">
                      {usable ? (
                        selectedNetwork === entry.network ? archStrings.selectedMarker : ""
                      ) : (
                        <span
                          title={fmtN(archStrings.mismatchTitleTemplate, [
                            entry.network,
                            entry.task,
                            selected?.task ?? "",
                          ])}
                        >
                          {archStrings.mismatchCell}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {networks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center text-[var(--color-muted-foreground)]">
                      {catalogError !== null
                        ? archStrings.catalogFailedRow
                        : archStrings.catalogEmptyRow}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          {archStrings.tableNote}
        </p>
        {selectedEntry !== null ? (
          <Card className="mt-3">
            <CardHeader>
              <CardTitle className="text-base">{selectedEntry.class}</CardTitle>
              <CardDescription>
                {fmtN(archStrings.cardDescriptionTemplate, [
                  selectedEntry.module,
                  selectedEntry.engine,
                  selectedEntry.task,
                ])}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-1">
                {Object.entries(selectedEntry.defaults).map(([key, value]) => (
                  <span key={key} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                    {key}: {formatValue(value)}
                  </span>
                ))}
              </div>
              {/* §2.2 — the selected estimator's own GPU classification,
                  the catalog's full note verbatim (the per-estimator
                  honesty the directive asks for) */}
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {selectedEntry.gpu_support ? (
                  <>
                    {fmtN(archStrings.gpuSupportTemplate, [
                      selectedEntry.gpu_support.classification,
                      selectedEntry.gpu_support.device_param,
                      selectedEntry.gpu_support.note,
                    ])}
                  </>
                ) : (
                  archStrings.gpuSupportNotStated
                )}
              </p>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {fmtN(archStrings.signatureNoteTemplate, [
                  DL_HYPERPARAM_KEYS.join(", "),
                ])}
              </p>
            </CardContent>
          </Card>
        ) : null}
        </>
      )}

      {stage === "configure-model" && (
        <>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              {isTransformerNetwork ? (
                <>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    d_model (divisible by heads)
                    <input
                      type="number"
                      min={8}
                      max={256}
                      step={8}
                      value={ttrDModel}
                      onChange={(event) => setTtrDModel(Number(event.target.value))}
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      aria-label={cfgModelStrings.transformerDModelAria}
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    heads
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={ttrHeads}
                      onChange={(event) => setTtrHeads(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      aria-label={cfgModelStrings.transformerHeadsAria}
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    blocks
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={ttrBlocks}
                      onChange={(event) => setTtrBlocks(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      aria-label={cfgModelStrings.transformerBlocksAria}
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    feedforward
                    <input
                      type="number"
                      min={8}
                      max={512}
                      step={8}
                      value={ttrFeedforward}
                      onChange={(event) => setTtrFeedforward(Number(event.target.value))}
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      aria-label={cfgModelStrings.transformerFeedforwardAria}
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {cfgModelStrings.hiddenLayersLabel}
                    <input
                      type="text"
                      value={hiddenLayersText}
                      onChange={(event) => setHiddenLayersText(event.target.value)}
                      placeholder={cfgModelStrings.hiddenLayersPlaceholder}
                      className="mt-1 w-64 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    activation
                    <select
                      value={activation}
                      onChange={(event) => setActivation(event.target.value)}
                      className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      {DL_ACTIVATIONS.map((token) => (
                        <option key={token} value={token}>{token}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={batchnorm}
                      onChange={(event) => setBatchnorm(event.target.checked)}
                      className="h-4 w-4"
                    />
                    {cfgModelStrings.batchnormLabel}
                  </label>
                </>
              )}
              <label className="text-xs text-[var(--color-muted-foreground)]">
                dropout
                <input
                  type="number"
                  min={0}
                  max={0.9}
                  step={0.05}
                  value={dropout}
                  onChange={(event) => setDropout(Number(event.target.value))}
                  className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                />
              </label>
            </div>
            {hiddenLayersError !== null ? (
              <p className="mt-2 text-xs text-[var(--color-destructive)]">{hiddenLayersError}</p>
            ) : null}
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {isTransformerNetwork
                ? cfgModelStrings.transformerNote
                : cfgModelStrings.mlpNote}
            </p>
          </CardContent>
        </Card>
        </>
      )}

      {stage === "configure-training" && (
        <>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              {/* part23 Stage D §6.3/§6.4 — the three training knobs ride
                  the shared SuggestedValueInput: accurate label, one-line
                  scientific explanation, suggestions justified from the
                  backend's own contract, and the real bounds. The tabular
                  train request (routes/dl.py DLTrainRequest) carries
                  hyperparams as a free dict — the estimator's own fit-time
                  validation is the contract (neural.py
                  _validate_hyperparameters): epochs and batch_size must be
                  integers >= 1 (batch_size >= 2 under batchnorm —
                  BatchNorm1d statistics are undefined on single samples)
                  and learning_rate must be > 0 with no upper cap, so no
                  closed maximum is mirrored (a fabricated cap would be a
                  lie; the tune lane's 0.001–0.3 sample block is a paste
                  sample, not a schema). The form always sends a number,
                  so a null (the field emptied) keeps the previous value —
                  the payload contract is unchanged. */}
              <SuggestedValueInput
                label={cfgTrainStrings.epochsLabel}
                explanation={cfgTrainStrings.epochsExplanation}
                value={epochs}
                onChange={(value) => {
                  if (value !== null) {
                    setEpochs(value);
                  }
                }}
                suggestions={[20, 40, 60, 100, 200]}
                suggestedRange={{ min: 20, max: 200 }}
                min={1}
                step={10}
                integer
                defaultValue={40}
              />
              <SuggestedValueInput
                label={cfgTrainStrings.batchSizeLabel}
                explanation={cfgTrainStrings.batchSizeExplanation}
                value={batchSize}
                onChange={(value) => {
                  if (value !== null) {
                    setBatchSize(value);
                  }
                }}
                suggestions={[16, 32, 64, 128]}
                suggestedRange={{ min: 16, max: 128 }}
                min={batchnorm ? 2 : 1}
                step={8}
                integer
                defaultValue={32}
              />
              <SuggestedValueInput
                label={cfgTrainStrings.learningRateLabel}
                explanation={cfgTrainStrings.learningRateExplanation}
                value={learningRate}
                onChange={(value) => {
                  if (value !== null) {
                    setLearningRate(value);
                  }
                }}
                suggestions={[0.001, 0.003, 0.01, 0.03, 0.1]}
                suggestedRange={{ min: 0.001, max: 0.1 }}
                step={0.001}
                defaultValue={0.001}
              />
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {cfgTrainStrings.weightDecayLabel}
                <input
                  type="number"
                  min={0}
                  max={0.1}
                  step={0.0001}
                  value={weightDecay}
                  onChange={(event) => setWeightDecay(Number(event.target.value))}
                  className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {cfgTrainStrings.patienceLabel}
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={patience}
                  onChange={(event) => setPatience(Number(event.target.value))}
                  className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {cfgTrainStrings.valSplitLabel}
                <input
                  type="number"
                  min={0.05}
                  max={0.5}
                  step={0.05}
                  value={valSplit}
                  onChange={(event) => setValSplit(Number(event.target.value))}
                  className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {cfgTrainStrings.seedLabel}
                <input
                  type="number"
                  min={0}
                  value={randomState}
                  onChange={(event) => setRandomState(Number(event.target.value))}
                  className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                />
              </label>
              {/* part26 R16 — the capability-aware device selector:
                  the option list is BUILT from the measured
                  /system/compute-devices report (auto|cpu on this
                  CPU-only host — no cuda row at all, never a disabled
                  pretender), the report's own reason rides as the
                  note, and the picked token rides the request's
                  hyperparams.device verbatim */}
              <DeviceSelector
                label="device"
                explanation={cfgTrainStrings.deviceExplanation}
                value={device}
                onChange={setDevice}
                options={deviceOptions}
                note={deviceNote}
                pendingNote={
                  computeReport === null && computeError === null
                    ? cfgTrainStrings.devicePendingNote
                    : null
                }
              />
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {cfgTrainStrings.trainingNote}
            </p>
          </CardContent>
        </Card>
        </>
      )}

      {stage === "train" && (
        <>
        <Card>
          <CardContent>
            {/* DL-1: the hyperparameter search lane — the same route
                with tune: true (the in-house TPE/Random engine under
                it); the fixed-config controls above stay the base the
                candidates ride on top of */}
            <div className="rounded-lg border border-[var(--color-border)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                  <input
                    type="checkbox"
                    aria-label={trainStrings.tuneToggleAria}
                    checked={tuneEnabled}
                    onChange={(event) => setTuneEnabled(event.target.checked)}
                    className="h-4 w-4"
                  />
                  {trainStrings.tuneToggleLabel}
                </label>
                <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  {trainStrings.tuneBadge}
                </span>
              </div>
              {tuneEnabled ? (
                <>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      {trainStrings.searchBlockLabel}
                      <textarea
                        aria-label={trainStrings.searchBlockAria}
                        value={tuneSearchText}
                        onChange={(event) => setTuneSearchText(event.target.value)}
                        rows={7}
                        spellCheck={false}
                        className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                      />
                    </label>
                    <div className="flex flex-col justify-center gap-3 text-xs text-[var(--color-muted-foreground)]">
                      <label className="text-xs">
                        n_trials
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={tuneNTrials}
                          onChange={(event) => setTuneNTrials(Number(event.target.value))}
                          className="mt-1 ml-2 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                        />
                      </label>
                      <label className="text-xs">
                        sampler
                        <select
                          aria-label={trainStrings.tuneSamplerAria}
                          value={tuneSampler}
                          onChange={(event) => setTuneSampler(event.target.value as "tpe" | "random")}
                          className="mt-1 ml-2 block w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                        >
                          <option value="tpe">tpe</option>
                          <option value="random">random</option>
                        </select>
                      </label>
                      <label className="text-xs">
                        seed
                        <input
                          type="number"
                          min={0}
                          value={tuneSeed}
                          onChange={(event) => setTuneSeed(Number(event.target.value))}
                          className="mt-1 ml-2 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                        />
                      </label>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {trainStrings.tuneNote}
                  </p>
                </>
              ) : null}
              {tuneResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-foreground)]">
                    <span className="font-semibold">
                      best of {tuneResult.n_trials} trial(s)
                    </span>{" "}
                    — tuning score {formatValue(tuneResult.best_score)} · objective split{" "}
                    {tuneResult.objective_split.training_rows} train /{" "}
                    {tuneResult.objective_split.validation_rows} validation rows · sampler{" "}
                    {tuneResult.sampler} (seed {tuneResult.seed}) · best{" "}
                    {JSON.stringify(tuneResult.best_params)}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    This score is used to select hyperparameters and is not an independent test estimate.
                    The final model is refit on all source rows; assess generalization with a separate,
                    untouched test set.
                  </p>
                  <TuneTrialsChart report={tuneResult} />
                  <div className="mt-2 max-h-64 overflow-y-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-[var(--color-muted)] text-left text-[var(--color-muted-foreground)]">
                          <th className="px-2 py-1.5 font-medium">#</th>
                          <th className="px-2 py-1.5 font-medium">{trainStrings.headerParams}</th>
                          <th className="px-2 py-1.5 font-medium">{trainStrings.headerScore}</th>
                          <th className="px-2 py-1.5 font-medium">{trainStrings.headerObjective}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tuneResult.trials.map((trial) => {
                          // the study's own convention: the best is
                          // the smallest objective value (the negated
                          // score) — the argmin row IS the reported
                          // best configuration
                          const bestValue = Math.min(
                            ...tuneResult.trials.map((t) => t.value),
                          );
                          const isBest = trial.value === bestValue;
                          return (
                            <tr
                              key={trial.number}
                              data-best={isBest ? "true" : undefined}
                              className={`border-t border-[var(--color-border)] ${
                                isBest
                                  ? "bg-[var(--color-accent)]/40 font-medium"
                                  : ""
                              }`}
                            >
                              <td className="px-2 py-1.5">{trial.number}</td>
                              <td className="px-2 py-1.5 font-mono">
                                {JSON.stringify(trial.params)}
                              </td>
                              <td className="px-2 py-1.5">
                                {formatValue(-trial.value)}
                              </td>
                              <td className="px-2 py-1.5 text-[var(--color-muted-foreground)]">
                                {formatValue(trial.value)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <FigureFamilyLane
                    title={t.figureFamilyLane.lanes.dlHpo.title}
                    description={t.figureFamilyLane.lanes.dlHpo.description}
                    families={[
                      { id: "hpo-history", label: "Optimization history" },
                      { id: "hpo-slice", label: "Slice plot" },
                      { id: "hpo-parallel-coordinate", label: "Parallel coordinates" },
                      { id: "hpo-param-importances", label: "Parameter importances" },
                      { id: "hpo-edf", label: "Objective EDF" },
                      { id: "hpo-timeline", label: "Trial timeline" },
                      { id: "hpo-intermediate-values", label: "Intermediate values" },
                    ]}
                    onRender={async (family) => {
                      const response = await mlApi.figure({
                        family,
                        trials: tuneResult.trials.map((trial) => ({
                          number: trial.number,
                          params: trial.params,
                          score: -trial.value,
                          duration: trial.duration ?? null,
                        })),
                      });
                      return response.artifact;
                    }}
                  />
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {trainStrings.objectiveNote}
                  </p>
                </div>
              ) : null}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                disabled={
                  selectedId === null ||
                  selectedNetwork === "" ||
                  usableNetworks.every((row) => row.entry.network !== selectedNetwork) ||
                  trainBusy
                }
                onClick={() => void handleTrain()}
              >
                {trainBusy ? trainStrings.submittingLabel : trainStrings.trainButton}
              </Button>
              {selectedEntry !== null ? (
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(trainStrings.selectionTemplate, [selectedEntry.network, selected?.name ?? "—"])}
                </span>
              ) : null}
            </div>
            {trainError !== null ? <div className="mt-3"><ErrorBanner message={trainError} /></div> : null}
            {trainJobId !== null ? (
              <div className="mt-3">
                <JobRunCard jobId={trainJobId} resultLabel="the trained DL model view" onResult={handleTrainResult} />
              </div>
            ) : null}
            {trainedModel !== null ? <DLModelCard model={trainedModel} /> : null}
            {/* part23 §2.3 — the complete training bundle (optimizer,
                loss, the device ACTUALLY used, early stopping, the
                full per-epoch history) rides the train answer's model
                view; absent (older answers) it simply does not render */}
            {trainedModel?.training != null ? (
              <TrainingSummaryCard training={trainedModel.training} />
            ) : null}
            {/* part26 R15 — the completed run's own explainability +
                chart-gallery lane: the SHAP lane's honest refusal for
                torch networks, and the loss-curve family over the
                run's own per-epoch history */}
            {trainedModel !== null ? (
              <ResultExplainabilityLane model={trainedModel} />
            ) : null}
            <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
              {trainStrings.trainNote}
            </p>
          </CardContent>
        </Card>
        </>
      )}

      {stage === "monitor" && (
        <>
        <Card>
          <CardContent>
            {trainJobId === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {monitorStrings.emptyState}
              </p>
            ) : (
              <div>
                <LossCurveChart points={metricsPoints} />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)]">
                    <span className="inline-block h-0.5 w-5 bg-[var(--color-primary)]" aria-hidden /> {monitorStrings.legendTrainLoss}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)]">
                    <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-[var(--color-destructive)]" aria-hidden /> {monitorStrings.legendValLoss}
                  </span>
                </div>
                {monitorStats !== null ? (
                  <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(monitorStrings.statsTemplate, [
                      String(monitorStats.epochsSeen),
                      String(monitorStats.lastEpoch),
                      String(monitorStats.totalEpochs),
                      formatLoss(monitorStats.bestVal),
                      String(monitorStats.stale),
                    ])}
                  </p>
                ) : null}
                {metricsPoints.length > 0 ? (
                  <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
                    <div className="max-h-64 overflow-auto">
                      <table className="w-full border-collapse text-[11px]">
                        <thead className="sticky top-0 bg-[var(--color-muted)]">
                          <tr>
                            {[monitorStrings.headerEpoch, monitorStrings.headerTrainLoss, monitorStrings.headerValLoss, monitorStrings.headerBestVal, monitorStrings.headerStale].map((header) => (
                              <th key={header} scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">
                                {header}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {metricsPoints
                            .slice()
                            .reverse()
                            .map((point) => (
                              <tr key={`${point.epoch}-${point.epochs}`} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                                <td className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">{point.epoch}/{point.epochs}</td>
                                <td className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">{formatLoss(point.train_loss)}</td>
                                <td className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">{formatLoss(point.val_loss)}</td>
                                <td className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">{formatLoss(point.best_val)}</td>
                                <td className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">{point.stale}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                    {monitorStrings.noTelemetryNote}
                  </p>
                )}
                {monitorError !== null ? <div className="mt-3"><ErrorBanner message={monitorError} /></div> : null}
              </div>
            )}
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {monitorStrings.monitorNote}
            </p>
          </CardContent>
        </Card>
        </>
      )}

      {stage === "evaluate-predictions" && (
        <>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={predictProba}
                  onChange={(event) => setPredictProba(event.target.checked)}
                  className="h-4 w-4"
                />
                {evaluateStrings.probabilitiesLabel}
              </label>
              <Button
                size="sm"
                disabled={trainedModel === null || predictBusy}
                onClick={() => void handlePredict()}
              >
                {predictBusy ? evaluateStrings.predictingLabel : evaluateStrings.predictButton}
              </Button>
            </div>
            {predictError !== null ? <div className="mt-3"><ErrorBanner message={predictError} /></div> : null}
            {predictResult !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(evaluateStrings.resultLineTemplate, [predictResult.model_id, String(predictResult.n_rows)])}
                </p>
                <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
                  <div className="max-h-64 overflow-auto">
                    <table className="w-full border-collapse text-[11px]">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          <th scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">{evaluateStrings.headerRow}</th>
                          <th scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">{evaluateStrings.headerPrediction}</th>
                          {predictResult.probabilities != null
                            ? predictResult.probabilities.classes.map((cls, i) => (
                                <th key={`${String(cls)}-${i}`} scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">
                                  p({formatValue(cls)})
                                </th>
                              ))
                            : null}
                        </tr>
                      </thead>
                      <tbody>
                        {predictResult.predictions.map((prediction, i) => (
                          <tr key={i} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                            <td className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">{i}</td>
                            <td className="whitespace-nowrap px-3 py-1 font-medium text-[var(--color-foreground)]">{formatValue(prediction)}</td>
                            {predictResult.probabilities != null
                              ? (predictResult.probabilities.rows[i] ?? []).map((p, j) => (
                                  <td key={j} className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">
                                    {typeof p === "number" ? p.toFixed(4) : "—"}
                                  </td>
                                ))
                              : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
                {evaluateStrings.emptyState}
              </p>
            )}
            {predictResult !== null ? (
              <EvaluationCharts
                result={predictResult}
                modelId={trainedModel?.model_id ?? ""}
                datasetId={trainedModel?.dataset_id ?? null}
              />
            ) : null}
          </CardContent>
        </Card>
        <ConformalEvaluationLane
          model={trainedModel}
          datasets={datasets}
          onResult={setConformalStageResult}
        />
        <ModelOutputSensitivityLane
          model={trainedModel}
          datasets={datasets}
          onResult={setSensitivityStageResult}
        />
        <IntegratedGradientsLane
          model={trainedModel}
          datasets={datasets}
          onResult={setIntegratedGradientsStageResult}
        />
        <DLCrossValidationLane
          model={trainedModel}
          datasets={datasets}
          onResult={setCrossValidationStageResult}
        />
        </>
      )}

      {stage === "visualize" && (
        <>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {visualizeStrings.formatLabel}
                <select
                  value={figureFormat}
                  onChange={(event) =>
                    setFigureFormat(event.target.value as typeof figureFormat)
                  }
                  className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="PNG">PNG</option>
                  <option value="SVG">SVG</option>
                  <option value="TIFF">TIFF</option>
                  <option value="JPEG">JPEG</option>
                </select>
              </label>
              <Button
                size="sm"
                disabled={metricsPoints.length < 2 || figureBusy}
                onClick={() => void handleFigure()}
              >
                {figureBusy ? visualizeStrings.registeringLabel : visualizeStrings.registerButton}
              </Button>
              {figureArtifact !== null ? (
                <Button size="sm" variant="outline" onClick={() => void handleFigureDownload()}>
                  <ArrowDownToLine aria-hidden className="h-4 w-4" />
                  {fmtN(visualizeStrings.downloadTemplate, [figureArtifact.filename])}
                </Button>
              ) : null}
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {visualizeStrings.figureNote}
            </p>
            {figureError !== null ? <div className="mt-3"><ErrorBanner message={figureError} /></div> : null}
            {figureArtifact !== null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {fmtN(visualizeStrings.artifactLineTemplate, [
                  figureArtifact.artifact_id,
                  String(figureArtifact.size_bytes),
                  figureArtifact.sha256.slice(0, 16),
                ])}
              </p>
            ) : null}
            {figureDigestStatus !== null ? (
              <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{figureDigestStatus}</p>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "save-checkpoint" && (
        <>
        <Card>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {saveStrings.checkpointHeader}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    disabled={trainedModel === null || checkpointBusy}
                    onClick={() => void handleSaveCheckpoint()}
                  >
                    {checkpointBusy ? saveStrings.savingLabel : saveStrings.saveButton}
                  </Button>
                  {checkpointArtifact !== null ? (
                    <Button size="sm" variant="outline" onClick={() => void handleCheckpointDownload()}>
                      <ArrowDownToLine aria-hidden className="h-4 w-4" />
                      {fmtN(saveStrings.downloadTemplate, [checkpointArtifact.filename])}
                    </Button>
                  ) : null}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  {saveStrings.checkpointNote}
                </p>
                {checkpointError !== null ? <div className="mt-2"><ErrorBanner message={checkpointError} /></div> : null}
                {checkpointArtifact !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(saveStrings.checkpointArtifactTemplate, [
                      checkpointArtifact.artifact_id,
                      String(checkpointArtifact.size_bytes),
                      checkpointArtifact.kind,
                      checkpointArtifact.sha256.slice(0, 16),
                    ])}
                  </p>
                ) : null}
                {checkpointDigestStatus !== null ? (
                  <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{checkpointDigestStatus}</p>
                ) : null}
              </div>
              <div>
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {saveStrings.exportHeader}
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {saveStrings.sourceLabel}
                    <select
                      aria-label={saveStrings.exportSourceAria}
                      value={exportSource}
                      onChange={(event) =>
                        setExportSource(event.target.value as typeof exportSource)
                      }
                      className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="predictions">{saveStrings.sourceOptionPredictions}</option>
                      <option value="evaluation">{saveStrings.sourceOptionEvaluation}</option>
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {saveStrings.exportFormatLabel}
                    <select
                      value={exportFormat}
                      onChange={(event) =>
                        setExportFormat(event.target.value as typeof exportFormat)
                      }
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="csv">CSV</option>
                      <option value="tsv">TSV</option>
                      <option value="xlsx">XLSX</option>
                    </select>
                  </label>
                  <Button
                    size="sm"
                    disabled={predictResult === null || exportBusy}
                    onClick={() => void handleExport()}
                  >
                    {exportBusy ? saveStrings.exportingLabel : saveStrings.exportButton}
                  </Button>
                  {exportArtifact !== null ? (
                    <Button size="sm" variant="outline" onClick={() => void handleDownload()}>
                      <ArrowDownToLine aria-hidden className="h-4 w-4" />
                      {fmtN(saveStrings.downloadTemplate, [exportArtifact.filename])}
                    </Button>
                  ) : null}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  {fmtN(saveStrings.exportNote, [String(TABLE_EXPORT_MAX_ROWS)])}
                </p>
                {exportError !== null ? <div className="mt-2"><ErrorBanner message={exportError} /></div> : null}
                {exportArtifact !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(saveStrings.exportArtifactTemplate, [
                      exportArtifact.artifact_id,
                      String(exportArtifact.size_bytes),
                      exportArtifact.sha256.slice(0, 16),
                    ])}
                  </p>
                ) : null}
                {exportSaveOutcome !== null ? (
                  <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">
                    {exportSaveOutcome.saved
                      ? fmtN(saveStrings.savedLineTemplate, [
                          exportSaveOutcome.filename,
                          String(exportSaveOutcome.size_bytes),
                          exportSaveOutcome.channel,
                        ])
                      : saveStrings.saveCancelledLine}
                  </p>
                ) : null}
                {digestStatus !== null ? (
                  <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{digestStatus}</p>
                ) : null}
              </div>
              <div className="md:col-span-2">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {saveStrings.efficiencyHeader}
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {saveStrings.modeLabel}
                    <select
                      aria-label={saveStrings.efficiencyModeAria}
                      value={efficiencyMode}
                      onChange={(event) =>
                        setEfficiencyMode(
                          event.target.value as
                            | "quantize_int8"
                            | "quantize_nf4"
                            | "prune",
                        )
                      }
                      className="mt-1 w-36 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="quantize_int8">quantize_int8</option>
                      <option value="quantize_nf4">quantize_nf4</option>
                      <option value="prune">prune</option>
                    </select>
                  </label>
                  {efficiencyMode === "prune" ? (
                    <>
                      <label className="text-xs text-[var(--color-muted-foreground)]">
                        {saveStrings.levelLabel}
                        <input
                          type="number"
                          min={0}
                          max={0.99}
                          step={0.05}
                          value={efficiencyLevelText}
                          onChange={(event) =>
                            setEfficiencyLevelText(event.target.value)
                          }
                          className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                        />
                      </label>
                      <label className="text-xs text-[var(--color-muted-foreground)]">
                        {saveStrings.scopeLabel}
                        <select
                          aria-label={saveStrings.pruningScopeAria}
                          value={efficiencyScope}
                          onChange={(event) =>
                            setEfficiencyScope(
                              event.target.value as "local" | "global",
                            )
                          }
                          className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                        >
                          <option value="local">local</option>
                          <option value="global">global</option>
                        </select>
                      </label>
                    </>
                  ) : null}
                  <Button
                    size="sm"
                    disabled={trainedModel === null || efficiencyBusy}
                    onClick={() => void handleEfficiency()}
                  >
                    {efficiencyBusy ? saveStrings.measuringLabel : saveStrings.efficiencyButton}
                  </Button>
                  {efficiencyResult?.artifact != null ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleEfficiencyDownload()}
                    >
                      <ArrowDownToLine aria-hidden className="h-4 w-4" />
                      {fmtN(saveStrings.downloadTemplate, [efficiencyResult.artifact.filename])}
                    </Button>
                  ) : null}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  {saveStrings.efficiencyNote}
                </p>
                {trainedModel === null ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {saveStrings.efficiencyEmptyState}
                  </p>
                ) : null}
                {efficiencyError !== null ? (
                  <div className="mt-2">
                    <ErrorBanner message={efficiencyError} />
                  </div>
                ) : null}
                {efficiencyResult !== null ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      {efficiencyResult.efficiencyMode === "prune" ? (
                        <>
                          target sparsity{" "}
                          {efficiencyResult.targetSparsity?.toFixed(2)} ·{" "}
                          achieved{" "}
                          {(efficiencyResult.achievedSparsity ?? 0).toFixed(3)}{" "}
                          ({efficiencyResult.nZeroed} of{" "}
                          {efficiencyResult.nWeights} weights zeroed) · scope{" "}
                          {efficiencyResult.scope}
                          {efficiencyResult.metric?.before != null &&
                          efficiencyResult.metric?.after != null ? (
                            <>
                              {" "}· score{" "}
                              {efficiencyResult.metric.before.toFixed(3)} →{" "}
                              {efficiencyResult.metric.after.toFixed(3)} (Δ{" "}
                              {(efficiencyResult.metric.after - efficiencyResult.metric.before).toFixed(3)})
                            </>
                          ) : null}
                        </>
                      ) : (
                        <>
                          method {efficiencyResult.method} · mean{" "}
                          {efficiencyResult.bitsPerWeight?.toFixed(2)}{" "}
                          bits/weight · memory{" "}
                          {(100 * (efficiencyResult.memorySavings ?? 0)).toFixed(1)}%
                          saved ({efficiencyResult.originalBits} →{" "}
                          {efficiencyResult.quantizedBits} bits over{" "}
                          {efficiencyResult.nWeights} weights)
                        </>
                      )}
                    </p>
                    <div className="mt-2 max-h-72 overflow-y-auto rounded-md border border-[var(--color-border)]">
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-[var(--color-muted)]">
                          <tr className="text-left text-[var(--color-muted-foreground)]">
                            <th scope="col" className="px-3 py-2">{saveStrings.headerLayer}</th>
                            <th scope="col" className="px-3 py-2">{saveStrings.headerShape}</th>
                            <th scope="col" className="px-3 py-2">{saveStrings.headerWeights}</th>
                            {efficiencyResult.efficiencyMode === "prune" ? (
                              <>
                                <th scope="col" className="px-3 py-2">{saveStrings.headerZeroed}</th>
                                <th scope="col" className="px-3 py-2">{saveStrings.headerKept}</th>
                                <th scope="col" className="px-3 py-2">{saveStrings.headerSparsity}</th>
                              </>
                            ) : (
                              <>
                                <th scope="col" className="px-3 py-2">{saveStrings.headerBitsPerWeight}</th>
                                <th scope="col" className="px-3 py-2">{saveStrings.headerRmse}</th>
                                <th scope="col" className="px-3 py-2">{saveStrings.headerRelErr}</th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {efficiencyResult.layers.map((row) => (
                            <tr
                              key={row.layer}
                              className="border-t border-[var(--color-border)] text-[var(--color-foreground)]"
                            >
                              <td className="px-3 py-1.5 font-mono">{row.layer}</td>
                              <td className="px-3 py-1.5">{row.shape.join("×")}</td>
                              <td className="px-3 py-1.5">{row.nWeights}</td>
                              {row.kind === "prune" ? (
                                <>
                                  <td className="px-3 py-1.5">{row.nZeroed}</td>
                                  <td className="px-3 py-1.5">{row.nKept}</td>
                                  <td className="px-3 py-1.5">{row.sparsity.toFixed(3)}</td>
                                </>
                              ) : (
                                <>
                                  <td className="px-3 py-1.5">{row.bitsPerWeight.toFixed(2)}</td>
                                  <td className="px-3 py-1.5">{row.rmse.toPrecision(3)}</td>
                                  <td className="px-3 py-1.5">{row.relativeError.toPrecision(3)}</td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                      {efficiencyResult.note}
                    </p>
                    {efficiencyResult.artifact !== null ? (
                      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                        artifact {efficiencyResult.artifact.artifact_id} ·{" "}
                        {efficiencyResult.artifact.size_bytes} bytes · sha256{" "}
                        {efficiencyResult.artifact.sha256.slice(0, 16)}…
                      </p>
                    ) : null}
                    {efficiencyDigestStatus !== null ? (
                      <p className="mt-1 text-xs font-medium text-[var(--color-foreground)]">
                        {efficiencyDigestStatus}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </CardContent>
        </Card>
        <ModelRegistry
          className="mt-4"
          variant="reuse"
          description="Save or import trusted tabular, graph, sequence-CNN, D-MPNN, autoencoder and multi-response bundles. Each imported family keeps its own inference contract (multi-response bundles preserve their ordered targets); dataset-based application validates the selected feature or SMILES schema, and every export is digest-verified."
        />
        </>
      )}

      {/*
       * The GNN/MPNN lane — part13 Phase 5's graph card, deliberately
       * OUTSIDE the §11.3 StageHeader chain (a different lineage: the
       * graph models' own lane over /api/v1/dl/gnn-train +
       * /api/v1/dl/gnn-predict, not the tabular workflow's stages).
       */}
      {stage === "graph-neural-network" && (
        <section className="mt-12">
          <div className="flex flex-wrap items-baseline gap-2 border-t border-[var(--color-border)] pt-6">
            <span className="text-xs text-[var(--color-muted-foreground)]">
              {gnnStrings.lineageNote}
            </span>
          </div>
          <Card className="mt-3">
            <CardHeader>
              <CardTitle className="text-base">{gnnStrings.trainHeader}</CardTitle>
              <CardDescription>
                {gnnStrings.trainDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {gnnStrings.sourceLabel}
                  <select
                    value={gnnSource}
                    onChange={(event) =>
                      setGnnSource(event.target.value as typeof gnnSource)
                    }
                    className="mt-1 w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    aria-label={gnnStrings.gnnSourceAria}
                  >
                    <option value="synthetic">{gnnStrings.sourceOptionSynthetic}</option>
                    <option value="inline">{gnnStrings.sourceOptionInline}</option>
                  </select>
                </label>
                {gnnSource === "synthetic" ? (
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {gnnStrings.motifCountLabel}
                    <input
                      type="number"
                      min={10}
                      max={500}
                      value={gnnSyntheticN}
                      onChange={(event) => setGnnSyntheticN(Number(event.target.value))}
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                ) : null}
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  seed
                  <input
                    type="number"
                    min={0}
                    value={gnnSeed}
                    onChange={(event) => setGnnSeed(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  conv
                  <select
                    value={gnnConv}
                    onChange={(event) => setGnnConv(event.target.value as GnnConv)}
                    className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    aria-label={gnnStrings.gnnConvAria}
                  >
                    {(gnnVocab?.convs ?? ["gcn", "sage", "gin", "gat", "edge"]).map(
                      (token) => (
                        <option key={token} value={token}>{token}</option>
                      ),
                    )}
                  </select>
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  pool
                  <select
                    value={gnnPool}
                    onChange={(event) => setGnnPool(event.target.value as GnnPool)}
                    className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    aria-label={gnnStrings.gnnPoolAria}
                  >
                    {(gnnVocab?.pools ?? ["mean", "sum", "max", "topk", "sag"]).map(
                      (token) => (
                        <option key={token} value={token}>{token}</option>
                      ),
                    )}
                  </select>
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  hidden
                  <input
                    type="number"
                    min={1}
                    max={128}
                    value={gnnHidden}
                    onChange={(event) => setGnnHidden(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  layers
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={gnnLayers}
                    onChange={(event) => setGnnLayers(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  epochs
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    step={20}
                    value={gnnEpochs}
                    onChange={(event) => setGnnEpochs(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  lr
                  <input
                    type="number"
                    min={0.001}
                    max={1}
                    step={0.01}
                    value={gnnLr}
                    onChange={(event) => setGnnLr(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {gnnStrings.weightDecayLabel}
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.0001}
                    value={gnnWeightDecay}
                    onChange={(event) => setGnnWeightDecay(Number(event.target.value))}
                    className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  heads (gat)
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={gnnHeads}
                    onChange={(event) => setGnnHeads(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  ratio (topk/sag)
                  <input
                    type="number"
                    min={0.05}
                    max={0.95}
                    step={0.05}
                    value={gnnRatio}
                    onChange={(event) => setGnnRatio(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
              </div>
              {gnnSource === "inline" ? (
                <div className="mt-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {gnnStrings.inlineBlockLabel}
                    <textarea
                      value={gnnGraphsText}
                      onChange={(event) => setGnnGraphsText(event.target.value)}
                      rows={6}
                      placeholder='{"graphs": [{"x": [[1, 0], [0, 1]], "edge_index": [[0, 1], [1, 0]]}, …], "labels": [0, 1, …]}'
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                    />
                  </label>
                  {gnnGraphsError !== null ? (
                    <p className="mt-1 text-xs text-[var(--color-destructive)]">{gnnGraphsError}</p>
                  ) : null}
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    {gnnStrings.inlineValidationNote}
                  </p>
                </div>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  size="sm"
                  disabled={gnnTrainBusy || (gnnSource === "inline" && gnnGraphsText.trim() === "")}
                  onClick={() => void handleGnnTrain()}
                >
                  {gnnTrainBusy ? gnnStrings.submittingLabel : gnnStrings.trainButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {gnnSource === "synthetic"
                    ? fmtN(gnnStrings.syntheticFixtureTemplate, [
                        String(gnnSyntheticN),
                        String(gnnSeed),
                      ])
                    : gnnStrings.inlineFixtureNote}
                </span>
              </div>
              {gnnTrainError !== null ? (
                <div className="mt-3"><ErrorBanner message={gnnTrainError} /></div>
              ) : null}
              {gnnTrainJobId !== null ? (
                <div className="mt-3">
                  <JobRunCard
                    jobId={gnnTrainJobId}
                    resultLabel="the trained GNN model view"
                    onResult={handleGnnTrainResult}
                  />
                </div>
              ) : null}
              {gnnTrainResult !== null ? <GnnModelCard result={gnnTrainResult} /> : null}
              <p className="mt-3 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                {gnnStrings.trainNote}
              </p>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">{gnnStrings.predictHeader}</CardTitle>
              <CardDescription>
                {gnnStrings.predictDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                  <input
                    type="checkbox"
                    checked={gnnPredictProba}
                    onChange={(event) => setGnnPredictProba(event.target.checked)}
                    className="h-4 w-4"
                  />
                  {gnnStrings.predictProbaLabel}
                </label>
                <Button
                  size="sm"
                  disabled={gnnTrainResult === null || gnnPredictBusy || gnnPredictText.trim() === ""}
                  onClick={() => void handleGnnPredict()}
                >
                  {gnnPredictBusy ? gnnStrings.predictingLabel : gnnStrings.predictButton}
                </Button>
              </div>
              <label className="mt-3 block text-xs text-[var(--color-muted-foreground)]">
                {gnnStrings.predictBlockLabel}
                <textarea
                  value={gnnPredictText}
                  onChange={(event) => setGnnPredictText(event.target.value)}
                  rows={5}
                  placeholder='{"graphs": [{"x": [[…]], "edge_index": [[…], […]]}, …]}'
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                />
              </label>
              {gnnPredictError !== null ? (
                <div className="mt-3"><ErrorBanner message={gnnPredictError} /></div>
              ) : null}
              {gnnPredictResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(gnnStrings.predictResultTemplate, [
                      gnnPredictResult.model_id,
                      String(gnnPredictResult.n_graphs),
                      gnnPredictResult.classes.map((c) => formatValue(c)).join(" / "),
                    ])}
                  </p>
                  <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
                    <div className="max-h-64 overflow-auto">
                      <table className="w-full border-collapse text-[11px]">
                        <thead className="sticky top-0 bg-[var(--color-muted)]">
                          <tr>
                            <th scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">{gnnStrings.headerGraph}</th>
                            <th scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">{gnnStrings.headerPrediction}</th>
                            {gnnPredictResult.probabilities !== null
                              ? gnnPredictResult.classes.map((cls, i) => (
                                  <th key={`${String(cls)}-${i}`} scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">
                                    p({formatValue(cls)})
                                  </th>
                                ))
                              : null}
                          </tr>
                        </thead>
                        <tbody>
                          {gnnPredictResult.predictions.map((prediction, i) => (
                            <tr key={i} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                              <td className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">{i}</td>
                              <td className="whitespace-nowrap px-3 py-1 font-medium text-[var(--color-foreground)]">{formatValue(prediction)}</td>
                              {gnnPredictResult.probabilities !== null
                                ? (gnnPredictResult.probabilities[i] ?? []).map((p, j) => (
                                    <td key={j} className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">
                                      {typeof p === "number" ? p.toFixed(4) : "—"}
                                    </td>
                                  ))
                                : null}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
                  {gnnStrings.predictEmptyState}
                </p>
              )}
            </CardContent>
          </Card>

          {/* DL-2: the edge-attribution card — the gnnxai engine's
              per-edge importance + the sized-edge scatter over the
              backend's own circular layout */}
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">{gnnStrings.explainHeader}</CardTitle>
              <CardDescription>
                {gnnStrings.explainDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {gnnTrainResult === null ? (
                <p className="text-sm text-[var(--color-muted-foreground)]">
                  {gnnStrings.explainEmptyState}
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      method
                      <select
                        aria-label={gnnStrings.explainMethodAria}
                        value={gnnExplainMethod}
                        onChange={(event) =>
                          setGnnExplainMethod(
                            event.target.value as
                              | "gnnexplainer"
                              | "pgexplainer"
                              | "attention"
                              | "subgraphx",
                          )
                        }
                        className="mt-1 block w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      >
                        <option value="gnnexplainer">gnnexplainer</option>
                        <option value="pgexplainer">pgexplainer</option>
                        <option value="attention">attention</option>
                        <option value="subgraphx">subgraphx</option>
                      </select>
                    </label>
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      top_k
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={gnnExplainTopK}
                        onChange={(event) => setGnnExplainTopK(Number(event.target.value))}
                        className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      />
                    </label>
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      seed
                      <input
                        type="number"
                        min={0}
                        value={gnnExplainSeed}
                        onChange={(event) => setGnnExplainSeed(Number(event.target.value))}
                        className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      />
                    </label>
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      {gnnStrings.itersLabel}
                      <input
                        type="number"
                        min={10}
                        max={2000}
                        value={gnnExplainItersText}
                        onChange={(event) => setGnnExplainItersText(event.target.value)}
                        placeholder={gnnStrings.itersPlaceholder}
                        className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      />
                    </label>
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      {gnnStrings.targetClassLabel}
                      <input
                        type="number"
                        min={0}
                        value={gnnExplainTargetText}
                        onChange={(event) => setGnnExplainTargetText(event.target.value)}
                        placeholder="argmax"
                        className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      />
                    </label>
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      {gnnStrings.labelsInputLabel}
                      <input
                        type="text"
                        value={gnnExplainLabelsText}
                        onChange={(event) => setGnnExplainLabelsText(event.target.value)}
                        placeholder="[0, 1]"
                        className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <label className="mt-3 block text-xs text-[var(--color-muted-foreground)]">
                    {gnnStrings.explainBlockLabel}
                    <textarea
                      aria-label={gnnStrings.graphsToExplainAria}
                      value={gnnExplainText}
                      onChange={(event) => setGnnExplainText(event.target.value)}
                      rows={5}
                      placeholder='{"graphs": [{"x": [[…]], "edge_index": [[…], […]]}, …]}'
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                    />
                  </label>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Button
                      size="sm"
                      disabled={gnnExplainBusy || gnnExplainText.trim() === ""}
                      onClick={() => void handleGnnExplain()}
                    >
                      {gnnExplainBusy ? gnnStrings.explainingLabel : gnnStrings.explainButton}
                    </Button>
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {fmtN(gnnStrings.explainSelectionTemplate, [
                        gnnTrainResult.model.model_id,
                        gnnExplainMethod,
                      ])}
                    </span>
                  </div>
                  {gnnExplainError !== null ? (
                    <div className="mt-3"><ErrorBanner message={gnnExplainError} /></div>
                  ) : null}
                  {gnnExplainResult !== null ? (
                    <div className="mt-3">
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        {fmtN(gnnStrings.explainResultTemplate, [
                          String(gnnExplainResult.graphs.length),
                          String(gnnExplainResult.top_k),
                          String(gnnExplainResult.seed),
                        ])}
                      </p>
                      {gnnExplainResult.graphs.map((row) => (
                        <GnnExplainRow key={row.index} row={row} />
                      ))}
                    </div>
                  ) : null}
                  <p className="mt-3 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                    {gnnStrings.explainNote}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

        </section>
      )}

      {/*
       * The D-MPNN lane — DL-4 (the roadmap's row 16): the molecular
       * property predictor over a registered dataset's own SMILES
       * column — "give a SMILES column, get a property model" — with
       * the molecular models' OWN predict path over raw SMILES.
       */}
      {stage === "directed-mpnn" && (
        <section className="mt-12">
          <div className="flex flex-wrap items-baseline gap-2 border-t border-[var(--color-border)] pt-6">
            <span className="text-xs text-[var(--color-muted-foreground)]">
              {mpnnStrings.lineageNote}
            </span>
          </div>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">{mpnnStrings.trainHeader}</CardTitle>
              <CardDescription>
                {mpnnStrings.trainDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {mpnnStrings.datasetLabel}
                  <select
                    aria-label={mpnnStrings.molecularDatasetAria}
                    value={mpnnDatasetId ?? ""}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value !== "") {
                        void handleMpnnDatasetPick(value);
                      } else {
                        setMpnnDatasetId(null);
                        setMpnnView(null);
                        setMpnnSmilesColumn("");
                      }
                    }}
                    className="mt-1 block w-48 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">{mpnnStrings.datasetOptionPlaceholder}</option>
                    {datasets.map((row) => (
                      <option key={row.dataset_id} value={row.dataset_id}>
                        {row.name} · {row.shape[0]} rows
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {mpnnStrings.smilesColumnLabel}
                  <select
                    aria-label={mpnnStrings.smilesColumnAria}
                    value={mpnnSmilesColumn}
                    onChange={(event) => setMpnnSmilesColumn(event.target.value)}
                    className="mt-1 block w-36 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">{mpnnStrings.smilesOptionPlaceholder}</option>
                    {(mpnnView?.columns ?? [])
                      .filter((column) => column !== mpnnView?.target)
                      .map((column) => (
                        <option key={column} value={column}>
                          {column}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  hidden
                  <input
                    type="number"
                    min={1}
                    max={512}
                    value={mpnnHidden}
                    onChange={(event) => setMpnnHidden(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  depth
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={mpnnDepth}
                    onChange={(event) => setMpnnDepth(Number(event.target.value))}
                    className="mt-1 w-16 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  epochs
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    value={mpnnEpochs}
                    onChange={(event) => setMpnnEpochs(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  lr
                  <input
                    type="number"
                    min={0.0001}
                    max={1}
                    step={0.001}
                    value={mpnnLr}
                    onChange={(event) => setMpnnLr(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  seed
                  <input
                    type="number"
                    min={0}
                    value={mpnnSeed}
                    onChange={(event) => setMpnnSeed(Number(event.target.value))}
                    className="mt-1 w-16 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <Button
                  size="sm"
                  disabled={
                    mpnnDatasetId === null ||
                    mpnnSmilesColumn === "" ||
                    mpnnTrainBusy ||
                    (mpnnView !== null && mpnnView.task !== "regression")
                  }
                  onClick={() => void handleMpnnTrain()}
                >
                  {mpnnTrainBusy ? mpnnStrings.submittingLabel : mpnnStrings.trainButton}
                </Button>
              </div>
              {mpnnView !== null && mpnnView.task !== "regression" ? (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(mpnnStrings.taskGateTemplate, [String(mpnnView.task)])}
                </p>
              ) : null}
              {mpnnViewError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={mpnnViewError} />
                </div>
              ) : null}
              {mpnnTrainError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={mpnnTrainError} />
                </div>
              ) : null}
              {mpnnTrainJobId !== null ? (
                <div className="mt-3">
                  <JobRunCard
                    jobId={mpnnTrainJobId}
                    resultLabel="the trained D-MPNN model view"
                    onResult={handleMpnnTrainResult}
                  />
                </div>
              ) : null}
              {mpnnTrainResult !== null ? <MpnnModelCard result={mpnnTrainResult} /> : null}
              <p className="mt-3 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                {mpnnStrings.trainNote}
              </p>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">{mpnnStrings.predictHeader}</CardTitle>
              <CardDescription>
                {mpnnStrings.predictDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label className="block text-xs text-[var(--color-muted-foreground)]">
                {mpnnStrings.smilesInputLabel}
                <textarea
                  aria-label={mpnnStrings.smilesPredictAria}
                  rows={4}
                  value={mpnnPredictText}
                  onChange={(event) => setMpnnPredictText(event.target.value)}
                  placeholder={"CCO\nCCN\nc1ccccc1"}
                  className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                />
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  disabled={mpnnTrainResult === null || mpnnPredictBusy}
                  onClick={() => void handleMpnnPredict()}
                >
                  {mpnnPredictBusy ? mpnnStrings.predictingLabel : mpnnStrings.predictButton}
                </Button>
                {mpnnTrainResult === null ? (
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    {mpnnStrings.predictEmptyNote}
                  </span>
                ) : null}
              </div>
              {mpnnPredictError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={mpnnPredictError} />
                </div>
              ) : null}
              {mpnnPredictResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs font-medium text-[var(--color-foreground)]">
                    {fmtN(mpnnStrings.predictResultTemplate, [
                      String(mpnnPredictResult.n_valid),
                      String(mpnnPredictResult.n_rejected),
                    ])}
                  </p>
                  <div className="mt-2 max-h-64 overflow-y-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr className="text-left text-[var(--color-muted-foreground)]">
                          <th scope="col" className="px-3 py-2">{mpnnStrings.headerRow}</th>
                          <th scope="col" className="px-3 py-2">{mpnnStrings.headerSmiles}</th>
                          <th scope="col" className="px-3 py-2">{mpnnStrings.headerPrediction}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mpnnPredictResult.predictions.map((row) => (
                          <tr
                            key={row.index}
                            className="border-t border-[var(--color-border)] text-[var(--color-foreground)]"
                          >
                            <td className="px-3 py-1.5">{row.index}</td>
                            <td className="px-3 py-1.5 font-mono">{row.smiles}</td>
                            <td className="px-3 py-1.5">{row.prediction.toFixed(3)}</td>
                          </tr>
                        ))}
                        {mpnnPredictResult.rejected.map((row) => (
                          <tr
                            key={`rejected-${row.index}`}
                            className="border-t border-[var(--color-border)] text-[var(--color-muted-foreground)]"
                          >
                            <td className="px-3 py-1.5">{row.index}</td>
                            <td className="px-3 py-1.5 font-mono">
                              {row.smiles ?? "—"}
                            </td>
                            <td className="px-3 py-1.5">
                              {fmtN(mpnnStrings.rejectedCellTemplate, [row.error])}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

        </section>
      )}

      {/*
       * The sequence-CNN lane — part18 §5.2's convolutional card: the
       * 3-D-only temporal conv over inline sequences or the backend's
       * deterministic motif fixture, with the sequence models' OWN
       * predict path (never the tabular /ml/predict).
       */}
      {stage === "sequence-cnn" && (
        <section className="mt-12">
          <div className="flex flex-wrap items-baseline gap-2 border-t border-[var(--color-border)] pt-6">
            <span className="text-xs text-[var(--color-muted-foreground)]">
              {seqStrings.lineageNote}
            </span>
          </div>
          <Card className="mt-3">
            <CardHeader>
              <CardTitle className="text-base">{seqStrings.trainHeader}</CardTitle>
              <CardDescription>
                {seqStrings.trainDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {seqStrings.sourceLabel}
                  <select
                    value={cnnSource}
                    onChange={(event) =>
                      setCnnSource(event.target.value as typeof cnnSource)
                    }
                    className="mt-1 w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    aria-label={seqStrings.cnnSourceAria}
                  >
                    <option value="synthetic">{seqStrings.sourceOptionSynthetic}</option>
                    <option value="inline">{seqStrings.sourceOptionInline}</option>
                  </select>
                </label>
                {cnnSource === "synthetic" ? (
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {seqStrings.motifCountLabel}
                    <input
                      type="number"
                      min={10}
                      max={500}
                      value={cnnSyntheticN}
                      onChange={(event) => setCnnSyntheticN(Number(event.target.value))}
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                ) : (
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    task
                    <select
                      value={cnnTask}
                      onChange={(event) =>
                        setCnnTask(event.target.value as typeof cnnTask)
                      }
                      className="mt-1 w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      aria-label={seqStrings.cnnTaskAria}
                    >
                      <option value="classification">classification</option>
                      <option value="regression">regression</option>
                    </select>
                  </label>
                )}
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  seed
                  <input
                    type="number"
                    min={0}
                    value={cnnSeed}
                    onChange={(event) => setCnnSeed(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  channels
                  <input
                    type="number"
                    min={1}
                    max={128}
                    value={cnnChannels}
                    onChange={(event) => setCnnChannels(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  kernel (odd)
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={cnnKernel}
                    onChange={(event) => setCnnKernel(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  layers
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={cnnLayers}
                    onChange={(event) => setCnnLayers(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  epochs
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    step={5}
                    value={cnnEpochs}
                    onChange={(event) => setCnnEpochs(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  lr
                  <input
                    type="number"
                    min={0.0001}
                    max={1}
                    step={0.001}
                    value={cnnLr}
                    onChange={(event) => setCnnLr(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
              </div>
              {cnnSource === "inline" ? (
                <div className="mt-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {seqStrings.inlineBlockLabel}
                    <textarea
                      value={cnnInlineText}
                      onChange={(event) => setCnnInlineText(event.target.value)}
                      rows={6}
                      placeholder='{"sequences": [[[0.1, 0.2], [0.3, 0.4], …], …], "labels": [0, 1, …]}'
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                    />
                  </label>
                  {cnnInlineError !== null ? (
                    <p className="mt-1 text-xs text-[var(--color-destructive)]">{cnnInlineError}</p>
                  ) : null}
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    {seqStrings.inlineValidationNote}
                  </p>
                </div>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  size="sm"
                  disabled={cnnTrainBusy || (cnnSource === "inline" && cnnInlineText.trim() === "")}
                  onClick={() => void handleCnnTrain()}
                >
                  {cnnTrainBusy ? seqStrings.submittingLabel : seqStrings.trainButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {cnnSource === "synthetic"
                    ? fmtN(seqStrings.syntheticFixtureTemplate, [
                        String(cnnSyntheticN),
                        String(cnnSeed),
                      ])
                    : seqStrings.inlineFixtureNote}
                </span>
              </div>
              {cnnTrainError !== null ? (
                <div className="mt-3"><ErrorBanner message={cnnTrainError} /></div>
              ) : null}
              {cnnTrainJobId !== null ? (
                <div className="mt-3">
                  <JobRunCard
                    jobId={cnnTrainJobId}
                    resultLabel="the trained sequence model view"
                    onResult={handleCnnTrainResult}
                  />
                </div>
              ) : null}
              {cnnTrainResult !== null ? <CnnModelCard result={cnnTrainResult} /> : null}
              <p className="mt-3 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                {seqStrings.trainNote}
              </p>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">{seqStrings.predictHeader}</CardTitle>
              <CardDescription>
                {seqStrings.predictDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                  <input
                    type="checkbox"
                    checked={cnnPredictProba}
                    onChange={(event) => setCnnPredictProba(event.target.checked)}
                    className="h-4 w-4"
                  />
                  {seqStrings.predictProbaLabel}
                </label>
                <Button
                  size="sm"
                  disabled={cnnTrainResult === null || cnnPredictBusy || cnnPredictText.trim() === ""}
                  onClick={() => void handleCnnPredict()}
                >
                  {cnnPredictBusy ? seqStrings.predictingLabel : seqStrings.predictButton}
                </Button>
              </div>
              <label className="mt-3 block text-xs text-[var(--color-muted-foreground)]">
                {seqStrings.predictBlockLabel}
                <textarea
                  value={cnnPredictText}
                  onChange={(event) => setCnnPredictText(event.target.value)}
                  rows={5}
                  placeholder='{"sequences": [[[…steps…], …], …]}'
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                />
              </label>
              {cnnPredictError !== null ? (
                <div className="mt-3"><ErrorBanner message={cnnPredictError} /></div>
              ) : null}
              {cnnPredictResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(seqStrings.predictResultTemplate, [
                      cnnPredictResult.modelId,
                      String(cnnPredictResult.nSequences),
                    ])}
                    {cnnPredictResult.classes !== null
                      ? fmtN(seqStrings.predictClassesTemplate, [
                          cnnPredictResult.classes.map((c) => formatValue(c)).join(" / "),
                        ])
                      : ""}
                  </p>
                  <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
                    <div className="max-h-64 overflow-auto">
                      <table className="w-full border-collapse text-[11px]">
                        <thead className="sticky top-0 bg-[var(--color-muted)]">
                          <tr>
                            <th scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">{seqStrings.headerSequence}</th>
                            <th scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">{seqStrings.headerPrediction}</th>
                            {cnnPredictResult.probabilities !== null && cnnPredictResult.classes !== null
                              ? cnnPredictResult.classes.map((cls, i) => (
                                  <th key={`${String(cls)}-${i}`} scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">
                                    p({formatValue(cls)})
                                  </th>
                                ))
                              : null}
                          </tr>
                        </thead>
                        <tbody>
                          {cnnPredictResult.predictions.map((prediction, i) => (
                            <tr key={i} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                              <td className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">{i}</td>
                              <td className="whitespace-nowrap px-3 py-1 font-medium text-[var(--color-foreground)]">{formatValue(prediction)}</td>
                              {cnnPredictResult.probabilities !== null
                                ? (cnnPredictResult.probabilities[i] ?? []).map((p, j) => (
                                    <td key={j} className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">
                                      {typeof p === "number" ? p.toFixed(4) : "—"}
                                    </td>
                                  ))
                                : null}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
                  {seqStrings.predictEmptyState}
                </p>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/*
       * The tabular-autoencoder lane — part18 §5.5's representation
       * card: latent coordinates, reconstruction errors and the honest
       * outlier ranking over the SELECTED dataset (unsupervised — its
       * own encode lane, never the supervised predict path).
       */}
      {stage === "tabular-autoencoder" && (
        <section className="mt-12">
          <div className="flex flex-wrap items-baseline gap-2 border-t border-[var(--color-border)] pt-6">
            <span className="text-xs text-[var(--color-muted-foreground)]">
              {aeStrings.lineageNote}
            </span>
          </div>
          <Card className="mt-3">
            <CardHeader>
              <CardTitle className="text-base">{aeStrings.trainHeader}</CardTitle>
              <CardDescription>
                {aeStrings.trainDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {aeStrings.latentDimLabel}
                  <input
                    type="number"
                    min={1}
                    max={64}
                    value={aeLatentDim}
                    onChange={(event) => setAeLatentDim(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    aria-label={aeStrings.latentDimAria}
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {aeStrings.hiddenLabel}
                  <input
                    type="text"
                    value={aeHiddenText}
                    onChange={(event) => setAeHiddenText(event.target.value)}
                    placeholder={aeStrings.hiddenPlaceholder}
                    className="mt-1 w-48 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  epochs
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    step={10}
                    value={aeEpochs}
                    onChange={(event) => setAeEpochs(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  size="sm"
                  disabled={aeTrainBusy || selectedId === null}
                  onClick={() => void handleAeTrain()}
                >
                  {aeTrainBusy ? aeStrings.submittingLabel : aeStrings.trainButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {selectedId !== null
                    ? fmtN(aeStrings.selectionTemplate, [
                        selectedId,
                        String(selected?.n_features ?? "?"),
                      ])
                    : aeStrings.selectDatasetNote}
                </span>
              </div>
              {aeTrainError !== null ? (
                <div className="mt-3"><ErrorBanner message={aeTrainError} /></div>
              ) : null}
              {aeTrainJobId !== null ? (
                <div className="mt-3">
                  <JobRunCard
                    jobId={aeTrainJobId}
                    resultLabel="the trained autoencoder view"
                    onResult={handleAeTrainResult}
                  />
                </div>
              ) : null}
              {aeTrainResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    model {aeTrainResult.model.model_id} · task{" "}
                    {aeTrainResult.model.task} · latent dim{" "}
                    {aeTrainResult.latentDim} · {aeTrainResult.nIter} epochs ·
                    mean reconstruction error{" "}
                    {typeof aeTrainResult.meanReconstructionError === "number"
                      ? aeTrainResult.meanReconstructionError.toFixed(4)
                      : "—"}
                  </p>
                </div>
              ) : null}
              {aeTrainResult !== null ? (
                <div className="mt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={aeEncodeBusy || selectedId === null}
                    onClick={() => void handleAeEncode()}
                  >
                    {aeEncodeBusy ? aeStrings.encodingLabel : aeStrings.encodeButton}
                  </Button>
                  <span className="ml-2 text-xs text-[var(--color-muted-foreground)]">
                    {aeStrings.encodeCompanionNote}
                  </span>
                </div>
              ) : null}
              {aeEncodeError !== null ? (
                <div className="mt-3"><ErrorBanner message={aeEncodeError} /></div>
              ) : null}
              {aeEncodeResult !== null ? (
                <div className="mt-3">
                  {aeEncodeResult.latentDim === 2 ? (
                    <AeLatentScatter result={aeEncodeResult} />
                  ) : null}
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {aeEncodeResult.nRows} rows · mean reconstruction error{" "}
                    {typeof aeEncodeResult.meanReconstructionError === "number"
                      ? aeEncodeResult.meanReconstructionError.toFixed(4)
                      : "—"}
                    {" · top-"}{aeEncodeResult.topOutliers.length}{" outliers: "}
                    {aeEncodeResult.topOutliers
                      .map((o) =>
                        `#${o.index} (${typeof o.error === "number" ? o.error.toFixed(3) : "—"})`,
                      )
                      .join(", ")}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(aeStrings.heuristicNoteTemplate, [aeEncodeResult.note])}
                  </p>
                </div>
              ) : null}
              <p className="mt-3 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                {aeStrings.trainNote}
              </p>
            </CardContent>
          </Card>
        </section>
      )}
    </WorkflowShell>
  );
}

/** The sequence-CNN lane's inline JSON gate (validated client-side). */
function parseCnnInlineSequences(
  text: string,
  mode: "train" | "predict",
): { sequences: number[][][]; labels: number[] } | undefined {
  const trimmed = text.trim();
  if (trimmed === "") {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(
      "the inline sequences block is not valid JSON — expected " +
        '{"sequences": [[[…steps…], …], …], "labels": […]}',
    );
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("the inline sequences block must be an object");
  }
  const r = parsed as Record<string, unknown>;
  const rows = r["sequences"];
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('the block needs a non-empty "sequences" array');
  }
  const sequences: number[][][] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length === 0) {
      throw new Error("each sequence must be a non-empty array of steps");
    }
    const steps: number[][] = [];
    for (const step of row) {
      if (!Array.isArray(step) || step.some((v) => typeof v !== "number")) {
        throw new Error("each step must be an array of numbers (the channels)");
      }
      steps.push(step as number[]);
    }
    sequences.push(steps);
  }
  const widths = new Set(sequences.map((s) => s.length));
  const channelWidths = new Set(
    sequences.flatMap((s) => s.map((step) => step.length)),
  );
  if (widths.size > 1) {
    throw new Error(
      `all sequences must share one seq_len — got lengths ${[...widths].slice(0, 5)}`,
    );
  }
  if (channelWidths.size > 1) {
    throw new Error(
      `all steps must share one channel width — got ${[...channelWidths].slice(0, 5)}`,
    );
  }
  if (mode === "train") {
    const labels = r["labels"];
    if (!Array.isArray(labels)) {
      throw new Error('the inline training block needs its "labels" array');
    }
    if (labels.length !== sequences.length) {
      throw new Error(
        `sequences has ${sequences.length} rows; labels has ${labels.length}`,
      );
    }
    return {
      sequences,
      labels: labels.map((v) => {
        if (typeof v !== "number" || !Number.isFinite(v)) {
          throw new Error("labels must be numeric (one per sequence)");
        }
        return v;
      }),
    };
  }
  return { sequences, labels: [] };
}

/** The autoencoder lane's hidden-stack gate. */
function parseAeHidden(text: string): number[] {
  const trimmed = text.trim();
  if (trimmed === "") {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("the hidden layers block is not valid JSON — expected [16]");
  }
  if (!Array.isArray(parsed)) {
    throw new Error("the hidden layers must be a JSON list of widths");
  }
  return parsed.map((v) => {
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1) {
      throw new Error("hidden layer widths must be positive integers");
    }
    return v;
  });
}

/** The latent scatter's traces (the 2-D projection only) — each
 * point carries its row index and its own reconstruction error in
 * customdata (part23 §5.3), so the hover and the click-inspection
 * detail name the real row, never a plot coordinate. */
function buildLatentTraces(
  result: AutoencoderEncodeResponse,
): PlotTrace[] {
  const xs = result.latent.map((row) => row[0] ?? 0);
  const ys = result.latent.map((row) => row[1] ?? 0);
  const top = new Set(result.topOutliers.map((o) => o.index));
  const normalXs: number[] = [];
  const normalYs: number[] = [];
  const normalData: (readonly unknown[])[] = [];
  const outlierXs: number[] = [];
  const outlierYs: number[] = [];
  const outlierData: (readonly unknown[])[] = [];
  for (const [i, x] of xs.entries()) {
    const point: readonly unknown[] = [
      i,
      result.reconstructionErrors[i] ?? null,
    ];
    if (top.has(i)) {
      outlierXs.push(x);
      outlierYs.push(ys[i] ?? 0);
      outlierData.push(point);
    } else {
      normalXs.push(x);
      normalYs.push(ys[i] ?? 0);
      normalData.push(point);
    }
  }
  const hovertemplate =
    "latent point %{customdata[0]}" +
    " · recon error %{customdata[1]:.4g}<extra></extra>";
  const traces: PlotTrace[] = [
    {
      name: "rows",
      x: normalXs,
      y: normalYs,
      customdata: normalData,
      hovertemplate,
      mode: "markers",
      type: "scatter",
      marker: { size: 5, opacity: 0.7, color: "var(--chart-1)" },
    },
  ];
  if (outlierXs.length > 0) {
    traces.push({
      name: "top reconstruction errors",
      x: outlierXs,
      y: outlierYs,
      customdata: outlierData,
      hovertemplate,
      mode: "markers",
      type: "scatter",
      marker: {
        size: 8,
        symbol: "x",
        opacity: 0.95,
        color: "var(--chart-3)",
      },
    });
  }
  return traces;
}

/**
 * part23 §5.2/§5.3 — the autoencoder's 2-D latent projection with its
 * point inspection: a click names the row's own index and
 * reconstruction error under the chart (a new encode answer clears
 * the selection). The reconstruction error is the engine's own
 * heuristic ranking, never ground truth.
 */
function AeLatentScatter({
  result,
}: {
  result: AutoencoderEncodeResponse;
}) {
  const [selected, setSelected] = useState<{
    readonly index: unknown;
    readonly error: number | null;
  } | null>(null);
  // §5.3 — no stale selection across a new encode answer
  useEffect(() => {
    setSelected(null);
  }, [result]);
  const traces = useMemo(() => buildLatentTraces(result), [result]);
  // §5.3 — a click maps the point's own customdata (the row index and
  // its reconstruction error) into the detail line
  const handlePointSelect = (point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 2) return;
    setSelected({ index: data[0], error: asNumberOrNull(data[1]) });
  };
  return (
    <div>
      <PlotlyFigure
        data={traces}
        ariaLabel="the autoencoder's 2-D latent projection"
        emptyHint="No encoded rows to chart — encode a dataset first."
        onPointSelect={handlePointSelect}
      />
      {selected !== null ? (
        <div
          className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {`latent point ${String(selected.index)} · reconstruction error ${selected.error === null ? "—" : formatValue(selected.error)}`}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSelected(null)}
            >
              Clear
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** The sequence model's own honest card (the train result view). */
function CnnModelCard({ result }: { result: CnnTrainResult }) {
  const { t } = useTranslation();
  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
      <p className="text-xs text-[var(--color-muted-foreground)]">
        model {result.model.model_id} · task {result.model.task} ·{" "}
        {result.model.n_train_rows} sequences · {result.seqLen} steps ×{" "}
        {result.nChannels} channels · {result.nIter} epochs run
        {result.model.sequenceModel ? " · sequence model (own predict path)" : ""}
      </p>
      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
        {typeof result.trainAccuracy === "number"
          ? `train accuracy ${result.trainAccuracy.toFixed(3)}`
          : ""}
        {typeof result.trainMae === "number"
          ? `train MAE ${result.trainMae.toFixed(3)}`
          : ""}
        {result.classes !== null
          ? ` · classes ${result.classes.map((c) => formatValue(c)).join(" / ")}`
          : ""}
      </p>
      {/* part25 Phase 8 — the workflow's own artifacts under the
          workflow (the ownership rule: this card, not the generic
          Visualization, owns the dl-tagged outputs) */}
      <WorkflowArtifactsCard workflow="dl" title={t.dlSequence.workflowArtifactsTitle} />
    </div>
  );
}

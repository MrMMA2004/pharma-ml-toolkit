/**
 * The experiment-run REST client — part16 §15.2 (the Phase-12 lane).
 *
 * Two GET operations, exactly the backend's `/api/v1/runs` surface:
 * the lineage table (filterable summaries, newest first) and the full
 * §15.2 record per run. Read-only by design — runs are recorded at the
 * training points (`routes/ml.py`), never hand-POSTed; the record is
 * the system's, not the user's claim. Every response is narrowed
 * through the parse guards — an unexpected backend shape surfaces as
 * `ApiSchemaError`, not as silent `any`.
 */

import { api } from "@/services/api/client";
import {
  parseExperimentRun,
  parseRunSummary,
  type ExperimentRun,
  type RunListResponse,
  type RunStatus,
  type RunSummary,
} from "./types";

export type {
  ExperimentRun,
  RunListResponse,
  RunStatus,
  RunSummary,
  RunDatasetBlock,
  RunFeatureConfigurationBlock,
  RunPreprocessingBlock,
  RunAlgorithmBlock,
  RunHyperparametersBlock,
  RunParallelismAdvisoryBlock,
  RunCrossValidationBlock,
  RunEvaluationBlock,
  RunModelArtifactBlock,
  RunEnvironmentBlock,
  RunLogsBlock,
  RunMode,
} from "./types";

/** The lineage-table filters (the route's own query parameters). */
export interface RunsListParams {
  /** The run family (e.g. "ml.train"). */
  readonly family?: string;
  /** Filter to one dataset's runs. */
  readonly datasetId?: string;
  /** Filter to one model name. */
  readonly model?: string;
  /** Filter to one of the three honest states. */
  readonly status?: RunStatus;
  /** The listing bound (the backend refuses outside 1..200). */
  readonly limit?: number;
}

/** The G-9 environment card (part24): provenance read FROM the
 *  stored run record, never re-sampled from the live machine. */
export interface RunEnvironmentCard {
  readonly schema: string;
  readonly app_version: string | null;
  readonly git_revision: string | null;
  readonly python_version: string | null;
  readonly platform_string: string | null;
  readonly machine: string | null;
  readonly packages: Readonly<Record<string, string>> | null;
  readonly requirements_sha256: string | null;
  readonly seed: number | null;
  readonly config_hash: string;
  readonly numeric_environment: Readonly<Record<string, string | null>> | null;
  readonly collected_at: string | null;
  readonly source: string | null;
  readonly derived_nulls: string | null;
}

/** One compared row of the G-7 answer. */
export interface RunComparisonRow {
  readonly run_id: string | null;
  readonly model_name: string | null;
  readonly mode: string | null;
  readonly random_seed: number | null;
  readonly cv_mean: number | null;
  readonly cv_std: number | null;
  readonly cv_scores: readonly number[] | null;
  readonly tuned: boolean | null;
  readonly best_params: Readonly<Record<string, unknown>> | null;
  readonly preprocessing: string | null;
  readonly created_at: string | null;
}

/** The G-7 cross-workflow comparison answer (compatibility-gated:
 *  only completed ml.train runs over the same dataset/task/metric). */
export interface RunComparisonView {
  readonly schema: string;
  readonly task: string | null;
  readonly primary_metric: string | null;
  readonly metric_semantics: string;
  readonly dataset_id: string | null;
  readonly dataset_shape: readonly number[] | null;
  readonly dataset_target: string | null;
  readonly runs: readonly RunComparisonRow[];
  readonly best_run_id: string | null;
  readonly notice: string;
}

function parseEnvironmentCard(
  raw: Record<string, unknown>,
  runId: string,
): RunEnvironmentCard {
  const card = raw["card"];
  if (typeof card !== "object" || card === null) {
    throw new Error(`the environment card for ${runId} is malformed`);
  }
  const c = card as Record<string, unknown>;
  const python = (c["python"] ?? {}) as Record<string, unknown>;
  const platform = (c["platform"] ?? {}) as Record<string, unknown>;
  return {
    schema: typeof c["schema"] === "string" ? c["schema"] : "",
    app_version: optString(c["app_version"]),
    git_revision: optString(c["git_revision"]),
    python_version: optString(python["version"]),
    platform_string: optString(platform["platform_string"]),
    machine: optString(platform["machine"]),
    packages:
      typeof c["packages"] === "object" && c["packages"] !== null
        ? (c["packages"] as Record<string, string>)
        : null,
    requirements_sha256: optString(c["requirements_sha256"]),
    seed: typeof c["seed"] === "number" ? c["seed"] : null,
    config_hash: typeof c["config_hash"] === "string" ? c["config_hash"] : "",
    numeric_environment:
      typeof c["numeric_environment"] === "object" &&
      c["numeric_environment"] !== null
        ? (c["numeric_environment"] as Record<string, string | null>)
        : null,
    collected_at: optString(c["collected_at"]),
    source: optString(c["source"]),
    derived_nulls: optString(c["derived_nulls"]),
  };
}

function optString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function parseRunComparison(
  raw: Record<string, unknown>,
): RunComparisonView {
  const rowsRaw = raw["runs"];
  if (!Array.isArray(rowsRaw)) {
    throw new Error("the run comparison answer is malformed");
  }
  const rows: RunComparisonRow[] = rowsRaw.map((item) => {
    if (typeof item !== "object" || item === null) {
      throw new Error("a run comparison row is malformed");
    }
    const r = item as Record<string, unknown>;
    return {
      run_id: optString(r["run_id"]),
      model_name: optString(r["model_name"]),
      mode: optString(r["mode"]),
      random_seed: typeof r["random_seed"] === "number" ? r["random_seed"] : null,
      cv_mean: typeof r["cv_mean"] === "number" ? r["cv_mean"] : null,
      cv_std: typeof r["cv_std"] === "number" ? r["cv_std"] : null,
      cv_scores: Array.isArray(r["cv_scores"])
        ? (r["cv_scores"] as number[])
        : null,
      tuned: typeof r["tuned"] === "boolean" ? r["tuned"] : null,
      best_params:
        typeof r["best_params"] === "object" && r["best_params"] !== null
          ? (r["best_params"] as Record<string, unknown>)
          : null,
      preprocessing: optString(r["preprocessing"]),
      created_at: optString(r["created_at"]),
    };
  });
  const shape = raw["dataset_shape"];
  return {
    schema: typeof raw["schema"] === "string" ? raw["schema"] : "",
    task: optString(raw["task"]),
    primary_metric: optString(raw["primary_metric"]),
    metric_semantics:
      typeof raw["metric_semantics"] === "string" ? raw["metric_semantics"] : "",
    dataset_id: optString(raw["dataset_id"]),
    dataset_shape: Array.isArray(shape) ? (shape as number[]) : null,
    dataset_target: optString(raw["dataset_target"]),
    runs: rows,
    best_run_id: optString(raw["best_run_id"]),
    notice: typeof raw["notice"] === "string" ? raw["notice"] : "",
  };
}

export const runsApi = {
  /** `GET /api/v1/runs` — the lineage table (newest first). */
  async list(params?: RunsListParams): Promise<RunListResponse> {
    const parts: string[] = [];
    if (params?.family !== undefined) {
      parts.push(`family=${encodeURIComponent(params.family)}`);
    }
    if (params?.datasetId !== undefined) {
      parts.push(`dataset_id=${encodeURIComponent(params.datasetId)}`);
    }
    if (params?.model !== undefined) {
      parts.push(`model=${encodeURIComponent(params.model)}`);
    }
    if (params?.status !== undefined) {
      parts.push(`status=${encodeURIComponent(params.status)}`);
    }
    if (params?.limit !== undefined) {
      parts.push(`limit=${encodeURIComponent(String(params.limit))}`);
    }
    const path =
      parts.length === 0 ? "/api/v1/runs" : `/api/v1/runs?${parts.join("&")}`;
    const raw = await api.get<Record<string, unknown>>(path);
    const items = raw["runs"];
    if (!Array.isArray(items)) {
      return { runs: [], count: 0 };
    }
    const runs = items.map((item, i) => parseRunSummary(item, `runs[${i}]`));
    const count = typeof raw["count"] === "number" ? raw["count"] : runs.length;
    return { runs, count };
  },

  /** `GET /api/v1/runs/{run_id}` — the full §15.2 record. */
  async detail(runId: string): Promise<ExperimentRun> {
    const raw = await api.get<Record<string, unknown>>(
      `/api/v1/runs/${encodeURIComponent(runId)}`,
    );
    return parseExperimentRun(raw, `run ${runId}`);
  },

  // -- part25 Phase 9 — the analysis-result lifecycle -----------------

  /** `GET /api/v1/runs/trash` — the restorable trash view. */
  async trash(): Promise<readonly RunSummary[]> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/runs/trash",
    );
    const items = raw["runs"];
    if (!Array.isArray(items)) {
      return [];
    }
    return items.map((item, i) => parseRunSummary(item, `trash[${i}]`));
  },

  /**
   * `POST /api/v1/runs/bulk-delete` — soft (restorable trash) or
   * purge (permanent, TRASHED rows only, `confirmPurge` required).
   * Never cascades: the model artifact / job history / dataset stay.
   */
  async bulkDelete(
    runIds: readonly string[],
    mode: "soft" | "purge",
    confirmPurge: boolean = false,
  ): Promise<RunBulkResponse> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/runs/bulk-delete",
      { run_ids: runIds, mode, confirm_purge: confirmPurge },
    );
    return parseRunBulkResponse(raw);
  },

  /** `POST /api/v1/runs/bulk-restore` — the undo lane. */
  async bulkRestore(runIds: readonly string[]): Promise<RunBulkResponse> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/runs/bulk-restore",
      { run_ids: runIds },
    );
    return parseRunBulkResponse(raw);
  },

  /** `GET /api/v1/runs/{run_id}/environment-card` — the G-9 card for
   *  one run, built FROM the stored record (the environment captured
   *  at training time, the seed, the hashed configuration echo) —
   *  a card read years later describes the RUN's environment. */
  async environmentCard(
    runId: string,
  ): Promise<{ run_id: string; card: RunEnvironmentCard }> {
    const raw = await api.get<Record<string, unknown>>(
      `/api/v1/runs/${encodeURIComponent(runId)}/environment-card`,
    );
    return {
      run_id: typeof raw["run_id"] === "string" ? raw["run_id"] : runId,
      card: parseEnvironmentCard(raw, runId),
    };
  },

  /** `POST /api/v1/runs/compare` — the G-7 cross-workflow comparison
   *  (2..8 runs; only completed ml.train runs over the same dataset,
   *  task type and metric definition compare — everything else is
   *  refused with the dimension named). */
  async compare(runIds: readonly string[]): Promise<RunComparisonView> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/runs/compare",
      { run_ids: runIds },
    );
    return parseRunComparison(raw);
  },
};

/** One per-ID outcome row (the analysis-result bulk lanes). */
export interface RunBulkOutcomeRow {
  readonly run_id: string;
  readonly outcome:
    | "deleted"
    | "already_deleted"
    | "restored"
    | "not_in_trash"
    | "blocked"
    | "purged"
    | "unknown";
}

/** The runs bulk-delete/restore answer. */
export interface RunBulkResponse {
  readonly action: string;
  readonly mode?: string;
  readonly outcomes: readonly RunBulkOutcomeRow[];
  readonly duplicates: readonly string[];
  readonly summary: Readonly<Record<string, number>>;
}

function parseRunBulkResponse(
  raw: Record<string, unknown>,
): RunBulkResponse {
  const outcomes = raw["outcomes"];
  const duplicates = raw["duplicates"];
  const summary = raw["summary"];
  if (!Array.isArray(outcomes) || !Array.isArray(duplicates) ||
      typeof summary !== "object" || summary === null) {
    throw new Error("the runs bulk answer is malformed");
  }
  return {
    action: typeof raw["action"] === "string" ? raw["action"] : "bulk",
    mode: typeof raw["mode"] === "string" ? raw["mode"] : undefined,
    outcomes: outcomes as readonly RunBulkOutcomeRow[],
    duplicates: duplicates as readonly string[],
    summary: summary as Readonly<Record<string, number>>,
  };
}

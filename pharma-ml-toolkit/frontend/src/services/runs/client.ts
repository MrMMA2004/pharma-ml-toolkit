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

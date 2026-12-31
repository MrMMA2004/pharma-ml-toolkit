/**
 * The dataset client — part11 §11.1's Datasets workflow service
 * (Phase Three services, part two: the Dataset Client block of §5.2).
 *
 * The backend contract (mirrored field-for-field; the Python drift
 * guards in `tests/test_frontend_services.py` pin the route list AND
 * the multipart form-field names against `routes/datasets.py`):
 *
 * * `POST /api/v1/datasets` — multipart upload: the fields `file`
 *   (the CSV/TSV/TXT/XLSX table), `target`, `task`, `mode` — answered
 *   by `{mode: "job", job: JobView}` (default) or `{mode: "sync",
 *   dataset: DatasetView}`. One request = one file (§17.2: upload
 *   once, then reference the stable `dataset_id`).
 * * `GET /api/v1/datasets` / `GET /api/v1/datasets/{id}` /
 *   `GET /api/v1/datasets/{id}/preview?limit=N` (paginated preview,
 *   §17.3) / `DELETE /api/v1/datasets/{id}`.
 * * `POST /api/v1/datasets/{id}/profile` and `POST …/{id}/split` —
 *   `ProfileRequest` / `SplitRequest` bodies straight from the
 *   generated OpenAPI types (`src/types/api.d.ts`, §12.2's one DTO
 *   source — no hand-duplicated request schema).
 *
 * The frames themselves NEVER cross the JSON boundary in full: the
 * backend serves bounded previews and the workflows reference
 * `dataset_id` (§17.1's control-plane rule).
 */

import { api } from "@/services/api/client";
import {
  parseArtifactView,
  type ArtifactView,
} from "@/services/artifacts/client";
import type { components } from "@/types/api.d";
import { type JobView, parseJobView } from "@/services/jobs/types";

type ProfileRequest = components["schemas"]["ProfileRequest"];
type SplitRequest = components["schemas"]["SplitRequest"];

/** `frame_payload()` — the backend's bounded, JSON-safe head view. */
export interface FramePreview {
  readonly columns: readonly string[];
  readonly dtypes: Readonly<Record<string, string>>;
  readonly n_rows: number;
  readonly returned: number;
  readonly rows: readonly (readonly unknown[])[];
}

/** `DatasetRecord.view()` — the registry's dataset summary. */
export interface DatasetView {
  readonly dataset_id: string;
  readonly name: string;
  readonly source_filename: string;
  readonly size_bytes: number;
  readonly shape: readonly [number, number];
  readonly columns: readonly string[];
  readonly target: string | null;
  readonly task: string | null;
  readonly n_features: number;
  readonly feature_names: readonly string[];
  readonly classes: unknown;
  readonly class_counts: unknown;
  readonly dropped_columns: readonly string[];
  readonly categorical_columns: readonly string[];
  readonly summary: Readonly<Record<string, unknown>>;
  readonly created_at: string;
  /** Exact SHA-256 of the bytes registered for this dataset, when available. */
  readonly sha256?: string | null;
  /** Provenance for an immutable derived dataset, when applicable. */
  readonly derived?: Readonly<Record<string, unknown>> | null;
  /** part25 Phase 9 — null = live; an ISO timestamp = in the trash. */
  readonly deleted_at?: string | null;
  readonly preview?: FramePreview;
}

export interface DatasetListResponse {
  readonly datasets: readonly DatasetView[];
}
export type TableReshapeOperation =
  | "combine" | "merge" | "groupby" | "pivot"
  | "clean_strings" | "resample" | "rolling" | "filter";

export interface TableReshapeRequest {
  readonly operation: TableReshapeOperation;
  readonly action: "preview" | "register";
  readonly second_dataset_id?: string | null;
  readonly axis?: 0 | 1;
  readonly keys?: readonly string[] | null;
  readonly on?: string | null;
  readonly how?: "inner" | "left" | "outer";
  readonly by?: readonly string[];
  readonly aggregations?: Readonly<Record<string, readonly string[]>> | null;
  readonly index?: readonly string[];
  readonly columns?: string | null;
  readonly values?: string | null;
  readonly aggfunc?: "mean" | "median" | "std" | "min" | "max" | "count" | "sum" | "nunique";
  readonly column?: string | null;
  readonly strip?: boolean;
  readonly lowercase?: boolean;
  readonly uppercase?: boolean;
  readonly collapse_whitespace?: boolean;
  readonly drop_missing?: boolean;
  readonly time_column?: string | null;
  readonly value_columns?: readonly string[];
  readonly rule?: string | null;
  readonly aggregation?: "mean" | "median" | "std" | "min" | "max" | "count" | "sum" | "nunique";
  readonly window?: number;
  readonly min_periods?: number;
  readonly expression?: string | null;
  readonly target?: string | null;
  readonly task?: "classification" | "regression" | null;
}

export interface TableReshapeReport {
  readonly operation: string;
  readonly rows_in: number;
  readonly rows_out: number;
  readonly columns_in: number;
  readonly columns_out: number;
  readonly detail: string;
  readonly dropped: readonly string[];
  readonly summary: string;
}

export interface TableReshapePreview {
  readonly mode: "preview";
  readonly source_dataset_id: string;
  readonly second_dataset_id: string | null;
  readonly shape: readonly [number, number];
  readonly preview: {
    readonly columns: readonly string[];
    readonly rows: readonly (readonly unknown[])[];
    readonly n_rows: number;
    readonly returned: number;
    readonly truncated: boolean;
  };
  readonly suggested_target: string | null;
  readonly report: TableReshapeReport;
}

export interface TableReshapeRegistered {
  readonly mode: "registered";
  readonly source_dataset_id: string;
  readonly dataset: DatasetView;
  readonly report: TableReshapeReport;
}

export type TableReshapeResponse = TableReshapePreview | TableReshapeRegistered;

export interface DatasetFeatureProjectionOptions {
  readonly datasetId: string;
  readonly sourceSha256: string;
  readonly selectedColumns: readonly string[];
  readonly method: "f_classif" | "mutual_info" | "variance" | "redundancy";
  readonly k: number;
  readonly cv: number | null;
  readonly randomState: number | null;
  readonly selectionReport: Readonly<Record<string, unknown>>;
}

export interface DatasetFeatureProjectionResult {
  readonly source_dataset_id: string;
  readonly source_sha256: string;
  readonly selected_columns: readonly string[];
  readonly dataset: DatasetView;
  readonly provenance: Readonly<Record<string, unknown>>;
}

export interface DatasetFeatureProjectionOptions {
  readonly datasetId: string;
  readonly sourceSha256: string;
  readonly selectedColumns: readonly string[];
  readonly method: "f_classif" | "mutual_info" | "variance" | "redundancy";
  readonly k: number;
  readonly cv: number | null;
  readonly randomState: number | null;
  readonly selectionReport: Readonly<Record<string, unknown>>;
}

export interface DatasetFeatureProjectionResult {
  readonly source_dataset_id: string;
  readonly source_sha256: string;
  readonly selected_columns: readonly string[];
  readonly dataset: DatasetView;
  readonly provenance: Readonly<Record<string, unknown>>;
}

export interface DatasetFeatureProjectionOptions {
  readonly datasetId: string;
  readonly sourceSha256: string;
  readonly selectedColumns: readonly string[];
  readonly method: "f_classif" | "mutual_info" | "variance" | "redundancy";
  readonly k: number;
  readonly cv: number | null;
  readonly randomState: number | null;
  readonly selectionReport: Readonly<Record<string, unknown>>;
}

export interface DatasetFeatureProjectionResult {
  readonly source_dataset_id: string;
  readonly source_sha256: string;
  readonly selected_columns: readonly string[];
  readonly dataset: DatasetView;
  readonly provenance: Readonly<Record<string, unknown>>;
}

/** One schema row of the batch column bridge. */
export interface DatasetColumnSchema {
  readonly name: string;
  readonly dtype: string;
  readonly numeric: boolean;
  readonly unit: string | null;
  readonly non_null: number;
}

/** The `POST /datasets/{id}/columns` answer — aligned, bounded, explicit. */
export interface DatasetColumnsResult {
  readonly dataset_id: string;
  readonly dataset_name: string;
  readonly columns: readonly DatasetColumnSchema[];
  readonly n_rows: number;
  readonly returned: number;
  readonly truncated: boolean;
  readonly sampling_method: "none" | "head" | "evenly";
  readonly row_index: readonly (string | number)[];
  readonly values: Readonly<Record<string, readonly (string | number | null)[]>>;
  readonly null_masks: Readonly<Record<string, readonly boolean[]>>;
}

/** The sync-mode upload answer. */
export interface DatasetSyncUploadResponse {
  readonly mode: "sync";
  readonly dataset: DatasetView;
}

/** The job-mode upload answer (the default). */
export interface DatasetJobUploadResponse {
  readonly mode: "job";
  readonly job: JobView;
}

export type DatasetUploadResponse =
  | DatasetSyncUploadResponse
  | DatasetJobUploadResponse;

/** The split-side preview (`_side_view`). */
export interface SplitSideView {
  readonly rows: number;
  readonly columns: readonly string[];
  readonly target_balance?: Readonly<Record<string, number>>;
  readonly preview: FramePreview;
}

/** The split strategy vocabulary the backend's DS-1 lane serves. */
export type SplitStrategy =
  | "random"
  | "stratified"
  | "scaffold"
  | "group"
  | "kennard_stone"
  | "temporal";

/** One side's cohort census for the group-carrying strategies (DS-1). */
export interface SplitGroupCensusSide {
  readonly n_groups: number;
  readonly top_groups: ReadonlyArray<readonly [string, number]>;
}

/** The DS-1 group census — per-side cohort counts + the leakage verdict. */
export interface SplitGroupCensus {
  readonly sides: Readonly<Record<string, SplitGroupCensusSide>>;
  readonly shared_groups: readonly string[];
}

/** `POST /api/v1/datasets/{id}/split` — the split report. */
export interface DatasetSplitResponse {
  readonly target: string | null;
  readonly stratified: boolean;
  readonly random_state: number;
  readonly strategy: SplitStrategy | null;
  readonly smiles_column: string | null;
  readonly group_column: string | null;
  readonly group_census: SplitGroupCensus | null;
  readonly sides: Readonly<Record<string, SplitSideView>>;
  readonly n_rows: number;
}

/** `POST /api/v1/datasets/{id}/profile` — the profile wrapper. */
export interface DatasetProfileResponse {
  readonly profile: Readonly<Record<string, unknown>>;
}

/**
 * `GET /api/v1/datasets/{id}/column/{column}` — one column's values,
 * bounded by the chemistry engine's own request cap (500). `truncated`
 * states plainly whether the bound clipped the dataset's real rows.
 */
export interface ColumnValues {
  readonly column: string;
  readonly dtype: string;
  readonly n_rows: number;
  readonly returned: number;
  readonly truncated: boolean;
  readonly values: readonly (string | number | null)[];
}

/** the honest schema kinds the batch answer may carry (part33 §3.1). */
export type ColumnKind =
  | "numeric"
  | "integer"
  | "boolean"
  | "string"
  | "datetime"
  | "other";

/**
 * `POST /api/v1/datasets/{id}/columns/batch` — the part33 Phase 3.1
 * (VIZ-01) aligned batch pull: several registered columns in ONE
 * bounded request, every column riding the SAME `row_index` order with
 * its own null mask, plus the schema metadata (`dtypes` + `kinds`) the
 * stat lanes need to pick numeric columns honestly.  Columns assembled
 * from this one answer keep row identity — the regression-pair and
 * matrix lanes never build from separately truncated single-column
 * pulls.
 */
export interface ColumnsBatch {
  readonly dataset_id: string;
  readonly columns: readonly string[];
  readonly dtypes: Readonly<Record<string, string>>;
  readonly kinds: Readonly<Record<string, ColumnKind>>;
  readonly n_rows: number;
  readonly returned: number;
  readonly truncated: boolean;
  readonly row_index: readonly number[];
  readonly values: Readonly<
    Record<string, readonly (string | number | null)[]>
  >;
  readonly null_masks: Readonly<Record<string, readonly boolean[]>>;
  readonly null_counts: Readonly<Record<string, number>>;
}

export interface DatasetUploadOptions {
  /** The target column (null = the loader's auto-detection). */
  readonly target?: string | null;
  /** The task override (null = inferred). */
  readonly task?: string | null;
  /** "job" (default) or "sync" — the backend's two execution lanes. */
  readonly mode?: "job" | "sync";
}

/** DS-5 — the `EndpointDatasetReport` the engine answers: every row
 * that did not survive the preparation is accounted for by exactly
 * one bucket (the honest per-molecule convertibility accounting). */
export interface EndpointPrepareReport {
  readonly smiles_col: string;
  readonly endpoint_col: string;
  readonly unit: string;
  readonly aggregate: string;
  readonly upper_limit: number;
  readonly rows_in: number;
  readonly rows_missing_smiles: number;
  readonly rows_unparsable: number;
  readonly rows_out_of_range: number;
  readonly rows_censored: number;
  readonly rows_valid: number;
  readonly duplicates_collapsed: number;
  readonly rows_out: number;
}

/** The endpoint lane's knobs — the engine's own vocabulary. */
export interface EndpointPrepareOptions {
  value_column?: string | null;
  smiles_column?: string | null;
  unit?: "M" | "mM" | "uM" | "µM" | "nM" | "pM";
  out_col?: string;
  aggregate?: "median" | "mean" | "first" | "keep";
  upper_limit?: number;
  mode?: "job" | "sync";
}

/** The sync answer: the derived dataset + the honest report. */
export interface EndpointPrepareSyncResponse {
  readonly mode: "sync";
  readonly source_dataset_id: string;
  readonly dataset: DatasetView;
  readonly report: EndpointPrepareReport;
}

export type EndpointPrepareResponse =
  | EndpointPrepareSyncResponse
  | { mode: "job"; job: JobView };

/** One per-ID outcome row (the bulk lanes' partial-success contract). */
export interface BulkOutcomeRow {
  readonly dataset_id: string;
  readonly outcome:
    | "deleted"
    | "already_deleted"
    | "restored"
    | "not_in_trash"
    | "blocked"
    | "purged"
    | "unknown";
}

/** The bulk-delete/restore answer (duplicates collapsed + reported). */
export interface BulkLifecycleResponse {
  readonly action: string;
  readonly mode?: string;
  readonly outcomes: readonly BulkOutcomeRow[];
  readonly duplicates: readonly string[];
  readonly summary: Readonly<Record<string, number>>;
}

/**
 * part27 Phase 16 (r678) — one pre-execution preview row (REQ-37): the
 * dataset's own name, its trash state, whether the mode can act on it
 * at all, the honest reason when it cannot, and the dependency counts
 * that SURVIVE the deletion (never cascaded, never guessed).
 */
export interface BulkPreviewRow {
  readonly dataset_id: string;
  readonly name: string | null;
  readonly known: boolean;
  readonly in_trash: boolean;
  readonly actionable: boolean;
  readonly reason: string | null;
  readonly n_models: number;
  readonly n_runs: number;
  readonly n_artifacts: number;
  readonly n_rows: number;
}

/** The pre-execution preview answer (read-only by design). */
export interface BulkPreviewResponse {
  readonly action: "bulk-preview";
  readonly mode: "soft" | "purge";
  readonly rows: readonly BulkPreviewRow[];
  readonly n_ids: number;
  readonly n_actionable: number;
  readonly reversibility: string;
  readonly duplicates: readonly string[];
  readonly cascade_policy: string;
}

/** One dataset's dependency preview (what SURVIVES its deletion). */
export interface DatasetDependencies {
  readonly dataset_id?: string;
  readonly name?: string;
  readonly in_trash?: boolean;
  readonly models: readonly {
    model_id: string;
    name: string;
  }[];
  readonly runs: readonly {
    run_id: string;
    family: string;
    status: string;
  }[];
  readonly artifacts: readonly {
    artifact_id: string;
    kind: string;
  }[];
  readonly source_file: {
    present: boolean;
    note: string;
  };
  readonly cascade_policy: string;
}

function parseBulkResponse(
  raw: Record<string, unknown>,
): BulkLifecycleResponse {
  const outcomes = raw["outcomes"];
  const duplicates = raw["duplicates"];
  const summary = raw["summary"];
  if (!Array.isArray(outcomes) || !Array.isArray(duplicates) ||
      typeof summary !== "object" || summary === null) {
    throw new Error("the bulk answer is malformed (outcomes/duplicates/summary)");
  }
  return {
    action: typeof raw["action"] === "string" ? raw["action"] : "bulk",
    mode: typeof raw["mode"] === "string" ? raw["mode"] : undefined,
    outcomes: outcomes as readonly BulkOutcomeRow[],
    duplicates: duplicates as readonly string[],
    summary: summary as Readonly<Record<string, number>>,
  };
}

/**
 * part27 Phase 16 (r678) — narrow the pre-execution preview answer
 * (REQ-37).  Every field is the route's own verdict, narrowed
 * honestly: an unknown id keeps its ``null`` name and its own
 * reason; the ``soft`` / ``purge`` mode rides verbatim; the
 * reversibility + cascade statements are the route's own strings.
 */
export function parseBulkPreviewResponse(
  raw: Record<string, unknown>,
): BulkPreviewResponse {
  const rows = raw["rows"];
  if (!Array.isArray(rows)) {
    throw new Error("the bulk-preview answer is malformed (rows)");
  }
  const mode = raw["mode"] === "purge" ? "purge" : "soft";
  const text = (value: unknown): string =>
    typeof value === "string" ? value : "";
  return {
    action: "bulk-preview",
    mode,
    rows: rows.map(
      (rowRaw): BulkPreviewRow => {
        if (typeof rowRaw !== "object" || rowRaw === null) {
          throw new Error("the bulk-preview row is not an object");
        }
        const row = rowRaw as Record<string, unknown>;
        const num = (value: unknown): number =>
          typeof value === "number" && Number.isFinite(value) ? value : 0;
        return {
          dataset_id: text(row["dataset_id"]),
          name: typeof row["name"] === "string" ? row["name"] : null,
          known: row["known"] === true,
          in_trash: row["in_trash"] === true,
          actionable: row["actionable"] === true,
          reason: typeof row["reason"] === "string" ? row["reason"] : null,
          n_models: num(row["n_models"]),
          n_runs: num(row["n_runs"]),
          n_artifacts: num(row["n_artifacts"]),
          n_rows: num(row["n_rows"]),
        };
      },
    ),
    n_ids: typeof raw["n_ids"] === "number" ? raw["n_ids"] : rows.length,
    n_actionable:
      typeof raw["n_actionable"] === "number" ? raw["n_actionable"] : 0,
    reversibility: text(raw["reversibility"]),
    duplicates: Array.isArray(raw["duplicates"])
      ? (raw["duplicates"] as readonly string[])
      : [],
    cascade_policy: text(raw["cascade_policy"]),
  };
}

/** The `GET /datasets/{id}/dataset-card` answer (bounded, artifact-backed). */
export interface DatasetCardResult {
  readonly datasetId: string;
  readonly fmt: string;
  readonly markdown: string;
  readonly html: string;
  readonly artifact: ArtifactView;
}

export const datasetsApi = {
  /**
   * `POST /api/v1/datasets` — multipart streaming upload through the
   * REAL reader. The file is appended untouched; the browser sets
   * the multipart boundary itself (the REST client's postForm lane
   * deliberately sends no JSON content-type).
   */
  async upload(
    file: File,
    options?: DatasetUploadOptions,
  ): Promise<DatasetUploadResponse> {
    const form = new FormData();
    form.append("file", file, file.name);
    const target = options?.target ?? null;
    const task = options?.task ?? null;
    form.append("target", target === null ? "" : target);
    form.append("task", task === null ? "" : task);
    form.append("mode", options?.mode ?? "job");
    const raw = (await api.postForm("/api/v1/datasets", form)) as Record<
      string,
      unknown
    >;
    if (raw["mode"] === "sync") {
      return {
        mode: "sync",
        dataset: parseDatasetView(raw["dataset"], "upload(sync)"),
      };
    }
    return {
      mode: "job",
      job: parseJobView(raw["job"], "upload(job)"),
    };
  },

  /** `GET /api/v1/datasets` — the registry (oldest-first). */
  async list(): Promise<DatasetListResponse> {
    const raw = await api.get<Record<string, unknown>>("/api/v1/datasets");
    const items = raw["datasets"];
    if (!Array.isArray(items)) {
      return { datasets: [] };
    }
    return {
      datasets: items.map((item, i) =>
        parseDatasetView(item, `datasets[${i}]`),
      ),
    };
  },

  /** `GET /api/v1/datasets/{id}` — the summary + a 10-row preview. */
  async view(datasetId: string): Promise<DatasetView> {
    const raw = await api.get<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}`,
    );
    return parseDatasetView(raw, `dataset ${datasetId}`);
  },

  /**
   * `POST /api/v1/datasets/{id}/select-features` — immutable feature
   * projection bound to the exact source SHA-256 shown in the Top-K
   * report. The API preserves target/task and refuses a stale source.
   */
  async projectFeatures(
    options: DatasetFeatureProjectionOptions,
  ): Promise<DatasetFeatureProjectionResult> {
    if (!/^[0-9a-f]{64}$/.test(options.sourceSha256)) {
      throw new Error("Feature projection requires a valid source SHA-256.");
    }
    if (
      options.selectedColumns.length === 0 ||
      new Set(options.selectedColumns).size !== options.selectedColumns.length
    ) {
      throw new Error("Select at least one unique feature column.");
    }
    const raw = await api.post<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(options.datasetId)}/select-features`,
      {
        selected_columns: [...options.selectedColumns],
        source_sha256: options.sourceSha256,
        method: options.method,
        k: options.k,
        cv: options.cv,
        random_state: options.randomState,
        selection_report: options.selectionReport,
      },
    );
    const selected = raw["selected_columns"];
    if (
      !Array.isArray(selected) ||
      !selected.every((value) => typeof value === "string")
    ) {
      throw new Error("Feature projection response has invalid selected_columns.");
    }
    const provenance = raw["provenance"];
    if (typeof provenance !== "object" || provenance === null || Array.isArray(provenance)) {
      throw new Error("Feature projection response has no provenance object.");
    }
    const sourceId = raw["source_dataset_id"];
    const sourceSha = raw["source_sha256"];
    if (typeof sourceId !== "string" || typeof sourceSha !== "string") {
      throw new Error("Feature projection response lost its source identity.");
    }
    return {
      source_dataset_id: sourceId,
      source_sha256: sourceSha,
      selected_columns: selected as string[],
      dataset: parseDatasetView(raw["dataset"], "feature projection dataset"),
      provenance: provenance as Record<string, unknown>,
    };
  },

  /** `GET /api/v1/datasets/{id}/preview?limit=N` — §17.3 pagination. */
  async preview(
    datasetId: string,
    limit: number = 10,
  ): Promise<FramePreview> {
    const bounded = Math.min(Math.max(1, Math.floor(limit)), 500);
    const raw = await api.get<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/preview?limit=${bounded}`,
    );
    return parseFramePreview(raw, `preview ${datasetId}`);
  },

  /**
   * `GET /api/v1/datasets/{id}/column/{column}?limit=N` — the §11.1
   * chemistry-stage bridge: one column's values bounded by the
   * chemistry engine's own request cap (`CHEMISTRY_MAX_SMILES`), with
   * the dataset's real row count and an explicit `truncated` flag
   * (§17.3: a bounded view never masquerades as the whole column).
   */
  async column(
    datasetId: string,
    column: string,
    limit: number = 500,
  ): Promise<ColumnValues> {
    const bounded = Math.min(Math.max(1, Math.floor(limit)), 500);
    const raw = await api.get<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/column/${encodeURIComponent(column)}?limit=${bounded}`,
    );
    return parseColumnValues(raw, `column ${column}`);
  },

  /**
   * `POST /api/v1/datasets/{id}/columns/batch` — the part33 Phase 3.1
   * (VIZ-01) aligned batch pull.  ONE bounded request for several
   * registered columns with row identity: the answer's `row_index`
   * carries the original order and every column's values/null mask is
   * aligned to it.  The deterministic cap policy (default 1000, hard
   * cap 2000 — the backend's own `MAX_BATCH_ROWS`) is mirrored
   * client-side, and `truncated`/`n_rows`/`returned` disclose every
   * exclusion so a bounded pull never masquerades as the whole dataset.
   */
  async columnsBatch(
    datasetId: string,
    columns: readonly string[],
    limit: number = 1000,
  ): Promise<ColumnsBatch> {
    const bounded = Math.min(Math.max(1, Math.floor(limit)), 2000);
    const raw = await api.post<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/columns/batch`,
      { columns: [...columns], limit: bounded },
    );
    return parseColumnsBatch(raw, `columns batch ${datasetId}`);
  },

  /**
   * `POST /api/v1/datasets/{id}/columns` — the part33 Phase 3.1 batch
   * selected-column/matrix bridge: one bounded request for an ordered
   * column list, preserving original row order/index, aligned null
   * masks and schema/type/unit metadata. The single-column `column()`
   * bridge above stays unchanged for one-dimensional consumers.
   */
  async columns(
    datasetId: string,
    columns: readonly string[],
    options: {
      readonly limit?: number;
      readonly sampling?: "head" | "evenly";
    } = {},
  ): Promise<DatasetColumnsResult> {
    const limit = Math.min(Math.max(1, Math.floor(options.limit ?? 5000)), 5000);
    const raw = await api.post<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/columns`,
      {
        columns: [...columns],
        limit,
        sampling: options.sampling ?? "evenly",
      },
    );
    return parseDatasetColumns(raw, `columns ${datasetId}`);
  },

  /** `DELETE /api/v1/datasets/{id}` — evict from the session store. */
  async remove(datasetId: string): Promise<void> {
    await api.delete(`/api/v1/datasets/${encodeURIComponent(datasetId)}`);
  },

  /**
   * `GET /api/v1/datasets/{id}/dataset-card` — render a dataset card
   * (md / html / json) and register it as an artifact.
   */
  async datasetCard(
    datasetId: string,
    fmt: "md" | "html" | "json" | "pdf" = "md",
  ): Promise<DatasetCardResult> {
    const raw = await api.get<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/dataset-card?fmt=${encodeURIComponent(fmt)}`,
    );
    return {
      datasetId,
      fmt: typeof raw["fmt"] === "string" ? raw["fmt"] : fmt,
      markdown: typeof raw["markdown"] === "string" ? raw["markdown"] : "",
      html: typeof raw["html"] === "string" ? raw["html"] : "",
      artifact: parseArtifactView(raw["artifact"], `dataset card ${datasetId}`),
    };
  },

  // -- part25 Phase 9 — the managed bulk lifecycle -------------------

  /** `GET /api/v1/datasets/trash` — the restorable trash view. */
  async trash(): Promise<readonly DatasetView[]> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/datasets/trash",
    );
    const items = raw["datasets"];
    if (!Array.isArray(items)) {
      throw new Error("the trash answer's datasets field is not an array");
    }
    return items as readonly DatasetView[];
  },

  /** `GET /api/v1/datasets/{id}/dependencies` — the no-cascade preview. */
  async dependencies(datasetId: string): Promise<DatasetDependencies> {
    return (await api.get<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/dependencies`,
    )) as unknown as DatasetDependencies;
  },

  /**
   * `POST /api/v1/datasets/bulk-delete` — the validated, idempotent
   * bulk delete: `soft` (the default, restorable trash) or `purge`
   * (the permanent removal of TRASHED rows; requires
   * `confirmPurge` — the second confirmation).
   */
  async bulkDelete(
    datasetIds: readonly string[],
    mode: "soft" | "purge",
    confirmPurge: boolean = false,
  ): Promise<BulkLifecycleResponse> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/datasets/bulk-delete",
      {
        dataset_ids: datasetIds,
        mode,
        confirm_purge: confirmPurge,
      },
    );
    return parseBulkResponse(raw);
  },

  /** `POST /api/v1/datasets/bulk-restore` — the undo lane. */
  async bulkRestore(
    datasetIds: readonly string[],
  ): Promise<BulkLifecycleResponse> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/datasets/bulk-restore",
      { dataset_ids: datasetIds },
    );
    return parseBulkResponse(raw);
  },

  /**
   * `POST /api/v1/datasets/bulk-preview` — part27 Phase 16 (r678):
   * the pre-execution confirmation surface (REQ-37).  Read-only by
   * design: the names + dependencies + reversibility verdict BEFORE
   * the bulk-delete lane mutates anything.
   */
  async bulkPreview(
    datasetIds: readonly string[],
    mode: "soft" | "purge",
  ): Promise<BulkPreviewResponse> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/datasets/bulk-preview",
      { dataset_ids: datasetIds, mode },
    );
    return parseBulkPreviewResponse(raw);
  },

  /** `POST /api/v1/datasets/{id}/profile` — the REAL profile_frame. */
  async profile(
    datasetId: string,
    request: ProfileRequest = { mode: "sync" },
  ): Promise<DatasetProfileResponse> {
    const raw = await api.post<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/profile`,
      request,
    );
    return { profile: (raw["profile"] ?? {}) as Record<string, unknown> };
  },

  /** `POST /api/v1/datasets/{id}/split` — stratified splits. */
  async split(
    datasetId: string,
    request: SplitRequest,
  ): Promise<DatasetSplitResponse> {
    const raw = await api.post<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/split`,
      request,
    );
    return parseSplitResponse(raw);
  },

  /**
   * POST /api/v1/datasets/{id}/reshape. Preview is read-only;
   * registration is a separate explicit request after target selection.
   */
  async reshape(
    datasetId: string,
    options: TableReshapeRequest,
  ): Promise<TableReshapeResponse> {
    const raw = await api.post<Record<string, unknown>>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/reshape`,
      options,
    );
    const reportRaw = raw["report"];
    if (typeof reportRaw !== "object" || reportRaw === null) {
      throw new Error("table reshape: report is missing or malformed");
    }
    const report = reportRaw as Record<string, unknown>;
    const parseCount = (value: unknown, field: string): number => {
      if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
        throw new Error("table reshape: report." + field + " must be a non-negative integer");
      }
      return value;
    };
    const parsedReport: TableReshapeReport = {
      operation: typeof report["operation"] === "string" ? report["operation"] : options.operation,
      rows_in: parseCount(report["rows_in"], "rows_in"),
      rows_out: parseCount(report["rows_out"], "rows_out"),
      columns_in: parseCount(report["columns_in"], "columns_in"),
      columns_out: parseCount(report["columns_out"], "columns_out"),
      detail: typeof report["detail"] === "string" ? report["detail"] : "",
      dropped: Array.isArray(report["dropped"])
        ? report["dropped"].filter((item): item is string => typeof item === "string")
        : [],
      summary: typeof report["summary"] === "string" ? report["summary"] : "",
    };
    if (raw["mode"] === "preview") {
      const previewRaw = raw["preview"];
      if (typeof previewRaw !== "object" || previewRaw === null) {
        throw new Error("table reshape: preview payload is missing");
      }
      const preview = previewRaw as Record<string, unknown>;
      const columns = preview["columns"];
      const rows = preview["rows"];
      const shape = raw["shape"];
      if (!Array.isArray(columns) || !columns.every((item) => typeof item === "string") ||
          !Array.isArray(rows) || !Array.isArray(shape) || shape.length !== 2 ||
          typeof shape[0] !== "number" || typeof shape[1] !== "number") {
        throw new Error("table reshape: preview table shape is malformed");
      }
      return {
        mode: "preview",
        source_dataset_id: _endpointString(raw["source_dataset_id"], "source_dataset_id", "table reshape"),
        second_dataset_id: typeof raw["second_dataset_id"] === "string" ? raw["second_dataset_id"] : null,
        shape: [shape[0], shape[1]],
        preview: {
          columns,
          rows: rows.filter((row): row is unknown[] => Array.isArray(row)),
          n_rows: parseCount(preview["n_rows"], "preview.n_rows"),
          returned: parseCount(preview["returned"], "preview.returned"),
          truncated: preview["truncated"] === true,
        },
        suggested_target: typeof raw["suggested_target"] === "string" ? raw["suggested_target"] : null,
        report: parsedReport,
      };
    }
    if (raw["mode"] === "registered") {
      return {
        mode: "registered",
        source_dataset_id: _endpointString(raw["source_dataset_id"], "source_dataset_id", "table reshape"),
        dataset: parseDatasetView(raw["dataset"], "table reshape dataset"),
        report: parsedReport,
      };
    }
    throw new Error("table reshape: unknown response mode");
  },
  /**
   * `POST /api/v1/datasets/{id}/endpoint` — DS-5, the potency-target
   * preparation lane: the REAL `prepare_pic50_dataset` engine turns a
   * raw SMILES + IC50/Ki/EC50 table into a NEW derived dataset whose
   * target column is the log-transformed pIC50/pKi/pEC50 (exactly the
   * regression target every QSAR model expects). The honest
   * convertibility report (`EndpointDatasetReport`) rides the sync
   * answer: every row that did not survive is accounted for by
   * exactly one bucket — never silently dropped.
   */
  async endpoint(
    datasetId: string,
    options: EndpointPrepareOptions = {},
  ): Promise<EndpointPrepareResponse> {
    const request: Record<string, unknown> = {
      value_column: options.value_column ?? null,
      smiles_column: options.smiles_column ?? null,
      unit: options.unit ?? "nM",
      out_col: options.out_col ?? "pEC50",
      aggregate: options.aggregate ?? "median",
      upper_limit: options.upper_limit ?? 1e9,
      mode: options.mode ?? "sync",
    };
    const raw = (await api.post(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/endpoint`,
      request,
    )) as Record<string, unknown>;
    if (raw["mode"] === "job") {
      return { mode: "job", job: parseJobView(raw["job"], "endpoint(job)") };
    }
    return {
      mode: "sync",
      source_dataset_id: _endpointString(
        raw["source_dataset_id"], "source_dataset_id", "endpoint(sync)",
      ),
      dataset: parseDatasetView(raw["dataset"], "endpoint(sync)"),
      report: parseEndpointReport(raw["report"], "endpoint(sync)"),
    };
  },
};

// -- validation helpers (§8.1) ------------------------------------------

function _endpointString(
  value: unknown,
  field: string,
  what: string,
): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${what}: ${field} must be a non-empty string`);
  }
  return value;
}

/** Narrow the engine's `EndpointDatasetReport` — every count a
 * non-negative integer, every label a non-empty string (a malformed
 * report must never render half-accounted rows). */
export function parseEndpointReport(
  raw: unknown,
  what: string,
): EndpointPrepareReport {
  const r = expectObject(raw, what);
  const report: Record<string, unknown> = {};
  for (const field of [
    "smiles_col",
    "endpoint_col",
    "unit",
    "aggregate",
  ] as const) {
    report[field] = _endpointString(r[field], field, what);
  }
  for (const field of [
    "upper_limit",
    "rows_in",
    "rows_missing_smiles",
    "rows_unparsable",
    "rows_out_of_range",
    "rows_censored",
    "rows_valid",
    "duplicates_collapsed",
    "rows_out",
  ] as const) {
    const value = r[field];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`${what}: ${field} must be a finite number`);
    }
    report[field] = value;
  }
  return report as unknown as EndpointPrepareReport;
}

function expectObject(raw: unknown, what: string): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null) {
    throw new Error(`${what}: expected an object`);
  }
  return raw as Record<string, unknown>;
}

/** Narrow an untrusted payload to the registry's dataset view. */
export function parseDatasetView(raw: unknown, what: string): DatasetView {
  const r = expectObject(raw, what);
  const id = r["dataset_id"];
  const name = r["name"];
  if (typeof id !== "string" || typeof name !== "string") {
    throw new Error(`${what}: dataset_id/name are not strings`);
  }
  const shape = r["shape"];
  const columns = r["columns"];
  const preview = r["preview"];
  return {
    dataset_id: id,
    name,
    source_filename: (r["source_filename"] as string) ?? "",
    size_bytes: typeof r["size_bytes"] === "number" ? r["size_bytes"] : 0,
    shape: Array.isArray(shape)
      ? ([shape[0] ?? 0, shape[1] ?? 0] as [number, number])
      : [0, 0],
    columns: Array.isArray(columns) ? (columns as string[]) : [],
    target: (r["target"] as string | null) ?? null,
    task: (r["task"] as string | null) ?? null,
    n_features: typeof r["n_features"] === "number" ? r["n_features"] : 0,
    feature_names: Array.isArray(r["feature_names"])
      ? (r["feature_names"] as string[])
      : [],
    classes: r["classes"] ?? null,
    class_counts: r["class_counts"] ?? null,
    dropped_columns: Array.isArray(r["dropped_columns"])
      ? (r["dropped_columns"] as string[])
      : [],
    categorical_columns: Array.isArray(r["categorical_columns"])
      ? (r["categorical_columns"] as string[])
      : [],
    summary: (r["summary"] as Record<string, unknown>) ?? {},
    created_at: (r["created_at"] as string) ?? "",
    sha256: typeof r["sha256"] === "string" ? r["sha256"] : null,
    derived:
      typeof r["derived"] === "object" && r["derived"] !== null && !Array.isArray(r["derived"])
        ? (r["derived"] as Record<string, unknown>)
        : null,
    preview:
      preview === undefined
        ? undefined
        : parseFramePreview(preview, `${what} preview`),
  };
}

function parseFramePreview(raw: unknown, what: string): FramePreview {
  const r = expectObject(raw, what);
  const columns = r["columns"];
  const rows = r["rows"];
  return {
    columns: Array.isArray(columns) ? (columns as string[]) : [],
    dtypes: (r["dtypes"] as Record<string, string>) ?? {},
    n_rows: typeof r["n_rows"] === "number" ? r["n_rows"] : 0,
    returned: typeof r["returned"] === "number" ? r["returned"] : 0,
    rows: Array.isArray(rows)
      ? (rows as unknown[]).map((row) =>
          Array.isArray(row) ? (row as readonly unknown[]) : [],
        )
      : [],
  };
}

/** Narrow the batch-column bridge answer (part33 Phase 3.1). */
function parseDatasetColumns(
  raw: unknown,
  what: string,
): DatasetColumnsResult {
  const r = expectObject(raw, what);
  const schemaRaw = Array.isArray(r["columns"]) ? r["columns"] : [];
  const columns: DatasetColumnSchema[] = [];
  for (const row of schemaRaw) {
    const s = expectObject(row, `${what}: column schema`);
    if (typeof s["name"] !== "string") {
      throw new Error(`${what}: a column schema row lost its name`);
    }
    columns.push({
      name: s["name"],
      dtype: typeof s["dtype"] === "string" ? s["dtype"] : "",
      numeric: s["numeric"] === true,
      unit: typeof s["unit"] === "string" ? s["unit"] : null,
      non_null: typeof s["non_null"] === "number" ? s["non_null"] : 0,
    });
  }
  const rawValues = expectObject(r["values"], `${what}: values`);
  const values: Record<string, readonly (string | number | null)[]> = {};
  for (const [name, list] of Object.entries(rawValues)) {
    values[name] = Array.isArray(list)
      ? (list as unknown[]).map((v) =>
          typeof v === "string" || typeof v === "number" ? v : null,
        )
      : [];
  }
  const maskRaw =
    typeof r["null_masks"] === "object" && r["null_masks"] !== null
      ? (r["null_masks"] as Record<string, unknown>)
      : {};
  const nullMasks: Record<string, readonly boolean[]> = {};
  for (const [name, list] of Object.entries(maskRaw)) {
    nullMasks[name] = Array.isArray(list)
      ? (list as unknown[]).map((v) => v === true)
      : [];
  }
  const method = r["sampling_method"];
  return {
    dataset_id: typeof r["dataset_id"] === "string" ? r["dataset_id"] : "",
    dataset_name:
      typeof r["dataset_name"] === "string" ? r["dataset_name"] : "",
    columns,
    n_rows: typeof r["n_rows"] === "number" ? r["n_rows"] : 0,
    returned: typeof r["returned"] === "number" ? r["returned"] : 0,
    truncated: r["truncated"] === true,
    sampling_method:
      method === "head" || method === "evenly" || method === "none"
        ? method
        : "none",
    row_index: Array.isArray(r["row_index"])
      ? (r["row_index"] as unknown[]).map((v) =>
          typeof v === "string" || typeof v === "number" ? v : String(v),
        )
      : [],
    values,
    null_masks: nullMasks,
  };
}

/** Narrow an untrusted payload to the column-bridge view (§8.1). */
function parseColumnValues(raw: unknown, what: string): ColumnValues {
  const r = expectObject(raw, what);
  const values = r["values"];
  return {
    column: typeof r["column"] === "string" ? r["column"] : "",
    dtype: typeof r["dtype"] === "string" ? r["dtype"] : "",
    n_rows: typeof r["n_rows"] === "number" ? r["n_rows"] : 0,
    returned: typeof r["returned"] === "number" ? r["returned"] : 0,
    truncated: r["truncated"] === true,
    values: Array.isArray(values)
      ? (values as unknown[]).map((v) =>
          typeof v === "string" || typeof v === "number" ? v : null,
        )
      : [],
  };
}

/** the kind literals the batch answer's `kinds` may carry. */
const COLUMN_KINDS: readonly ColumnKind[] = [
  "numeric",
  "integer",
  "boolean",
  "string",
  "datetime",
];

/** Narrow one aligned per-column value list (§8.1). */
function parseBatchColumnValues(raw: unknown): readonly (string | number | null)[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((v) =>
    typeof v === "string" || typeof v === "number" ? v : null,
  );
}

/** Narrow an untrusted payload to the aligned batch view (part33 §3.1). */
function parseColumnsBatch(raw: unknown, what: string): ColumnsBatch {
  const r = expectObject(raw, what);
  const rowIndex = r["row_index"];
  if (!Array.isArray(rowIndex)) {
    throw new Error(
      `${what}: the aligned answer has no row_index — row identity is the contract, never fabricated`,
    );
  }
  const valuesRaw = r["values"];
  if (typeof valuesRaw !== "object" || valuesRaw === null) {
    throw new Error(
      `${what}: the aligned answer has no values — row identity is the contract, never fabricated`,
    );
  }
  const values: Record<string, readonly (string | number | null)[]> = {};
  const nullMasks: Record<string, readonly boolean[]> = {};
  const nullCounts: Record<string, number> = {};
  const dtypes: Record<string, string> = {};
  const kinds: Record<string, ColumnKind> = {};
  for (const [name, list] of Object.entries(
    valuesRaw as Record<string, unknown>,
  )) {
    const cells = parseBatchColumnValues(list);
    values[name] = cells;
    nullMasks[name] = cells.map((v) => v === null);
    nullCounts[name] = cells.reduce<number>(
      (count, v) => (v === null ? count + 1 : count),
      0,
    );
  }
  const dtypesRaw = r["dtypes"];
  if (typeof dtypesRaw === "object" && dtypesRaw !== null) {
    for (const [name, dtype] of Object.entries(
      dtypesRaw as Record<string, unknown>,
    )) {
      if (typeof dtype === "string") {
        dtypes[name] = dtype;
      }
    }
  }
  const kindsRaw = r["kinds"];
  if (typeof kindsRaw === "object" && kindsRaw !== null) {
    for (const [name, kind] of Object.entries(
      kindsRaw as Record<string, unknown>,
    )) {
      kinds[name] = COLUMN_KINDS.find((k) => k === kind) ?? "other";
    }
  }
  return {
    dataset_id: typeof r["dataset_id"] === "string" ? r["dataset_id"] : "",
    columns: Array.isArray(r["columns"])
      ? (r["columns"] as unknown[]).filter(
          (c): c is string => typeof c === "string",
        )
      : [],
    dtypes,
    kinds,
    n_rows: typeof r["n_rows"] === "number" ? r["n_rows"] : 0,
    returned: typeof r["returned"] === "number" ? r["returned"] : 0,
    truncated: r["truncated"] === true,
    row_index: rowIndex.filter(
      (i): i is number => typeof i === "number" && Number.isFinite(i),
    ),
    values,
    null_masks: nullMasks,
    null_counts: nullCounts,
  };
}

function parseSplitResponse(raw: unknown): DatasetSplitResponse {
  const r = expectObject(raw, "split");
  const sidesRaw = r["sides"];
  const sides: Record<string, SplitSideView> = {};
  if (typeof sidesRaw === "object" && sidesRaw !== null) {
    for (const [name, sideRaw] of Object.entries(
      sidesRaw as Record<string, unknown>,
    )) {
      const side = expectObject(sideRaw, `split side ${name}`);
      sides[name] = {
        rows: typeof side["rows"] === "number" ? side["rows"] : 0,
        columns: Array.isArray(side["columns"])
          ? (side["columns"] as string[])
          : [],
        target_balance:
          typeof side["target_balance"] === "object" &&
          side["target_balance"] !== null
            ? (side["target_balance"] as Record<string, number>)
            : undefined,
        preview: parseFramePreview(
          side["preview"],
          `split side ${name} preview`,
        ),
      };
    }
  }
  return {
    target: (r["target"] as string | null) ?? null,
    stratified: r["stratified"] === true,
    random_state: typeof r["random_state"] === "number" ? r["random_state"] : 0,
    strategy: (STRATEGY_LITERALS as readonly string[]).includes(r["strategy"] as string)
      ? (r["strategy"] as SplitStrategy)
      : null,
    smiles_column: typeof r["smiles_column"] === "string" ? r["smiles_column"] : null,
    group_column: typeof r["group_column"] === "string" ? r["group_column"] : null,
    group_census: parseGroupCensus(r["group_census"]),
    sides,
    n_rows: typeof r["n_rows"] === "number" ? r["n_rows"] : 0,
  };
}

const STRATEGY_LITERALS: readonly string[] = [
  "random",
  "stratified",
  "scaffold",
  "group",
  "kennard_stone",
  "temporal",
];

/** Narrow the DS-1 census payload (absent on the legacy lane). */
function parseGroupCensus(raw: unknown): SplitGroupCensus | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const r = raw as Record<string, unknown>;
  const sides: Record<string, SplitGroupCensusSide> = {};
  for (const [name, sideRaw] of Object.entries(r)) {
    if (name === "shared_groups") {
      continue;
    }
    if (typeof sideRaw !== "object" || sideRaw === null) {
      continue;
    }
    const side = sideRaw as Record<string, unknown>;
    const top = Array.isArray(side["top_groups"])
      ? (side["top_groups"] as unknown[]).map((entry) =>
          Array.isArray(entry) &&
          typeof entry[0] === "string" &&
          typeof entry[1] === "number"
            ? ([entry[0], entry[1]] as const)
            : (["", 0] as const),
        )
      : [];
    sides[name] = {
      n_groups: typeof side["n_groups"] === "number" ? side["n_groups"] : 0,
      top_groups: top,
    };
  }
  return {
    sides,
    shared_groups: Array.isArray(r["shared_groups"])
      ? (r["shared_groups"] as unknown[]).filter(
          (v): v is string => typeof v === "string",
        )
      : [],
  };
}

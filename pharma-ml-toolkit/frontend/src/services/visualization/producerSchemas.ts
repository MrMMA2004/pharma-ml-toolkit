/**
 * Per-producer result schemas — the part35 Phase 1 P2 gap closure.
 *
 * The Phase 1 capability matrix (docs/QA/PART35_VISUALIZATION_CAPABILITY_MATRIX.md)
 * accounts for every producer/operation, but the shared stage block's stat
 * chart guards were generic: any numeric column could feed any stat kind.
 * This registry gives the shared block (StageVisualizationDownload) an
 * evidence-grounded, per-producer declaration of the result rows each
 * producer actually emits, so the block can (a) pre-select the columns
 * the producer is known to emit, and (b) state honestly when a producer's
 * emission shape cannot feed the stat families (catalogs, single-row
 * configs) instead of leaving the user to hunt for charts that cannot
 * exist.
 *
 * Grounding rule (the matrix's own rule): an entry exists ONLY for
 * producers whose row shapes were verified against the emitting page's
 * source. Producers without an entry keep the generic §1 result-field
 * guards — the registry is additive honesty, never a restriction.
 */

export type ProducerEmissionShape =
  /** One row per model/fit (train): numeric fit metrics, one row at a time. */
  | "per-model"
  /** A text catalog (name/task/...): little or no numeric columns. */
  | "catalog"
  /** {section, metric, value} rows; `value` is the numeric column. */
  | "metric-list"
  /** A single configuration row (numeric config knobs + labels). */
  | "config"
  /** The dataset's own preview rows (arbitrary numeric columns). */
  | "dataset-preview"
  /** A dataset/selection registry (numeric: rows/columns shape counts). */
  | "registry"
  /** An artifact inventory (numeric: size_bytes). */
  | "artifact-list"
  /** Prediction rows (numeric y_true/y_pred columns) + artifact rows. */
  | "predictions"
  /** Artifacts only — no result rows (the stat families never apply). */
  | "artifacts-only";

export interface ProducerResultSchema {
  /** The producer id as it reaches the shared block: `${workflowId}:${stageId}`. */
  readonly producer: string;
  /** The verified emission shape of the result rows. */
  readonly shape: ProducerEmissionShape;
  /**
   * Numeric columns the producer is verified to emit. Used to pre-select
   * the stat views' Y column — only when the column is actually present
   * in the current rows (a stale/absent field is never pre-selected).
   */
  readonly numericColumns?: readonly string[];
  /** The honest one-line description shown in the block's stat section. */
  readonly note: string;
}

/**
 * The registry. Every entry's row shape was verified against the emitting
 * page's source on the part35 Phase 1 close-out tree (2026-12-26):
 * MLPage.tsx (select-dataset/select-algorithm/train/export), PKPDPage.tsx
 * (select-model/export), DatasetsPage.tsx (import/export/inspect/validate/
 * clean/split-leakage-audit), VisualizationPage.tsx (inspect/compare/export),
 * DLPage.tsx (select-dataset/validate/preprocess/configure-training),
 * AlgorithmCatalogLane.tsx, AdCatalogLane.tsx. Unlisted producers fall
 * back to the generic result-field guards.
 */
export const PRODUCER_RESULT_SCHEMAS: readonly ProducerResultSchema[] = [
  {
    producer: "machine-learning:select-dataset",
    shape: "registry",
    numericColumns: ["rows", "columns"],
    note: "The dataset registry (one row per dataset; rows/columns are the shape counts) — the stat families chart the registry's own counts.",
  },
  {
    producer: "machine-learning:select-algorithm",
    shape: "catalog",
    note: "The algorithm catalog (name, task, availability, requirements, notes, selected) — text fields only; the stat families need numeric result columns.",
  },
  {
    producer: "machine-learning:algorithm-catalog",
    shape: "catalog",
    numericColumns: ["n_algorithms", "n_entries"],
    note: "The algorithm catalog — algorithm rows carry text fields; the category roll-up rows carry n_algorithms/n_entries counts.",
  },
  {
    producer: "machine-learning:ad-method-catalog",
    shape: "catalog",
    note: "The AD method catalog (route, backend, defaults) — text fields only; the stat families need numeric result columns.",
  },
  {
    producer: "machine-learning:train",
    shape: "per-model",
    numericColumns: ["cv_mean", "cv_std", "n_train_rows", "fit_seconds"],
    note: "One row per trained model (cv_mean, cv_std, n_train_rows, fit_seconds); the stat families need at least 4 rows — train several models, or read the CV fold figure.",
  },
  {
    producer: "machine-learning:export",
    shape: "predictions",
    numericColumns: ["size_bytes"],
    note: "The exported evaluation/prediction rows (numeric prediction columns) plus the export artifact inventory (size_bytes).",
  },
  {
    producer: "pkpd:select-model",
    shape: "catalog",
    note: "The PK/PD model catalog (group, routes, backend) — text fields only; the stat families need numeric result columns.",
  },
  {
    producer: "pkpd:export",
    shape: "dataset-preview",
    note: "The PK/PD export's own rows (time-grid time/concentration pairs, PBPK rows, or the PD concentration/effect table) — the numeric columns are the export's.",
  },
  {
    producer: "datasets:import",
    shape: "dataset-preview",
    note: "The imported dataset's own preview rows — the numeric columns are the dataset's.",
  },
  {
    producer: "datasets:export",
    shape: "dataset-preview",
    note: "The exported dataset's own rows — the numeric columns are the dataset's.",
  },
  {
    producer: "datasets:inspect",
    shape: "dataset-preview",
    note: "The dataset's own preview rows — the numeric columns are the dataset's.",
  },
  {
    producer: "datasets:validate",
    shape: "dataset-preview",
    note: "The dataset's own preview rows — the numeric columns are the dataset's.",
  },
  {
    producer: "datasets:clean",
    shape: "metric-list",
    numericColumns: ["value"],
    note: "Cleaning report metrics ({section, metric, value}) — the value column carries the numeric readings.",
  },
  {
    producer: "datasets:split-leakage-audit",
    shape: "metric-list",
    numericColumns: ["value"],
    note: "Split/leakage audit metrics ({section, metric, value}) — the value column carries the numeric readings.",
  },
  {
    producer: "deep-learning:select-dataset",
    shape: "registry",
    numericColumns: ["rows", "columns"],
    note: "The dataset registry (one row per dataset; rows/columns are the shape counts) — the stat families chart the registry's own counts.",
  },
  {
    producer: "deep-learning:validate",
    shape: "config",
    numericColumns: ["rows", "columns", "n_features"],
    note: "A single validation row (dataset_id, name, rows, columns, target, task, n_features, dropped/categorical columns) — one row; the stat families need at least 4 values in a column.",
  },
  {
    producer: "deep-learning:preprocess",
    shape: "config",
    numericColumns: ["n_features"],
    note: "A single preprocessing-policy row (dataset, task, n_features, dropped/categorical columns, policy) — one row; the stat families need at least 4 values in a column.",
  },
  {
    producer: "deep-learning:configure-training",
    shape: "config",
    numericColumns: [
      "epochs",
      "batch_size",
      "learning_rate",
      "weight_decay",
      "patience",
      "val_split",
      "random_state",
    ],
    note: "A single configuration row (epochs, batch_size, learning_rate, weight_decay, patience, val_split, random_state, device) — one row per configuration; the stat families need at least 4 values in a column.",
  },
  {
    producer: "visualization:inspect",
    shape: "metric-list",
    numericColumns: ["value"],
    note: "The generated figures' own statistics ({section, metric, value}) — the value column carries the numeric readings.",
  },
  {
    producer: "visualization:compare",
    shape: "artifact-list",
    numericColumns: ["size_bytes"],
    note: "The comparison artifact inventory (artifact_id, filename, kind, size_bytes, created_at) — size_bytes is the numeric column.",
  },
  {
    producer: "visualization:export",
    shape: "artifacts-only",
    note: "The export artifact inventory only — no result rows; the stat families never apply to this producer.",
  },
];

const BY_PRODUCER: ReadonlyMap<string, ProducerResultSchema> = new Map(
  PRODUCER_RESULT_SCHEMAS.map((schema) => [schema.producer, schema]),
);

/**
 * Look up a producer's registered result schema. `producerId` arrives from
 * WorkflowShell as `${workflowId}:${activeStage}`; unregistered ids fail
 * closed to `null` (the generic §1 guards keep applying).
 */
export function producerSchemaFor(
  producerId: string | undefined,
): ProducerResultSchema | null {
  if (producerId === undefined || producerId === "") {
    return null;
  }
  return BY_PRODUCER.get(producerId) ?? null;
}

/**
 * The first registered numeric column that the given present columns
 * actually contain (the pre-selection is honest: only a column the
 * current rows really carry is pre-selected).
 */
export function preferredNumericColumn(
  schema: ProducerResultSchema | null,
  presentNumericColumns: readonly string[],
): string | null {
  if (schema === null || schema.numericColumns === undefined) {
    return null;
  }
  for (const wanted of schema.numericColumns) {
    if (presentNumericColumns.includes(wanted)) {
      return wanted;
    }
  }
  return null;
}

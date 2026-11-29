/**
 * INT-4 (the roadmap's row 22) — the execution-presets DTOs.
 *
 * Field-for-field mirrors of the backend's `GET /api/v1/system/presets`
 * answer: the engine's OWN `PRESETS` table projected verbatim, the
 * recommendation made against the live snapshot, and the session echo.
 * The Python drift guards pin the vocabulary, so a backend rename turns
 * this suite red before the frontend drifts.
 */

/** Thrown when a response cannot be narrowed to the wire DTO (§8.1). */
export class ApiSchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiSchemaError";
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** One engine preset: a named resource policy over the two knobs the
 * code already honours (n_jobs + the streaming reader's chunk_rows). */
export interface ExecutionPresetRow {
  readonly key: string;
  readonly label: string;
  readonly n_jobs: number;
  readonly chunk_rows: number;
  readonly trades: string;
}

/** The recommendation block: the engine's `preset_for_low_memory`
 * verdict, the threshold it used, and the rule's own sentence. */
export interface PresetRecommendation {
  readonly preset: string;
  readonly threshold_bytes: number;
  readonly rule: string;
}

/** The live memory evidence the recommendation was made against. */
export interface PresetSnapshot {
  readonly cpu_count: number;
  readonly memory_bytes: number | null;
  readonly memory_source: string;
}

/** The parsed `GET /api/v1/system/presets` answer. */
export interface PresetsView {
  readonly presets: readonly ExecutionPresetRow[];
  readonly recommendation: PresetRecommendation;
  readonly snapshot: PresetSnapshot;
  readonly stored_preset: string;
}

export function parsePresetsView(
  raw: unknown,
  what: string,
): PresetsView {
  if (!isObject(raw)) {
    throw new ApiSchemaError(`${what}: expected an object`);
  }
  const presetsRaw = raw["presets"];
  if (!Array.isArray(presetsRaw) || presetsRaw.length === 0) {
    throw new ApiSchemaError(`${what}: presets must be a non-empty array`);
  }
  const presets: ExecutionPresetRow[] = [];
  const seen = new Set<string>();
  for (const entry of presetsRaw) {
    if (!isObject(entry)) {
      throw new ApiSchemaError(`${what}: a preset row is not an object`);
    }
    for (const field of ["key", "label", "trades"] as const) {
      if (typeof entry[field] !== "string" || (entry[field] as string).length === 0) {
        throw new ApiSchemaError(
          `${what}: preset row field ${field} is malformed`,
        );
      }
    }
    for (const field of ["n_jobs", "chunk_rows"] as const) {
      if (typeof entry[field] !== "number" || !Number.isInteger(entry[field])) {
        throw new ApiSchemaError(
          `${what}: preset row field ${field} must be an integer`,
        );
      }
    }
    const key = entry["key"] as string;
    if (seen.has(key)) {
      throw new ApiSchemaError(`${what}: duplicate preset key ${JSON.stringify(key)}`);
    }
    seen.add(key);
    presets.push({
      key,
      label: entry["label"] as string,
      n_jobs: entry["n_jobs"] as number,
      chunk_rows: entry["chunk_rows"] as number,
      trades: entry["trades"] as string,
    });
  }

  const recommendationRaw = raw["recommendation"];
  if (!isObject(recommendationRaw)) {
    throw new ApiSchemaError(`${what}: recommendation block missing`);
  }
  const preset = recommendationRaw["preset"];
  if (typeof preset !== "string" || !seen.has(preset)) {
    throw new ApiSchemaError(
      `${what}: recommendation.preset ${JSON.stringify(preset)} is not one of the table's keys`,
    );
  }
  const threshold = recommendationRaw["threshold_bytes"];
  if (typeof threshold !== "number" || threshold <= 0) {
    throw new ApiSchemaError(`${what}: recommendation.threshold_bytes is malformed`);
  }
  const rule = recommendationRaw["rule"];
  if (typeof rule !== "string" || rule.length === 0) {
    throw new ApiSchemaError(`${what}: recommendation.rule must be a non-empty string`);
  }

  const snapshotRaw = raw["snapshot"];
  if (!isObject(snapshotRaw)) {
    throw new ApiSchemaError(`${what}: snapshot block missing`);
  }
  const cpuCount = snapshotRaw["cpu_count"];
  if (typeof cpuCount !== "number" || !Number.isInteger(cpuCount) || cpuCount < 1) {
    throw new ApiSchemaError(`${what}: snapshot.cpu_count is malformed`);
  }
  const memoryBytes = snapshotRaw["memory_bytes"];
  if (memoryBytes !== null && typeof memoryBytes !== "number") {
    throw new ApiSchemaError(`${what}: snapshot.memory_bytes must be a number or null`);
  }
  const memorySource = snapshotRaw["memory_source"];
  if (typeof memorySource !== "string" || memorySource.length === 0) {
    throw new ApiSchemaError(`${what}: snapshot.memory_source is malformed`);
  }

  const stored = raw["stored_preset"];
  if (typeof stored !== "string" || !seen.has(stored)) {
    throw new ApiSchemaError(
      `${what}: stored_preset ${JSON.stringify(stored)} is not one of the table's keys`,
    );
  }

  return {
    presets,
    recommendation: { preset, threshold_bytes: threshold, rule },
    snapshot: {
      cpu_count: cpuCount,
      memory_bytes: memoryBytes,
      memory_source: memorySource,
    },
    stored_preset: stored,
  };
}

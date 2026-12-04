/**
 * The part25 Phase-14 lanes' API client — the auditable cleaning
 * pipeline (`routes/cleaning.py`) and the survey sampling designs
 * (`routes/sampling.py`): the op/design catalogs, the dry-run
 * preview, the audited apply (with the fit-frame leakage lane and
 * the derived-dataset registration), the deterministic undo, the
 * seeded draws with their inclusion probabilities, and the honest
 * non-representative statements.
 *
 * The runtime parsers narrow every answer with the same
 * expect-object/typed-field discipline the distributions client
 * uses, so a malformed payload fails loudly at the parse boundary
 * instead of rendering as a blank card.  A non-probability draw's
 * inclusion probabilities are `null` by contract — they do not
 * exist, and are never coerced to a fabricated number.
 */

import { api } from "@/services/api/client";

// ---------------------------------------------------------------------------
// shared narrowing helpers (the same discipline, local copy)
// ---------------------------------------------------------------------------
function expectObject(raw: unknown, what: string): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`${what}: expected an object`);
  }
  return raw as Record<string, unknown>;
}

function asNumber(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

function asInt(raw: unknown): number | null {
  const value = asNumber(raw);
  return value === null ? null : Math.round(value);
}

function asString(raw: unknown): string | null {
  return typeof raw === "string" ? raw : null;
}

function asBoolean(raw: unknown): boolean {
  return raw === true;
}

function asStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const values: string[] = [];
  for (const entry of raw) {
    const value = asString(entry);
    if (value !== null) {
      values.push(value);
    }
  }
  return values;
}

function asNumberList(raw: unknown): number[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const values: number[] = [];
  for (const entry of raw) {
    const value = asNumber(entry);
    if (value !== null) {
      values.push(value);
    }
  }
  return values;
}

function asCellList(raw: unknown): (number | string | null)[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const values: (number | string | null)[] = [];
  for (const entry of raw) {
    if (typeof entry === "number" && Number.isFinite(entry)) {
      values.push(entry);
    } else if (typeof entry === "string") {
      values.push(entry);
    } else {
      values.push(null);
    }
  }
  return values;
}

function asStringRecord(raw: unknown): Record<string, string> {
  const source = expectObject(raw, "string record");
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    const text = asString(value);
    if (text !== null) {
      out[key] = text;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// the cleaning views
// ---------------------------------------------------------------------------

/** One cleaning kind's catalog entry: rules + the learning flag. */
export interface CleaningKindView {
  readonly kind: string;
  readonly description: string;
  readonly params: Readonly<Record<string, string>>;
  readonly learning: boolean;
}

/** `GET /api/v1/cleaning` — the nine kinds + the contracts. */
export interface CleaningCatalogView {
  readonly kinds: readonly CleaningKindView[];
  readonly learningKinds: readonly string[];
  readonly fitFrameRule: string;
  readonly dryRunRule: string;
  readonly undoRule: string;
}

/** One applied operation's audit record. */
export interface CleaningReportView {
  readonly kind: string;
  readonly nChanged: number;
  readonly nDropped: number;
  readonly changedRows: readonly number[];
  readonly droppedRows: readonly number[];
  readonly reasons: Readonly<Record<string, string>>;
  readonly fitParams: Readonly<Record<string, unknown>> | null;
  readonly notes: readonly string[];
}

/** `POST /preview` / `POST /apply` / `POST /undo` — the shared shape. */
export interface CleaningRunView {
  readonly dryRun: boolean;
  readonly sourceName: string;
  readonly fitScope: string;
  readonly nChanged: number;
  readonly nDropped: number;
  readonly reports: readonly CleaningReportView[];
  readonly nRows: number | null;
  readonly columns: Readonly<Record<string, readonly (number | string | null)[]>> | null;
  readonly registration: {
    readonly name: string;
    readonly operations: readonly string[];
    readonly nRows: number;
  } | null;
}

/** One registered derived dataset. */
export interface DerivedDatasetView {
  readonly name: string;
  readonly sourceName: string;
  readonly sourceFingerprint: string;
  readonly operations: readonly string[];
  readonly nRows: number;
  readonly nColumns: number;
  readonly fitScope: string;
}

// ---------------------------------------------------------------------------
// the sampling views
// ---------------------------------------------------------------------------

/** One design's catalog entry. */
export interface SamplingDesignView {
  readonly design: string;
  readonly probability: boolean;
  readonly representative: boolean;
  readonly params: Readonly<Record<string, string>>;
  readonly inclusion: string;
}

/** `GET /api/v1/sampling` — the nine designs + the honesty rule. */
export interface SamplingCatalogView {
  readonly probability: readonly string[];
  readonly nonProbability: readonly string[];
  readonly designs: Readonly<Record<string, SamplingDesignView>>;
  readonly splitsNote: string;
  readonly honestyRule: string;
}

/** `POST /draw` — one draw with its design metadata. */
export interface SamplingDrawView {
  readonly design: string;
  readonly probability: boolean;
  readonly representative: boolean;
  readonly statement: string;
  readonly seed: number | null;
  readonly nPopulation: number;
  readonly nSample: number;
  readonly inclusionProb: readonly number[] | null;
  readonly weight: readonly number[] | null;
  readonly columns: Readonly<Record<string, readonly (number | string | null)[]>>;
}

// ---------------------------------------------------------------------------
// the parsers
// ---------------------------------------------------------------------------

function parseReport(raw: unknown): CleaningReportView {
  const source = expectObject(raw, "cleaning report");
  const reasons: Record<string, string> = {};
  const rawReasons = expectObject(source["reasons"], "report reasons");
  for (const [row, reason] of Object.entries(rawReasons)) {
    const text = asString(reason);
    if (text !== null) {
      reasons[row] = text;
    }
  }
  const fitParams = source["fit_params"];
  return {
    kind: asString(source["kind"]) ?? "?",
    nChanged: asInt(source["n_changed"]) ?? 0,
    nDropped: asInt(source["n_dropped"]) ?? 0,
    changedRows: asNumberList(source["changed_rows"]),
    droppedRows: asNumberList(source["dropped_rows"]),
    reasons,
    fitParams:
      fitParams === null || fitParams === undefined
        ? null
        : (expectObject(fitParams, "fit params") as Record<string, unknown>),
    notes: asStringList(source["notes"]),
  };
}

function parseRun(raw: unknown): CleaningRunView {
  const source = expectObject(raw, "cleaning run");
  const reports: CleaningReportView[] = [];
  if (Array.isArray(source["reports"])) {
    for (const entry of source["reports"]) {
      reports.push(parseReport(entry));
    }
  }
  let columns: Record<string, (number | string | null)[]> | null = null;
  if (source["columns"] !== undefined && source["columns"] !== null) {
    const rawColumns = expectObject(source["columns"], "run columns");
    columns = {};
    for (const [name, values] of Object.entries(rawColumns)) {
      columns[name] = asCellList(values);
    }
  }
  let registration: CleaningRunView["registration"] = null;
  if (source["registration"] !== undefined && source["registration"] !== null) {
    const rawReg = expectObject(source["registration"], "registration");
    registration = {
      name: asString(rawReg["name"]) ?? "?",
      operations: asStringList(rawReg["operations"]),
      nRows: asInt(rawReg["n_rows"]) ?? 0,
    };
  }
  return {
    dryRun: asBoolean(source["dry_run"]),
    sourceName: asString(source["source_name"]) ?? "source",
    fitScope: asString(source["fit_scope"]) ?? "",
    nChanged: asInt(source["n_changed"]) ?? 0,
    nDropped: asInt(source["n_dropped"]) ?? 0,
    reports,
    nRows: asInt(source["n_rows"]),
    columns,
    registration,
  };
}

// ---------------------------------------------------------------------------
// the client
// ---------------------------------------------------------------------------

/** One operation in the chain (the wire form). */
export interface CleaningOpPayload {
  readonly kind: string;
  readonly params: Record<string, unknown>;
}

export const cleaningApi = {
  /** `GET /api/v1/cleaning` — the catalog. */
  async catalog(): Promise<CleaningCatalogView> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/cleaning",
    );
    const rawKinds = expectObject(raw["kinds"], "cleaning kinds");
    const kinds: CleaningKindView[] = [];
    for (const [kind, entry] of Object.entries(rawKinds)) {
      const spec = expectObject(entry, `kind ${kind}`);
      kinds.push({
        kind,
        description: asString(spec["description"]) ?? "",
        params: asStringRecord(spec["params"]),
        learning: asBoolean(spec["learning"]),
      });
    }
    return {
      kinds,
      learningKinds: asStringList(raw["learning_kinds"]),
      fitFrameRule: asString(raw["fit_frame_rule"]) ?? "",
      dryRunRule: asString(raw["dry_run_rule"]) ?? "",
      undoRule: asString(raw["undo_rule"]) ?? "",
    };
  },

  /** `POST /preview` — the dry run (the audit, frame withheld). */
  async preview(
    columns: Record<string, (number | string | null)[]>,
    ops: readonly CleaningOpPayload[],
  ): Promise<CleaningRunView> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/cleaning/preview",
      { columns, ops },
    );
    return parseRun(raw);
  },

  /** `POST /apply` — the real run (fit frame + registration optional). */
  async apply(
    columns: Record<string, (number | string | null)[]>,
    ops: readonly CleaningOpPayload[],
    options?: {
      readonly sourceName?: string;
      readonly fitColumns?: Record<string, (number | string | null)[]>;
      readonly registerName?: string;
      readonly registerReplace?: boolean;
    },
  ): Promise<CleaningRunView> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/cleaning/apply",
      {
        columns,
        ops,
        source_name: options?.sourceName ?? "source",
        fit_columns: options?.fitColumns ?? null,
        register_derived: options?.registerName !== undefined,
        register_name: options?.registerName ?? null,
        register_replace: options?.registerReplace ?? false,
      },
    );
    return parseRun(raw);
  },

  /** `POST /undo` — the deterministic replay of the chain's head. */
  async undo(
    columns: Record<string, (number | string | null)[]>,
    ops: readonly CleaningOpPayload[],
    steps: number,
  ): Promise<CleaningRunView> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/cleaning/undo",
      { columns, ops, steps },
    );
    return parseRun(raw);
  },

  /** `GET /api/v1/cleaning/derived` — the registry. */
  async derived(): Promise<DerivedDatasetView[]> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/cleaning/derived",
    );
    const out: DerivedDatasetView[] = [];
    const list = raw["derived"];
    if (Array.isArray(list)) {
      for (const entry of list) {
        const record = expectObject(entry, "derived record");
        out.push({
          name: asString(record["name"]) ?? "?",
          sourceName: asString(record["source_name"]) ?? "",
          sourceFingerprint: asString(record["source_fingerprint"]) ?? "",
          operations: asStringList(record["operations"]),
          nRows: asInt(record["n_rows"]) ?? 0,
          nColumns: asInt(record["n_columns"]) ?? 0,
          fitScope: asString(record["fit_scope"]) ?? "",
        });
      }
    }
    return out;
  },
};

export const samplingApi = {
  /** `GET /api/v1/sampling` — the nine designs. */
  async catalog(): Promise<SamplingCatalogView> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/sampling",
    );
    const rawDesigns = expectObject(raw["designs"], "sampling designs");
    const designs: Record<string, SamplingDesignView> = {};
    for (const [design, entry] of Object.entries(rawDesigns)) {
      const spec = expectObject(entry, `design ${design}`);
      designs[design] = {
        design,
        probability: asBoolean(spec["probability"]),
        representative: asBoolean(spec["representative"]),
        params: asStringRecord(spec["params"]),
        inclusion: asString(spec["inclusion"]) ?? "",
      };
    }
    return {
      probability: asStringList(raw["probability"]),
      nonProbability: asStringList(raw["non_probability"]),
      designs,
      splitsNote: asString(raw["splits_note"]) ?? "",
      honestyRule: asString(raw["honesty_rule"]) ?? "",
    };
  },

  /** `POST /draw` — one seeded draw. */
  async draw(
    design: string,
    columns: Record<string, (number | string | null)[]>,
    params: {
      readonly n?: number;
      readonly seed?: number;
      readonly stratum?: string;
      readonly cluster?: string;
      readonly nClusters?: number;
      readonly perCluster?: number;
      readonly quotas?: Record<string, number>;
      readonly positions?: readonly number[];
      readonly seeds?: readonly number[];
      readonly links?: Record<string, readonly number[]>;
      readonly waves?: number;
    },
  ): Promise<SamplingDrawView> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/sampling/draw",
      {
        design,
        columns,
        n: params.n ?? null,
        seed: params.seed ?? null,
        stratum: params.stratum ?? null,
        cluster: params.cluster ?? null,
        n_clusters: params.nClusters ?? null,
        per_cluster: params.perCluster ?? null,
        quotas: params.quotas ?? null,
        positions: params.positions ?? null,
        seeds: params.seeds ?? null,
        links: params.links ?? null,
        waves: params.waves ?? 1,
      },
    );
    const columnsOut: Record<string, (number | string | null)[]> = {};
    const rawColumns = expectObject(raw["columns"], "draw columns");
    for (const [name, values] of Object.entries(rawColumns)) {
      columnsOut[name] = asCellList(values);
    }
    return {
      design: asString(raw["design"]) ?? design,
      probability: asBoolean(raw["probability"]),
      representative: asBoolean(raw["representative"]),
      statement: asString(raw["statement"]) ?? "",
      seed: asInt(raw["seed"]),
      nPopulation: asInt(raw["n_population"]) ?? 0,
      nSample: asInt(raw["n_sample"]) ?? 0,
      inclusionProb:
        raw["inclusion_prob"] === null || raw["inclusion_prob"] === undefined
          ? null
          : asNumberList(raw["inclusion_prob"]),
      weight:
        raw["weight"] === null || raw["weight"] === undefined
          ? null
          : asNumberList(raw["weight"]),
      columns: columnsOut,
    };
  },
};

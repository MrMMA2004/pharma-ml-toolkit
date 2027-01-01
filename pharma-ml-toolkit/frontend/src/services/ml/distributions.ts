/**
 * The part25 Phase-13 lanes' API client — the statistical
 * distributions toolbox (`routes/distributions.py`): the nine-family
 * catalog, the density/mass + CDF evaluation, the PPF quantiles, the
 * seeded sampling, the honest-moment summary and the goodness-of-fit
 * diagnostics.
 *
 * The runtime parsers narrow every answer with the same
 * expect-object/typed-field discipline the unsupervised client uses,
 * so a malformed payload fails loudly at the parse boundary instead
 * of rendering as a blank card.  A missing moment is `null` by
 * contract (the backend's honest `None` for families that define no
 * mean) — never coerced to a fabricated 0.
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

function asStringRecord(
  raw: unknown,
): Record<string, string> {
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
// the views
// ---------------------------------------------------------------------------

/** One family's catalog entry: its parameters' rules + its units statement. */
export interface DistributionSpecView {
  readonly kind: string;
  readonly family: "continuous" | "discrete";
  readonly parameters: Readonly<Record<string, string>>;
  readonly units: string;
}

/** `GET /api/v1/distributions` — the nine-family catalog. */
export interface DistributionCatalogView {
  readonly kinds: readonly string[];
  readonly continuous: readonly string[];
  readonly discrete: readonly string[];
  readonly specs: Readonly<Record<string, DistributionSpecView>>;
}

/** `POST /evaluate` — the density/mass + CDF at the caller points. */
export interface DistributionEvaluateView {
  readonly kind: string;
  readonly family: "continuous" | "discrete";
  readonly measure: "density" | "mass";
  readonly units: string;
  readonly values: readonly number[];
  readonly cdf_values: readonly number[];
  readonly support: readonly number[];
}

/** `POST /quantiles` — the PPF at the caller probabilities. */
export interface DistributionQuantilesView {
  readonly kind: string;
  readonly values: readonly number[];
}

/** `POST /sample` — the seeded draws + the population moments. */
export interface DistributionSampleView {
  readonly kind: string;
  readonly values: readonly number[];
  readonly size: number;
  readonly seed: number;
  readonly population_mean: number | null;
  readonly population_std: number | null;
}

/** `POST /summary` — the family's moments (honest null where none exist). */
export interface DistributionSummaryView {
  readonly kind: string;
  readonly mean: number | null;
  readonly variance: number | null;
  readonly std: number | null;
  readonly skewness: number | null;
  readonly excess_kurtosis: number | null;
  readonly median: number | null;
  readonly support: readonly number[];
}

/** `POST /diagnostics` — the sample against its population. */
export interface DistributionDiagnosticsView {
  readonly kind: string;
  readonly n: number;
  readonly sample_mean: number;
  readonly sample_std: number;
  readonly population_mean: number | null;
  readonly population_std: number | null;
  readonly test: {
    readonly name: string;
    readonly statistic: number | null;
    readonly p_value: number | null;
    readonly verdict: string;
    readonly reason?: string;
  };
}

// ---------------------------------------------------------------------------
// the client
// ---------------------------------------------------------------------------

export const distributionsApi = {
  /** `GET /api/v1/distributions` — the catalog. */
  async catalog(): Promise<DistributionCatalogView> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/distributions",
    );
    const rawSpecs = expectObject(raw["specs"], "distributions specs");
    const specs: Record<string, DistributionSpecView> = {};
    for (const [kind, entry] of Object.entries(rawSpecs)) {
      const spec = expectObject(entry, `spec ${kind}`);
      const family = asString(spec["family"]);
      if (family !== "continuous" && family !== "discrete") {
        continue;
      }
      specs[kind] = {
        kind: asString(spec["kind"]) ?? kind,
        family,
        parameters: asStringRecord(spec["parameters"]),
        units: asString(spec["units"]) ?? "",
      };
    }
    return {
      kinds: Object.keys(specs),
      continuous: Object.entries(specs)
        .filter(([, spec]) => spec.family === "continuous")
        .map(([kind]) => kind),
      discrete: Object.entries(specs)
        .filter(([, spec]) => spec.family === "discrete")
        .map(([kind]) => kind),
      specs,
    };
  },

  /** `POST /evaluate` — the density/mass + CDF at points. */
  async evaluate(
    kind: string,
    params: Record<string, number>,
    points: readonly number[],
  ): Promise<DistributionEvaluateView> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/distributions/evaluate",
      { kind, params, points },
    );
    const family = asString(raw["family"]);
    const measure = asString(raw["measure"]);
    const support = asNumberList(raw["support"]);
    return {
      kind: asString(raw["kind"]) ?? kind,
      family: family === "discrete" ? "discrete" : "continuous",
      measure: measure === "mass" ? "mass" : "density",
      units: asString(raw["units"]) ?? "",
      values: asNumberList(raw["values"]),
      cdf_values: asNumberList(raw["cdf_values"]),
      support,
    };
  },

  /** `POST /quantiles` — the PPF at probabilities. */
  async quantiles(
    kind: string,
    params: Record<string, number>,
    probabilities: readonly number[],
  ): Promise<DistributionQuantilesView> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/distributions/quantiles",
      { kind, params, probabilities },
    );
    return {
      kind: asString(raw["kind"]) ?? kind,
      values: asNumberList(raw["values"]),
    };
  },

  /** `POST /sample` — the seeded draws. */
  async sample(
    kind: string,
    params: Record<string, number>,
    size: number,
    seed: number,
  ): Promise<DistributionSampleView> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/distributions/sample",
      { kind, params, size, seed },
    );
    return {
      kind: asString(raw["kind"]) ?? kind,
      values: asNumberList(raw["values"]),
      size: asInt(raw["size"]) ?? size,
      seed: asInt(raw["seed"]) ?? seed,
      population_mean: asNumber(raw["population_mean"]),
      population_std: asNumber(raw["population_std"]),
    };
  },

  /** `POST /summary` — the family's honest moments. */
  async summary(
    kind: string,
    params: Record<string, number>,
  ): Promise<DistributionSummaryView> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/distributions/summary",
      { kind, params },
    );
    return {
      kind: asString(raw["kind"]) ?? kind,
      mean: asNumber(raw["mean"]),
      variance: asNumber(raw["variance"]),
      std: asNumber(raw["std"]),
      skewness: asNumber(raw["skewness"]),
      excess_kurtosis: asNumber(raw["excess_kurtosis"]),
      median: asNumber(raw["median"]),
      support: asNumberList(raw["support"]),
    };
  },

  /** `POST /diagnostics` — the sample against its population. */
  async diagnostics(
    kind: string,
    params: Record<string, number>,
    values: readonly number[],
  ): Promise<DistributionDiagnosticsView> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/distributions/diagnostics",
      { kind, params, values },
    );
    const test = expectObject(raw["test"], "diagnostics test");
    return {
      kind: asString(raw["kind"]) ?? kind,
      n: asInt(raw["n"]) ?? values.length,
      sample_mean: asNumber(raw["sample_mean"]) ?? Number.NaN,
      sample_std: asNumber(raw["sample_std"]) ?? Number.NaN,
      population_mean: asNumber(raw["population_mean"]),
      population_std: asNumber(raw["population_std"]),
      test: {
        name: asString(test["name"]) ?? "unknown",
        statistic: asNumber(test["statistic"]),
        p_value: asNumber(test["p_value"]),
        verdict: asString(test["verdict"]) ?? "unknown",
        reason: asString(test["reason"]) ?? undefined,
      },
    };
  },
};

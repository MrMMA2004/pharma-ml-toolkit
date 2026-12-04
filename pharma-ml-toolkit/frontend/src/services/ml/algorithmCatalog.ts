/**
 * The part25 Phase-15 lane's API client — the algorithm taxonomy
 * (`routes/algorithms.py`): the nine categories with their member
 * counts, the single model card (task, schema, hyperparameters,
 * validation, resources, limitations, persistence, engine, status,
 * tags), and the search over name/task/engine/limitations.
 *
 * The narrowing parsers keep the card's honesty intact: a reference
 * card's engine is the literal "none (…)" statement, a status is one
 * of the three verdicts, never coerced.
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

function asString(raw: unknown): string | null {
  return typeof raw === "string" ? raw : null;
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
// the views
// ---------------------------------------------------------------------------

/** One algorithm's model card (the seven fields + engine + status). */
export interface AlgorithmCardView {
  readonly name: string;
  readonly categories: readonly string[];
  readonly task: string;
  readonly schema: string;
  readonly hyperparameters: Readonly<Record<string, string>>;
  readonly validation: string;
  readonly resources: string;
  readonly limitations: string;
  readonly persistence: string;
  readonly engine: string;
  readonly status: "native" | "external" | "reference";
  readonly tags: readonly string[];
}

/** One category's membership. */
export interface AlgorithmCategoryView {
  readonly category: string;
  readonly nAlgorithms: number;
  readonly algorithms: readonly string[];
}

/** `GET /api/v1/algorithms` — the nine categories. */
export interface AlgorithmCatalogView {
  readonly categories: readonly AlgorithmCategoryView[];
  readonly nEntries: number;
}

/** `GET /search?q=` — the hits. */
export interface AlgorithmSearchView {
  readonly query: string;
  readonly nHits: number;
  readonly algorithms: readonly AlgorithmCardView[];
}

// ---------------------------------------------------------------------------
// the parser
// ---------------------------------------------------------------------------

function parseCard(raw: unknown): AlgorithmCardView {
  const source = expectObject(raw, "algorithm card");
  const status = asString(source["status"]);
  return {
    name: asString(source["name"]) ?? "?",
    categories: asStringList(source["categories"]),
    task: asString(source["task"]) ?? "",
    schema: asString(source["schema"]) ?? "",
    hyperparameters: asStringRecord(source["hyperparameters"]),
    validation: asString(source["validation"]) ?? "",
    resources: asString(source["resources"]) ?? "",
    limitations: asString(source["limitations"]) ?? "",
    persistence: asString(source["persistence"]) ?? "",
    engine: asString(source["engine"]) ?? "",
    status:
      status === "external" || status === "reference" ? status : "native",
    tags: asStringList(source["tags"]),
  };
}

// ---------------------------------------------------------------------------
// the client
// ---------------------------------------------------------------------------

export const algorithmsApi = {
  /** `GET /api/v1/algorithms` — the categories (or one category's cards). */
  async catalog(category?: string): Promise<
    | { readonly kind: "all"; readonly view: AlgorithmCatalogView }
    | { readonly kind: "one"; readonly category: string; readonly cards: readonly AlgorithmCardView[] }
  > {
    const raw = category
      ? await api.get<Record<string, unknown>>(
          `/api/v1/algorithms?category=${encodeURIComponent(category)}`,
        )
      : await api.get<Record<string, unknown>>("/api/v1/algorithms");
    if (category) {
      const cards: AlgorithmCardView[] = [];
      if (Array.isArray(raw["algorithms"])) {
        for (const entry of raw["algorithms"]) {
          cards.push(parseCard(entry));
        }
      }
      return { kind: "one", category, cards };
    }
    const rawCategories = expectObject(raw["categories"], "categories");
    const categories: AlgorithmCategoryView[] = [];
    for (const [name, entry] of Object.entries(rawCategories)) {
      const spec = expectObject(entry, `category ${name}`);
      categories.push({
        category: name,
        nAlgorithms:
          typeof spec["n_algorithms"] === "number"
            ? spec["n_algorithms"]
            : 0,
        algorithms: asStringList(spec["algorithms"]),
      });
    }
    return {
      kind: "all",
      view: {
        categories,
        nEntries:
          typeof raw["n_entries"] === "number" ? raw["n_entries"] : 0,
      },
    };
  },

  /** `GET /api/v1/algorithms/{name}` — one full card. */
  async card(name: string): Promise<AlgorithmCardView> {
    const raw = await api.get<Record<string, unknown>>(
      `/api/v1/algorithms/${encodeURIComponent(name)}`,
    );
    return parseCard(raw);
  },

  /** `GET /api/v1/algorithms/search?q=` — the search lane. */
  async search(query: string): Promise<AlgorithmSearchView> {
    const raw = await api.get<Record<string, unknown>>(
      `/api/v1/algorithms/search?q=${encodeURIComponent(query)}`,
    );
    const cards: AlgorithmCardView[] = [];
    if (Array.isArray(raw["algorithms"])) {
      for (const entry of raw["algorithms"]) {
        cards.push(parseCard(entry));
      }
    }
    return {
      query: asString(raw["query"]) ?? query,
      nHits: typeof raw["n_hits"] === "number" ? raw["n_hits"] : 0,
      algorithms: cards,
    };
  },
};

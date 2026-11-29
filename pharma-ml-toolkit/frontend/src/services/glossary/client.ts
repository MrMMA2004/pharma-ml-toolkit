/**
 * INT-3 (the roadmap's row 21) — the contextual-help service client.
 *
 * One operation, exactly the backend's lane: `GET /api/v1/glossary` —
 * the studio glossary engine projected as `{term, short, long}` rows.
 * The engine stays the single source: NO term is re-declared
 * client-side, so the web popover and the Qt tooltips can never drift
 * apart (one engine, two renderers).
 *
 * The table is fetched once per session and cached module-side (the
 * roadmap's own "one static GET cached per session" rule): every
 * `HelpTerm` popover on every page shares the one promise.
 */

import { api } from "@/services/api/client";

/** Thrown when a response cannot be narrowed to the wire DTO (§8.1). */
export class ApiSchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiSchemaError";
  }
}

/** One glossary row: the slug (never shown to the user), the short
 * display title, and the honest explanation with its unit/assumption. */
export interface GlossaryRow {
  readonly term: string;
  readonly short: string;
  readonly long: string;
}

/** The parsed `GET /api/v1/glossary` answer. */
export interface GlossaryView {
  readonly total: number;
  readonly source: string;
  readonly rows: readonly GlossaryRow[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function parseGlossaryView(
  raw: unknown,
  what: string,
): GlossaryView {
  if (!isObject(raw)) {
    throw new ApiSchemaError(`${what}: expected an object`);
  }
  const rowsRaw = raw["terms"];
  if (!Array.isArray(rowsRaw)) {
    throw new ApiSchemaError(`${what}: terms must be an array`);
  }
  const rows: GlossaryRow[] = [];
  const seen = new Set<string>();
  for (const entry of rowsRaw) {
    if (!isObject(entry)) {
      throw new ApiSchemaError(`${what}: a term row is not an object`);
    }
    for (const field of ["term", "short", "long"] as const) {
      const value = entry[field];
      if (typeof value !== "string" || value.length === 0) {
        throw new ApiSchemaError(
          `${what}: term row ${JSON.stringify(entry["term"])} field ${field} is malformed`,
        );
      }
    }
    const term = entry["term"] as string;
    if (seen.has(term)) {
      throw new ApiSchemaError(`${what}: duplicate term ${JSON.stringify(term)}`);
    }
    seen.add(term);
    rows.push({
      term,
      short: entry["short"] as string,
      long: entry["long"] as string,
    });
  }
  const total = raw["total"];
  if (typeof total !== "number" || total !== rows.length) {
    throw new ApiSchemaError(
      `${what}: total ${JSON.stringify(total)} disagrees with ${rows.length} rows`,
    );
  }
  const source = raw["source"];
  if (typeof source !== "string" || source.length === 0) {
    throw new ApiSchemaError(`${what}: source must be a non-empty string`);
  }
  return { total, source, rows };
}

/** The session cache: one fetch, shared by every popover (the
 * roadmap's "one static GET cached per session"). A rejected fetch is
 * NOT cached — the next popover retries honestly. */
let cached: Promise<GlossaryView> | null = null;

export function clearGlossaryCache(): void {
  cached = null;
}

/** `GET /api/v1/glossary` — the engine's own rows (session-cached). */
export async function glossary(): Promise<GlossaryView> {
  if (cached === null) {
    cached = api
      .get<Record<string, unknown>>("/api/v1/glossary")
      .then((raw) => parseGlossaryView(raw, "glossary"));
  }
  return cached;
}

export const glossaryApi = { glossary, clearGlossaryCache };

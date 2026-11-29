/**
 * INT-1 (the roadmap's row 25) — the capability-census service client.
 *
 * One operation, exactly the backend's lane: `GET /api/v1/capabilities`
 * — the studio capability REGISTRY (the 62-row single source of truth
 * `pharmaml.studio.capability_registry`) projected by
 * `routes/capabilities.py`. NO second registry is declared client-side:
 * the census card renders what the backend actually ships, so the
 * page's static workspace directory and the live census can be
 * compared honestly — never silently reconciled.
 *
 * Read-only by construction: there is no write lane.
 */

import { api } from "@/services/api/client";

/** Thrown when a response cannot be narrowed to the wire DTO (§8.1). */
export class ApiSchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiSchemaError";
  }
}

/** One registry row as the route projects it — the census narrows to
 * the fields the card renders (the full row keeps backend_module /
 * public_api / engines server-side; the card never needs them). */
export interface CapabilityRow {
  readonly capability_id: string;
  readonly name: string;
  readonly card: string;
  readonly workspace: string;
  readonly status: "integrated" | "cli" | "api" | "blocked";
  readonly tests: readonly string[];
  readonly optional_deps: readonly string[];
}

/** The parsed `GET /api/v1/capabilities` answer. */
export interface CapabilityCensusView {
  readonly total: number;
  readonly by_card: Readonly<Record<string, number>>;
  readonly by_status: Readonly<Record<string, number>>;
  readonly capabilities: readonly CapabilityRow[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const STATUSES: readonly string[] = [
  "integrated",
  "cli",
  "api",
  "blocked",
];

function parseStatus(value: unknown, what: string): CapabilityRow["status"] {
  if (typeof value !== "string" || !STATUSES.includes(value)) {
    throw new ApiSchemaError(
      `${what}: status ${JSON.stringify(value)} is not one of the registry's own four literals`,
    );
  }
  return value as CapabilityRow["status"];
}

function parseStringList(
  value: unknown,
  what: string,
): readonly string[] {
  if (!Array.isArray(value)) {
    throw new ApiSchemaError(`${what}: expected an array`);
  }
  return value.map((entry, index) => {
    if (typeof entry !== "string" || entry.length === 0) {
      throw new ApiSchemaError(`${what}[${index}]: not a non-empty string`);
    }
    return entry;
  });
}

function parseCounts(
  value: unknown,
  what: string,
): Readonly<Record<string, number>> {
  if (!isObject(value)) {
    throw new ApiSchemaError(`${what}: expected an object of counts`);
  }
  const counts: Record<string, number> = {};
  for (const [key, count] of Object.entries(value)) {
    if (typeof count !== "number" || !Number.isInteger(count) || count < 0) {
      throw new ApiSchemaError(
        `${what}.${key}: count ${JSON.stringify(count)} is not a non-negative integer`,
      );
    }
    counts[key] = count;
  }
  return counts;
}

export function parseCapabilityCensus(
  raw: unknown,
  what: string,
): CapabilityCensusView {
  if (!isObject(raw)) {
    throw new ApiSchemaError(`${what}: expected an object`);
  }
  const rowsRaw = raw["capabilities"];
  if (!Array.isArray(rowsRaw)) {
    throw new ApiSchemaError(`${what}: capabilities must be an array`);
  }
  const rows: CapabilityRow[] = [];
  const seen = new Set<string>();
  for (const entry of rowsRaw) {
    if (!isObject(entry)) {
      throw new ApiSchemaError(`${what}: a capability row is not an object`);
    }
    for (const field of [
      "capability_id",
      "name",
      "card",
      "workspace",
    ] as const) {
      const value = entry[field];
      if (typeof value !== "string" || value.length === 0) {
        throw new ApiSchemaError(
          `${what}: row field ${field} is malformed`,
        );
      }
    }
    const id = entry["capability_id"] as string;
    if (seen.has(id)) {
      throw new ApiSchemaError(
        `${what}: duplicate capability_id ${JSON.stringify(id)}`,
      );
    }
    seen.add(id);
    rows.push({
      capability_id: id,
      name: entry["name"] as string,
      card: entry["card"] as string,
      workspace: entry["workspace"] as string,
      status: parseStatus(entry["status"], `${what} row ${id}`),
      tests: parseStringList(entry["tests"], `${what} row ${id} tests`),
      optional_deps: parseStringList(
        entry["optional_deps"],
        `${what} row ${id} optional_deps`,
      ),
    });
  }
  const total = raw["total"];
  if (typeof total !== "number" || total !== rows.length) {
    throw new ApiSchemaError(
      `${what}: total ${JSON.stringify(total)} disagrees with ${rows.length} rows`,
    );
  }
  return {
    total,
    by_card: parseCounts(raw["by_card"], `${what} by_card`),
    by_status: parseCounts(raw["by_status"], `${what} by_status`),
    capabilities: rows,
  };
}

/** `GET /api/v1/capabilities` — the registry's own live census. */
export async function capabilities(): Promise<CapabilityCensusView> {
  const raw = await api.get<Record<string, unknown>>(
    "/api/v1/capabilities",
  );
  return parseCapabilityCensus(raw, "capability census");
}

export const capabilitiesApi = { capabilities };

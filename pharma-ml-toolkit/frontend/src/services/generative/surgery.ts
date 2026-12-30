/**
 * Generative molecule-surgery client — the desktop counterpart of the
 * Web Console ring-topology and BREED-style scaffold-hop tools.
 */

import { api } from "@/services/api/client";
import type { ArtifactView } from "@/services/artifacts/client";

export interface RingTopologyRequest {
  readonly mode: "topology";
  readonly smiles: string;
  readonly min_ring_size?: number;
  readonly max_ring_size?: number;
  readonly max_smiles_length?: number;
}

export interface ScaffoldHopRequest {
  readonly mode: "breed";
  readonly parent_a: string;
  readonly parent_b: string;
  readonly children: number;
  readonly seed: number;
  readonly max_smiles_length?: number;
  readonly min_heavy_atoms?: number;
}

export interface RingTopologyResponse {
  readonly mode: "topology";
  readonly source: string;
  readonly mutants: readonly string[];
  readonly summary: string;
  readonly grid_panels: number;
  readonly rdkit_version: string;
  readonly artifact: ArtifactView;
}

export interface ScaffoldHopResponse {
  readonly mode: "breed";
  readonly parent_a: string;
  readonly parent_b: string;
  readonly children: number;
  readonly seed: number;
  readonly litter: readonly (string | null)[];
  readonly viable: number;
  readonly summary: string;
  readonly grid_panels: number;
  readonly rdkit_version: string;
  readonly artifact: ArtifactView;
}

function object(raw: unknown, what: string): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`${what}: expected object`);
  }
  return raw as Record<string, unknown>;
}

function artifact(raw: unknown): ArtifactView {
  const value = object(raw, "molecule surgery artifact");
  if (
    typeof value["artifact_id"] !== "string" ||
    typeof value["filename"] !== "string" ||
    typeof value["sha256"] !== "string" ||
    typeof value["size_bytes"] !== "number" ||
    typeof value["kind"] !== "string" ||
    typeof value["content_type"] !== "string" ||
    typeof value["created_at"] !== "string" ||
    typeof value["download_url"] !== "string"
  ) {
    throw new Error("molecule surgery: the structure-grid artifact is malformed");
  }
  return value as unknown as ArtifactView;
}

function expectStrings(raw: unknown, what: string): string[] {
  if (!Array.isArray(raw) || !raw.every((value) => typeof value === "string")) {
    throw new Error(`${what}: expected string array`);
  }
  return raw;
}

export const moleculeSurgeryApi = {
  async topology(request: RingTopologyRequest): Promise<RingTopologyResponse> {
    const raw = object(
      await api.post<unknown>("/api/v1/generative/surgery", request),
      "ring topology",
    );
    if (raw["mode"] !== "topology") {
      throw new Error("ring topology: unexpected response mode");
    }
    const mutants = expectStrings(raw["mutants"], "ring topology mutants");
    const result: RingTopologyResponse = {
      mode: "topology",
      source: String(raw["source"] ?? ""),
      mutants,
      summary: String(raw["summary"] ?? ""),
      grid_panels:
        typeof raw["grid_panels"] === "number" ? raw["grid_panels"] : 0,
      rdkit_version: String(raw["rdkit_version"] ?? ""),
      artifact: artifact(raw["artifact"]),
    };
    return result;
  },

  async breed(request: ScaffoldHopRequest): Promise<ScaffoldHopResponse> {
    const raw = object(
      await api.post<unknown>("/api/v1/generative/surgery", request),
      "scaffold-hop",
    );
    if (raw["mode"] !== "breed") {
      throw new Error("scaffold-hop: unexpected response mode");
    }
    const litterRaw = raw["litter"];
    if (
      !Array.isArray(litterRaw) ||
      !litterRaw.every((value) => value === null || typeof value === "string")
    ) {
      throw new Error("scaffold-hop: invalid child list");
    }
    const result: ScaffoldHopResponse = {
      mode: "breed",
      parent_a: String(raw["parent_a"] ?? ""),
      parent_b: String(raw["parent_b"] ?? ""),
      children: typeof raw["children"] === "number" ? raw["children"] : 0,
      seed: typeof raw["seed"] === "number" ? raw["seed"] : 0,
      litter: litterRaw,
      viable: typeof raw["viable"] === "number" ? raw["viable"] : 0,
      summary: String(raw["summary"] ?? ""),
      grid_panels:
        typeof raw["grid_panels"] === "number" ? raw["grid_panels"] : 0,
      rdkit_version: String(raw["rdkit_version"] ?? ""),
      artifact: artifact(raw["artifact"]),
    };
    return result;
  },
};

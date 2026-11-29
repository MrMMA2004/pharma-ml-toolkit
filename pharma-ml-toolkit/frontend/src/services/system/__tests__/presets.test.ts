import { describe, expect, it } from "vitest";

import { parsePresetsView } from "@/services/system/presets";

/**
 * INT-4 (the roadmap's row 22) — the presets client pair: the strict
 * parser over the route's own answer.
 *
 * The honest clauses the roadmap pins:
 *
 *   the table mirrors the engine's PRESETS verbatim (key, label,
 *   n_jobs, chunk_rows, trades); the recommendation's preset must be
 *   one of the table's own keys; the snapshot's memory stays null
 *   when unknown (never a fabricated number); the stored preset echo
 *   validates against the table; a malformed answer is the parser's
 *   own refusal.
 */

const PRESETS_ANSWER: {
  presets: Array<Record<string, unknown>>;
  recommendation: Record<string, unknown>;
  snapshot: Record<string, unknown>;
  stored_preset: string;
} = {
  presets: [
    {
      key: "balanced",
      label: "Balanced (default)",
      n_jobs: -1,
      chunk_rows: 50000,
      trades: "Full CPU use and the default streaming chunk size.",
    },
    {
      key: "eco",
      label: "Low-memory (eco)",
      n_jobs: 1,
      chunk_rows: 10000,
      trades:
        "One worker and 10k-row chunks: slower, but a fraction of the peak RAM.",
    },
  ],
  recommendation: {
    preset: "balanced",
    threshold_bytes: 2147483648,
    rule: "eco only when snapshot().memory_bytes is not None and is under the threshold",
  },
  snapshot: {
    cpu_count: 8,
    memory_bytes: 61504,
    memory_source: "cgroup+meminfo",
  },
  stored_preset: "balanced",
};

describe("parsePresetsView — the INT-4 client pair", () => {
  it("mirrors the answer field-for-field (the engine's own table)", () => {
    const parsed = parsePresetsView(PRESETS_ANSWER, "system presets");
    expect(parsed.presets).toEqual(PRESETS_ANSWER.presets);
    expect(parsed.recommendation.preset).toEqual("balanced");
    expect(parsed.recommendation.threshold_bytes).toEqual(2147483648);
    expect(parsed.snapshot.cpu_count).toEqual(8);
    expect(parsed.snapshot.memory_bytes).toEqual(61504);
    expect(parsed.snapshot.memory_source).toEqual("cgroup+meminfo");
    expect(parsed.stored_preset).toEqual("balanced");
  });

  it("keeps the unknown memory honest — null stays null", () => {
    const answer = structuredClone(PRESETS_ANSWER);
    answer.snapshot["memory_bytes"] = null;
    const parsed = parsePresetsView(answer, "system presets");
    expect(parsed.snapshot.memory_bytes).toBeNull();
  });

  it("rejects a recommendation naming a preset outside the table", () => {
    const answer = structuredClone(PRESETS_ANSWER);
    answer.recommendation["preset"] = "turbo";
    expect(() => parsePresetsView(answer, "system presets")).toThrow(
      /not one of the table's keys/,
    );
  });

  it("rejects a stored_preset echo outside the table", () => {
    const answer = structuredClone(PRESETS_ANSWER);
    answer.stored_preset = "ghost";
    expect(() => parsePresetsView(answer, "system presets")).toThrow(/stored_preset/);
  });

  it("rejects a preset row with a malformed field", () => {
    for (const field of ["key", "label", "trades"] as const) {
      const answer = structuredClone(PRESETS_ANSWER);
      (answer.presets[0]! as Record<string, unknown>)[field] = "";
      expect(() => parsePresetsView(answer, "system presets")).toThrow(/field/);
    }
    const nonNumeric = structuredClone(PRESETS_ANSWER);
    nonNumeric.presets[1]!["n_jobs"] = "all";
    expect(() => parsePresetsView(nonNumeric, "system presets")).toThrow(/n_jobs/);
  });

  it("rejects duplicate preset keys and an empty table", () => {
    const duplicated = structuredClone(PRESETS_ANSWER);
    duplicated.presets[1]!["key"] = "balanced";
    expect(() => parsePresetsView(duplicated, "system presets")).toThrow(/duplicate/);
    const empty = { ...structuredClone(PRESETS_ANSWER), presets: [] };
    expect(() => parsePresetsView(empty, "system presets")).toThrow(/non-empty/);
  });

  it("rejects a malformed snapshot or missing blocks", () => {
    const badCpu = structuredClone(PRESETS_ANSWER);
    badCpu.snapshot["cpu_count"] = 0;
    expect(() => parsePresetsView(badCpu, "system presets")).toThrow(/cpu_count/);
    const noSnapshot = structuredClone(PRESETS_ANSWER);
    delete (noSnapshot as Record<string, unknown>)["snapshot"];
    expect(() => parsePresetsView(noSnapshot, "system presets")).toThrow(/snapshot/);
    const noRecommendation = structuredClone(PRESETS_ANSWER);
    delete (noRecommendation as Record<string, unknown>)["recommendation"];
    expect(() => parsePresetsView(noRecommendation, "system presets")).toThrow(
      /recommendation/,
    );
  });
});

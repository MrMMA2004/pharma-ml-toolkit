import { describe, expect, it } from "vitest";

import {
  PRODUCER_RESULT_SCHEMAS,
  preferredNumericColumn,
  producerSchemaFor,
} from "@/services/visualization/producerSchemas";

/**
 * The part35 Phase 1 P2 closure — the per-producer result-schema
 * registry that gives the shared stage block producer-aware applicability
 * disclosure. These tests pin the registry's own contract: unique
 * producers, verified-shape entries only, honest lookup failure, and
 * the pre-selection helper's presence-only rule.
 */

describe("producer result schemas registry", () => {
  it("registers every producer exactly once with a note and a known shape", () => {
    const seen = new Set<string>();
    const shapes = new Set([
      "per-model",
      "catalog",
      "metric-list",
      "config",
      "dataset-preview",
      "registry",
      "artifact-list",
      "predictions",
      "artifacts-only",
    ]);
    expect(PRODUCER_RESULT_SCHEMAS.length).toBeGreaterThan(15);
    for (const schema of PRODUCER_RESULT_SCHEMAS) {
      expect(seen.has(schema.producer)).toBe(false);
      seen.add(schema.producer);
      expect(shapes.has(schema.shape)).toBe(true);
      expect(schema.note.length).toBeGreaterThan(10);
      if (schema.numericColumns !== undefined) {
        expect(schema.numericColumns.length).toBeGreaterThan(0);
      }
    }
    expect(seen.size).toBe(PRODUCER_RESULT_SCHEMAS.length);
  });

  it("includes the source-verified anchors: train, catalog, metric-list, and config shapes", () => {
    const train = producerSchemaFor("machine-learning:train");
    expect(train?.shape).toBe("per-model");
    expect(train?.numericColumns).toContain("cv_mean");
    expect(train?.numericColumns).toContain("fit_seconds");

    const catalog = producerSchemaFor("pkpd:select-model");
    expect(catalog?.shape).toBe("catalog");

    const metricList = producerSchemaFor("datasets:clean");
    expect(metricList?.shape).toBe("metric-list");
    expect(metricList?.numericColumns).toEqual(["value"]);

    const config = producerSchemaFor("deep-learning:configure-training");
    expect(config?.shape).toBe("config");
    expect(config?.numericColumns).toContain("epochs");

    const artifactsOnly = producerSchemaFor("visualization:export");
    expect(artifactsOnly?.shape).toBe("artifacts-only");
  });

  it("fails closed to null for unregistered producers and empty ids", () => {
    expect(producerSchemaFor("machine-learning:evaluate-predictions")).toBeNull();
    expect(producerSchemaFor("not-a-producer")).toBeNull();
    expect(producerSchemaFor(undefined)).toBeNull();
    expect(producerSchemaFor("")).toBeNull();
  });

  it("pre-selects only a numeric column the current rows actually carry", () => {
    const train = producerSchemaFor("machine-learning:train");
    expect(
      preferredNumericColumn(train, ["cv_mean", "cv_std"]),
    ).toBe("cv_mean");
    // The registry's column missing from the rows: no pre-selection.
    expect(preferredNumericColumn(train, ["n_train_rows"])).toBe("n_train_rows");
    expect(preferredNumericColumn(train, ["other"])).toBeNull();
    // Catalog producers declare no numeric columns.
    const catalog = producerSchemaFor("machine-learning:select-algorithm");
    expect(preferredNumericColumn(catalog, ["name"])).toBeNull();
    // Null schema (unregistered) never pre-selects.
    expect(
      preferredNumericColumn(null, ["cv_mean"]),
    ).toBeNull();
  });
});

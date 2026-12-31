import { describe, expect, it } from "vitest";

import {
  compareUncertaintyReports,
  comparisonDeltas,
  crossRunVerdict,
} from "../uncertaintyReportComparison";

function report(overrides: {
  train?: string;
  calibration?: string;
  test?: string;
  workflow?: string;
  alpha?: number;
  environment?: Record<string, unknown>;
  coverage?: number;
  meanWidth?: number;
} = {}) {
  return {
    provenance: {
      schema: "pharmaml-uncertainty-run/1",
      inputs: {
        train: { sha256: overrides.train ?? "a".repeat(64) },
        calibration: { sha256: overrides.calibration ?? "b".repeat(64) },
        test: { sha256: overrides.test ?? "c".repeat(64) },
      },
      parameters: {
        workflow: overrides.workflow ?? "split-conformal-ridge",
        alpha: overrides.alpha ?? 0.1,
        features: ["x1", "x2"],
      },
      environment: overrides.environment ?? { python: "3.12", platform: "win32" },
    },
    coverage: overrides.coverage ?? 0.9,
    mean_width: overrides.meanWidth ?? 0.8,
    n_test: 35,
  };
}

describe("compareUncertaintyReports", () => {
  it("matches provenance independently of JSON object key order and returns empirical summaries", () => {
    const first = report();
    const second = {
      ...report({ meanWidth: 0.7 }),
      provenance: {
        environment: { platform: "win32", python: "3.12" },
        parameters: { features: ["x1", "x2"], alpha: 0.1, workflow: "split-conformal-ridge" },
        inputs: {
          test: { sha256: "c".repeat(64) },
          calibration: { sha256: "b".repeat(64) },
          train: { sha256: "a".repeat(64) },
        },
        schema: "pharmaml-uncertainty-run/1",
      },
    };

    const result = compareUncertaintyReports(first, second);
    expect(result.same_input_bytes_by_partition).toEqual({ train: true, calibration: true, test: true });
    expect(result.same_workflow).toBe(true);
    expect(result.same_parameters).toBe(true);
    expect(result.same_environment).toBe(true);
    expect(result.metrics?.mean_width).toEqual({ first: 0.8, second: 0.7 });
  });

  it("reports changed partition hashes and parameters without implying one run is better", () => {
    const result = compareUncertaintyReports(
      report(),
      report({ train: "d".repeat(64), alpha: 0.2 }),
    );
    expect(result.same_input_bytes_by_partition.train).toBe(false);
    expect(result.same_input_bytes_by_partition.calibration).toBe(true);
    expect(result.same_parameters).toBe(false);
    expect(result.metrics?.coverage).toEqual({ first: 0.9, second: 0.9 });
    expect(result.notice).toContain("does not prove reproducibility");
  });

  it("omits metric comparison when the uncertainty workflow differs", () => {
    const result = compareUncertaintyReports(report(), report({ workflow: "split-conformal-logistic" }));
    expect(result.same_workflow).toBe(false);
    expect(result.metrics).toBeNull();
  });

  it("rejects reports with an unsupported schema or missing partition fingerprints", () => {
    expect(() => compareUncertaintyReports({ provenance: { schema: "other" } }, report()))
      .toThrow("unsupported uncertainty-report schema");
    const missingHash = report();
    delete (missingHash.provenance.inputs.train as { sha256?: string }).sha256;
    expect(() => compareUncertaintyReports(missingHash, report()))
      .toThrow("missing a valid train input SHA-256");
  });
});

// r782 — the cross-run deltas and verdict (brainstorm item 9).
describe("comparisonDeltas and crossRunVerdict", () => {
  it("computes per-metric movement with the metric's own orientation", () => {
    const compared = compareUncertaintyReports(
      report({ coverage: 0.88, meanWidth: 0.85 }),
      report({ coverage: 0.9, meanWidth: 0.9 }),
    );
    const deltas = comparisonDeltas(compared);
    const coverage = deltas.find((row) => row.metric === "coverage");
    expect(coverage).toMatchObject({
      first: 0.88,
      second: 0.9,
      direction: "improved",
      nominal_target: { first: 0.9, second: 0.9 },
    });
    expect(coverage?.delta).toBeCloseTo(0.02, 10);
    const width = deltas.find((row) => row.metric === "mean_width");
    expect(width).toMatchObject({ first: 0.85, second: 0.9, direction: "regressed" });
    expect(width?.delta).toBeCloseTo(0.05, 10);
    const nTest = deltas.find((row) => row.metric === "n_test");
    expect(nTest).toMatchObject({ first: 35, second: 35, delta: 0, direction: "unchanged" });
  });

  it("does not reward coverage that moves farther above the nominal target", () => {
    const overshoot = compareUncertaintyReports(report({ coverage: 0.9 }), report({ coverage: 0.92 }));
    expect(comparisonDeltas(overshoot).find((row) => row.metric === "coverage")?.direction)
      .toBe("regressed");

    const shiftedTarget = compareUncertaintyReports(
      report({ coverage: 0.92, alpha: 0.1 }),
      report({ coverage: 0.82, alpha: 0.2 }),
    );
    const shiftedTargetCoverage = comparisonDeltas(shiftedTarget).find((row) => row.metric === "coverage");
    expect(shiftedTargetCoverage).toMatchObject({
      direction: "unchanged",
      nominal_target: { first: 0.9, second: 0.8 },
    });
    expect(shiftedTargetCoverage?.delta).toBeCloseTo(-0.1, 10);
  });

  it("rejects missing or invalid alpha because target direction would be unknowable", () => {
    const missingAlpha = report();
    delete (missingAlpha.provenance.parameters as { alpha?: number }).alpha;
    expect(() => compareUncertaintyReports(missingAlpha, report())).toThrow("invalid alpha");
    expect(() => compareUncertaintyReports(report({ alpha: 0 }), report())).toThrow("invalid alpha");
    expect(() => compareUncertaintyReports(report(), report({ alpha: Number.NaN }))).toThrow("invalid alpha");
  });
  it("marks unknown when a side is not a finite number", () => {
    const second = report({ coverage: 0.9 });
    (second as Record<string, unknown>)["coverage"] = "n/a";
    const compared = compareUncertaintyReports(report({ coverage: 0.9 }), second);
    const coverage = comparisonDeltas(compared).find((row) => row.metric === "coverage");
    expect(coverage?.delta).toBeNull();
    expect(coverage?.direction).toBe("unknown");
  });

  it("summarizes same-provenance runs with the improvement census", () => {
    const compared = compareUncertaintyReports(
      report({ coverage: 0.88, meanWidth: 0.9 }),
      report({ coverage: 0.9, meanWidth: 0.85 }),
    );
    const verdict = crossRunVerdict(compared);
    expect(verdict.same_provenance).toBe(true);
    expect(verdict.improved).toBe(2);
    expect(verdict.regressed).toBe(0);
    expect(verdict.unchanged).toBe(1);
    expect(verdict.summary).toContain("Same inputs, workflow, parameters and environment");
  });

  it("honest verdict when the workflows differ (no comparable metrics)", () => {
    const compared = compareUncertaintyReports(
      report(),
      report({ workflow: "split-conformal-logistic" }),
    );
    const verdict = crossRunVerdict(compared);
    expect(verdict.same_provenance).toBe(false);
    expect(verdict.improved).toBeNull();
    expect(verdict.summary).toContain("not directly comparable");
  });
});

import { describe, expect, it } from "vitest";

import { compareUncertaintyReports } from "../uncertaintyReportComparison";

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
    (missingHash.provenance.inputs.train as { sha256?: string }).sha256 = undefined;
    expect(() => compareUncertaintyReports(missingHash, report()))
      .toThrow("missing a valid train input SHA-256");
  });
});

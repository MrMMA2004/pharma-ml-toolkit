import { describe, expect, it } from "vitest";

import {
  parseWorkflowCompare,
  parseWorkflowRunInspect,
} from "@/services/ml/client";

/**
 * part34 Phase 5 — the workflow Result Inspector + comparison
 * parsers. The inspector narrows the producer/tables/limitations
 * shape; a malformed producer or a non-array compare answer throws
 * instead of rendering a partial record as if it were honest.
 */

const INSPECT = {
  schema: "pharmaml-workflow-inspect/1",
  producer: {
    run_id: "wf-run-abc123",
    workflow_name: "admet-triage",
    spec_digest: "d".repeat(64),
    state: "COMPLETED",
    seed: 42,
    started_at: "2026-12-24T00:00:00Z",
    completed_at: "2026-12-24T00:00:02Z",
    node_counts: { COMPLETED: 9 },
    toolkit_version: "1.2.307",
    artifact_schema: "pharmaml-artifact/1",
  },
  inputs: { records: { kind: "records", rows: 30, columns: ["pIC50", "smiles"] } },
  nodes: [],
  tables: {
    admet: {
      admet_report: {
        n_molecules: 30,
        n_valid: 30,
        n_invalid: 0,
        physchem_mean: { MW: 180.2 },
      },
    },
    docking_score: {
      docking_report: {
        n_rows: 8,
        n_ligands: 2,
        n_invalid: 0,
        n_duplicate_rows: 6,
      },
    },
    md_timeseries: {
      md_report: {
        n_rows: 8,
        n_groups_total: 2,
        groups_analyzed: ["L01", "L02"],
        metrics: ["rmsd", "rg"],
      },
    },
  },
  step_provenance: [
    { node: "admet", step_id: "admet.scorecard", title: "ADMET Scorecard", backend: "pharmaml.ml.admet.summarize_molecule" },
  ],
  limitations: ["admet.scorecard: the 41 TDC-trained chemprop ensembles are NOT shipped"],
  notice: "the inspector reads the run's own record",
};

const COMPARE = {
  schema: "pharmaml-workflow-compare/1",
  compatible: true,
  workflow_name: "minimal-regression",
  spec_digest: "e".repeat(64),
  runs: [
    { run_id: "wf-run-1", seed: 1, state: "COMPLETED", started_at: "t1", completed_at: "t2", node_states: { train: "COMPLETED" }, metrics: { r2: 0.4, rmse: 0.9 } },
    { run_id: "wf-run-2", seed: 2, state: "COMPLETED", started_at: "t3", completed_at: "t4", node_states: { train: "COMPLETED" }, metrics: { r2: 0.5, rmse: 0.8 } },
  ],
  metrics: [
    { metric: "r2", direction: "higher", values: { "wf-run-1": 0.4, "wf-run-2": 0.5 }, deltas_vs_first: { "wf-run-2": 0.1 }, best_run_id: "wf-run-2" },
    { metric: "custom", direction: null, values: { "wf-run-1": 1, "wf-run-2": 2 }, deltas_vs_first: { "wf-run-2": 1 }, best_run_id: null },
  ],
  notice: "arithmetic facts about the recorded numbers only — no scientific conclusion is written",
};

describe("parseWorkflowRunInspect", () => {
  it("narrows the producer, tables, provenance and limitations", () => {
    const view = parseWorkflowRunInspect(INSPECT, "inspect");
    expect(view.schema).toBe("pharmaml-workflow-inspect/1");
    expect(view.producer.run_id).toBe("wf-run-abc123");
    expect(view.producer.artifact_schema).toBe("pharmaml-artifact/1");
    expect(view.producer.node_counts["COMPLETED"]).toBe(9);
    expect(view.tables["admet"]?.["admet_report"]?.["n_valid"]).toBe(30);
    expect(view.tables["docking_score"]?.["docking_report"]?.["n_ligands"]).toBe(2);
    expect(view.tables["md_timeseries"]?.["md_report"]?.["n_groups_total"]).toBe(2);
    expect(view.step_provenance[0]?.backend).toBe(
      "pharmaml.ml.admet.summarize_molecule",
    );
    expect(view.limitations).toHaveLength(1);
  });

  it("throws when the producer run_id is missing", () => {
    expect(() =>
      parseWorkflowRunInspect({ ...INSPECT, producer: {} }, "inspect"),
    ).toThrow(/producer\.run_id/);
  });
});

describe("parseWorkflowCompare", () => {
  it("narrows the runs and the metric rows", () => {
    const view = parseWorkflowCompare(COMPARE, "compare");
    expect(view.compatible).toBe(true);
    expect(view.runs.map((r) => r.seed)).toEqual([1, 2]);
    expect(view.metrics[0]?.direction).toBe("higher");
    expect(view.metrics[0]?.best_run_id).toBe("wf-run-2");
    expect(view.metrics[1]?.direction).toBeNull();
    expect(view.metrics[1]?.best_run_id).toBeNull();
  });

  it("throws when runs or metrics are not arrays", () => {
    expect(() =>
      parseWorkflowCompare({ ...COMPARE, runs: {} }, "compare"),
    ).toThrow(/not arrays/);
  });
});

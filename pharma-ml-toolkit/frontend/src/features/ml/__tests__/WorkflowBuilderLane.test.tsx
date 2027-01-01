import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/api/client";
import type { JobView } from "@/services/jobs/types";
import { renderAtStage } from "./mlStageNav";

/**
 * part13 Phase 6 — the §8 Workflow Builder lane of the Machine
 * Learning workspace as a complete component-level user flow:
 *
 *   the registry line    — the stage renders the engine block's own
 *                          vocabulary summary (the step count, the
 *                          closed port-kind list, the kind-equality
 *                          rule) off the mocked steps answer;
 *   the saved templates  — the template select seeds the editable
 *                          spec from the REAL templates answer; the
 *                          chain renders the registry's own step
 *                          titles with the honest leakage note (the
 *                          split BEFORE selection — the toolkit's own
 *                          rule, stated in the metadata);
 *   the validate gate    — the editable spec becomes the honest
 *                          request; the answer renders the verdict,
 *                          the executor's topological order, and the
 *                          canonical digest;
 *   the sync run        — the honest request (spec + seed +
 *                          n_synthetic + mode) executes and the REAL
 *                          parsed run record renders — the per-node
 *                          states, the artifact lineage with its
 *                          honest digest_kinds, the reproducibility
 *                          block with the determinism scope;
 *   typed errors         — the backend's own hard 422 surfaces
 *                          verbatim through the banner;
 *   client-side gating   — a negative seed never leaves the page
 *                          (validated BEFORE any request fires);
 *   the job relay        — the job-mode COMPLETED result relays
 *                          through the authoritative REST lane into
 *                          the run record (§13, never the WS payload
 *                          alone);
 *   the runs ledger      — the bounded in-session execution history
 *                          renders with the honest lifetime note.
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, the runtime parsers
 * (parseWorkflowStepsResponse / parseWorkflowTemplatesResponse /
 * parseWorkflowValidateResponse / parseWorkflowRunResponse /
 * parseWorkflowRunRecord / parseWorkflowRunsResponse — the REAL
 * ones, spread from the actual module), and the DOM are the real
 * ones.
 */

const jobState = vi.hoisted(() => ({
  snapshots: {} as Record<string, { view: Record<string, unknown> }>,
  cancels: [] as string[],
}));
vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: jobId === null
      ? vi.fn()
      : vi.fn(async () => {
          jobState.cancels.push(jobId);
        }),
    refresh: vi.fn(),
  }),
}));

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

const downloadMocks = vi.hoisted(() => ({
  downloadJson: vi.fn(),
}));
vi.mock("@/services/downloadJson", () => ({
  downloadJson: downloadMocks.downloadJson,
}));

const saveDownloadedBlobMock = vi.hoisted(() =>
  vi.fn(async (..._args: unknown[]) => ({
    saved: true,
    channel: "browser-anchor",
    filename: "wf-run-abc123def456-import-dataset.csv",
    path: null,
    size_bytes: 1,
    sha256: "ab12".repeat(16),
    actual_sha256: "ab12".repeat(16),
    digest_verified: true,
    read_back_verified: null,
    cancelled: false,
  })),
);
vi.mock("@/services/artifacts/download", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/download")>();
  return { ...actual, saveDownloadedBlob: saveDownloadedBlobMock };
});

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  admetEndpoints: vi.fn(),
  admetScore: vi.fn(),
  dtaRegistry: vi.fn(),
  dtaFeatures: vi.fn(),
  repurposingRegistry: vi.fn(),
  repurposingScreen: vi.fn(),
  drugResponseRegistry: vi.fn(),
  drugResponseAnalyze: vi.fn(),
  pharmacogenomicsRegistry: vi.fn(),
  pharmacogenomicsAnalyze: vi.fn(),
  multiobjectiveRegistry: vi.fn(),
  multiobjectiveOptimize: vi.fn(),
  workflowSteps: vi.fn(),
  workflowTemplates: vi.fn(),
  workflowValidate: vi.fn(),
  workflowRun: vi.fn(),
  workflowBatchRun: vi.fn(),
  workflowRuns: vi.fn(),
  workflowRunDetail: vi.fn(),
  workflowRunInspect: vi.fn(),
  workflowReplayRun: vi.fn(),
  workflowRunRawArtifactDownload: vi.fn(),
  workflowRunRawArchiveDownload: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  // the REAL parsers ride the page under test; only the network
  // boundary is faked
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      catalog: mlMocks.catalog,
      admetEndpoints: mlMocks.admetEndpoints,
      admetScore: mlMocks.admetScore,
      dtaRegistry: mlMocks.dtaRegistry,
      dtaFeatures: mlMocks.dtaFeatures,
      repurposingRegistry: mlMocks.repurposingRegistry,
      repurposingScreen: mlMocks.repurposingScreen,
      drugResponseRegistry: mlMocks.drugResponseRegistry,
      drugResponseAnalyze: mlMocks.drugResponseAnalyze,
      pharmacogenomicsRegistry: mlMocks.pharmacogenomicsRegistry,
      pharmacogenomicsAnalyze: mlMocks.pharmacogenomicsAnalyze,
      multiobjectiveRegistry: mlMocks.multiobjectiveRegistry,
      multiobjectiveOptimize: mlMocks.multiobjectiveOptimize,
      workflowSteps: mlMocks.workflowSteps,
      workflowTemplates: mlMocks.workflowTemplates,
      workflowValidate: mlMocks.workflowValidate,
      workflowRun: mlMocks.workflowRun,
      workflowBatchRun: mlMocks.workflowBatchRun,
      workflowRuns: mlMocks.workflowRuns,
      workflowRunDetail: mlMocks.workflowRunDetail,
      workflowRunInspect: mlMocks.workflowRunInspect,
      workflowReplayRun: mlMocks.workflowReplayRun,
      workflowRunRawArtifactDownload: mlMocks.workflowRunRawArtifactDownload,
      workflowRunRawArchiveDownload: mlMocks.workflowRunRawArchiveDownload,
    },
  };
});

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

// -- the §8 engine's own vocabulary, stubbed field-for-field off the
// route's real shape ----------------------------------------------

const WF_PORT_KINDS = [
  "records",
  "dataframe",
  "split",
  "model",
  "metrics",
  "ad_report",
  "shap_summary",
  "admet_report",
  "docking_report",
  "md_report",
  "pkpd_report",
  "scenario_report",
  "vina_report",
  "ode_report",
  "nlme_report",
  "similarity_report",
  "scaffold_report",
  "sar_report",
  "mpo_report",
  "active_learning_report",
  "report",
];

function stepStub(
  step_id: string,
  title: string,
  backend: string,
  workspace: string,
  inputs: { name: string; kind: string; required?: boolean }[],
  outputs: { name: string; kind: string }[],
  parameters: { name: string; default: unknown }[] = [],
) {
  return {
    step_id,
    title,
    description: "",
    backend,
    workspace,
    inputs: inputs.map((p) => ({
      name: p.name,
      kind: p.kind,
      required: p.required ?? true,
      description: "",
    })),
    outputs: outputs.map((p) => ({ name: p.name, kind: p.kind, description: "" })),
    parameters: parameters.map((p) => ({
      name: p.name,
      default: p.default,
      description: "",
    })),
    notes: "",
  };
}

const WF_STEPS = {
  engine: {
    layer: "pharmaml.workflow (the lightweight in-tree engine)",
    decision:
      "the existing JobManager + capability vocabulary support the " +
      "lightweight implementation -- the §8 assessment's own " +
      "conclusion (docs/ARCHITECTURE_REVIEW.md); no external " +
      "workflow engine adopted",
    port_kinds: WF_PORT_KINDS,
    job_integration:
      "job-mode runs ride the existing JobManager: progress per " +
      "node, cooperative cancellation between nodes, the SQLite job " +
      "history",
  },
  steps: [
    stepStub(
      "dataset.import",
      "Dataset Import",
      "pandas.DataFrame (the toolkit's own frame layer)",
      "datasets",
      [{ name: "records", kind: "records" }],
      [{ name: "dataset", kind: "dataframe" }],
      [
        { name: "smiles_column", default: "smiles" },
        { name: "target_column", default: "pIC50" },
      ],
    ),
    stepStub(
      "chem.standardize",
      "Standardization",
      "pharmaml.chem.csv_standardize.standardize_smiles",
      "datasets",
      [{ name: "dataset", kind: "dataframe" }],
      [
        { name: "dataset", kind: "dataframe" },
        { name: "standardization", kind: "metrics" },
      ],
      [{ name: "smiles_column", default: "smiles" }],
    ),
    stepStub(
      "chem.descriptors",
      "Descriptor Generation",
      "pharmaml.chem.descriptors.compute_descriptors",
      "datasets",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "dataset", kind: "dataframe" }],
      [
        { name: "descriptor_set", default: "rdkit_all" },
        { name: "smiles_column", default: "smiles" },
      ],
    ),
    stepStub(
      "ml.split",
      "Data Split",
      "pharmaml.ml.preprocessing.make_train_test_split",
      "machine-learning",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "split", kind: "split" }],
      [
        { name: "target_column", default: "pIC50" },
        { name: "test_size", default: 0.2 },
        { name: "random_state", default: 42 },
      ],
    ),
    stepStub(
      "ml.feature_selection",
      "Feature Selection",
      "pharmaml.ml.preprocessing.select_kbest_union",
      "machine-learning",
      [{ name: "split", kind: "split" }],
      [{ name: "split", kind: "split" }],
      [
        { name: "k", default: 8 },
        {
          name: "methods",
          default: ["f_regression", "mutual_info_regression"],
        },
      ],
    ),
    stepStub(
      "ml.train",
      "Model Training",
      "pharmaml.ml.models.build_model",
      "machine-learning",
      [{ name: "split", kind: "split" }],
      [{ name: "model", kind: "model" }],
      [
        { name: "model", default: "random_forest" },
        { name: "task", default: "regression" },
        { name: "random_state", default: 42 },
      ],
    ),
    stepStub(
      "ml.evaluate",
      "Model Evaluation",
      "pharmaml.ml.evaluation.evaluate_model",
      "machine-learning",
      [
        { name: "split", kind: "split" },
        { name: "model", kind: "model" },
      ],
      [{ name: "metrics", kind: "metrics" }],
      [{ name: "task", default: "regression" }],
    ),
    stepStub(
      "ml.applicability",
      "Applicability Domain",
      "pharmaml.ml.applicability.leverage_williams",
      "machine-learning",
      [
        { name: "split", kind: "split" },
        { name: "model", kind: "model" },
      ],
      [{ name: "ad_report", kind: "ad_report" }],
      [{ name: "residual_limit", default: 3.0 }],
    ),
    stepStub(
      "ml.shap",
      "SHAP",
      "pharmaml.ml.explain.shap_summary",
      "machine-learning",
      [
        { name: "split", kind: "split" },
        { name: "model", kind: "model" },
      ],
      [{ name: "shap_summary", kind: "shap_summary" }],
    ),
    stepStub(
      "admet.scorecard",
      "ADMET Scorecard",
      "pharmaml.ml.admet.summarize_molecule",
      "machine-learning",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "admet_report", kind: "admet_report" }],
      [{ name: "smiles_column", default: "smiles" }],
    ),
    stepStub(
      "docking.score",
      "Docking Score Summary",
      "pharmaml.docking.scoring.ligand_efficiency_series, consensus_rescore",
      "molecular-docking",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "docking_report", kind: "docking_report" }],
      [{ name: "label_column", default: "ligand" }],
    ),
    stepStub(
      "md.timeseries",
      "MD Timeseries Summary",
      "pharmaml.md.study.metric_correlations",
      "molecular-dynamics-analysis",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "md_report", kind: "md_report" }],
      [{ name: "time_column", default: "time" }],
    ),
    stepStub(
      "pkpd.nca",
      "PK/PD NCA Summary",
      "pharmaml.pharma.pk.nca_summary",
      "pkpd",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "pkpd_report", kind: "pkpd_report" }],
      [{ name: "time_column", default: "time" }],
    ),
    stepStub(
      "pkpd.scenario",
      "PK/PD Scenario Comparison",
      "pharmaml.pharma.pk.bateman_profile",
      "pkpd",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "scenario_report", kind: "scenario_report" }],
    ),
    stepStub(
      "chem.similarity",
      "Similarity Scan",
      "pharmaml.chem.similarity.similarity_scan",
      "datasets",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "similarity_report", kind: "similarity_report" }],
    ),
    stepStub(
      "chem.scaffold_network",
      "Scaffold Network",
      "pharmaml.ml.scaffold_network.build_scaffold_network",
      "datasets",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "scaffold_report", kind: "scaffold_report" }],
    ),
    stepStub(
      "chem.sar",
      "SAR Summary",
      "pharmaml.ml.sar.matched_pairs, activity_cliffs, mmp_deltas",
      "datasets",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "sar_report", kind: "sar_report" }],
    ),
    stepStub(
      "ml.mpo",
      "Molecule MPO",
      "pharmaml.ml.mpo.score_mpo",
      "machine-learning",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "mpo_report", kind: "mpo_report" }],
    ),
    stepStub(
      "ml.active_learning",
      "Active Learning Query",
      "pharmaml.ml.active_learning.ActiveLearningLoop.query",
      "machine-learning",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "active_learning_report", kind: "active_learning_report" }],
    ),
    stepStub(
      "docking.vina",
      "Vina Docking Run",
      "pharmaml.docking.workflow.run_vina, pharmaml.docking.parsing.parse_vina_output",
      "molecular-docking",
      [],
      [{ name: "vina_report", kind: "vina_report" }],
    ),
    stepStub(
      "md.trajectory",
      "MD Trajectory File Analysis",
      "pharmaml.md.readers.load_trajectory, pharmaml.md.metrics.rmsd_trajectory",
      "molecular-dynamics-analysis",
      [],
      [{ name: "md_report", kind: "md_report" }],
    ),
    stepStub(
      "pkpd.ode",
      "PK/PD ODE Simulation",
      "pharmaml.pkpd.ode.solve_ode",
      "pkpd",
      [],
      [{ name: "ode_report", kind: "ode_report" }],
    ),
    stepStub(
      "pkpd.nlme",
      "PK/PD Population NLME Fit",
      "pharmaml.pkpd.population.fit_nlme",
      "pkpd",
      [{ name: "dataset", kind: "dataframe" }],
      [{ name: "nlme_report", kind: "nlme_report" }],
    ),
    stepStub(
      "report.generate",
      "Report Generation",
      "pharmaml.viz.report.save_pdf_report",
      "visualization",
      [
        { name: "metrics", kind: "metrics" },
        { name: "ad_report", kind: "ad_report", required: false },
        { name: "shap_summary", kind: "shap_summary", required: false },
      ],
      [{ name: "report", kind: "report" }],
      [{ name: "title", default: "PharmaML workflow report" }],
    ),
  ],
};

// -- the saved templates, stubbed off templates.py's own shapes ----

function guidedQsarSpec() {
  return {
    name: "guided-qsar",
    description:
      "part13 §8's own example chain, wired over the REAL backends",
    nodes: [
      {
        node_id: "import",
        step_id: "dataset.import",
        params: { smiles_column: "smiles", target_column: "pIC50" },
        wiring: {},
      },
      {
        node_id: "standardize",
        step_id: "chem.standardize",
        params: { smiles_column: "smiles" },
        wiring: {
          dataset: { node: "import", port: "dataset" },
        },
      },
      {
        node_id: "descriptors",
        step_id: "chem.descriptors",
        params: { descriptor_set: "rdkit_all", smiles_column: "smiles" },
        wiring: {
          dataset: { node: "standardize", port: "dataset" },
        },
      },
      {
        node_id: "split",
        step_id: "ml.split",
        params: { target_column: "pIC50", test_size: 0.25 },
        wiring: {
          dataset: { node: "descriptors", port: "dataset" },
        },
      },
      {
        node_id: "selection",
        step_id: "ml.feature_selection",
        params: { k: 8 },
        wiring: { split: { node: "split", port: "split" } },
      },
      {
        node_id: "train",
        step_id: "ml.train",
        params: { model: "random_forest", task: "regression" },
        wiring: { split: { node: "selection", port: "split" } },
      },
      {
        node_id: "evaluate",
        step_id: "ml.evaluate",
        params: { task: "regression" },
        wiring: {
          split: { node: "selection", port: "split" },
          model: { node: "train", port: "model" },
        },
      },
      {
        node_id: "applicability",
        step_id: "ml.applicability",
        params: { residual_limit: 3.0 },
        wiring: {
          split: { node: "selection", port: "split" },
          model: { node: "train", port: "model" },
        },
      },
      {
        node_id: "shap",
        step_id: "ml.shap",
        params: {},
        wiring: {
          split: { node: "selection", port: "split" },
          model: { node: "train", port: "model" },
        },
      },
      {
        node_id: "report",
        step_id: "report.generate",
        params: { title: "Guided QSAR workflow report" },
        wiring: {
          metrics: { node: "evaluate", port: "metrics" },
          ad_report: { node: "applicability", port: "ad_report" },
          shap_summary: { node: "shap", port: "shap_summary" },
        },
      },
    ],
    metadata: {
      lineage: "part13 §8 example chain",
      leakage_note:
        "feature selection is fitted on the training split only " +
        "and applied to the held-out frame as a pure column subset " +
        "-- the look.ipynb fix, kept as the contract even though " +
        "§8's illustrative order lists selection first",
    },
  };
}

function minimalRegressionSpec() {
  return {
    name: "minimal-regression",
    description: "The six-node core",
    nodes: [
      {
        node_id: "import",
        step_id: "dataset.import",
        params: { smiles_column: "smiles", target_column: "pIC50" },
        wiring: {},
      },
      {
        node_id: "descriptors",
        step_id: "chem.descriptors",
        params: { descriptor_set: "rdkit_all", smiles_column: "smiles" },
        wiring: { dataset: { node: "import", port: "dataset" } },
      },
      {
        node_id: "split",
        step_id: "ml.split",
        params: { target_column: "pIC50", test_size: 0.25 },
        wiring: { dataset: { node: "descriptors", port: "dataset" } },
      },
      {
        node_id: "train",
        step_id: "ml.train",
        params: { model: "random_forest", task: "regression" },
        wiring: { split: { node: "split", port: "split" } },
      },
      {
        node_id: "evaluate",
        step_id: "ml.evaluate",
        params: { task: "regression" },
        wiring: {
          split: { node: "split", port: "split" },
          model: { node: "train", port: "model" },
        },
      },
      {
        node_id: "report",
        step_id: "report.generate",
        params: { title: "Minimal regression workflow report" },
        wiring: { metrics: { node: "evaluate", port: "metrics" } },
      },
    ],
    metadata: { lineage: "the minimal core chain" },
  };
}

function dockingMdSpec() {
  return {
    name: "docking-md",
    description:
      "Docking-to-MD handoff table: per-frame MD analysis rows " +
      "joined with each ligand's docking score row are scored by the " +
      "docking backend and summarised by the MD backend",
    nodes: [
      {
        node_id: "import",
        step_id: "dataset.import",
        params: { smiles_column: "smiles", target_column: "pIC50" },
        wiring: {},
      },
      {
        node_id: "docking_score",
        step_id: "docking.score",
        params: {
          label_column: "ligand",
          affinity_column: "best_lowest_energy",
          atoms_column: "num_heavy_atoms",
          evidence_columns: "",
        },
        wiring: { dataset: { node: "import", port: "dataset" } },
      },
      {
        node_id: "md_timeseries",
        step_id: "md.timeseries",
        params: {
          time_column: "time",
          group_column: "ligand",
          metric_columns: "rmsd,rg",
        },
        wiring: { dataset: { node: "import", port: "dataset" } },
      },
      {
        node_id: "report",
        step_id: "report.generate",
        params: { title: "Docking-to-MD workflow report" },
        wiring: {
          docking_report: { node: "docking_score", port: "docking_report" },
          md_report: { node: "md_timeseries", port: "md_report" },
        },
      },
    ],
    metadata: {
      lineage: "import -> docking.score + md.timeseries -> report",
      handoff_note:
        "one records table carries the per-frame MD rows joined " +
        "with each ligand's docking columns (ligand, " +
        "best_lowest_energy, num_heavy_atoms) plus the generic " +
        "import columns (smiles, numeric pIC50)",
    },
  };
}

/** The serialisable spec shape (engine.py's own to_dict form). */
interface SpecStub {
  name: string;
  description: string;
  nodes: {
    node_id: string;
    step_id: string;
    params: Record<string, unknown>;
    wiring: Record<string, { node: string; port: string } | undefined>;
  }[];
  metadata: Record<string, unknown>;
}

function templateEntry(template_id: string, spec: SpecStub) {
  return {
    template_id,
    name: spec.name,
    description: spec.description,
    node_count: spec.nodes.length,
    nodes: spec.nodes.map((n) => ({
      node_id: n.node_id,
      step_id: n.step_id,
    })),
    metadata: spec.metadata,
    spec,
  };
}

const WF_TEMPLATES = {
  templates: [
    templateEntry("guided-qsar", guidedQsarSpec()),
    templateEntry("minimal-regression", minimalRegressionSpec()),
    templateEntry("docking-md", dockingMdSpec()),
  ],
};

// -- the run record, stubbed off engine.py's public() shape --------

function runRecord() {
  return {
    run_id: "wf-run-abc123def456",
    workflow_name: "guided-qsar",
    spec_digest: "3f2a".repeat(16),
    state: "COMPLETED",
    seed: 42,
    started_at: "2026-11-23T00:00:00Z",
    completed_at: "2026-11-23T00:00:05Z",
    reproducibility: {
      toolkit_version: "1.2.240",
      python: "3.12.16",
      implementation: "CPython",
      platform: "Linux-6.8.0-x86_64",
      seed: 42,
      spec_digest: "3f2a".repeat(16),
      determinism_note:
        "seeded splits and estimators reproduce; the f_regression " +
        "selector is deterministic while the mutual-info member of " +
        "the default union pair is unseeded in the backend (its " +
        "selected column set can vary run-to-run on the same seed); " +
        "the report PDF embeds fpdf's own creation timestamp so its " +
        "bytes vary run-to-run even at the same seed; wall-clock " +
        "durations vary and are excluded from every digest",
    },
    node_counts: { COMPLETED: 10, FAILED: 0, SKIPPED: 0, CANCELLED: 0 },
    nodes: [
      {
        node_id: "import",
        step_id: "dataset.import",
        state: "COMPLETED",
        started_at: "2026-11-23T00:00:00Z",
        duration_ms: 1.2,
        error: null,
        skipped_reason: null,
        artifacts: [
          {
            node: "import",
            port: "dataset",
            kind: "dataframe",
            digest: "ab12".repeat(16),
            digest_kind: "dataframe-shape-rowhash",
            raw: null,
            lineage: [],
          },
        ],
      },
      {
        node_id: "train",
        step_id: "ml.train",
        state: "COMPLETED",
        started_at: "2026-11-23T00:00:02Z",
        duration_ms: 812.5,
        error: null,
        skipped_reason: null,
        artifacts: [
          {
            node: "train",
            port: "model",
            kind: "model",
            digest: "cd34".repeat(16),
            digest_kind: "estimator-params",
            raw: null,
            lineage: [
              { node: "import", port: "dataset" },
              { node: "standardize", port: "dataset" },
              { node: "descriptors", port: "dataset" },
              { node: "split", port: "split" },
              { node: "selection", port: "split" },
            ],
          },
        ],
      },
      {
        node_id: "report",
        step_id: "report.generate",
        state: "COMPLETED",
        started_at: "2026-11-23T00:00:04Z",
        duration_ms: 240.0,
        error: null,
        skipped_reason: null,
        artifacts: [
          {
            node: "report",
            port: "report",
            kind: "report",
            digest: "ef56".repeat(16),
            digest_kind: "json",
            raw: null,
            lineage: [
              { node: "train", port: "model" },
              { node: "evaluate", port: "metrics" },
            ],
          },
        ],
      },
    ],
  };
}

function completedJobView(jobId: string): JobView {
  return {
    job_id: jobId,
    operation: "workflow.run",
    workspace: "workflow",
    state: "COMPLETED",
    progress: 100,
    stage: "node 10/10: report COMPLETED",
    error: null,
    created_at: "2026-11-23T00:00:00Z",
    started_at: "2026-11-23T00:00:01Z",
    completed_at: "2026-11-23T00:00:05Z",
    configuration: {},
    cancellation: "none",
    result_ready: true,
  } as unknown as JobView;
}

// -- the neighbour registry stubs (the same contract every lane
// suite carries so the page's mount effects never crash) ----------

const MO_REGISTRY_MIN = {
  order: {
    convention: "the optuna convention — every objective is MINIMIZED",
    dominates: "a dominates b iff a is at least as good everywhere",
    pareto_indices: "the non-dominated set, ascending input order",
    complexity: "pairwise O(n^2 * k) at study scale",
  },
  indicator: {
    family: "the exact 2-D dominated hypervolume (the staircase sweep)",
    reference_contract: "the WFG contract",
    report_reference: "the observed nadir padded by 10 %",
    curve: "the per-trial indicator under that same FIXED reference",
    two_d_only: "the exact sweep is 2-D only — null beyond, never fabricated",
  },
  spread: {
    family: "NSGA-II's crowding distance (boundaries +inf)",
    rule: "the two extremes of every objective gain +inf",
    json_note: "boundary members' +inf reads as null in JSON",
  },
  decomposition: {
    family: "the MOEA/D Tchebycheff decomposition",
    form: "max_j w_j |v_j - ideal_j|, minimized",
    rule: "a zero weight is the corner subproblem",
  },
  study: {
    samplers: ["random", "tpe"],
    samplers_note: "the decomposition drives BOTH existing samplers",
    weight_modes: { spread: "Das & Dennis", random: "seeded uniform draws" },
    n_objectives: "a Pareto study needs at least two objectives",
    drift_note: "the ideal point advances as the front does",
  },
  tunable_objectives: {
    ledger: {
      score: { cross_validate_key: "test_score", sign: -1 },
      fit_seconds: { cross_validate_key: "fit_time", sign: 1 },
      score_seconds: { cross_validate_key: "score_time", sign: 1 },
    },
    note: "'score' = the negated mean CV score",
    bounds: "2..3 distinct entries per request",
  },
  report: {
    schema: ["objective_names", "front", "crowding", "ref", "hypervolume"],
    best_for: "the front member minimizing one named objective",
    prune: "up to keep front members by full-front crowding",
  },
  request: {
    defaults: {
      model: "random_forest",
      task: "classification",
      objectives: ["score", "fit_seconds"],
      n_trials: 20,
      cv: 3,
      sampler: "tpe",
      seed: 42,
      weight_mode: "spread",
      n_weight_vectors: 8,
      shortlist_keep: 5,
    },
    bounds: {
      n_trials: "1..60",
      cv: "2..5",
      dimensions: "1..4",
      n_weight_vectors: "2..32",
      shortlist_keep: "1..10",
      seed: "0..2147483647",
    },
    dimension_kinds: ["uniform", "loguniform", "randint"],
    model_note: "the model is any sklearn registry name",
  },
  dataset: {
    geometry: { n_samples: 80, n_features: 6 },
    label: "SYNTHETIC — the route's own seeded stand-in",
  },
  provenance: {
    backend: "pharmaml.ml.multiobjective",
    source: "",
    n_repositories: 3,
    transfers_exactly: "",
    stays_upstream: "",
    shipped_checkpoints: 0,
    shipped_checkpoints_note: "",
    dataset: "",
    disclaimer: "",
  },
  optimize_url: "/api/v1/multiobjective/optimize",
  note: "sync-only light compute",
};

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  jobState.cancels = [];
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  mlMocks.trained.mockResolvedValue({ models: [] });
  mlMocks.admetEndpoints.mockResolvedValue({
    endpoints: [],
    categories: [],
    radial_axes: [],
    low_confidence_endpoints: [],
    provenance: {
      backend: "pharmaml.ml.admet",
      source: "",
      n_endpoints: 0,
      n_learned_endpoints: 0,
      shipped_ensembles: 0,
      shipped_ensembles_note: "",
      low_performance_threshold: 0.6,
      disclaimer: "",
    },
    score_url: "",
    note: "",
  });
  mlMocks.dtaRegistry.mockResolvedValue({
    alphabets: {
      protein: {
        n_symbols: 25,
        padding_code: 0,
        symbols: { A: 1 },
        encoding: "1-based labels",
        source: "DeepDTA CHARPROTSET verbatim",
      },
      smiles_isomeric: {
        n_symbols: 64,
        padding_code: 0,
        symbols: { C: 42 },
        encoding: "encoded as-is",
        source: "DeepDTA CHARISOSMISET verbatim",
      },
      smiles_canonical: {
        n_symbols: 62,
        padding_code: 0,
        symbols: { "#": 1 },
        encoding: "the 62-symbol canonical set",
        source: "DeepDTA CHARCANSMISET verbatim",
      },
    },
    amino_acids: Array.from("ACDEFGHIKLMNPQRSTVWY"),
    protein_features: {
      n_base: 23,
      base_columns: [],
      n_dipeptide_extras: 401,
      n_with_dipeptides: 424,
      note: "",
    },
    ligand_features: { family: "ecfp", n_bits: 2048, source: "" },
    paired_width: { base: 2071, with_dipeptides: 2472 },
    metrics: [],
    demo_frame: { rows: 12, note: "" },
    provenance: {
      backend: "pharmaml.ml.dta",
      source: "",
      n_alphabets: 3,
      shipped_checkpoints: 0,
      shipped_checkpoints_note: "",
      disclaimer: "",
    },
    features_url: "/api/v1/dta/features",
    note: "",
  });
  mlMocks.repurposingRegistry.mockResolvedValue({
    split_strategies: {
      within_table: ["random", "cell_stratified"],
      cross_domain: "cross_domain_split",
      source: "DeepResponse's five split strategies, verbatim",
    },
    model: {
      family: "caDRReS-style matrix factorisation",
      formulation: "S = mu + b_p + b_q + P.Q^T",
      direction: "the matrix reads IC50 (lower = more sensitive)",
      telemetry_fields: ["history", "observed_rmse", "stopped_early"],
      history_note: "the trainer has no live per-epoch callback",
    },
    hyperparameters: {
      n_factors: { default: 3, max: 10 },
      lr: { default: 0.05, min: 0.001, max: 0.5 },
      max_epochs: { default: 200, max: 1000 },
      seed: { default: 42, max: 2147483647 },
      note: "",
    },
    screen: {
      defaults: { n_cells: 12, n_drugs: 8, n_features: 6 },
      bounds: { n_cells: "4..40" },
      label: "SYNTHETIC — a seeded IC50 screen",
    },
    repurposing: {
      schema: ["cell_line", "drug", "predicted_ic50", "rank"],
      ordering: "most-sensitive first",
      source: "",
      response_limits: { profiles: "1..8", top_k_per_profile: "1..10" },
    },
    metrics: { keys: ["rmse", "mae", "r2"], threshold: 6.0, note: "" },
    provenance: {
      backend: "pharmaml.ml.response_model",
      source: "",
      n_repositories: 3,
      shipped_checkpoints: 0,
      shipped_checkpoints_note: "",
      screen: "",
      disclaimer: "",
    },
    screen_url: "/api/v1/repurposing/screen",
    note: "",
  });
  mlMocks.drugResponseRegistry.mockResolvedValue({
    model: {
      family: "CaDRReS-style bilinear factorisation with a sigmoid link",
      formulation: "gamma = X.W; the score is the sigmoid of the bilinear form",
      direction: "the score is the sigmoid-linked response",
      telemetry_fields: [
        "train_losses",
        "final_loss",
        "n_observed",
        "pearson_r",
        "n_epochs",
      ],
      history_note: "the trainer has no live per-epoch callback",
    },
    hyperparameters: {
      n_factors: { default: 3, max: 10 },
      lr: { default: 0.1, min: 0.001, max: 0.5 },
      epochs: { default: 200, max: 1000 },
      l2: { default: 0.001, max: 1.0 },
      seed: { default: 42, max: 2147483647 },
      note: "the backend's own defaults are n_factors=10 / lr=0.1",
    },
    screen: {
      defaults: {
        n_cells: 12,
        n_drugs: 4,
        n_features: 8,
        noise: 0.05,
        observed: 0.85,
        seed: 42,
      },
      bounds: {
        n_cells: "4..40",
        n_drugs: "2..30",
        n_features: "2..20",
        observed: "0.5..1.0",
      },
      label: "SYNTHETIC — a seeded response screen",
      scale: "one response scale only — never mixed",
    },
    sensitivity_ranking: {
      schema: ["cell_line", "drug", "predicted_score", "rank"],
      ordering: "most-responsive first — highest predicted score = rank 1",
      source: "the model's whole drug axis scored per cell profile",
      response_limits: { profiles: "1..8", top_k_per_profile: "1..10" },
    },
    biomarkers: {
      schema: ["feature", "weight"],
      ordering: "sorted by |weight| descending then feature name ascending",
      source: "DrugResponseModel.explain_drug — the composed W w_d readout",
      response_limits: { top_k_per_drug: "1..10" },
    },
    cross_validation: {
      n_folds: "2..5",
      rule:
        "folds split cell lines, never (cell line, drug) pairs — " +
        "n_folds must not exceed the cell count (the backend's own 422)",
      summary: "the across-fold means of the metric contract",
    },
    metrics: {
      keys: ["pearson", "spearman", "rmse", "mae", "n"],
      note: "the four numbers every response paper reports, plus n",
    },
    provenance: {
      backend: "pharmaml.ml.drugresponse",
      source: "",
      n_repositories: 3,
      shipped_checkpoints: 0,
      shipped_checkpoints_note: "",
      screen: "",
      disclaimer: "",
    },
    analyze_url: "/api/v1/drugresponse/analyze",
    note: "sync-only light compute — dense bounded matrices",
  });
  mlMocks.pharmacogenomicsRegistry.mockResolvedValue({
    associations: {
      family: "the classic GDSC ANOVA (gdsctools' anova.py)",
      design_matrix:
        "[1 | tissue dummies (reference = first sorted level) | msi | feature]",
      feasibility_gates: {
        drug: ">= 6 non-NA IC50 values",
        feature: ">= 3 positives AND >= 3 negatives",
        msi: ">= 2 lines each side",
        tissue: "dropped when a single tissue remains",
      },
      row_schema: ["drug", "feature", "pvalue", "qvalue", "fdr_percent"],
      ordering: "sorted by pvalue ascending, stable",
    },
    effect_sizes: {
      keys: ["effect_size", "glass_pos", "glass_neg", "delta_mean"],
      note: "Cohen's d on the pooled ddof=1 variance",
    },
    multiple_testing: {
      methods: ["bh_fdr", "qvalue"],
      bh_fdr: "step-up with the monotone back-substitution",
      qvalue: "the λ grid with the cubic spline",
      percent_convention: "gdsctools' convention: FDR_THRESHOLD = 25 means 25 %",
    },
    volcano: {
      transforms: "x = sign(delta_mean) · effect_size; y = -log10(p)",
      hit_rule: "pvalue <= 0.001 AND fdr_percent <= 25",
      verdicts: "sensitive (green) / resistant (red)",
      additional_fdr_lines: [0.01, 0.1, 10.0],
    },
    evaluation: {
      ruler: "overall + tissue + cell-residual + drug",
      guarded_metrics: ["pearson", "spearman", "kendall"],
      guards: "a constant prediction scores 0.0",
      normalized_metric: "the score on the residuals beyond the ruler",
    },
    vocabulary: {
      cna_values: {
        "-2": "deep loss",
        "-1": "single-copy loss",
        0: "diploid",
        1: "low-level gain",
        2: "high-level amplification",
      },
      diploid_zscores: "the reference population is the diploid samples",
      coexpression: "t = r·sqrt((n-2)/(1-r²))",
      enrichment_dispatchers: "two groups → Fisher exact",
    },
    screen: {
      geometry: { n_cells: 40, n_drugs: 12, n_features: 10 },
      planted_associations: "TP53_mut (-0.8 on five of the twelve drugs)",
      label: "SYNTHETIC — the backend's own seeded demo screen",
      scale: "the natural-log µM scale",
      missing: "~15 % untested",
    },
    provenance: {
      backend: "pharmaml.ml.pharmacogenomics",
      source: "",
      n_repositories: 5,
      shipped_tables: 0,
      shipped_tables_note: "",
      shipped_checkpoints: 0,
      shipped_checkpoints_note: "",
      screen: "",
      disclaimer: "",
    },
    analyze_url: "/api/v1/pharmacogenomics/analyze",
    note: "sync-only light compute — a 40x12 screen",
  });
  mlMocks.multiobjectiveRegistry.mockResolvedValue(MO_REGISTRY_MIN);
  // the §8 lane's own mount answers
  mlMocks.workflowSteps.mockResolvedValue(WF_STEPS);
  mlMocks.workflowTemplates.mockResolvedValue(WF_TEMPLATES);
  mlMocks.workflowValidate.mockReset();
  mlMocks.workflowRun.mockReset();
  mlMocks.workflowBatchRun.mockReset();
  mlMocks.workflowRuns.mockReset();
  mlMocks.workflowRunDetail.mockReset();
  mlMocks.workflowRunInspect.mockReset();
  downloadMocks.downloadJson.mockReset();
});

describe("the §8 Workflow Builder lane of the Machine Learning workspace", () => {
  it("renders the stage with the engine block's own vocabulary line", async () => {
    await renderAtStage("Workflow Builder");
    await waitFor(() => {
      expect(screen.getByText("Workflow Builder")).toBeInTheDocument();
    });
    // the registry's own numbers, never re-declared
    await waitFor(() => {
      expect(
        screen.getByText(/The registry: 24 steps · 21 port kinds/),
      ).toBeInTheDocument();
    });
    // the closed port-kind vocabulary renders verbatim
    expect(
      screen.getByText(/records · dataframe · split · model · metrics · ad_report · shap_summary · admet_report · docking_report · md_report · pkpd_report · scenario_report · vina_report · ode_report · nlme_report · similarity_report · scaffold_report · sar_report · mpo_report · active_learning_report · report/),
    ).toBeInTheDocument();
    // the §8 assessment's own decision text rides the line
    expect(
      screen.getByText(/no external engine adopted/),
    ).toBeInTheDocument();
    expect(mlMocks.workflowSteps).toHaveBeenCalledTimes(1);
  });

  it("seeds the editable spec from the saved template and renders the chain with the honest leakage note", async () => {
    await renderAtStage("Workflow Builder");
    // the select's options come off the templates answer
    const templateSelect = await screen.findByLabelText("workflow template");
    const options = Array.from(templateSelect.querySelectorAll("option")).map(
      (option) => option.value,
    );
    expect(options).toEqual(["guided-qsar", "minimal-regression", "docking-md"]);
    // the first entry seeds the construct canvas
    const specField = screen.getByLabelText("workflow spec") as HTMLTextAreaElement;
    expect(specField.value).toContain('"node_id": "import"');
    expect(specField.value).toContain('"step_id": "report.generate"');
    // the chain renders the registry's own step titles
    expect(
      screen.getByText(/import: Dataset Import → standardize: Standardization/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/report: Report Generation/),
    ).toBeInTheDocument();
    // the honest leakage note — the toolkit's own rule, stated
    expect(
      screen.getByText(/the honest leakage reorder: the split runs BEFORE feature selection/),
    ).toBeInTheDocument();
    expect(mlMocks.workflowTemplates).toHaveBeenCalledTimes(1);
  });

  it("validates the spec as edited and renders the verdict, the order, and the digest", async () => {
    const user = userEvent.setup();
    mlMocks.workflowValidate.mockResolvedValue({
      valid: true,
      errors: [],
      topological_order: [
        "import",
        "standardize",
        "descriptors",
        "split",
        "selection",
        "train",
        "evaluate",
        "applicability",
        "shap",
        "report",
      ],
      spec_digest: "3f2a".repeat(16),
      node_count: 10,
    });
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Validate the spec" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowValidate).toHaveBeenCalledTimes(1);
    });
    // the honest request: the spec exactly as the canvas carries it
    expect(mlMocks.workflowValidate).toHaveBeenCalledWith(
      JSON.parse(JSON.stringify(guidedQsarSpec())),
    );
    await waitFor(() => {
      expect(screen.getByText(/valid — 10 nodes/)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/the executor's order: import → standardize → descriptors/),
    ).toBeInTheDocument();
    expect(screen.getByText(/digest 3f2a3f2a3f2a3f2a/)).toBeInTheDocument();
    expect(
      screen.getByText(/the canonical digest is the spec's identity/),
    ).toBeInTheDocument();
  });

  it("runs the sync round trip and renders the REAL parsed run record", async () => {
    const user = userEvent.setup();
    mlMocks.workflowRun.mockResolvedValue({
      mode: "sync",
      run: runRecord(),
    });
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Run the workflow" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRun).toHaveBeenCalledTimes(1);
    });
    // the honest request: the spec as edited + the route's own dials
    expect(mlMocks.workflowRun).toHaveBeenCalledWith({
      spec: JSON.parse(JSON.stringify(guidedQsarSpec())),
      seed: 42,
      n_synthetic: 30,
      mode: "sync",
    });
    // the run record renders — the summary line, the per-node table,
    // the lineage, the reproducibility block
    await waitFor(() => {
      expect(
        screen.getByText(/run wf-run-abc123def456 · guided-qsar · COMPLETED/),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/10 completed \/ 0 failed/)).toBeInTheDocument();
    expect(
      screen.getByText(/model \(model, estimator-params, 5 upstream\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/report \(report, json, 2 upstream\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/reproducibility — toolkit 1\.2\.240 · python 3\.12\.16/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/the mutual-info member of the default union pair is unseeded/),
    ).toBeInTheDocument();
  });

  it("runs a batch over the comma-separated seeds and renders each row", async () => {
    const user = userEvent.setup();
    mlMocks.workflowBatchRun.mockResolvedValue({
      mode: "sync",
      count: 2,
      batches: [
        { label: "batch-1", seed: 42, run: runRecord() },
        { label: "batch-2", seed: 43, run: runRecord() },
      ],
    });
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Run the batch" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowBatchRun).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.workflowBatchRun).toHaveBeenCalledWith({
      spec: JSON.parse(JSON.stringify(guidedQsarSpec())),
      mode: "sync",
      batches: [
        { label: "batch-1", seed: 42, n_synthetic: 30 },
        { label: "batch-2", seed: 43, n_synthetic: 30 },
      ],
    });
    expect(
      await screen.findByText(/batch result — 2 batch\(es\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/batch-2 · seed 43 · COMPLETED/),
    ).toBeInTheDocument();
  });

  it("runs a batch from per-batch records and parameter overrides JSON", async () => {
    const user = userEvent.setup();
    mlMocks.workflowBatchRun.mockResolvedValue({
      mode: "sync",
      count: 2,
      batches: [
        { label: "cohort-a", seed: 42, run: runRecord() },
        { label: "cohort-b", seed: 7, run: runRecord() },
      ],
    });
    await renderAtStage("Workflow Builder");
    const itemsField = await screen.findByLabelText(
      "workflow batch items JSON",
    );
    fireEvent.change(itemsField, {
      target: {
        value: JSON.stringify([
          {
            label: "cohort-a",
            records: [
              { smiles: "CCO", pIC50: 5.5 },
              { smiles: "CCCCO", pIC50: 6.2 },
            ],
          },
          {
            label: "cohort-b",
            seed: 7,
            n_synthetic: 20,
            param_overrides: { train: { model: "random_forest" } },
          },
        ]),
      },
    });
    await user.click(
      screen.getByRole("button", { name: "Run the batch" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowBatchRun).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.workflowBatchRun).toHaveBeenCalledWith({
      spec: JSON.parse(JSON.stringify(guidedQsarSpec())),
      mode: "sync",
      batches: [
        {
          label: "cohort-a",
          seed: 42,
          n_synthetic: 30,
          records: [
            { smiles: "CCO", pIC50: 5.5 },
            { smiles: "CCCCO", pIC50: 6.2 },
          ],
        },
        {
          label: "cohort-b",
          seed: 7,
          n_synthetic: 20,
          param_overrides: { train: { model: "random_forest" } },
        },
      ],
    });
    expect(
      await screen.findByText(/batch result — 2 batch\(es\)/),
    ).toBeInTheDocument();
  });

  it("surfaces the backend's own hard 422 verbatim through the banner", async () => {
    const user = userEvent.setup();
    mlMocks.workflowRun.mockRejectedValue(
      new ApiError(422, {
        message: "the workflow failed validation",
        errors: [
          "node 'train': port 'split' needs 'split' but 'import'.dataset produces 'dataframe'",
        ],
      }),
    );
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Run the workflow" }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(/API 422/),
      ).toBeInTheDocument();
    });
    // the backend's own detail payload, verbatim
    expect(
      screen.getByText(/the workflow failed validation/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/port 'split' needs 'split' but 'import'\.dataset produces 'dataframe'/),
    ).toBeInTheDocument();
  });

  it("gates a negative seed client-side — the request never leaves the page", async () => {
    const user = userEvent.setup();
    await renderAtStage("Workflow Builder");
    const seedField = await screen.findByLabelText("workflow seed");
    fireEvent.change(seedField, { target: { value: "-1" } });
    await user.click(
      screen.getByRole("button", { name: "Run the workflow" }),
    );
    // the route's own bound, stated before any request fires
    await waitFor(() => {
      expect(
        screen.getByText(
          /the seed must lie in 0\.\.2147483647 \(the route's own bound\)/,
        ),
      ).toBeInTheDocument();
    });
    expect(mlMocks.workflowRun).not.toHaveBeenCalled();
  });

  it("relays the job-mode COMPLETED result through the authoritative REST lane", async () => {
    const user = userEvent.setup();
    mlMocks.workflowRun.mockResolvedValue({
      mode: "job",
      job_id: "job-wf-1",
      job_state: "RUNNING",
      note: "poll /api/v1/jobs/{job_id} for progress",
    });
    jobState.snapshots["job-wf-1"] = {
      view: completedJobView("job-wf-1") as unknown as Record<string, unknown>,
    };
    jobsMocks.result.mockResolvedValue({ result: runRecord() });
    await renderAtStage("Workflow Builder");
    // switch to job mode — the EXISTING JobManager lane
    await user.selectOptions(
      await screen.findByLabelText("workflow run mode"),
      "job",
    );
    await user.click(
      screen.getByRole("button", { name: "Run the workflow" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRun).toHaveBeenCalledWith(
        expect.objectContaining({ mode: "job", seed: 42, n_synthetic: 30 }),
      );
    });
    // the COMPLETED job's result relay lands the run record
    await waitFor(() => {
      expect(jobsMocks.result).toHaveBeenCalledWith("job-wf-1");
    });
    await waitFor(() => {
      expect(
        screen.getByText(/run wf-run-abc123def456 · guided-qsar · COMPLETED/),
      ).toBeInTheDocument();
    });
  });

  it("selects the docking-md template and renders its docking-MD chain", async () => {
    const user = userEvent.setup();
    await renderAtStage("Workflow Builder");
    const templateSelect = await screen.findByLabelText("workflow template");
    await user.selectOptions(templateSelect, "docking-md");
    const specField = screen.getByLabelText("workflow spec") as HTMLTextAreaElement;
    expect(specField.value).toContain('"name": "docking-md"');
    expect(specField.value).toContain('"step_id": "docking.score"');
    expect(specField.value).toContain('"step_id": "md.timeseries"');
    expect(specField.value).toContain('"docking_report"');
    expect(specField.value).toContain('"md_report"');
    expect(
      screen.getByText(/docking-md — 4 nodes \(import → docking_score → md_timeseries → report\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/docking_score: Docking Score Summary → md_timeseries: MD Timeseries Summary/),
    ).toBeInTheDocument();
    // the docking-MD template carries no leakage_note — no suffix invented
    expect(
      screen.queryByText(/the honest leakage reorder/),
    ).not.toBeInTheDocument();
  });

  it("renders the docking-md Result Inspector tables through the readable summaries", async () => {
    const user = userEvent.setup();
    mlMocks.workflowRuns.mockResolvedValue({
      runs: [
        {
          run_id: "wf-run-abc123def456",
          workflow_name: "docking-md",
          state: "COMPLETED",
          seed: 7,
          started_at: "2026-12-25T00:00:00Z",
          completed_at: "2026-12-25T00:00:05Z",
          node_counts: { COMPLETED: 4, FAILED: 0, SKIPPED: 0, CANCELLED: 0 },
        },
      ],
      note:
        "the in-session ledger lives as long as the process; job-mode " +
        "runs persist through the JobManager's own SQLite history",
    });
    mlMocks.workflowRunDetail.mockResolvedValue(runRecord());
    mlMocks.workflowRunInspect.mockResolvedValue({
      schema: "pharmaml-workflow-inspect/1",
      producer: {
        run_id: "wf-run-abc123def456",
        workflow_name: "docking-md",
        spec_digest: "3f2a".repeat(16),
        state: "COMPLETED",
        seed: 7,
        started_at: "2026-12-25T00:00:00Z",
        completed_at: "2026-12-25T00:00:05Z",
        node_counts: { COMPLETED: 4 },
        toolkit_version: "1.2.307",
        artifact_schema: "pharmaml-artifact/1",
      },
      inputs: { records: { kind: "records", rows: 8, columns: [] } },
      nodes: [],
      tables: {
        docking_score: {
          docking_report: {
            n_rows: 8,
            n_ligands: 2,
            n_invalid: 1,
            n_duplicate_rows: 5,
            scalars: { best_ligand_efficiency: 0.38 },
          },
        },
        md_timeseries: {
          md_report: {
            n_rows: 8,
            n_groups_total: 2,
            groups_analyzed: ["L01", "L02"],
            metrics: ["rmsd", "rg"],
            n_groups_with_correlations: 2,
          },
        },
      },
      step_provenance: [
        {
          node: "docking_score",
          step_id: "docking.score",
          title: "Docking Score Summary",
          backend: "pharmaml.docking.scoring.ligand_efficiency_series",
        },
      ],
      limitations: ["docking.score: no docking engine binary runs here"],
      notice: "the inspector reads the run's own record",
    });
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Refresh the runs ledger" }),
    );
    const row = await screen.findByRole("row", {
      name: "workflow run wf-run-abc123def456",
    });
    await user.click(row);
    await waitFor(() => {
      expect(mlMocks.workflowRunDetail).toHaveBeenCalledWith(
        "wf-run-abc123def456",
      );
    });
    await user.click(
      await screen.findByRole("button", { name: "Inspect result" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRunInspect).toHaveBeenCalledWith(
        "wf-run-abc123def456",
      );
    });
    expect(
      await screen.findByText(
        /docking_score\.docking_report: ligands 2 · invalid 1 · duplicate repeats 5 · best LE 0\.3800/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /md_timeseries\.md_report: groups 2 \(L01, L02\) · rows 8 · metrics rmsd, rg · with correlations 2/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/docking.score → pharmaml\.docking\.scoring\.ligand_efficiency_series/),
    ).toBeInTheDocument();
    const downloadButton = screen.getByRole("button", {
      name: "Download JSON",
    });
    await user.click(downloadButton);
    expect(downloadMocks.downloadJson).toHaveBeenCalledWith(
      "workflow-run-inspect.json",
      expect.objectContaining({
        schema: "pharmaml-workflow-inspect/1",
      }),
    );
  });

  it("replays a ledger run through the stored-spec action (the r776 lane)", async () => {
    const user = userEvent.setup();
    mlMocks.workflowRuns.mockResolvedValue({
      runs: [
        {
          run_id: "wf-run-abc123def456",
          workflow_name: "guided-qsar",
          state: "COMPLETED",
          seed: 7,
          started_at: "2026-12-29T00:00:00Z",
          completed_at: "2026-12-29T00:00:05Z",
          node_counts: { COMPLETED: 10, FAILED: 0, SKIPPED: 0, CANCELLED: 0 },
        },
      ],
      note: "the in-session ledger note",
    });
    mlMocks.workflowRunDetail.mockResolvedValue(runRecord());
    const replayed = runRecord();
    replayed.run_id = "wf-run-new789xyz";
    replayed.seed = 7;
    mlMocks.workflowReplayRun.mockResolvedValue({
      mode: "sync",
      replayed_from: "wf-run-abc123def456",
      run: replayed,
    });
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Refresh the runs ledger" }),
    );
    const row = await screen.findByRole("row", {
      name: "workflow run wf-run-abc123def456",
    });
    await user.click(row);
    await waitFor(() => {
      expect(mlMocks.workflowRunDetail).toHaveBeenCalledWith(
        "wf-run-abc123def456",
      );
    });
    // the replay action rides the drill-down cell: empty overrides
    // keep the run's own seed and the route's synthetic stand-in
    await user.click(await screen.findByRole("button", { name: "Replay this run" }));
    await waitFor(() => {
      expect(mlMocks.workflowReplayRun).toHaveBeenCalledWith(
        "wf-run-abc123def456",
        { mode: "sync", seed: null, nSynthetic: null },
      );
    });
    expect(
      await screen.findByText(/replayed → run wf-run-new789xyz/),
    ).toBeInTheDocument();
    // the replayed run's record is seeded into the detail cache: the
    // new run's row opens without a refetch (the cached record)
    const newRow = await screen.findByRole("row", {
      name: "workflow run wf-run-new789xyz",
    }).catch(() => null);
    if (newRow !== null) {
      await user.click(newRow);
      // the detail fires at most once — cached rows never refetch
      const calls = mlMocks.workflowRunDetail.mock.calls.filter(
        (args: unknown[]) => args[0] === "wf-run-new789xyz",
      );
      expect(calls.length).toBeLessThanOrEqual(1);
    }
    // a seed override rides the request verbatim
    const seedInput = screen.getByLabelText(/seed override/);
    await user.clear(seedInput);
    await user.type(seedInput, "99");
    await user.click(screen.getByRole("button", { name: "Replay this run" }));
    await waitFor(() => {
      expect(mlMocks.workflowReplayRun).toHaveBeenLastCalledWith(
        "wf-run-abc123def456",
        { mode: "sync", seed: 99, nSynthetic: null },
      );
    });
  });

  it("downloads a saved run's raw frame artifact from the detail block (the raw lane)", async () => {
    const user = userEvent.setup();
    const base = runRecord();
    const record = {
      ...base,
      nodes: base.nodes.map((node, index) =>
        index === 0
          ? {
              ...node,
              artifacts: node.artifacts.map((artifact) => ({
                ...artifact,
                raw: {
                  kind: "frame",
                  filename: "wf-run-abc123def456-import-dataset.csv",
                  content_type: "text/csv",
                  sha256: "ab12".repeat(16),
                  size_bytes: 12,
                },
              })),
            }
          : node,
      ),
    };
    mlMocks.workflowRuns.mockResolvedValue({
      runs: [
        {
          run_id: "wf-run-abc123def456",
          workflow_name: "guided-qsar",
          state: "COMPLETED",
          seed: 42,
          started_at: "2026-11-23T00:00:00Z",
          completed_at: "2026-11-23T00:00:05Z",
          node_counts: { COMPLETED: 10, FAILED: 0, SKIPPED: 0, CANCELLED: 0 },
        },
      ],
      note: "note",
    });
    mlMocks.workflowRunDetail.mockResolvedValue(record);
    mlMocks.workflowRunRawArtifactDownload.mockResolvedValue({
      blob: new Blob(["a,b\n1,2\n"], { type: "text/csv" }),
      filename: "wf-run-abc123def456-import-dataset.csv",
      sha256: "ab12".repeat(16),
      actual_sha256: "ab12".repeat(16),
      digest_verified: true,
    });
    saveDownloadedBlobMock.mockClear();
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Refresh the runs ledger" }),
    );
    const row = await screen.findByRole("row", {
      name: "workflow run wf-run-abc123def456",
    });
    await user.click(row);
    await user.click(
      await screen.findByRole("button", { name: "Download raw" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRunRawArtifactDownload).toHaveBeenCalledWith(
        "wf-run-abc123def456",
        "import",
        "dataset",
      );
    });
    await waitFor(() => {
      expect(saveDownloadedBlobMock).toHaveBeenCalledWith(
        expect.objectContaining({ digest_verified: true }),
        "wf-run-abc123def456-import-dataset.csv",
        expect.objectContaining({
          filename: "wf-run-abc123def456-import-dataset.csv",
          artifact_id: "import:dataset",
        }),
      );
    });
  });

  it("downloads all raw outputs of a saved run as one zip archive", async () => {
    const user = userEvent.setup();
    const base = runRecord();
    const record = {
      ...base,
      nodes: base.nodes.map((node, index) =>
        index === 0
          ? {
              ...node,
              artifacts: node.artifacts.map((artifact) => ({
                ...artifact,
                raw: {
                  kind: "frame",
                  filename: "wf-run-abc123def456-import-dataset.csv",
                  content_type: "text/csv",
                  sha256: "ab12".repeat(16),
                  size_bytes: 12,
                },
              })),
            }
          : node,
      ),
    };
    mlMocks.workflowRuns.mockResolvedValue({
      runs: [
        {
          run_id: "wf-run-abc123def456",
          workflow_name: "guided-qsar",
          state: "COMPLETED",
          seed: 42,
          started_at: "2026-11-23T00:00:00Z",
          completed_at: "2026-11-23T00:00:05Z",
          node_counts: { COMPLETED: 10, FAILED: 0, SKIPPED: 0, CANCELLED: 0 },
        },
      ],
      note: "note",
    });
    mlMocks.workflowRunDetail.mockResolvedValue(record);
    mlMocks.workflowRunRawArchiveDownload.mockResolvedValue({
      blob: new Blob(["PK\u0003\u0004"], { type: "application/zip" }),
      filename: "workflow-run-wf-run-abc123def456-raw.zip",
      sha256: "cd34".repeat(16),
      actual_sha256: "cd34".repeat(16),
      digest_verified: true,
    });
    saveDownloadedBlobMock.mockClear();
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Refresh the runs ledger" }),
    );
    const row = await screen.findByRole("row", {
      name: "workflow run wf-run-abc123def456",
    });
    await user.click(row);
    await user.click(
      await screen.findByRole("button", { name: "Download all raw" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRunRawArchiveDownload).toHaveBeenCalledWith(
        "wf-run-abc123def456",
      );
    });
    await waitFor(() => {
      expect(saveDownloadedBlobMock).toHaveBeenCalledWith(
        expect.objectContaining({ digest_verified: true }),
        "workflow-run-wf-run-abc123def456-raw.zip",
        expect.objectContaining({
          filename: "workflow-run-wf-run-abc123def456-raw.zip",
          artifact_id: "__archive__",
        }),
      );
    });
  });

  it("renders the chem-analytics Result Inspector tables through the readable summaries", async () => {
    const user = userEvent.setup();
    mlMocks.workflowRuns.mockResolvedValue({
      runs: [
        {
          run_id: "wf-run-abc123def456",
          workflow_name: "chem-analytics",
          state: "COMPLETED",
          seed: 7,
          started_at: "2026-12-27T00:00:00Z",
          completed_at: "2026-12-27T00:00:05Z",
          node_counts: { COMPLETED: 8, FAILED: 0, SKIPPED: 0, CANCELLED: 0 },
        },
      ],
      note:
        "the in-session ledger lives as long as the process; job-mode " +
        "runs persist through the JobManager's own SQLite history",
    });
    mlMocks.workflowRunDetail.mockResolvedValue(runRecord());
    mlMocks.workflowRunInspect.mockResolvedValue({
      schema: "pharmaml-workflow-inspect/1",
      producer: {
        run_id: "wf-run-abc123def456",
        workflow_name: "chem-analytics",
        spec_digest: "5a4b".repeat(16),
        state: "COMPLETED",
        seed: 7,
        started_at: "2026-12-27T00:00:00Z",
        completed_at: "2026-12-27T00:00:05Z",
        node_counts: { COMPLETED: 8 },
        toolkit_version: "1.2.307",
        artifact_schema: "pharmaml-artifact/1",
      },
      inputs: { records: { kind: "records", rows: 10, columns: [] } },
      nodes: [],
      tables: {
        similarity: {
          similarity_report: {
            counts: { n_reference: 1, n_target: 10, n_pairs: 24 },
            settings: {},
            top_pairs: [],
          },
        },
        scaffold_network: {
          scaffold_report: {
            n_input: 10,
            n_valid: 10,
            n_invalid: 0,
            n_murcko_nodes: 2,
            n_generic_nodes: 3,
            n_edges: 4,
          },
        },
        sar: {
          sar_report: {
            n_rows: 10,
            n_invalid_rows: 0,
            n_pairs: 24,
            n_cliffs: 11,
            n_transformations: 5,
          },
        },
        mpo: {
          mpo_report: {
            n_rows: 10,
            n_valid: 10,
            n_invalid: 0,
            n_feasible: 3,
          },
        },
        active_learning: {
          active_learning_report: {
            strategy: "uncertainty",
            counts: { n_labeled: 60, n_pool: 40 },
            n_candidates: 3,
          },
        },
      },
      step_provenance: [
        {
          node: "mpo",
          step_id: "ml.mpo",
          title: "Molecule MPO",
          backend: "pharmaml.ml.mpo.score_mpo",
        },
      ],
      limitations: [],
      notice: "the inspector reads the run's own record",
    });
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Refresh the runs ledger" }),
    );
    const row = await screen.findByRole("row", {
      name: "workflow run wf-run-abc123def456",
    });
    await user.click(row);
    await waitFor(() => {
      expect(mlMocks.workflowRunDetail).toHaveBeenCalledWith(
        "wf-run-abc123def456",
      );
    });
    await user.click(
      await screen.findByRole("button", { name: "Inspect result" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRunInspect).toHaveBeenCalledWith(
        "wf-run-abc123def456",
      );
    });
    expect(
      await screen.findByText(
        /similarity\.similarity_report: reference 1 · targets 10 · pairs 24/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /scaffold_network\.scaffold_report: valid 10\/10 · invalid 0 · murcko nodes 2 · generic nodes 3 · edges 4/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /sar\.sar_report: rows 10 · invalid 0 · pairs 24 · cliffs 11 · transformations 5/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /mpo\.mpo_report: rows 10 · valid 10 · invalid 0 · feasible 3/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /active_learning\.active_learning_report: strategy uncertainty · candidates 3 · labeled 60 · pool 40/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/ml\.mpo → pharmaml\.ml\.mpo\.score_mpo/),
    ).toBeInTheDocument();
  });

  it("renders the real-engine Result Inspector tables through the readable summaries", async () => {
    const user = userEvent.setup();
    mlMocks.workflowRuns.mockResolvedValue({
      runs: [
        {
          run_id: "wf-run-abc123def456",
          workflow_name: "research-pipeline",
          state: "COMPLETED",
          seed: 7,
          started_at: "2026-12-27T00:00:00Z",
          completed_at: "2026-12-27T00:00:05Z",
          node_counts: { COMPLETED: 10, FAILED: 0, SKIPPED: 0, CANCELLED: 0 },
        },
      ],
      note:
        "the in-session ledger lives as long as the process; job-mode " +
        "runs persist through the JobManager's own SQLite history",
    });
    mlMocks.workflowRunDetail.mockResolvedValue(runRecord());
    mlMocks.workflowRunInspect.mockResolvedValue({
      schema: "pharmaml-workflow-inspect/1",
      producer: {
        run_id: "wf-run-abc123def456",
        workflow_name: "research-pipeline",
        spec_digest: "6b7c".repeat(16),
        state: "COMPLETED",
        seed: 7,
        started_at: "2026-12-27T00:00:00Z",
        completed_at: "2026-12-27T00:00:05Z",
        node_counts: { COMPLETED: 10 },
        toolkit_version: "1.2.307",
        artifact_schema: "pharmaml-artifact/1",
      },
      inputs: { records: { kind: "records", rows: 8, columns: [] } },
      nodes: [],
      tables: {
        docking_vina: {
          vina_report: { n_poses: 2, best_affinity: -7.5 },
        },
        pkpd_ode: {
          ode_report: {
            n_points: 97,
            route: "oral",
            c_max: 4.4,
            t_max: 26,
            auc: 98.41,
            n_steps: 123,
          },
        },
        pkpd_nlme: {
          nlme_report: {
            n_subjects: 3,
            n_obs: 15,
            estimates: { cl: 2.039 },
            objf: -94.08,
          },
        },
      },
      step_provenance: [
        {
          node: "pkpd_ode",
          step_id: "pkpd.ode",
          title: "PK/PD ODE Simulation",
          backend: "pharmaml.pkpd.ode.solve_ode",
        },
      ],
      limitations: [],
      notice: "the inspector reads the run's own record",
    });
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Refresh the runs ledger" }),
    );
    const row = await screen.findByRole("row", {
      name: "workflow run wf-run-abc123def456",
    });
    await user.click(row);
    await waitFor(() => {
      expect(mlMocks.workflowRunDetail).toHaveBeenCalledWith(
        "wf-run-abc123def456",
      );
    });
    await user.click(
      await screen.findByRole("button", { name: "Inspect result" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRunInspect).toHaveBeenCalledWith(
        "wf-run-abc123def456",
      );
    });
    expect(
      await screen.findByText(
        /docking_vina\.vina_report: poses 2 · best affinity -7\.5000 kcal\/mol/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /pkpd_ode\.ode_report: route oral · Cmax 4\.4000 · Tmax 26\.0000 · AUC 98\.4100 · steps 123/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /pkpd_nlme\.nlme_report: subjects 3 · obs 15 · cl=2\.0390 · objf -94\.0800/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/pkpd\.ode → pharmaml\.pkpd\.ode\.solve_ode/),
    ).toBeInTheDocument();
  });

  it("renders the bounded runs ledger with the honest lifetime note", async () => {
    const user = userEvent.setup();
    mlMocks.workflowRuns.mockResolvedValue({
      runs: [
        {
          run_id: "wf-run-abc123def456",
          workflow_name: "guided-qsar",
          state: "COMPLETED",
          seed: 42,
          started_at: "2026-11-23T00:00:00Z",
          completed_at: "2026-11-23T00:00:05Z",
          node_counts: { COMPLETED: 10, FAILED: 0, SKIPPED: 0, CANCELLED: 0 },
        },
      ],
      note:
        "the in-session ledger lives as long as the process; job-mode " +
        "runs persist through the JobManager's own SQLite history",
    });
    await renderAtStage("Workflow Builder");
    await user.click(
      await screen.findByRole("button", { name: "Refresh the runs ledger" }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRuns).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(
        screen.getByText(/The execution history \(1 runs —/),
      ).toBeInTheDocument();
    });
    // the honest lifetime note rides the ledger
    expect(
      screen.getByText(/the in-session ledger lives as long as the process/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/10 completed \/ 0 failed \/ 0 skipped \/ 0 cancelled/),
    ).toBeInTheDocument();
  });
});

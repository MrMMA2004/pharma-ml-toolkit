import { screen, waitFor } from "@testing-library/react";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r565 — the ML page's workflow-builder ARIA lane, the
 * thirty-rounds aria-label firing) — the stage's five parameter controls
 * carry their accessible names from the ``mlWorkflowBuilder`` branch:
 * the template select (``templateAria``), the run-mode select
 * (``runModeAria``), the seed input (``seedAria``), the synthetic
 * records input (``syntheticRecordsAria``), and the spec textarea
 * (``specAria``).
 *
 * The English values are byte-identical to the page's pre-flight aria
 * literals; every VALUE stays machine — the seeded spec JSON payload,
 * the seed/records numbers, the template option ids and node counts, and
 * the sync/job option values (the branch's own option display names ride
 * the branch). The bare ``mode`` visible label stays machine page-local
 * (the n_jobs precedent).
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  workflowSteps: vi.fn(),
  workflowTemplates: vi.fn(),
  workflowValidate: vi.fn(),
  workflowRun: vi.fn(),
  workflowRuns: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      catalog: mlMocks.catalog,
      workflowSteps: mlMocks.workflowSteps,
      workflowTemplates: mlMocks.workflowTemplates,
      workflowValidate: mlMocks.workflowValidate,
      workflowRun: mlMocks.workflowRun,
      workflowRuns: mlMocks.workflowRuns,
    },
  };
});

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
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

// the overview's demo-data lane rides the samples service — mocked
// at the module boundary so the Overview renders without a network
const samplesMocks = vi.hoisted(() => ({ list: vi.fn(), preview: vi.fn(), load: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

const DATASET: DatasetView = {
  dataset_id: "ds-1", name: "wf-fixture.csv", source_filename: "wf-fixture.csv",
  size_bytes: 512, shape: [12, 4], columns: ["smiles", "grp", "x"], target: "y",
  task: "regression", n_features: 1, feature_names: ["x"], classes: null, class_counts: null,
  dropped_columns: [], categorical_columns: ["smiles", "grp"], summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const WF_STEPS = {
  engine: {
    layer: "pharmaml.workflow (the lightweight in-tree engine)",
    decision:
      "the existing JobManager + capability vocabulary support the " +
      "lightweight implementation -- the §8 assessment's own conclusion",
    port_kinds: ["records", "dataframe", "split", "model", "metrics", "report"],
    job_integration:
      "job-mode runs ride the existing JobManager: progress per node, " +
      "cooperative cancellation between nodes, the SQLite job history",
  },
  steps: [
    {
      step_id: "dataset.import",
      title: "Dataset Import",
      description: "",
      backend: "pandas.DataFrame (the toolkit's own frame layer)",
      workspace: "datasets",
      inputs: [{ name: "records", kind: "records", required: true, description: "" }],
      outputs: [{ name: "dataset", kind: "dataframe", description: "" }],
      parameters: [{ name: "smiles_column", default: "smiles", description: "" }],
      notes: "",
    },
    {
      step_id: "ml.split",
      title: "Data Split",
      description: "",
      backend: "pharmaml.ml.preprocessing.make_train_test_split",
      workspace: "machine-learning",
      inputs: [{ name: "dataset", kind: "dataframe", required: true, description: "" }],
      outputs: [{ name: "split", kind: "split", description: "" }],
      parameters: [{ name: "test_size", default: 0.2, description: "" }],
      notes: "",
    },
    {
      step_id: "report.generate",
      title: "Report",
      description: "",
      backend: "pharmaml.reporting.pdf",
      workspace: "reporting",
      inputs: [{ name: "metrics", kind: "metrics", required: true, description: "" }],
      outputs: [{ name: "report", kind: "report", description: "" }],
      parameters: [],
      notes: "",
    },
  ],
};

const GUIDED_SPEC = {
  name: "guided-qsar",
  description: "part13 §8's own example chain, wired over the REAL backends",
  nodes: [
    { node_id: "import", step_id: "dataset.import", params: {}, wiring: {} },
    { node_id: "split", step_id: "ml.split", params: {}, wiring: { dataset: { node: "import", port: "dataset" } } },
    { node_id: "report", step_id: "report.generate", params: {}, wiring: { metrics: { node: "split", port: "split" } } },
  ],
  metadata: {
    lineage: "part13 §8 example chain",
    leakage_note:
      "feature selection is fitted on the training split only -- the " +
      "look.ipynb fix, kept as the contract even though §8's " +
      "illustrative order lists selection first",
  },
};

const WF_TEMPLATES = {
  templates: [
    {
      template_id: "guided-qsar",
      name: GUIDED_SPEC.name,
      description: GUIDED_SPEC.description,
      node_count: GUIDED_SPEC.nodes.length,
      nodes: GUIDED_SPEC.nodes.map((n) => ({
        node_id: n.node_id,
        step_id: n.step_id,
      })),
      metadata: GUIDED_SPEC.metadata,
      spec: GUIDED_SPEC,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.workflowSteps.mockReset().mockResolvedValue(WF_STEPS);
  mlMocks.workflowTemplates.mockReset().mockResolvedValue(WF_TEMPLATES);
  mlMocks.workflowValidate.mockReset();
  mlMocks.workflowRun.mockReset();
  mlMocks.workflowRuns.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML workflow-builder ARIA lane under the live locale (r565)", () => {
  it("renders the stage's aria chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Workflow Builder");
    await waitFor(() => {
      expect(screen.getByText(/The part13 §8 lane/)).toBeInTheDocument();
    });

    // the five parameter controls carry their accessible names from the
    // branch (the pre-flight aria literals, byte-identical)
    expect(
      screen.getByLabelText(en.mlWorkflowBuilder.templateAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlWorkflowBuilder.runModeAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlWorkflowBuilder.seedAria),
    ).toHaveValue(42);
    expect(
      screen.getByLabelText(en.mlWorkflowBuilder.syntheticRecordsAria),
    ).toHaveValue(30);
    const specArea = screen.getByLabelText(
      en.mlWorkflowBuilder.specAria,
    ) as HTMLTextAreaElement;
    expect(specArea).toBeInTheDocument();

    // the seeded machine spec payload survives (never localized)
    expect(specArea.value).toContain("\"name\": \"guided-qsar\"");
    expect(specArea.value).toContain("\"node_id\": \"import\"");

    // the template option's own machine id + node count stay verbatim
    expect(
      screen.getByRole("option", { name: "guided-qsar (3 nodes)" }),
    ).toBeInTheDocument();

    // the run-mode select's option display names ride the branch; the
    // bare ``mode`` visible label stays machine page-local
    expect(screen.getByText("mode")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlWorkflowBuilder.syncOptionLabel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlWorkflowBuilder.jobOptionLabel }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the aria names follow, the machine payloads survive", async () => {
    await renderAtStage("Workflow Builder");
    await waitFor(() => {
      expect(screen.getByText(/The part13 §8 lane/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the five aria names follow the branch with the machine values
    // surviving in the inputs
    expect(
      screen.getByLabelText(fa.mlWorkflowBuilder.templateAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlWorkflowBuilder.runModeAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlWorkflowBuilder.seedAria),
    ).toHaveValue(42);
    expect(
      screen.getByLabelText(fa.mlWorkflowBuilder.syntheticRecordsAria),
    ).toHaveValue(30);
    const specArea = screen.getByLabelText(
      fa.mlWorkflowBuilder.specAria,
    ) as HTMLTextAreaElement;
    expect(specArea.value).toContain("\"name\": \"guided-qsar\"");
    expect(
      screen.queryByLabelText(en.mlWorkflowBuilder.specAria),
    ).not.toBeInTheDocument();

    // the machine template option id + node count survive the switch
    expect(
      screen.getByRole("option", { name: "guided-qsar (3 nodes)" }),
    ).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlWorkflowBuilder).sort()).toEqual(
      Object.keys(en.mlWorkflowBuilder).sort(),
    );

    // the English frozen anchors (the pre-flight aria literals verbatim)
    for (const [key, literal] of Object.entries({
      "templateAria": "workflow template",
      "runModeAria": "workflow run mode",
      "seedAria": "workflow seed",
      "syntheticRecordsAria": "workflow synthetic records",
      "specAria": "workflow spec",
    })) {
      expect((en.mlWorkflowBuilder as Record<string, string>)[key]).toBe(literal);
    }

    // the Persian aria values are real Persian (Arabic-script characters)
    for (const key of [
      "templateAria",
      "runModeAria",
      "seedAria",
      "syntheticRecordsAria",
      "specAria",
    ] as const) {
      expect(
        /[\u0600-\u06FF]/.test(fa.mlWorkflowBuilder[key]),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});

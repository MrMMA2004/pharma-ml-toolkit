import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r570 — the ML page's residual ARIA lane, the
 * thirty-rounds aria-label firing closing) — three residuals ride the
 * live locale: the Workflow Builder ledger drill-down's node-record
 * table aria through the region's own ``mlWorkflowBuilder`` branch
 * (``runNodeRecordsAria``) and the ledger row's template aria
 * (``runAriaTemplate``, "workflow run {0}", staged by the r570 sweep)
 * with the machine run ids riding the {0} slots; and the page-global
 * ErrorBanner's "Request failed:" prefix through the page's first-stage
 * ``mlSelectDataset`` branch (``requestFailedPrefix`` — the datasets
 * precedent: the banner is module-global, so the hook lives inside the
 * banner; the message itself stays the machine error string, verbatim).
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the run ids, the workflow
 * names, the states, the seeds, the digests, the node ids/step ids/
 * durations/artifacts, and the backend's own error message.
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
  workflowRunDetail: vi.fn(),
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
      workflowRunDetail: mlMocks.workflowRunDetail,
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
        "seeded splits and estimators reproduce; wall-clock durations " +
        "vary and are excluded from every digest",
    },
    node_counts: { COMPLETED: 3, FAILED: 0, SKIPPED: 0, CANCELLED: 0 },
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
            lineage: [],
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
            lineage: [{ node: "import", port: "dataset" }],
          },
        ],
      },
    ],
  };
}

const RUNS_LEDGER = {
  runs: [
    {
      run_id: "wf-run-abc123def456",
      workflow_name: "guided-qsar",
      state: "COMPLETED",
      seed: 42,
      started_at: "2026-11-23T00:00:00Z",
      completed_at: "2026-11-23T00:00:05Z",
      node_counts: { COMPLETED: 3, FAILED: 0, SKIPPED: 0, CANCELLED: 0 },
    },
  ],
  note:
    "the in-session ledger lives as long as the process; job-mode " +
    "runs persist through the JobManager's own SQLite history",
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
  mlMocks.workflowRunDetail.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML residual ARIA lane under the live locale (r570)", () => {
  it("the ledger drill-down: the run row + node-record table arias ride the branch with the machine rows standing", async () => {
    mlMocks.workflowRuns.mockResolvedValueOnce(RUNS_LEDGER);
    mlMocks.workflowRunDetail.mockResolvedValueOnce(runRecord());
    await renderAtStage("Workflow Builder");
    await waitFor(() => {
      expect(screen.getByText(/The part13 §8 lane/)).toBeInTheDocument();
    });

    // the ledger round trip — the run row carries the template aria
    // with the machine run id in the {0} slot
    await userEvent.click(
      screen.getByRole("button", { name: en.mlWorkflowBuilder.ledgerButton }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRuns).toHaveBeenCalledTimes(1);
    });
    const runRow = await screen.findByRole("row", {
      name: en.mlWorkflowBuilder.runAriaTemplate.replace(
        "{0}",
        "wf-run-abc123def456",
      ),
    });
    expect(runRow).toBeInTheDocument();

    // the drill-down — the detail block's node-record table carries its
    // aria from the branch with the machine node rows standing
    await userEvent.click(runRow);
    await waitFor(() => {
      expect(mlMocks.workflowRunDetail).toHaveBeenCalledWith(
        "wf-run-abc123def456",
      );
    });
    const detailTable = await screen.findByRole("table", {
      name: en.mlWorkflowBuilder.runNodeRecordsAria,
    });
    expect(
      within(detailTable).getByText("dataset.import"),
    ).toBeInTheDocument();
    expect(
      within(detailTable).getByText("report.generate"),
    ).toBeInTheDocument();
    expect(within(detailTable).getAllByText("COMPLETED")).toHaveLength(2);
    expect(within(detailTable).getByText("dataframe:dataset")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the drill-down arias follow, the machine rows survive", async () => {
    mlMocks.workflowRuns.mockResolvedValueOnce(RUNS_LEDGER);
    mlMocks.workflowRunDetail.mockResolvedValueOnce(runRecord());
    await renderAtStage("Workflow Builder");
    await waitFor(() => {
      expect(screen.getByText(/The part13 §8 lane/)).toBeInTheDocument();
    });
    await userEvent.click(
      screen.getByRole("button", { name: en.mlWorkflowBuilder.ledgerButton }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRuns).toHaveBeenCalledTimes(1);
    });
    await userEvent.click(
      screen.getByRole("row", {
        name: en.mlWorkflowBuilder.runAriaTemplate.replace(
          "{0}",
          "wf-run-abc123def456",
        ),
      }),
    );
    await screen.findByRole("table", {
      name: en.mlWorkflowBuilder.runNodeRecordsAria,
    });

    // the runtime switch — both arias follow with the machine values
    // surviving (the run ids + the node records stand verbatim)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });
    const runRow = screen.getByRole("row", {
      name: fa.mlWorkflowBuilder.runAriaTemplate.replace(
        "{0}",
        "wf-run-abc123def456",
      ),
    });
    expect(runRow).toBeInTheDocument();
    const detailTable = screen.getByRole("table", {
      name: fa.mlWorkflowBuilder.runNodeRecordsAria,
    });
    expect(
      within(detailTable).getByText("dataset.import"),
    ).toBeInTheDocument();
    expect(
      within(detailTable).getAllByText("COMPLETED"),
    ).toHaveLength(2);
    expect(
      screen.queryByRole("table", {
        name: en.mlWorkflowBuilder.runNodeRecordsAria,
      }),
    ).not.toBeInTheDocument();
  });

  it("the page-global ErrorBanner prefix rides the branch; the machine message stands verbatim", async () => {
    mlMocks.workflowRuns.mockRejectedValueOnce(
      new Error("the runs ledger is unreachable"),
    );
    await renderAtStage("Workflow Builder");
    await waitFor(() => {
      expect(screen.getByText(/The part13 §8 lane/)).toBeInTheDocument();
    });

    // the failing ledger fetch drives the banner: the prefix comes from
    // the branch, the message stays the machine error string verbatim
    await userEvent.click(
      screen.getByRole("button", { name: en.mlWorkflowBuilder.ledgerButton }),
    );
    const banner = await screen.findByRole("alert");
    expect(banner.textContent ?? "").toContain(
      en.mlSelectDataset.requestFailedPrefix,
    );
    expect(banner.textContent ?? "").toContain(
      "the runs ledger is unreachable",
    );

    // the runtime switch — the Persian prefix follows with the machine
    // message surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });
    const persianBanner = screen.getByRole("alert");
    expect(persianBanner.textContent ?? "").toContain(
      fa.mlSelectDataset.requestFailedPrefix,
    );
    expect(persianBanner.textContent ?? "").toContain(
      "the runs ledger is unreachable",
    );
    expect(persianBanner.textContent ?? "").not.toContain("Request failed:");
  });

  it("the data guards: the identical key inventories, the English frozen anchors, the Persian real", () => {
    // the identical key inventories (a missing or extra key is a red test)
    expect(Object.keys(fa.mlSelectDataset).sort()).toEqual(
      Object.keys(en.mlSelectDataset).sort(),
    );
    expect(Object.keys(fa.mlWorkflowBuilder).sort()).toEqual(
      Object.keys(en.mlWorkflowBuilder).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim)
    expect(en.mlSelectDataset.requestFailedPrefix).toBe("Request failed:");
    expect(en.mlWorkflowBuilder.runNodeRecordsAria).toBe(
      "The run's node records",
    );
    expect(en.mlWorkflowBuilder.runAriaTemplate).toBe("workflow run {0}");

    // the Persian values are real Persian (Arabic-script characters)
    expect(/[\u0600-\u06FF]/.test(fa.mlSelectDataset.requestFailedPrefix)).toBe(
      true,
    );
    expect(
      /[\u0600-\u06FF]/.test(fa.mlWorkflowBuilder.runNodeRecordsAria),
    ).toBe(true);
    expect(
      /[\u0600-\u06FF]/.test(fa.mlWorkflowBuilder.runAriaTemplate),
    ).toBe(true);
  });
});

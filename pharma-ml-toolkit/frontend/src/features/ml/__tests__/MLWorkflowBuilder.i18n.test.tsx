import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r523 — the ML page-body's workflow-builder lane, the
 * thirty-rounds firing continuing) — the stage rides the live locale
 * through the new ``mlWorkflowBuilder`` branch: the intro note, the
 * registry line over the engine's own step/port-kind vocabulary, the
 * synthetic-dataset note, the template line with the honest leakage
 * suffix, the field labels with their run bounds, the Validate/Run/
 * Ledger buttons with their busy labels, the valid/invalid and
 * topological-order lines, the run line, both tables' headers, the
 * reproducibility line, and the ledger title.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the spec/template/run payloads,
 * the digests, node counts, node ids, seeds, records counts, the
 * backend's own determinism note, and the backends' own
 * engine/decision/job-integration text rendered verbatim. The machine
 * tokens (pharmaml.workflow, JobManager, SQLite, SYNTHETIC, sync/job,
 * digest, spec_digest) stay Latin inside the Persian prose.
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

// -- the §8 engine's own vocabulary, stubbed field-for-field off the
// route's real shape ----------------------------------------------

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
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML workflow-builder lane under the live locale (r523)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Workflow Builder");

    // the intro + registry + synthetic notes ride the branch (the
    // engine block's own text and the port-kind list stay machine)
    await waitFor(() => {
      expect(screen.getByText(/The part13 §8 lane/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The part13 §8 lane/);
    expect(intro.textContent ?? "").toContain("pharmaml.workflow");
    expect(intro.textContent ?? "").toContain("SQLite history");
    expect(
      screen.getByText(/The registry: 3 steps · 6 port kinds/),
    ).toBeInTheDocument();
    expect(intro.textContent ?? "").toContain("records · dataframe · split · model · metrics · report");
    expect(intro.textContent ?? "").toContain("SYNTHETIC stand-in — every metric a statistic over it");

    // the template line + leakage suffix ride the templates; the
    // spec textarea's payload stays machine
    await waitFor(() => {
      expect(screen.getByText(/guided-qsar — 3 nodes \(import → split → report\)/)).toBeInTheDocument();
    });
    expect(screen.getByText(/· the honest leakage reorder/)).toBeInTheDocument();
    const spec = screen.getByLabelText("workflow spec") as HTMLTextAreaElement;
    expect(spec.value).toContain("\"node_id\": \"import\"");

    // the field labels + run bounds ride the branch; the mode select's
    // token values and the machine inputs stand
    expect(screen.getByText(en.mlWorkflowBuilder.templateLabel)).toBeInTheDocument();
    expect(screen.getByText("mode")).toBeInTheDocument();
    expect(screen.getByText("seed (0–2147483647)")).toBeInTheDocument();
    expect(screen.getByText("records (12–30, SYNTHETIC stand-in)")).toBeInTheDocument();
    expect(screen.getByText(en.mlWorkflowBuilder.specLabel)).toBeInTheDocument();
    expect(screen.getByLabelText("workflow seed")).toHaveValue(42);
    expect(screen.getByLabelText("workflow synthetic records")).toHaveValue(30);
    expect(screen.getByText(/the run bounds \(the route's own\): sync ≤ /)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "sync (bounded)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "job (the JobManager)" }),
    ).toBeInTheDocument();

    // the buttons ride the branch
    expect(
      screen.getByRole("button", { name: en.mlWorkflowBuilder.validateButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlWorkflowBuilder.runButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlWorkflowBuilder.ledgerButton }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine knobs survive", async () => {
    await renderAtStage("Workflow Builder");
    await waitFor(() => {
      expect(screen.getByText(/The registry: 3 steps/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the intro + registry + synthetic notes follow with the tokens Latin
    const intro = screen.getByText(/مسیرِ part13 §8/);
    expect(intro.textContent ?? "").toContain("pharmaml.workflow");
    expect(intro.textContent ?? "").toContain("JobManager");
    expect(screen.getByText(/رجیستری: 3 گام · 6 گونهٔ درگاه/)).toBeInTheDocument();
    expect(intro.textContent ?? "").toContain("SYNTHETIC");
    expect(screen.queryByText(/The part13 §8 lane/)).not.toBeInTheDocument();

    // the labels + bounds follow; the machine inputs + the mode
    // select's token values survive; the aria chrome follows the
    // locale too (the r562-591 aria long-tail class)
    expect(screen.getByText(fa.mlWorkflowBuilder.templateLabel)).toBeInTheDocument();
    expect(screen.getByText("mode")).toBeInTheDocument();
    expect(screen.getByText("بذر (0–2147483647)")).toBeInTheDocument();
    expect(screen.getByText("ردیف‌ها (12–30، جانشینِ SYNTHETIC)")).toBeInTheDocument();
    expect(screen.getByLabelText(fa.mlWorkflowBuilder.seedAria)).toHaveValue(42);
    expect(screen.getByLabelText(fa.mlWorkflowBuilder.syntheticRecordsAria)).toHaveValue(30);
    expect(screen.getByRole("option", { name: "sync (محدود)" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlWorkflowBuilder.runButton }),
    ).toBeInTheDocument();
  });

  it("the run + ledger drives: the result lines ride the templates with the machine payloads standing", async () => {
    mlMocks.workflowRun.mockResolvedValueOnce({ mode: "sync", run: runRecord() });
    mlMocks.workflowRuns.mockResolvedValueOnce(RUNS_LEDGER);
    await renderAtStage("Workflow Builder");
    await waitFor(() => {
      expect(screen.getByText(/guided-qsar — 3 nodes/)).toBeInTheDocument();
    });

    // the sync run round trip — the spec payload rides the request
    await userEvent.click(
      screen.getByRole("button", { name: en.mlWorkflowBuilder.runButton }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRun).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.workflowRun).toHaveBeenCalledWith({
      spec: GUIDED_SPEC,
      seed: 42,
      n_synthetic: 30,
      mode: "sync",
    });

    // the run line + table headers + reproducibility ride the templates
    await waitFor(() => {
      expect(
        screen.getByText(/run wf-run-abc123def456 · guided-qsar · COMPLETED · seed 42/),
      ).toBeInTheDocument();
    });
    const line = screen.getByText(/run wf-run-abc123def456/);
    expect(line.textContent ?? "").toContain("3 completed / 0 failed / 0 skipped / 0 cancelled");
    expect(screen.getByRole("columnheader", { name: "node" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "error / reason" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "artifacts (kind · digest_kind · lineage)" })).toBeInTheDocument();
    expect(
      screen.getByText(/reproducibility — toolkit 1\.2\.240 · python 3\.12\.16/),
    ).toBeInTheDocument();
    expect(screen.getByText(/spec digest 3f2a3f2a3f2a3f2a…/)).toBeInTheDocument();

    // the ledger round trip — the title + headers ride the branch
    await userEvent.click(
      screen.getByRole("button", { name: en.mlWorkflowBuilder.ledgerButton }),
    );
    await waitFor(() => {
      expect(mlMocks.workflowRuns).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(screen.getByText(/The execution history \(1 runs —/)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/the in-session ledger lives as long as the process/),
    ).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "run" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "workflow" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "seed" })).toBeInTheDocument();

    // the runtime switch — the Persian run line follows with the
    // machine telemetry surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianLine = screen.getByText(/اجرای wf-run-abc123def456 · guided-qsar · COMPLETED · بذر 42/);
    expect(persianLine.textContent ?? "").toContain("3 کامل‌شده / 0 شکست‌خورده / 0 گذرشده / 0 لغوشده");
    expect(
      screen.getByText(/تاریخچهٔ اجرا \(1 اجرا —/),
    ).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "گره" })).toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /سازندهٔ جریان‌کار/ }),
    );

    await waitFor(() => {
      expect(screen.getByText(/مسیرِ part13 §8/)).toBeInTheDocument();
    });
    expect(screen.getByText(fa.mlWorkflowBuilder.templateLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlWorkflowBuilder.specLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlWorkflowBuilder.runButton }),
    ).toBeInTheDocument();
    expect(screen.queryByText(en.mlWorkflowBuilder.templateLabel)).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlWorkflowBuilder).sort()).toEqual(
      Object.keys(en.mlWorkflowBuilder).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the JSX &apos; renders the real apostrophe)
    for (const [key, literal] of Object.entries({
      "templateLineTemplate": "{0} — {1} nodes ({2})",
      "templateLabel": "template (the saved chains)",
      "syncOptionLabel": "sync (bounded)",
      "jobOptionLabel": "job (the JobManager)",
      "seedLabelTemplate": "seed (0–{0})",
      "recordsLabelTemplate": "records ({0}–{1}, SYNTHETIC stand-in)",
      "runBoundsTemplate": "the run bounds (the route's own): sync ≤ {0} nodes · job ≤ {1} nodes — the gates fire client-side before any request; the records ride the route's own seeded SYNTHETIC stand-in (never a server-side file read)",
      "validateButton": "Validate the spec",
      "validatingLabel": "Working…",
      "runButton": "Run the workflow",
      "runningLabel": "Running…",
      "validLineTemplate": "valid — {0} nodes · digest {1}…",
      "invalidLineTemplate": "invalid — {0} finding(s)",
      "runLineTemplate": "run {0} · {1} · {2} · seed {3} · {4} completed / {5} failed / {6} skipped / {7} cancelled",
      "headerNode": "node",
      "headerErrorReason": "error / reason",
      "headerArtifacts": "artifacts (kind · digest_kind · lineage)",
      "reproducibilityTemplate": "reproducibility — toolkit {0} · python {1} ({2}) · {3} · spec digest {4}… · {5}",
      "ledgerTitleTemplate": "The execution history ({0} runs — {1}) — select a row for the full record",
    })) {
      expect((en.mlWorkflowBuilder as Record<string, string>)[key]).toBe(literal);
    }
    expect(en.mlWorkflowBuilder.introNote).toBe(
      "The part13 §8 lane over the REAL in-tree engine (pharmaml.workflow — the lightweight layer the §8 assessment itself ordered: no external engine adopted, every step delegating to a REAL backend that already existed, zero new dependencies; job-mode runs ride the EXISTING JobManager for progress, cooperative cancellation between nodes, and the SQLite history).",
    );
    expect(en.mlWorkflowBuilder.registryLineTemplate).toBe(
      "The registry: {0} steps · {1} port kinds ({2}) — two ports compatible only when their kinds are EQUAL, never an implicit conversion.",
    );
    expect(en.mlWorkflowBuilder.syntheticNote).toBe(
      "The default dataset is the route's own seeded SYNTHETIC stand-in — every metric a statistic over it, never an experimental fact.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlWorkflowBuilder.introNote).toContain("pharmaml.workflow");
    expect(fa.mlWorkflowBuilder.introNote).toContain("JobManager");
    expect(fa.mlWorkflowBuilder.introNote).toContain("SQLite");
    expect(fa.mlWorkflowBuilder.syntheticNote).toContain("SYNTHETIC");
    expect(fa.mlWorkflowBuilder.runBoundsTemplate).toContain("sync ≤ {0} گره · job ≤ {1} گره");
    expect(fa.mlWorkflowBuilder.validLineTemplate).toContain("digest");
    expect(fa.mlWorkflowBuilder.reproducibilityTemplate).toContain("python {1}");
    expect(fa.mlWorkflowBuilder.headerArtifacts).toContain("digest_kind");

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlWorkflowBuilder.seedLabelTemplate).toContain("{0}");
    expect(fa.mlWorkflowBuilder.seedLabelTemplate).toContain("{0}");
    expect(en.mlWorkflowBuilder.recordsLabelTemplate).toContain("{1}");
    expect(fa.mlWorkflowBuilder.recordsLabelTemplate).toContain("{1}");
    expect(en.mlWorkflowBuilder.runLineTemplate).toContain("{7}");
    expect(fa.mlWorkflowBuilder.runLineTemplate).toContain("{7}");
    expect(en.mlWorkflowBuilder.reproducibilityTemplate).toContain("{5}");
    expect(fa.mlWorkflowBuilder.reproducibilityTemplate).toContain("{5}");
    expect(en.mlWorkflowBuilder.ledgerTitleTemplate).toContain("{1}");
    expect(fa.mlWorkflowBuilder.ledgerTitleTemplate).toContain("{1}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters; the genuinely-Latin canonical values —
    // the job-mode option label is the machine token + the engine's own
    // name, verbatim — are exempted by name)
    const latinExempt = new Set(["jobOptionLabel"]);
    for (const [key, value] of Object.entries(fa.mlWorkflowBuilder)) {
      if (latinExempt.has(key)) {
        expect(value).toMatch(/^[A-Za-z0-9 ()·—-]+$/);
        continue;
      }
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});

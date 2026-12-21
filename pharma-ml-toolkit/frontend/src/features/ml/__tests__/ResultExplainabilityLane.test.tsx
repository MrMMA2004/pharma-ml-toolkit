import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { parseExplainResult } from "@/services/ml/client";
import { ApiError } from "@/services/api/client";
import type { DatasetView } from "@/services/datasets/client";
import { gotoStage, renderAtStage } from "./mlStageNav";

/**
 * part26 R15 — the ML train result card's "Explainability & plots"
 * lane as a complete component-level user flow:
 *
 *   the gallery       — the completed train run's own CV fold scores
 *                       render as the fold-scores chart family (real
 *                       trace payloads at the PlotlyFigure boundary);
 *                       a train answer without CV scores draws NO
 *                       chart and says so;
 *   the explainer     — a supported tree family runs the REAL SHAP
 *                       lane (POST /api/v1/ml/explain, sync, figure
 *                       artifacts on) and renders the shared result
 *                       card with the digest-verified artifact
 *                       download; a KNOWN-unsupported family (svm)
 *                       renders the honest up-front refusal naming
 *                       what IS covered and never fires the doomed
 *                       request; a run-time refusal the gate cannot
 *                       know (the engine's own 422) surfaces verbatim
 *                       in the error banner;
 *   the loading state — the run stays honestly busy (disabled button,
 *                       "Explaining…") until the answer lands.
 *
 * Services are mocked at the network boundary only (the TrainSplitLane
 * convention); the component, its state machine, the REAL runtime
 * parsers (parseTrainResult / parseExplainResult — the actual module
 * functions) and the DOM are the real ones.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
  } = { snapshots: {} };
  return state;
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: jobId === null ? vi.fn() : vi.fn(),
    refresh: jobId === null ? vi.fn() : vi.fn(),
  }),
}));

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  train: vi.fn(),
  explain: vi.fn(),
  admetEndpoints: vi.fn(),
  dtaRegistry: vi.fn(),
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
      train: mlMocks.train,
      explain: mlMocks.explain,
      admetEndpoints: mlMocks.admetEndpoints,
      dtaRegistry: mlMocks.dtaRegistry,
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

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: { ...actual.artifactsApi, download: artifactsMocks.download, list: vi.fn(async () => []) },
  };
});

// part23 §5.2 — the PlotlyFigure boundary probe (the GnnLane
// convention, upgraded): every rendered figure registers its props by
// ariaLabel so the trace-content assertions read the REAL payloads
const plotlyState = vi.hoisted(() => ({
  figures: new Map<
    string,
    { readonly data: readonly Record<string, unknown>[] }
  >(),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly Record<string, unknown>[];
    readonly ariaLabel: string;
  }) => {
    plotlyState.figures.set(props.ariaLabel, { data: [...props.data] });
    return (
      <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
    );
  },
}));

const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "r15-fixture.csv",
  source_filename: "r15-fixture.csv",
  size_bytes: 512,
  shape: [24, 3],
  columns: ["x1", "x2", "y"],
  target: "y",
  task: "classification",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: [0, 1],
  class_counts: { "0": 12, "1": 12 },
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-05T00:00:00Z",
};

const RF_CATALOG = {
  models: [
    {
      name: "random_forest",
      task: "classification",
      available: true,
      requires: null,
      notes: "",
    },
  ],
};

const SVM_CATALOG = {
  models: [
    {
      name: "svm",
      task: "classification",
      available: true,
      requires: null,
      notes: "",
    },
  ],
};

const JOB = {
  job_id: "job-r15",
  operation: "ml.train",
  workspace: "ml",
  state: "RUNNING",
  created_at: "2026-12-05T00:00:00Z",
  started_at: "2026-12-05T00:00:00Z",
  completed_at: null,
  progress: 5,
  stage: "queued",
  configuration: {},
  cancellation: "not_requested",
  error: null,
};

function trainResult(name: string, cvScores: readonly number[] | null) {
  return {
    model: {
      model_id: `mdl-${name.replace("_", "")}000001`,
      name,
      task: "classification",
      dataset_id: "ds-1",
      target: "y",
      features: ["x1", "x2"],
      n_train_rows: 24,
      best_params: {},
      cv_scores: cvScores,
      cv_mean:
        cvScores === null || cvScores.length === 0
          ? null
          : cvScores.reduce((a, b) => a + b, 0) / cvScores.length,
      cv_std: cvScores === null || cvScores.length === 0 ? null : 0.01,
      fit_seconds: 0.02,
      created_at: "2026-12-05T00:00:01Z",
    },
  };
}

/** The `/ml/explain` sync answer's own wire shape (ml.py's view). */
const EXPLAIN_WIRE = {
  explain: {
    model_id: "mdl-randomforest000001",
    model_name: "random_forest",
    task: "classification",
    engine: "shap_summary",
    n_rows_available: 24,
    n_samples: 24,
    n_features: 2,
    base_value: 0.5,
    ranking: [
      { feature: "x1", mean_abs_shap: 0.083 },
      { feature: "x2", mean_abs_shap: 0.041 },
    ],
    preview: {
      max_features: 50,
      features: ["x1", "x2"],
      values: [
        [0.1, -0.2],
        [-0.3, 0.05],
        [0.02, 0.11],
      ],
      feature_values: [
        [1.0, 2.0],
        [0.5, 1.5],
        [1.2, 0.7],
      ],
    },
    artifacts: [
      {
        artifact_id: "art-shap-imp",
        kind: "figure",
        filename: "shap-importance.png",
        content_type: "image/png",
        size_bytes: 4321,
        sha256: "a".repeat(64),
        created_at: "2026-12-05T00:00:02Z",
        meta: { model_id: "mdl-randomforest000001" },
        provenance: { workflow: "ml", model_id: "mdl-randomforest000001" },
        download_url: "/api/v1/artifacts/art-shap-imp/download",
      },
      {
        artifact_id: "art-shap-bee",
        kind: "figure",
        filename: "shap-beeswarm.png",
        content_type: "image/png",
        size_bytes: 5321,
        sha256: "b".repeat(64),
        created_at: "2026-12-05T00:00:02Z",
        meta: { model_id: "mdl-randomforest000001" },
        provenance: { workflow: "ml", model_id: "mdl-randomforest000001" },
        download_url: "/api/v1/artifacts/art-shap-bee/download",
      },
    ],
  },
};

beforeEach(() => {
  jobState.snapshots = {};
  plotlyState.figures.clear();
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:shap");
  URL.revokeObjectURL = vi.fn();
  datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockResolvedValue(DATASET);
  mlMocks.trained.mockResolvedValue({ models: [] });
  mlMocks.catalog.mockResolvedValue(RF_CATALOG);
  mlMocks.train.mockReset();
  mlMocks.explain.mockReset();
  jobsMocks.result.mockReset();
  artifactsMocks.download.mockReset();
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
        encoding: "",
        source: "",
      },
      smiles_isomeric: {
        n_symbols: 64,
        padding_code: 0,
        symbols: { C: 42 },
        encoding: "",
        source: "",
      },
      smiles_canonical: {
        n_symbols: 62,
        padding_code: 0,
        symbols: { "#": 1 },
        encoding: "",
        source: "",
      },
    },
    amino_acids: Array.from("ACDEFGHIKLMNPQRSTVWY"),
    protein_features: {
      n_base: 23,
      base_columns: ["prot_length"],
      n_dipeptide_extras: 401,
      n_with_dipeptides: 424,
      note: "",
    },
    ligand_features: {
      family: "ecfp",
      n_bits: 2048,
      source: "",
    },
    paired_width: { base: 2071, with_dipeptides: 2472 },
    metrics: [{ name: "deepdta_rm2", description: "" }],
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
});

/** Drive the page to a COMPLETED train run (the relayed result sets
 *  the train result card, the selected model, and the lane). */
async function driveToCompletedTrain(
  catalog: typeof RF_CATALOG,
  result: Record<string, unknown>,
  modelName: string,
) {
  mlMocks.catalog.mockResolvedValue(catalog);
  mlMocks.train.mockResolvedValue({ mode: "job", job: JOB });
  jobState.snapshots["job-r15"] = {
    view: {
      ...JOB,
      state: "COMPLETED",
      completed_at: "2026-12-05T00:00:02Z",
      progress: 100,
      stage: "completed",
      result_ready: true,
    },
  };
  jobsMocks.result.mockResolvedValue({ result });

  const user = userEvent.setup();
  await renderAtStage("Select Dataset");
  const rows = await screen.findAllByText("r15-fixture.csv");
  await user.click(rows[0]!);
  // the catalog row renders on the Select Algorithm stage — open it
  // (the shell renders one stage at a time; page state rides along)
  await gotoStage("Select Algorithm");
  await waitFor(() => {
    expect(screen.getAllByText(modelName).length).toBeGreaterThan(0);
  });
  await user.click(screen.getAllByText(modelName)[0]!);
  // the Train button + the result lane render on the Train stage
  await gotoStage("Train");
  await waitFor(() => {
    expect(
      screen.getByRole("button", { name: /Train the model/ }),
    ).toBeEnabled();
  });
  await user.click(screen.getByRole("button", { name: /Train the model/ }));
  const lane = await screen.findByTestId("result-explainability");
  return { user, lane };
}

describe("part26 R15 — the ML train result card's explainability & plots lane", () => {
  it("charts the run's own CV fold scores and runs the SHAP lane with the figure-artifact download", async () => {
    const { user, lane } = await driveToCompletedTrain(
      RF_CATALOG,
      trainResult("random_forest", [0.92, 0.88, 0.95]),
      "random_forest",
    );

    // the gallery: the fold-scores chart family over the run's own
    // cv_scores — one bar per fold plus the mean reference line
    const cvLabel =
      "the cross-validation fold scores bar chart over 3 folds with the mean reference line";
    const cvFigure = plotlyState.figures.get(cvLabel);
    expect(cvFigure).toBeDefined();
    const bars = cvFigure!.data[0]!;
    expect(bars["type"]).toBe("bar");
    expect(bars["x"]).toEqual(["fold 1", "fold 2", "fold 3"]);
    expect(bars["y"]).toEqual([0.92, 0.88, 0.95]);
    expect(bars["marker"]).toMatchObject({ color: "var(--chart-2)" });
    const meanLine = cvFigure!.data[1]!;
    expect(meanLine["mode"]).toBe("lines");
    expect(meanLine["interactive"]).toBe(false);
    expect((meanLine["y"] as number[])[0]).toBeCloseTo(
      (0.92 + 0.88 + 0.95) / 3,
      10,
    );

    // the explainer: the sync SHAP lane over the just-trained model
    mlMocks.explain.mockResolvedValue({
      mode: "sync",
      explain: parseExplainResult(EXPLAIN_WIRE, "r15 fixture"),
    });
    await user.click(
      within(lane).getByRole("button", {
        name: /Explain this model with SHAP/,
      }),
    );
    await waitFor(() => {
      expect(mlMocks.explain).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.explain).toHaveBeenCalledWith({
      modelId: "mdl-randomforest000001",
      datasetId: null,
      maxRows: 200,
      figure: true,
      mode: "sync",
    });

    // the shared result card renders the engine's own answer
    await waitFor(() => {
      expect(within(lane).getByText("engine: shap_summary")).toBeInTheDocument();
    });
    expect(within(lane).getByText("model: random_forest")).toBeInTheDocument();
    expect(
      within(lane).getByText(/explained 24 of 24 rows/),
    ).toBeInTheDocument();
    // the ranking bar registers at the Plotly boundary with the real
    // ranking payload (the shared ShapRankingBar)
    const shapFigure = plotlyState.figures.get(
      "the mean absolute SHAP value bar chart over the top 2 of 2 ranked features",
    );
    expect(shapFigure).toBeDefined();
    expect(shapFigure!.data[0]!["x"]).toEqual([0.083, 0.041]);
    expect(shapFigure!.data[0]!["marker"]).toMatchObject({
      color: "var(--chart-1)",
    });
    // the beeswarm preview renders (the shared SVG strip)
    expect(
      within(lane).getByLabelText(
        "SHAP beeswarm preview: one dot per explained sample per top feature",
      ),
    ).toBeInTheDocument();

    // the figure artifacts ride the existing verified-download lane
    artifactsMocks.download.mockResolvedValue({
      blob: new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: "image/png" }),
      filename: "shap-importance.png",
      sha256: "a".repeat(64),
      actual_sha256: "a".repeat(64),
      digest_verified: true,
    });
    await user.click(
      within(lane).getByRole("button", { name: /Download shap-importance\.png/ }),
    );
    await waitFor(() => {
      expect(artifactsMocks.download).toHaveBeenCalledWith("art-shap-imp");
    });
    await waitFor(() => {
      expect(within(lane).getByText(/digest verified: /)).toBeInTheDocument();
    });
  });

  it("keeps the honest loading state while the explanation runs", async () => {
    const { user, lane } = await driveToCompletedTrain(
      RF_CATALOG,
      trainResult("random_forest", [0.9]),
      "random_forest",
    );
    let release: (() => void) | null = null;
    mlMocks.explain.mockReturnValue(
      new Promise((resolve) => {
        release = () =>
          resolve({
            mode: "sync",
            explain: parseExplainResult(EXPLAIN_WIRE, "r15 fixture"),
          });
      }),
    );
    const button = within(lane).getByRole("button", {
      name: /Explain this model with SHAP/,
    });
    await user.click(button);
    await waitFor(() => {
      expect(
        within(lane).getByRole("button", { name: /Explaining…/ }),
      ).toBeDisabled();
    });
    release!();
    await waitFor(() => {
      expect(
        within(lane).getByRole("button", {
          name: /Explain this model with SHAP/,
        }),
      ).toBeEnabled();
    });
  });

  it("surfaces the engine's own 422 refusal verbatim (a gate-unknown refusal)", async () => {
    const { user, lane } = await driveToCompletedTrain(
      RF_CATALOG,
      trainResult("random_forest", [0.9]),
      "random_forest",
    );
    const engineRefusal =
      "shap_summary covers regression and binary classification; this " +
      "model explains 3 classes (a per-class SHAP summary is a different " +
      "figure)";
    mlMocks.explain.mockRejectedValue(new ApiError(422, engineRefusal));
    await user.click(
      within(lane).getByRole("button", {
        name: /Explain this model with SHAP/,
      }),
    );
    const banner = await within(lane).findByRole("alert");
    expect(banner.textContent).toContain("Request failed:");
    expect(banner.textContent).toContain("API 422");
    expect(banner.textContent).toContain(engineRefusal);
  });

  it("refuses a known-unsupported family up front and never fires the doomed request", async () => {
    const { lane } = await driveToCompletedTrain(
      SVM_CATALOG,
      trainResult("svm", [0.7]),
      "svm",
    );
    // the honest refusal names the engine family and what IS covered
    const refusal = within(lane).getByText(/is not one of the families the SHAP explainer covers/);
    expect(refusal.textContent).toContain("svm");
    expect(refusal.textContent).toContain("shap.TreeExplainer");
    expect(refusal.textContent).toContain("random forest");
    expect(refusal.textContent).toContain(
      "permutation_feature_importance",
    );
    // no run control on the lane, no doomed request
    expect(
      within(lane).queryByRole("button", {
        name: /Explain this model with SHAP/,
      }),
    ).toBeNull();
    expect(mlMocks.explain).not.toHaveBeenCalled();
  });

  it("draws no fold chart when the train answer carries no CV scores", async () => {
    const { lane } = await driveToCompletedTrain(
      RF_CATALOG,
      trainResult("random_forest", null),
      "random_forest",
    );
    expect(
      within(lane).getByText(/No CV fold scores in this train answer/),
    ).toBeInTheDocument();
    expect(
      Array.from(plotlyState.figures.keys()).some((label) =>
        label.startsWith("the cross-validation fold scores bar chart"),
      ),
    ).toBe(false);
  });
});

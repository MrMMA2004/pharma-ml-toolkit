import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { gotoStage, renderAtStage } from "./mlStageNav";

/**
 * part23 §5.2/§5.3 — the Applicability Domain stage's two scatters as
 * complete component-level user flows over the real page mount:
 *
 *   the AD query scatter — the §24.2.B/§24.2.C view over the analyze
 *                         job's own frame: the customdata carries the
 *                         compound's stable identity (name, verdicts,
 *                         kNN distance, predicted, sd), so a click on
 *                         EITHER chart opens the compound detail panel
 *                         under the section — never a plot coordinate;
 *   the Williams scatter — (a) the training leverage/residual view and
 *                         (b) the query extrapolation view over the
 *                         williams job's own frames: the training rows
 *                         carry their names, the anonymous query rows
 *                         their row index, and a click opens the
 *                         compound detail panel under the grid.
 *
 * Both lanes run as managed jobs (the analyze/williams route's own
 * default); the job snapshots and the result relay are mocked at the
 * network boundary only — the page component, its state machine, the
 * runtime parsers, and the DOM are the real ones.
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

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    column: datasetsMocks.column,
  },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  trainedView: vi.fn(),
  catalog: vi.fn(),
  train: vi.fn(),
  admetEndpoints: vi.fn(),
  dtaRegistry: vi.fn(),
  analyze: vi.fn(),
  williams: vi.fn(),
  assembleXTest: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      trainedView: mlMocks.trainedView,
      catalog: mlMocks.catalog,
      train: mlMocks.train,
      admetEndpoints: mlMocks.admetEndpoints,
      dtaRegistry: mlMocks.dtaRegistry,
      analyze: mlMocks.analyze,
      williams: mlMocks.williams,
      assembleXTest: mlMocks.assembleXTest,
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

// part23 §5.2/§5.3 — the PlotlyFigure boundary probe (the GnnLane
// convention, upgraded): every rendered figure registers its props by
// ariaLabel so the trace-content assertions read the REAL payloads,
// and each interactive trace exposes a select button that fires the
// §5.3 payload with the point's own customdata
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
    readonly onPointSelect?: (point: {
      pointIndex: number | null;
      pointNumber: number | readonly number[];
      curveNumber: number | null;
      traceName: string | null;
      x: unknown;
      y: unknown;
      customdata: unknown;
    }) => void;
  }) => {
    plotlyState.figures.set(props.ariaLabel, { data: [...props.data] });
    return (
      <div>
        <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
        {props.onPointSelect !== undefined
          ? props.data.map((trace, i) => (
              <button
                key={i}
                type="button"
                onClick={() =>
                  props.onPointSelect?.({
                    pointIndex: 0,
                    pointNumber: 0,
                    curveNumber: i,
                    traceName:
                      typeof trace["name"] === "string"
                        ? trace["name"]
                        : null,
                    x: (trace["x"] as readonly unknown[] | undefined)?.[0],
                    y: (trace["y"] as readonly unknown[] | undefined)?.[0],
                    customdata: Array.isArray(trace["customdata"])
                      ? trace["customdata"][0]
                      : undefined,
                  })
                }
              >
                {`select-trace-${i}-point-0`}
              </button>
            ))
          : null}
      </div>
    );
  },
}));

const DATASET: DatasetView = {
  dataset_id: "ds-adw",
  name: "adwilliams-fixture.csv",
  source_filename: "adwilliams-fixture.csv",
  size_bytes: 512,
  shape: [12, 2],
  columns: ["x", "y"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["x"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-11-30T00:00:00Z",
};

const TRAINED = {
  model_id: "mdl-adw1",
  name: "ridge",
  task: "regression",
  dataset_id: "ds-adw",
  target: "y",
  features: ["x"],
  n_train_rows: 12,
  best_params: {},
  cv_scores: [0.9, 0.91],
  cv_mean: 0.905,
  cv_std: 0.005,
  fit_seconds: 0.02,
  created_at: "2026-11-30T00:00:00Z",
};

/** The analyze job's completed answer — the §24.2.B frame with the
 * §24.2.C bootstrap half (one honest null sd on the outlier row). */
const AD_ANALYZE_RESULT = {
  analysis: {
    k: 5,
    percentile: 95,
    distance_threshold: 1.204,
    n_train: 12,
    n_test: 3,
    inside_ad: 2,
    n_models: 20,
    uncertainty_threshold: 0.5,
    low_uncertainty: 2,
    reliable: 2,
    uncertainty_kind: "bootstrap",
    fit_seconds: 0.05,
    frame: [
      {
        name: "compound_0",
        predicted: 1.5,
        prediction_sd: 0.12,
        knn_distance: 0.31,
        inside_ad: true,
        low_uncertainty: true,
        reliable: true,
      },
      {
        name: "compound_1",
        predicted: 2.7,
        prediction_sd: 0.34,
        knn_distance: 0.44,
        inside_ad: true,
        low_uncertainty: true,
        reliable: true,
      },
      {
        name: "compound_2",
        predicted: 0.9,
        prediction_sd: null,
        knn_distance: 9.7,
        inside_ad: false,
        low_uncertainty: null,
        reliable: null,
      },
    ],
  },
  artifact: null,
};

/** The williams job's completed answer — the training frame (named
 * rows) + the query frame (anonymous rows) over the SAME x_test. */
const WILLIAMS_RESULT = {
  analysis: {
    n_train: 12,
    n_features: 1,
    leverage_threshold: 0.15,
    residual_limit: 3,
    rmse: 0.21,
    train_inside: 2,
    n_train_outlier_leverage: 1,
    n_train_outlier_residual: 0,
    n_test: 3,
    test_inside: 2,
    frame: [
      { name: "train_0", leverage: 0.05, std_residual: 0.8, inside: true },
      { name: "train_1", leverage: 0.09, std_residual: -1.4, inside: true },
      { name: "train_2", leverage: 0.31, std_residual: 2.2, inside: false },
    ],
    test_frame: [
      { leverage: 0.07, inside: true, predicted: 1.4 },
      { leverage: 0.12, inside: true, predicted: 2.9 },
      { leverage: 0.44, inside: false, predicted: 0.6 },
    ],
    feature_names: ["x"],
  },
  artifact: null,
};

function completedJobView(jobId: string): Record<string, unknown> {
  return {
    job_id: jobId,
    operation: "ml.applicability_domain",
    workspace: "ml",
    state: "COMPLETED",
    progress: 100,
    stage: "done",
    error: null,
    created_at: "2026-11-30T00:00:00Z",
    started_at: "2026-11-30T00:00:01Z",
    completed_at: "2026-11-30T00:00:04Z",
    result_ready: true,
  };
}

beforeEach(() => {
  jobState.snapshots = {};
  vi.clearAllMocks();
  plotlyState.figures.clear();
  datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockResolvedValue(DATASET);
  datasetsMocks.column.mockImplementation(
    async (_datasetId: string, column: string, _limit: number) => ({
      column,
      dtype: "float64",
      n_rows: 12,
      returned: 12,
      truncated: false,
      values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    }),
  );
  mlMocks.assembleXTest.mockResolvedValue({
    model_id: "mdl-adw1",
    dataset_id: "ds-adw",
    feature_names: ["x", "y"],
    n_features: 2,
    dataset_rows: 12,
    assembled_rows: 12,
    skipped_rows: 0,
    skipped_row_index: [],
    skipped_row_index_truncated: false,
    row_index: Array.from({ length: 12 }, (_, i) => String(i)),
    dtype: "float64",
    target: "y",
    target_excluded: true,
    missing_policy: "rows with any non-numeric or non-finite feature value are excluded and named in skipped_row_index",
    row_order: "original registered dataset order",
    sampling_method: "none",
    truncated: false,
    preview: [[1, 2]],
    matrix_sha256: "b".repeat(64),
  });
  mlMocks.trained.mockResolvedValue({ models: [TRAINED] });
  mlMocks.trainedView.mockResolvedValue(TRAINED);
  mlMocks.catalog.mockResolvedValue({ models: [] });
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

/** the probe button scoped to ONE figure (its ariaLabel), so multiple
 * figures never collide on the shared button name */
function figureButton(label: string, name: string): HTMLElement {
  const stub = screen
    .getAllByTestId("plotly-stub")
    .find((el) => el.getAttribute("data-aria-label") === label);
  expect(stub).toBeDefined();
  const holder = stub!.parentElement as HTMLElement;
  return within(holder).getByRole("button", { name });
}

describe("the AD stage's query-distance and Williams scatters (part23 §5.3 point inspection)", () => {
  it("rides the analyze job and charts the query frame with the compound identity", async () => {
    mlMocks.analyze.mockResolvedValue({
      mode: "job",
      job: { job_id: "job-ad-1" },
    });
    jobState.snapshots["job-ad-1"] = {
      view: completedJobView("job-ad-1"),
    };
    jobsMocks.result.mockImplementation(async (jobId: string) =>
      jobId === "job-ad-1"
        ? { result: AD_ANALYZE_RESULT }
        : { result: WILLIAMS_RESULT },
    );

    await renderAtStage("Select Dataset");
    // stage 1: select the dataset (the registry row click)
    const rows = await screen.findAllByText("adwilliams-fixture.csv");
    await userEvent.click(rows[0]!);
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalled();
    });
    // the trained registry row click selects the regression model
    // (the Compare stage's trained table)
    await gotoStage("Compare");
    const trainedRows = await screen.findAllByText("mdl-adw1");
    await userEvent.click(trainedRows[0]!);
    await waitFor(() => {
      expect(mlMocks.trainedView).toHaveBeenCalledWith("mdl-adw1");
    });
    await gotoStage("Applicability Domain");

    // assemble x_test through the bounded column bridge
    await userEvent.click(
      screen.getByRole("button", { name: "Assemble x_test" }),
    );
    expect(
      await screen.findByText(/12 of 12 dataset rows assembled server-side/),
    ).toBeInTheDocument();

    // the analyze lane rides the job and relays the completed result
    await userEvent.click(
      screen.getByRole("button", { name: /Run the AD analysis/ }),
    );
    await waitFor(() => {
      expect(mlMocks.analyze).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.analyze).toHaveBeenCalledWith(
      expect.objectContaining({
        modelId: "mdl-adw1",
        datasetId: "ds-adw",
        xTest: null,
        useDatasetXTest: true,
        mode: "job",
      }),
    );
    expect(
      await screen.findByText(/Query-distance view \(Plotly\)/),
    ).toBeInTheDocument();

    // §5.3 — the domain scatter's customdata carries the compound's
    // stable identity: name, verdict, uncertainty, reliability, kNN
    // distance, predicted value and the bootstrap sd
    const domainLabel =
      "the query compounds by kNN distance versus predicted value, in-domain and out-of-domain with the distance threshold";
    const domain = await waitFor(() => {
      const f = plotlyState.figures.get(domainLabel);
      expect(f).toBeDefined();
      return f!;
    });
    const inside = domain.data[0]!;
    expect(inside["type"]).toBe("scatter");
    expect(inside["x"]).toEqual([0.31, 0.44]);
    expect(inside["y"]).toEqual([1.5, 2.7]);
    expect(inside["customdata"]).toEqual([
      ["compound_0", "in-domain", "low uncertainty", "reliable", 0.31, 1.5, 0.12],
      ["compound_1", "in-domain", "low uncertainty", "reliable", 0.44, 2.7, 0.34],
    ]);
    const outside = domain.data[1]!;
    expect(outside["customdata"]).toEqual([
      [
        "compound_2",
        "out-of-domain",
        "—",
        "—",
        9.7,
        0.9,
        null,
      ],
    ]);
    // the §24.2.C uncertainty panel rides the same identity
    const sdLabel =
      "the bootstrap prediction standard deviation by kNN distance with the uncertainty threshold";
    const sd = plotlyState.figures.get(sdLabel);
    expect(sd).toBeDefined();
    expect(sd!.data[0]!["customdata"]).toEqual([
      ["compound_0", "in-domain", "low uncertainty", "reliable", 0.31, 1.5, 0.12],
      ["compound_1", "in-domain", "low uncertainty", "reliable", 0.44, 2.7, 0.34],
    ]);

    // a click on the domain scatter opens the compound detail panel
    await userEvent.click(figureButton(domainLabel, "select-trace-0-point-0"));
    expect(
      await screen.findByText(
        "compound_0 · in-domain · kNN distance 0.3100 · predicted 1.5000 · prediction sd 0.1200",
      ),
    ).toBeInTheDocument();
    // a click on the uncertainty panel names the same compound through
    // the §24.2.C trace's own customdata (its first row is compound_0)
    await userEvent.click(figureButton(sdLabel, "select-trace-0-point-0"));
    expect(
      await screen.findByText(
        "compound_0 · in-domain · kNN distance 0.3100 · predicted 1.5000 · prediction sd 0.1200",
      ),
    ).toBeInTheDocument();
  });

  it("rides the williams job and charts the training + query frames with the point identity", async () => {
    mlMocks.analyze.mockResolvedValue({
      mode: "job",
      job: { job_id: "job-ad-1" },
    });
    mlMocks.williams.mockResolvedValue({
      mode: "job",
      job: { job_id: "job-will-1" },
    });
    jobState.snapshots["job-ad-1"] = {
      view: completedJobView("job-ad-1"),
    };
    jobState.snapshots["job-will-1"] = {
      view: { ...completedJobView("job-will-1"), operation: "ml.williams" },
    };
    jobsMocks.result.mockImplementation(async (jobId: string) =>
      jobId === "job-ad-1"
        ? { result: AD_ANALYZE_RESULT }
        : { result: WILLIAMS_RESULT },
    );

    await renderAtStage("Select Dataset");
    const rows = await screen.findAllByText("adwilliams-fixture.csv");
    await userEvent.click(rows[0]!);
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalled();
    });
    await gotoStage("Compare");
    const trainedRows = await screen.findAllByText("mdl-adw1");
    await userEvent.click(trainedRows[0]!);
    await waitFor(() => {
      expect(mlMocks.trainedView).toHaveBeenCalledWith("mdl-adw1");
    });
    await gotoStage("Applicability Domain");
    // assemble x_test so the query extrapolation view rides real rows
    await userEvent.click(
      screen.getByRole("button", { name: "Assemble x_test" }),
    );
    expect(
      await screen.findByText(/12 of 12 dataset rows assembled server-side/),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: /Run the Williams analysis/ }),
    );
    await waitFor(() => {
      expect(mlMocks.williams).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.williams).toHaveBeenCalledWith(
      expect.objectContaining({
        modelId: "mdl-adw1",
        datasetId: "ds-adw",
        xTest: null,
        useDatasetXTest: true,
        mode: "job",
      }),
    );
    expect(
      await screen.findByText(/\(a\) Williams plot — h\(i\) vs standardized residual/),
    ).toBeInTheDocument();

    // §5.3 — the training scatter's customdata carries the training
    // row's name, verdict, leverage and standardized residual
    const trainingLabel =
      "the Williams plot: training leverage against standardized residual with the warning-leverage line and residual band";
    const training = await waitFor(() => {
      const f = plotlyState.figures.get(trainingLabel);
      expect(f).toBeDefined();
      return f!;
    });
    const inside = training.data[0]!;
    expect(inside["customdata"]).toEqual([
      ["train_0", "inside domain", 0.05, 0.8, "std residual"],
      ["train_1", "inside domain", 0.09, -1.4, "std residual"],
    ]);
    const outside = training.data[1]!;
    expect(outside["customdata"]).toEqual([
      ["train_2", "outside domain", 0.31, 2.2, "std residual"],
    ]);

    // the query extrapolation carries the anonymous rows' honest
    // identity — the row index — with the leverage verdict + the
    // model's own prediction
    const queryLabel =
      "the query extrapolation view: query compounds' leverage against the model's own predictions";
    const query = plotlyState.figures.get(queryLabel);
    expect(query).toBeDefined();
    expect(query!.data[0]!["customdata"]).toEqual([
      ["query row 0", "inside domain", 0.07, 1.4, "predicted"],
      ["query row 1", "inside domain", 0.12, 2.9, "predicted"],
    ]);
    expect(query!.data[1]!["customdata"]).toEqual([
      ["query row 2", "outside domain", 0.44, 0.6, "predicted"],
    ]);

    // a training-row click opens the compound detail panel
    await userEvent.click(
      figureButton(trainingLabel, "select-trace-0-point-0"),
    );
    expect(
      await screen.findByText(
        "train_0 · inside domain · leverage h(i) 0.0500 · std residual 0.8000",
      ),
    ).toBeInTheDocument();
    // a query-row click names the anonymous row by its index
    await userEvent.click(figureButton(queryLabel, "select-trace-1-point-0"));
    expect(
      await screen.findByText(
        "query row 2 · outside domain · leverage h(i) 0.4400 · predicted 0.6000",
      ),
    ).toBeInTheDocument();
  });
});

import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";

/**
 * part23 §5.1/§5.2/§5.3 — the Generative workspace's result charts and
 * the relocated SELFIES-robustness lane, as component-level user flows
 * over the real page mount:
 *
 *   the property-shift chart — the MOSES audit's own property_shifts
 *                       rows render as a REAL grouped bar chart (the
 *                       generated mean against the reference mean,
 *                       customdata [property, shift]) beside the
 *                       cells + table;
 *   the prior loss curve — the training.metrics envelope's own losses
 *                       render INLINE through the shared LossCurveChart
 *                       (ONE train-loss series; the validation trace
 *                       stays honestly empty — never a fabricated
 *                       second curve);
 *   the step curves   — the RL and MCTS runs' history rows carry
 *                       their own records in customdata; a click
 *                       renders the iteration/cycle's own record as a
 *                       detail line;
 *   the SELFIES lane  — the relocated Visualization chem lane (kind
 *                       selfies-robustness) over a registered dataset:
 *                       the payload shape, the meta line + the honest
 *                       no-inline-arrays note, and the client's own
 *                       pre-flight refusal.
 *
 * PlotlyFigure is stubbed at the component boundary with a capture
 * probe (the GnnLane/LossCurveChart convention); services are mocked
 * at the network boundary only.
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
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const generativeMocks = vi.hoisted(() => ({
  objectives: vi.fn(),
  priors: vi.fn(),
  trainPrior: vi.fn(),
  optimize: vi.fn(),
  metrics: vi.fn(),
  rlOptimize: vi.fn(),
  mctsOptimize: vi.fn(),
}));

vi.mock("@/services/generative/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/generative/client")>();
  return {
    ...actual,
    generativeApi: {
      ...actual.generativeApi,
      objectives: generativeMocks.objectives,
      priors: generativeMocks.priors,
      trainPrior: generativeMocks.trainPrior,
      optimize: generativeMocks.optimize,
      metrics: generativeMocks.metrics,
      rlOptimize: generativeMocks.rlOptimize,
      mctsOptimize: generativeMocks.mctsOptimize,
    },
  };
});

const vizMocks = vi.hoisted(() => ({ chem: vi.fn() }));

vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: {
      ...actual.vizApi,
      chem: vizMocks.chem,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

// the WS lane captures the live handler so the prior-loss test can
// emit the route's own training.metrics envelope
const wsState = vi.hoisted(() => ({
  handler: null as ((envelope: unknown) => void) | null,
}));
vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: (handler: (envelope: unknown) => void) => {
      wsState.handler = handler;
      return () => {
        wsState.handler = null;
      };
    },
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

const stubState = vi.hoisted(() => ({
  // every figure the page rendered, keyed by its ariaLabel — the
  // trace-data assertions read them directly
  figures: new Map<
    string,
    { readonly data: readonly Record<string, unknown>[] }
  >(),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly {
      readonly type?: string;
      readonly name?: string;
      readonly x?: readonly unknown[];
      readonly y?: readonly unknown[];
      readonly customdata?: readonly unknown[];
      readonly hovertemplate?: string;
    }[];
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
    stubState.figures.set(props.ariaLabel, { data: [...props.data] });
    return (
      <div>
        <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
        <span>{props.ariaLabel}</span>
        {props.onPointSelect !== undefined
          ? props.data.flatMap((trace, traceIndex) =>
              (trace.x ?? []).map((_, pointIndex) => (
                <button
                  key={`${traceIndex}-${pointIndex}`}
                  type="button"
                  onClick={() =>
                    props.onPointSelect?.({
                      pointIndex,
                      pointNumber: pointIndex,
                      curveNumber: traceIndex,
                      traceName: trace.name ?? null,
                      x: trace.x?.[pointIndex],
                      y: trace.y?.[pointIndex],
                      customdata: Array.isArray(trace.customdata)
                        ? trace.customdata[pointIndex]
                        : undefined,
                    })
                  }
                >
                  {`select-${traceIndex}-${pointIndex}`}
                </button>
              )),
            )
          : null}
      </div>
    );
  },
}));

const OPTIMIZE_SYNC = {
  mode: "sync",
  optimization: {
    best: "CCO",
    best_score: 0.5,
    generations: 2,
    history: [],
    metadata: { method: "genetic_algorithm", mutation: "uniform", crossover: "splice" },
    top: [
      { smiles: "CCO", score: 0.5, breakdown: {} },
      { smiles: "CCN", score: 0.4, breakdown: {} },
      { smiles: "CCS", score: 0.3, breakdown: {} },
    ],
  },
};

const METRICS_WITH_REFERENCE = {
  n_generated: 3,
  n_valid: 3,
  valid_fraction: 1.0,
  n_unique: 3,
  unique_fraction: 1.0,
  n_novel: 1,
  novel_fraction: 1.0 / 3.0,
  internal_diversity_1: 0.667,
  internal_diversity_2: 0.68,
  scaffold_diversity: 1.0,
  n_scaffolds: 3,
  pairwise_truncated: false,
  property_shifts: [
    { property: "MW", generated_mean: 46.1, reference_mean: 45.5, shift: 0.6 },
    { property: "MolLogP", generated_mean: 0.5, reference_mean: 0.4, shift: 0.1 },
    { property: "TPSA", generated_mean: 20.2, reference_mean: 20.0, shift: 0.2 },
    { property: "QED", generated_mean: 0.4, reference_mean: 0.39, shift: 0.01 },
  ],
  reference: { source: "inline", n: 2 },
};

const RL_RESULT = {
  mode: "sync",
  optimization: {
    best: "CCCC(=O)Nc1ccc2c(n1)S2",
    best_score: 0.743,
    iterations: 10,
    history: [
      { iteration: 0, best_score: 0.617, mean_score: 0.156, valid_fraction: 0.83, drift: 0.01, entropy: 3.2, loss: 0.4 },
      { iteration: 1, best_score: 0.743, mean_score: 0.2, valid_fraction: 0.87, drift: 0.03, entropy: 3.1, loss: 0.38 },
      { iteration: 2, best_score: 0.64, mean_score: 0.24, valid_fraction: 0.9, drift: 0.05, entropy: 3.0, loss: 0.36 },
    ],
    metadata: { method: "reinforce_rl", seed: 3, iterations: 10 },
    top: [
      { smiles: "CCCC(=O)Nc1ccc2c(n1)S2", score: 0.743, breakdown: {} },
      { smiles: "CCO", score: 0.52, breakdown: {} },
    ],
  },
  prior: null,
  note: "the REINVENT-style recipe over the REAL engine",
};

const MCTS_RESULT = {
  mode: "sync",
  optimization: {
    best: "Clc1ccccc1",
    best_score: 0.483,
    iterations: 6,
    history: [
      { cycle: 0, best_score: 0.396, best_smiles: "OF", mean_score: 0.025, n_unique: 1, n_nodes: 17, cache_hits: 2 },
      { cycle: 1, best_score: 0.483, best_smiles: "Clc1ccccc1", mean_score: 0.08, n_unique: 3, n_nodes: 41, cache_hits: 7 },
      { cycle: 2, best_score: 0.483, best_smiles: "Clc1ccccc1", mean_score: 0.11, n_unique: 5, n_nodes: 60, cache_hits: 15 },
    ],
    metadata: { method: "mcts", seed: 42, iterations: 6, n_nodes: 60 },
    top: [
      { smiles: "Clc1ccccc1", score: 0.483, breakdown: {} },
      { smiles: "CCO", score: 0.41, breakdown: {} },
    ],
  },
  prior: null,
  note: "the ChemTSv2-style tree search over the REAL engine",
};

const REGISTERED_DATASET = {
  dataset_id: "ds-1",
  name: "demo",
  source_filename: "demo.csv",
  size_bytes: 1024,
  shape: [12, 2],
  columns: ["SMILES", "solubility"],
  target: "solubility",
  task: "regression",
  n_features: 1,
  feature_names: ["SMILES"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
};

const SELFIES_ANSWER = {
  artifact: {
    artifact_id: "art-selfies-1",
    kind: "figure",
    filename: "chem-selfies-robustness.png",
    size_bytes: 48210,
    sha256: "b".repeat(64),
    content_type: "image/png",
    created_at: "2026-11-29T00:00:00Z",
    meta: { family: "chem", kind: "selfies-robustness" },
  },
  kind: "selfies-robustness",
  dataset_id: "ds-1",
  n_valid_molecules: null,
  molecule_cap: null,
  dataset_a: null,
  dataset_b: null,
  id_column: null,
  pool_size: 12,
};

beforeEach(() => {
  vi.clearAllMocks();
  stubState.figures.clear();
  jobState.snapshots = {};
  wsState.handler = null;
  generativeMocks.objectives.mockResolvedValue({
    objectives: [
      { kind: "qed", class: "QedObjective", params: {}, description: "quantified drug-likeness (0..1, higher better)" },
    ],
  });
  generativeMocks.priors.mockResolvedValue({ priors: [] });
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockResolvedValue(null);
});

/** Drive the GA lane to a working set (the metrics card's own lane). */
async function driveToWorkingSet() {
  await renderAtStage("Select Generation Method");
  const gaCard = await screen.findByRole("heading", {
    name: "Genetic optimization",
  });
  await userEvent.click(gaCard.closest("div")!);
  await gotoStage("Generate");
  generativeMocks.optimize.mockResolvedValue(structuredClone(OPTIMIZE_SYNC));
  await userEvent.click(
    screen.getByRole("button", { name: /Run evolution/ }),
  );
  await gotoStage("Validate");
  await waitFor(() => {
    expect(
      screen.getByText(/3 molecules in the working set/),
    ).toBeInTheDocument();
  });
}

describe("part23 §5.2 — the MOSES property-shift chart", () => {
  it("renders the audit's own shifts as grouped generated-vs-reference bars", async () => {
    await driveToWorkingSet();

    generativeMocks.metrics.mockResolvedValue(
      structuredClone(METRICS_WITH_REFERENCE),
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Compute MOSES metrics/ }),
    );

    const traces = await waitFor(() => {
      const figure = stubState.figures.get(
        "the MOSES property shifts as generated-versus-reference mean bars",
      );
      expect(figure).toBeDefined();
      return figure!.data;
    });
    // two bar traces — the generated mean and the reference mean
    expect(traces).toHaveLength(2);
    expect(traces[0]!["type"]).toBe("bar");
    expect(traces[0]!["name"]).toBe("generated mean");
    expect(traces[0]!["x"]).toEqual(["MW", "MolLogP", "TPSA", "QED"]);
    expect(traces[0]!["y"]).toEqual([46.1, 0.5, 20.2, 0.4]);
    expect(traces[0]!["customdata"]).toEqual([
      ["MW", 0.6],
      ["MolLogP", 0.1],
      ["TPSA", 0.2],
      ["QED", 0.01],
    ]);
    expect(traces[0]!["hovertemplate"]).toContain("generated mean");
    expect(traces[1]!["name"]).toBe("reference mean");
    expect(traces[1]!["y"]).toEqual([45.5, 0.4, 20.0, 0.39]);
    // the cells + table stay alongside (the chart replaced nothing)
    expect(screen.getByLabelText("moses headline metrics")).toBeInTheDocument();
    expect(screen.getByLabelText("moses property shifts")).toBeInTheDocument();
  });
});

describe("part23 §5.2 — the prior loss curve inline", () => {
  it("renders the training.metrics envelope's losses through the shared LossCurveChart", async () => {
    generativeMocks.trainPrior.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-prior-1",
        operation: "generative.rnn_train",
        category: "generative-ai",
        state: "RUNNING",
        progress: 0,
        stage: "queued",
        error: null,
        created_at: "2026-11-29T00:00:00Z",
        started_at: "2026-11-29T00:00:01Z",
        finished_at: null,
        configuration: {},
        result_ready: false,
      },
    });
    await renderAtStage("Generate");

    // the default inline corpus (5 SMILES) arms the train button
    await userEvent.click(
      await screen.findByRole("button", { name: /Train prior/ }),
    );
    await waitFor(() => {
      expect(generativeMocks.trainPrior).toHaveBeenCalledTimes(1);
    });
    // the route's own ONE training.metrics envelope rides the stream
    await waitFor(() => {
      expect(wsState.handler).not.toBeNull();
    });
    act(() => {
      wsState.handler?.({
        job_id: "job-prior-1",
        event_type: "training.metrics",
        payload: {
          stage: "prior trained",
          epochs: 3,
          losses: [0.9, 0.5, 0.3],
          final_loss: 0.3,
        },
      });
    });

    const traces = await waitFor(() => {
      const figure = stubState.figures.get(
        "the live train and validation loss per epoch",
      );
      expect(figure).toBeDefined();
      return figure!.data;
    });
    // the train trace: the envelope's own losses, 1-based epochs
    expect(traces[0]!["type"]).toBe("scatter");
    expect(traces[0]!["name"]).toBe("train loss");
    expect(traces[0]!["x"]).toEqual([1, 2, 3]);
    expect(traces[0]!["y"]).toEqual([0.9, 0.5, 0.3]);
    expect(traces[0]!["customdata"]).toEqual([[1], [2], [3]]);
    // the validation trace stays HONESTLY EMPTY — no validation split
    // exists on this lane, never a fabricated second curve
    expect(traces[1]!["name"]).toBe("validation loss");
    expect(traces[1]!["x"]).toEqual([]);
    expect(traces[1]!["y"]).toEqual([]);

    // the LossCurveChart's own click detail answers with the epoch's
    // complete record (the val loss reads as an honest "—")
    const chart = screen
      .getByText("the live train and validation loss per epoch")
      .closest("div")!;
    await userEvent.click(within(chart).getByText("select-0-2"));
    expect(
      await screen.findByText("epoch 3 · train loss 0.3000 · val loss —"),
    ).toBeInTheDocument();
  });
});

describe("part23 §5.3 — the RL step curve's own records", () => {
  it("carries the iteration records in customdata and answers a click with the detail line", async () => {
    await renderAtStage("Select Generation Method");

    const rlCard = await screen.findByRole("heading", {
      name: "RL optimization (REINVENT-style)",
    });
    await userEvent.click(rlCard.closest("div")!);
    await gotoStage("Generate");

    generativeMocks.rlOptimize.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-gen3",
        operation: "generative.rl-optimize",
        category: "generative-ai",
        state: "RUNNING",
        progress: 0,
        stage: "queued",
        error: null,
        created_at: "2026-11-29T00:00:00Z",
        started_at: "2026-11-29T00:00:01Z",
        finished_at: null,
        configuration: {},
        result_ready: false,
      },
    });
    jobsMocks.result.mockResolvedValue({ result: structuredClone(RL_RESULT) });
    jobState.snapshots["job-gen3"] = {
      view: {
        job_id: "job-gen3",
        operation: "generative.rl-optimize",
        category: "generative-ai",
        state: "COMPLETED",
        progress: 100,
        stage: "done",
        error: null,
        created_at: "2026-11-29T00:00:00Z",
        started_at: "2026-11-29T00:00:01Z",
        finished_at: "2026-11-29T00:00:10Z",
        configuration: {},
        result_ready: true,
      },
    };

    await userEvent.click(
      screen.getByRole("button", { name: /Run the RL optimization/ }),
    );
    await waitFor(() => {
      expect(screen.getByText("The RL run's verdict")).toBeInTheDocument();
    });

    const traces = await waitFor(() => {
      const figure = stubState.figures.get(
        "the RL run's per-iteration step curve",
      );
      expect(figure).toBeDefined();
      return figure!.data;
    });
    expect(traces).toHaveLength(2);
    expect(traces[0]!["type"]).toBe("scatter");
    expect(traces[0]!["name"]).toBe("mean score");
    expect(traces[0]!["x"]).toEqual([1, 2, 3]);
    expect(traces[0]!["y"]).toEqual([0.156, 0.2, 0.24]);
    // every point carries [iteration, mean_score, best_score] — the
    // row's own record, never the plot position
    expect(traces[0]!["customdata"]).toEqual([
      [1, 0.156, 0.617],
      [2, 0.2, 0.743],
      [3, 0.24, 0.64],
    ]);
    expect(traces[0]!["hovertemplate"]).toBe(
      "iteration %{customdata[0]} · mean %{customdata[1]} · best %{customdata[2]}<extra>mean score</extra>",
    );
    expect(traces[1]!["name"]).toBe("best score");
    expect(traces[1]!["customdata"]).toEqual([
      [1, 0.156, 0.617],
      [2, 0.2, 0.743],
      [3, 0.24, 0.64],
    ]);

    // a click renders the iteration's own record under the chart
    const chart = screen
      .getByText("the RL run's per-iteration step curve")
      .closest("div")!;
    await userEvent.click(within(chart).getByText("select-0-1"));
    expect(
      await screen.findByText("iteration 2 · mean 0.2000 · best 0.7430"),
    ).toBeInTheDocument();
  });
});

describe("part23 §5.3 — the MCTS step curve's own records", () => {
  it("carries the cycle records (incl. n_unique) and answers a click with the detail line", async () => {
    await renderAtStage("Select Generation Method");

    const mctsCard = await screen.findByRole("heading", {
      name: "MCTS designer (ChemTSv2-style)",
    });
    await userEvent.click(mctsCard.closest("div")!);
    await gotoStage("Generate");

    generativeMocks.mctsOptimize.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-gen4",
        operation: "generative.mcts-optimize",
        category: "generative-ai",
        state: "RUNNING",
        progress: 0,
        stage: "queued",
        error: null,
        created_at: "2026-11-29T00:00:00Z",
        started_at: "2026-11-29T00:00:01Z",
        finished_at: null,
        configuration: {},
        result_ready: false,
      },
    });
    jobsMocks.result.mockResolvedValue({ result: structuredClone(MCTS_RESULT) });
    jobState.snapshots["job-gen4"] = {
      view: {
        job_id: "job-gen4",
        operation: "generative.mcts-optimize",
        category: "generative-ai",
        state: "COMPLETED",
        progress: 100,
        stage: "done",
        error: null,
        created_at: "2026-11-29T00:00:00Z",
        started_at: "2026-11-29T00:00:01Z",
        finished_at: "2026-11-29T00:00:10Z",
        configuration: {},
        result_ready: true,
      },
    };

    await userEvent.click(
      screen.getByRole("button", { name: /Run the tree search/ }),
    );
    await waitFor(() => {
      expect(screen.getByText("The tree search's verdict")).toBeInTheDocument();
    });

    const traces = await waitFor(() => {
      const figure = stubState.figures.get(
        "the MCTS run's per-cycle step curve",
      );
      expect(figure).toBeDefined();
      return figure!.data;
    });
    expect(traces).toHaveLength(3);
    expect(traces[0]!["type"]).toBe("scatter");
    expect(traces[0]!["name"]).toBe("mean score");
    expect(traces[0]!["x"]).toEqual([1, 2, 3]);
    expect(traces[0]!["y"]).toEqual([0.025, 0.08, 0.11]);
    // every point carries [cycle, mean, best, n_unique]
    expect(traces[0]!["customdata"]).toEqual([
      [1, 0.025, 0.396, 1],
      [2, 0.08, 0.483, 3],
      [3, 0.11, 0.483, 5],
    ]);
    expect(traces[0]!["hovertemplate"]).toBe(
      "cycle %{customdata[0]} · mean %{customdata[1]} · best %{customdata[2]} · n_unique %{customdata[3]}<extra>mean score</extra>",
    );
    expect(traces[2]!["name"]).toBe("unique molecules");
    expect(traces[2]!["y"]).toEqual([1, 3, 5]);

    // a click renders the cycle's own record under the chart
    const chart = screen
      .getByText("the MCTS run's per-cycle step curve")
      .closest("div")!;
    await userEvent.click(within(chart).getByText("select-0-2"));
    expect(
      await screen.findByText(
        "cycle 3 · mean 0.1100 · best 0.4830 · n_unique 5",
      ),
    ).toBeInTheDocument();
  });
});

describe("part23 §5.1 — the relocated SELFIES-robustness lane", () => {
  beforeEach(() => {
    datasetsMocks.list.mockResolvedValue({
      datasets: [structuredClone(REGISTERED_DATASET)],
    });
  });

  it("renders the lane over a registered dataset and fires the chem payload", async () => {
    await renderAtStage("SELFIES robustness — validity under corruption");

    expect(
      await screen.findByRole("heading", {
        name: "SELFIES robustness — validity under corruption",
      }),
    ).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByLabelText("the SELFIES robustness dataset"),
      "ds-1",
    );
    await userEvent.selectOptions(
      screen.getByLabelText("the SELFIES robustness smiles column"),
      "SMILES",
    );
    vizMocks.chem.mockResolvedValue(structuredClone(SELFIES_ANSWER));
    await userEvent.click(
      screen.getByRole("button", { name: /Run the robustness experiment/ }),
    );

    await waitFor(() => {
      expect(vizMocks.chem).toHaveBeenCalledTimes(1);
    });
    // the payload the old Visualization chem lane sent — the same
    // ChemFigureOptions shape (the other kinds' fields stay null)
    const options = vizMocks.chem.mock.calls[0]![0] as {
      kind: string;
      datasetId: string;
      columns: unknown;
      smilesColumn: string | null;
      bins: number;
      maxColumns: number;
      annotate: unknown;
      datasetBId: unknown;
      idColumn: unknown;
      format: string;
      dpi: number;
    };
    expect(options.kind).toBe("selfies-robustness");
    expect(options.datasetId).toBe("ds-1");
    expect(options.columns).toBeNull();
    expect(options.smilesColumn).toBe("SMILES");
    expect(options.bins).toBe(25);
    expect(options.maxColumns).toBe(9);
    expect(options.annotate).toBeNull();
    expect(options.datasetBId).toBeNull();
    expect(options.idColumn).toBeNull();
    expect(options.format).toBe("PNG");
    expect(options.dpi).toBe(150);

    // the meta line + the honest no-inline-arrays note render
    expect(
      await screen.findByText(
        /selfies-robustness — dataset ds-1 · pool 12 molecules/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/the response carries no plottable arrays/),
    ).toBeInTheDocument();
    // the shared section's registered-files line (exact string — the
    // page's own artifact span carries the sha suffix alongside it)
    expect(
      screen.getByText("chem-selfies-robustness.png · 48210 B"),
    ).toBeInTheDocument();
  });

  it("refuses the missing smiles column HERE (the client's own pre-flight, never fired)", async () => {
    await renderAtStage("SELFIES robustness — validity under corruption");

    await userEvent.selectOptions(
      await screen.findByLabelText("the SELFIES robustness dataset"),
      "ds-1",
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Run the robustness experiment/ }),
    );

    expect(
      await screen.findByText(/selfies-robustness needs a smiles column/),
    ).toBeInTheDocument();
    expect(vizMocks.chem).not.toHaveBeenCalled();
  });
});

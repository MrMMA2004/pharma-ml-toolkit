import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";

/**
 * GEN-4 (the roadmap's row 18) — the MCTS designer lane as a
 * component-level user flow over the real page mount:
 *
 *   the fourth method card — the method selector renders FOUR cards
 *                           (the MCTS card selected by its own click);
 *   the tree policy select — the session priors list + the engine's
 *                           own on-the-fly default option;
 *   the run              — the mcts-optimize request carries the
 *                           objective spec + prefix/cycles/tree policy/
 *                           seed through the typed service layer;
 *   the verdict card     — the job's relayed result renders the
 *                           leaderboard + the per-cycle step curve
 *                           through the PlotlyFigure component;
 *   the pre-flight       — a prefix with no room to grow is refused
 *                           HERE (never fired — the DL-1 rule).
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, the runtime parser (parseMctsOptimizeView — the
 * REAL one, spread from the actual module), and the DOM are the
 * real ones.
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
      mctsOptimize: generativeMocks.mctsOptimize,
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
    metadata: {
      method: "mcts",
      seed: 42,
      iterations: 6,
      n_nodes: 60,
      n_rollouts: 18,
      n_cache_hits: 15,
      max_depth: 12,
    },
    top: [
      { smiles: "Clc1ccccc1", score: 0.483, breakdown: {} },
      { smiles: "CCO", score: 0.41, breakdown: {} },
    ],
  },
  prior: null,
  note: "the ChemTSv2-style tree search over the REAL engine",
};

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  generativeMocks.objectives.mockResolvedValue({
    objectives: [
      { kind: "qed", class: "QedObjective", params: {}, description: "quantified drug-likeness (0..1, higher better)" },
    ],
  });
  generativeMocks.priors.mockResolvedValue({
    priors: [
      {
        prior_id: "prior-000111",
        name: "smiles-prior",
        n_train_smiles: 10,
        params: {},
        losses: [0.9, 0.5],
        corpus_source: { source: "inline", n: 10 },
        created_at: "2026-11-28T00:00:00Z",
      },
    ],
  });
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockResolvedValue(null);
});

describe("the GEN-4 MCTS lane of the Generative workspace", () => {
  it("renders the fourth method card and arms the lane", async () => {
    await renderAtStage("Select Generation Method");

    // FOUR method cards now — the MCTS card among them
    const mctsCard = await screen.findByRole("heading", {
      name: "MCTS designer (ChemTSv2-style)",
    });
    await userEvent.click(mctsCard.closest("div")!);
    await gotoStage("Generate");

    // the MCTS controls render: the tree-policy select over the
    // session list, the prefix input, the knobs
    const priorSelect = await screen.findByLabelText(
      "the MCTS lane's prior (the tree policy)",
    );
    expect(
      Array.from(priorSelect.querySelectorAll("option")).map(
        (o) => o.textContent,
      ),
    ).toEqual([
      "the engine's own (on-the-fly, DEFAULT_CORPUS)",
      "smiles-prior · 10 SMILES",
    ]);
    expect(screen.getByLabelText("the MCTS lane's prefix")).toHaveValue("");
    // part23 Stage D §6.3 — the MCTS knobs ride the shared
    // SuggestedValueInput (the display labels are the accessible
    // names now)
    expect(screen.getByLabelText("MCTS cycles")).toBeInTheDocument();
    expect(screen.getByLabelText("the MCTS tree policy rule")).toHaveValue(
      "uct",
    );
    expect(screen.getByLabelText("MCTS seed")).toBeInTheDocument();
    expect(screen.getByLabelText("MCTS top n")).toBeInTheDocument();
  });

  it("runs the tree search and renders the leaderboard + the step curve", async () => {
    await renderAtStage("Select Generation Method");

    const mctsCard = await screen.findByRole("heading", {
      name: "MCTS designer (ChemTSv2-style)",
    });
    await userEvent.click(mctsCard.closest("div")!);
    await gotoStage("Generate");

    // the extension mode: root the tree at a chosen prefix
    await userEvent.type(
      screen.getByLabelText("the MCTS lane's prefix"),
      "CC(=O)O",
    );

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
    jobsMocks.result.mockResolvedValue({ result: MCTS_RESULT });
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
      expect(generativeMocks.mctsOptimize).toHaveBeenCalledTimes(1);
    });
    const options = generativeMocks.mctsOptimize.mock.calls[0]![0] as {
      objective: Record<string, unknown>;
      priorId: string | null;
      prefix: string;
      iterations: number;
      treePolicy: string;
      seed: number;
      topN: number;
      mode: string;
    };
    expect(options.objective).toEqual({ kind: "qed" });
    expect(options.priorId).toBeNull();
    expect(options.prefix).toEqual("CC(=O)O");
    expect(options.iterations).toEqual(16);
    expect(options.treePolicy).toEqual("uct");
    expect(options.seed).toEqual(42);
    expect(options.topN).toEqual(20);
    expect(options.mode).toEqual("job");

    // the job's relayed result renders the verdict card + the
    // leaderboard + the step curve stub
    expect(
      await screen.findByText("The tree search's verdict"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/6 cycles · 2 ranked molecules/),
    ).toBeInTheDocument();
    expect(screen.getByText("Clc1ccccc1")).toBeInTheDocument();
    expect(screen.getByText(/60 tree nodes/)).toBeInTheDocument();
    // the step curve through PlotlyFigure (the roadmap's own clause)
    expect(screen.getByTestId("plotly-stub")).toBeInTheDocument();
    expect(
      screen.getAllByText(/the MCTS run's top 2 molecules/).length,
    ).toBeGreaterThan(0);
  });

  it("refuses a doomed prefix HERE (never fired — the DL-1 rule)", async () => {
    await renderAtStage("Select Generation Method");

    const mctsCard = await screen.findByRole("heading", {
      name: "MCTS designer (ChemTSv2-style)",
    });
    await userEvent.click(mctsCard.closest("div")!);
    await gotoStage("Generate");

    // an 80-char prefix against the 80 max length: no room to grow —
    // the client's own pre-flight refuses, the request never fires
    await userEvent.type(
      screen.getByLabelText("the MCTS lane's prefix"),
      "C".repeat(80),
    );

    await userEvent.click(
      screen.getByRole("button", { name: /Run the tree search/ }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/no room to grow/i),
      ).toBeInTheDocument();
    });
    expect(generativeMocks.mctsOptimize).not.toHaveBeenCalled();
  });
});

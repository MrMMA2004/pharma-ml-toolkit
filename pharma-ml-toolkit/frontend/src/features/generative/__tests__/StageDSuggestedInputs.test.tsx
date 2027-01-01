import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";

/**
 * part23 Stage D §6.3/§6.4 — the Generative workspace's suggested
 * value fields, as a component-level user flow over the real page
 * mount:
 *
 *   the prior card      — the eight architecture/optimization knobs
 *                         ride the shared SuggestedValueInput: label,
 *                         one-line scientific explanation, the route's
 *                         own bounds (generative.py PriorTrainRequest)
 *                         and defaults; a picked suggestion rides the
 *                         train request under the SAME wire keys;
 *   the sample card     — the temperature is a CONTINUOUS knob: the
 *                         suggestion set is log-spaced and includes the
 *                         default (1), never a forced discrete list;
 *                         the route's closed maximum (le=3.0) mirrors,
 *                         its open lower bound (gt=0.05) does not;
 *                         the optional top_k/seed ride null when empty
 *                         (off / random — the raw placeholders' own
 *                         semantics);
 *   the evolution card  — the GA knobs carry the OptimizeRequest
 *                         bounds verbatim; a picked population size
 *                         rides the optimize request.
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, and the DOM are the real ones.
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
  sample: vi.fn(),
  optimize: vi.fn(),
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
      sample: generativeMocks.sample,
      optimize: generativeMocks.optimize,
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

const PRIOR_VIEW = {
  prior_id: "prior-stage-d",
  name: "smiles-prior",
  kind: "smiles_rnn",
  params: {},
  n_train_smiles: 5,
  n_epochs: 2,
  final_loss: 1.4,
  losses: [1.9, 1.4],
  corpus_source: { source: "inline", n: 5 },
  representation: "smiles",
  created_at: "2026-11-30T00:00:00Z",
  sample_url: "/api/v1/generative/rnn/sample",
};

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  generativeMocks.objectives.mockResolvedValue({
    objectives: [
      { kind: "qed", class: "QedObjective", params: {}, description: "quantified drug-likeness (0..1, higher better)" },
    ],
  });
  generativeMocks.priors.mockResolvedValue({ priors: [] });
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockResolvedValue(null);
});

describe("part23 Stage D §6.3 — the Generative suggested value fields", () => {
  it("renders the prior card's §6.3 qualities and rides the picked learning rate through the train request", async () => {
    generativeMocks.trainPrior.mockResolvedValue({
      mode: "sync",
      prior: PRIOR_VIEW,
    });
    await renderAtStage("Configure Constraints/Objectives");

    // the prior card is the default method's configure lane
    await screen.findByRole("heading", {
      name: "Prior architecture + training",
    });

    // the eight knobs render with their one-line scientific
    // explanations and the route's own bounds + defaults
    expect(screen.getByLabelText("Embedding dim")).toBeInTheDocument();
    expect(screen.getByLabelText("Hidden dim")).toBeInTheDocument();
    expect(screen.getByLabelText("LSTM layers")).toBeInTheDocument();
    expect(screen.getByLabelText("Epochs")).toBeInTheDocument();
    expect(screen.getByLabelText("Batch size")).toBeInTheDocument();
    expect(screen.getByLabelText("Learning rate")).toBeInTheDocument();
    expect(screen.getByLabelText("Grad clip")).toBeInTheDocument();
    expect(screen.getByLabelText("Prior seed")).toBeInTheDocument();
    expect(
      screen.getByText(/LSTM's hidden state width/),
    ).toBeInTheDocument();
    expect(screen.getByText(/valid range 1–200 · default 8/)).toBeInTheDocument();
    // the learning rate's OPEN lower bound mirrors no closed minimum
    // (generative.py `lr: float = Field(default=0.005, gt=0.0, le=1.0)`)
    expect(screen.getByText(/maximum 1 · default 0\.005/)).toBeInTheDocument();

    // the log-spaced suggestion set (0.001 → 0.01): starting points,
    // the input stays freely typeable
    await userEvent.click(
      screen.getByRole("button", {
        name: "Learning rate: show suggested values",
      }),
    );
    const list = screen.getByRole("listbox", {
      name: "Learning rate suggested values",
    });
    expect(within(list).getByRole("option", { name: "0.001" })).toBeInTheDocument();
    expect(
      within(list).getByRole("option", { name: /^0\.005\(default\)/ }),
    ).toBeInTheDocument();
    await userEvent.click(within(list).getByRole("option", { name: "0.01" }));
    expect(screen.getByLabelText("Learning rate")).toHaveValue("0.01");

    // the picked value rides the train request; the untouched knobs
    // carry their defaults under the SAME wire keys
    await gotoStage("Generate");
    await userEvent.click(screen.getByRole("button", { name: /Train prior/ }));
    await waitFor(() => {
      expect(generativeMocks.trainPrior).toHaveBeenCalledTimes(1);
    });
    const options = generativeMocks.trainPrior.mock.calls[0]![0] as Record<
      string,
      unknown
    >;
    expect(options["lr"]).toBe(0.01);
    expect(options["embeddingDim"]).toBe(48);
    expect(options["hiddenDim"]).toBe(96);
    expect(options["nLayers"]).toBe(1);
    expect(options["epochs"]).toBe(8);
    expect(options["batchSize"]).toBe(32);
    expect(options["gradClip"]).toBe(5);
    expect(options["seed"]).toBe(42);
  });

  it("rides the picked temperature through the sample request — and the optional knobs ride null when empty", async () => {
    generativeMocks.trainPrior.mockResolvedValue({
      mode: "sync",
      prior: PRIOR_VIEW,
    });
    await renderAtStage("Configure Constraints/Objectives");

    // train (sync) opens the sample card
    await screen.findByRole("heading", {
      name: "Prior architecture + training",
    });
    await gotoStage("Generate");
    await userEvent.click(screen.getByRole("button", { name: /Train prior/ }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Sample molecules/ }));
    });

    // the sample card's five knobs render; the temperature is a
    // CONTINUOUS knob — log-spaced suggestions including the default,
    // the closed maximum mirrored, no closed minimum invented
    expect(screen.getByLabelText("Sample count")).toBeInTheDocument();
    const temperature = screen.getByLabelText("Temperature");
    expect(temperature).toHaveValue("1");
    expect(screen.getByText(/maximum 3 · default 1/)).toBeInTheDocument();
    expect(screen.getByLabelText("Top k")).toBeInTheDocument();
    expect(screen.getByLabelText("Sample seed")).toBeInTheDocument();
    expect(screen.getByLabelText("Max length")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", {
        name: "Temperature: show suggested values",
      }),
    );
    const list = screen.getByRole("listbox", {
      name: "Temperature suggested values",
    });
    // the log-spaced set spans the route's own range
    expect(within(list).getByRole("option", { name: "0.1" })).toBeInTheDocument();
    expect(within(list).getByRole("option", { name: "0.3" })).toBeInTheDocument();
    expect(
      within(list).getByRole("option", { name: /^1\(default\)/ }),
    ).toBeInTheDocument();
    expect(within(list).getByRole("option", { name: "3" })).toBeInTheDocument();
    await userEvent.click(within(list).getByRole("option", { name: "0.3" }));
    expect(temperature).toHaveValue("0.3");

    // sample: the picked temperature rides; the untouched optional
    // knobs ride null (top_k off, seed random) — never a fabricated 0
    generativeMocks.sample.mockResolvedValue({
      prior_id: "prior-stage-d",
      n_requested: 20,
      n_sampled: 20,
      unique: 18,
      samples: ["CCO"],
      representation: "smiles",
      roundtrip: null,
      params: { temperature: 0.3, top_k: null, seed: null, max_length: 120 },
    });
    await userEvent.click(
      screen.getByRole("button", { name: /Sample molecules/ }),
    );
    await waitFor(() => {
      expect(generativeMocks.sample).toHaveBeenCalledTimes(1);
    });
    const options = generativeMocks.sample.mock.calls[0]![0] as Record<
      string,
      unknown
    >;
    expect(options["temperature"]).toBe(0.3);
    expect(options["topK"]).toBeNull();
    expect(options["seed"]).toBeNull();
    expect(options["maxLength"]).toBe(120);
    expect(options["n"]).toBe(20);
  });

  it("rides the picked population size through the optimize request with the route's own bounds", async () => {
    await renderAtStage("Select Generation Method");

    // stage 1: select the Genetic optimization method
    const gaCard = await screen.findByRole("heading", {
      name: "Genetic optimization",
    });
    await userEvent.click(gaCard.closest("div")!);
    await gotoStage("Configure Constraints/Objectives");

    // the GA knobs render with the OptimizeRequest bounds verbatim
    expect(screen.getByText(/valid range 4–512 · default 64/)).toBeInTheDocument();
    expect(screen.getByText(/valid range 1–500 · default 20/)).toBeInTheDocument();
    expect(
      screen.getByText(/valid range 0–1 · default 0\.08/),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", {
        name: "Population size: show suggested values",
      }),
    );
    const list = screen.getByRole("listbox", {
      name: "Population size suggested values",
    });
    await userEvent.click(within(list).getByRole("option", { name: "128" }));
    expect(screen.getByLabelText("Population size")).toHaveValue("128");

    generativeMocks.optimize.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-stage-d-ga",
        operation: "generative.optimize",
        category: "generative-ai",
        state: "RUNNING",
        progress: 0,
        stage: "queued",
        error: null,
        created_at: "2026-11-30T00:00:00Z",
        started_at: "2026-11-30T00:00:01Z",
        finished_at: null,
        configuration: {},
        result_ready: false,
      },
    });
    await gotoStage("Generate");
    await userEvent.click(
      screen.getByRole("button", { name: /Run evolution/ }),
    );
    await waitFor(() => {
      expect(generativeMocks.optimize).toHaveBeenCalledTimes(1);
    });
    const options = generativeMocks.optimize.mock.calls[0]![0] as Record<
      string,
      unknown
    >;
    expect(options["populationSize"]).toBe(128);
    // the untouched knobs carry their defaults under the SAME wire keys
    expect(options["generations"]).toBe(20);
    expect(options["mutationRate"]).toBe(0.08);
    expect(options["crossoverRate"]).toBe(0.7);
    expect(options["elitism"]).toBe(4);
    expect(options["tournamentK"]).toBe(3);
    expect(options["maxSmilesLength"]).toBe(120);
    expect(options["seed"]).toBe(42);
    expect(options["topN"]).toBe(10);
  });
});

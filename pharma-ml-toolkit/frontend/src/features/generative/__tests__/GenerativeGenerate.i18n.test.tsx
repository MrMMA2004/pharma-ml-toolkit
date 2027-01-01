import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";
import type { PriorView, SampleResponse } from "@/services/generative/client";
import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r550 — the Generate stage lane, the thirty-rounds
 * firing continuing, the Generative page-body's first lane) — the
 * stage's own chrome rides the live locale through the
 * ``generativeGenerate`` branch across the FOUR method bodies: the
 * prior-sample pair (the train button with its busy label and route
 * note, the job relay's result label, the loss-curve honest notes,
 * the no-prior empty state, the five sample knobs with their
 * schema-anchored explanations, the sample button with its busy label
 * and route note, the SELFIES working-set suffix, and the round-trip
 * accounting template), the RL lane (the prior select with the
 * engine's-own option, the four knobs, the run pair, the route note,
 * the job relay's result label, the verdict title, and the step-curve
 * title), the MCTS lane (the tree-policy select with the shared
 * engine's-own option, the prefix label with its placeholder, the
 * tree-policy rule label, the three knobs, the run pair, the route
 * note, the result label, the verdict title, and the step-curve
 * title), the GA lane (the run pair, the route note, the result label,
 * the progress pending note, and the verdict title), and the shared
 * working-set template — while every VALUE stays machine: the routes
 * (POST /api/v1/generative/rnn/train, /rnn/sample, /rl-optimize,
 * /mcts-optimize, /optimize), the engine names (SmilesRnn.train_prior,
 * REINVENT-style, ChemTSv2-style, GeneticOptimizer, UCT/PUCT,
 * DEFAULT_CORPUS), the request vocabulary (top_k, temperature,
 * training.metrics, iteration.update), the measured report lines (the
 * trained-prior card, the sampled/unique/temperature/top_k line, the
 * verdict descriptions, the iteration telemetry), the table headers
 * mirroring the backend's top-row fields, the select options
 * (UCT (v2)/PUCT (v1)), the prior registry's own option text, and the
 * chart instrumentation (trace names, hovertemplates, axis titles, aria
 * labels) — so only the chrome localizes.
 *
 * PROVENANCE (the honest split of r550): the ride (the Generate stage
 * region of GenerativePage.tsx), this twin, and the staged en/fa
 * ``generativeGenerate`` branches were authored together by the r550
 * wave-1 session; the main session lands the staged dictionaries and
 * verifies tsc/vitest after the wave merges. The English values are
 * byte-identical to the stage's pre-flight literals (the JSX
 * ``&apos;`` entity normalized to the rendered apostrophe); the
 * Persian is a real translation under the flight-1 rules (POST
 * /api/v1/…, REINVENT-style, ChemTSv2-style, GeneticOptimizer,
 * DEFAULT_CORPUS, SELFIES, SMILES, MCTS, RL, training.metrics,
 * iteration.update stay Latin inside the Persian prose). Services are
 * mocked at the network boundary only; the page, its state machines,
 * the REAL parsers (spread from the actual generative module), and
 * the DOM are the real ones. The stage nav rides the shared
 * genStageNav helpers (the number-prefixed nav button, the way a user
 * drives the shell).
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
  rlOptimize: vi.fn(),
  mctsOptimize: vi.fn(),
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
      rlOptimize: generativeMocks.rlOptimize,
      mctsOptimize: generativeMocks.mctsOptimize,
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
  PlotlyFigure: (props: {
    readonly data: readonly Record<string, unknown>[];
    readonly ariaLabel: string;
  }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

/** The backend's own prior registry row (the session prior the RL /
 *  MCTS selects list verbatim). */
const REGISTRY_PRIOR: PriorView = {
  prior_id: "prior-000550",
  name: "smiles-prior",
  kind: "SmilesRnn",
  params: {},
  n_train_smiles: 10,
  n_epochs: 8,
  final_loss: 0.7391,
  losses: [0.9, 0.5],
  corpus_source: { source: "inline", n: 10 },
  representation: "smiles",
  created_at: "2026-12-02T00:00:00Z",
  sample_url: "/api/v1/generative/priors/prior-000550/sample",
};

/** The train lane's job-relayed answer (the parsed prior the sample
 *  knobs open over). */
const TRAINED_PRIOR: PriorView = {
  ...REGISTRY_PRIOR,
  n_train_smiles: 5,
  losses: [1.2, 0.98],
  corpus_source: { source: "inline", n: 5 },
};

/** The sample lane's answer: the SELFIES working set with the honest
 *  round-trip accounting (raw == decoded + rejected). */
const SAMPLE_RESULT: SampleResponse = {
  prior_id: "prior-000550",
  n_requested: 20,
  n_sampled: 20,
  unique: 5,
  samples: ["CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"],
  representation: "selfies",
  roundtrip: { n_raw: 20, n_decoded: 16, n_rejected: 4, rejected: [] },
  params: { temperature: 1, top_k: null, seed: null, max_length: 120 },
};

/** The RL lane's job-relayed answer (the REINVENT-style optimization
 *  view, raw snake_case — the REAL parseRlOptimizeView narrows it). */
const RL_RESULT_RAW = {
  mode: "sync",
  optimization: {
    best: "Clc1ccccc1",
    best_score: 0.483,
    iterations: 6,
    history: [
      { iteration: 0, best_score: 0.396, mean_score: 0.025 },
      { iteration: 1, best_score: 0.483, mean_score: 0.08 },
      { iteration: 2, best_score: 0.483, mean_score: 0.11 },
    ],
    metadata: {},
    top: [
      { smiles: "Clc1ccccc1", score: 0.483, breakdown: { qed: 0.483 } },
      { smiles: "CCO", score: 0.41, breakdown: { qed: 0.41 } },
    ],
  },
  prior: null,
  note: "the REINVENT-style run over the REAL engine",
};

/** The MCTS lane's job-relayed answer (the ChemTSv2-style tree search
 *  view, raw snake_case — the REAL parseMctsOptimizeView narrows it). */
const MCTS_RESULT_RAW = {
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

/** The GA lane's job-relayed answer (the GeneticOptimizer evolution
 *  view, raw snake_case — the REAL parseOptimizeResult narrows it). */
const GA_RESULT_RAW = {
  optimization: {
    best: "CC(C)Cc1ccc(O)cc1",
    best_score: 0.62,
    generations: 20,
    history: [],
    metadata: { method: "ga" },
    top: [
      { smiles: "CC(C)Cc1ccc(O)cc1", score: 0.62, breakdown: { qed: 0.62 } },
      { smiles: "CCO", score: 0.55, breakdown: { qed: 0.55 } },
    ],
  },
};

/** The inline corpus the page ships by default (the train button's
 *  own arming — corpusSource "inline" from the ≥ 5 rule). */
const INLINE_CORPUS = ["CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"];

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  generativeMocks.objectives.mockResolvedValue({
    objectives: [
      { kind: "qed", class: "QedObjective", params: {}, description: "quantified drug-likeness (0..1, higher better)" },
    ],
  });
  generativeMocks.priors.mockResolvedValue({ priors: [REGISTRY_PRIOR] });
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockResolvedValue(null);
  jobsMocks.result.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Arm the prior-sample lane the way a user does: the default method
 *  (prior-sample is the shipped selection) straight to the Generate
 *  stage. */
async function openPriorSampleLane(): Promise<void> {
  await renderAtStage("Generate");
  await waitFor(() => {
    expect(generativeMocks.objectives).toHaveBeenCalled();
    expect(generativeMocks.priors).toHaveBeenCalled();
  });
}

/** Open one of the three optimize lanes: click the method card (the
 *  select-method stage's own registry titles stay machine there), then
 *  the Generate nav. */
async function openMethodLane(cardTitle: string): Promise<void> {
  await renderAtStage("Select Generation Method");
  const card = await screen.findByRole("heading", { name: cardTitle });
  await userEvent.click(card.closest("div")!);
  await gotoStage("Generate");
  await waitFor(() => {
    expect(generativeMocks.objectives).toHaveBeenCalled();
  });
}

describe("the Generate stage lane under the live locale (phase 6 r550)", () => {
  it("renders the prior-sample chrome from the dictionary with the idle train pair armed", async () => {
    await openPriorSampleLane();

    // the chrome rides the dictionary (the English values are the
    // pre-flight literals verbatim); the inline default corpus (5
    // SMILES) keeps the train pair armed
    const button = screen.getByRole("button", {
      name: en.generativeGenerate.trainPriorButton,
    });
    expect(button).toBeEnabled();
    expect(screen.getByText(en.generativeGenerate.trainRouteNote)).toBeInTheDocument();
    // no prior yet — the empty state rides the dictionary
    expect(screen.getByText(en.generativeGenerate.noPriorEmptyState)).toBeInTheDocument();
    // the sample lane stays closed behind the trained prior
    expect(
      screen.queryByLabelText(en.generativeGenerate.sampleCountLabel),
    ).not.toBeInTheDocument();
    // no request yet — the lane never fires un-armed
    expect(generativeMocks.trainPrior).not.toHaveBeenCalled();
    expect(generativeMocks.sample).not.toHaveBeenCalled();
  });

  it("drives the prior-sample pair: the machine report renders under the dictionary templates", async () => {
    generativeMocks.trainPrior.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-r550-prior",
        operation: "generative.rnn.train",
        category: "generative-ai",
        state: "RUNNING",
        progress: 0,
        stage: "queued",
        error: null,
        created_at: "2026-12-02T00:00:00Z",
        started_at: "2026-12-02T00:00:01Z",
        finished_at: null,
        configuration: {},
        result_ready: false,
      },
    });
    jobsMocks.result.mockResolvedValue({ result: { prior: TRAINED_PRIOR } });
    jobState.snapshots["job-r550-prior"] = {
      view: {
        job_id: "job-r550-prior",
        operation: "generative.rnn.train",
        category: "generative-ai",
        state: "COMPLETED",
        progress: 100,
        stage: "done",
        error: null,
        created_at: "2026-12-02T00:00:00Z",
        started_at: "2026-12-02T00:00:01Z",
        finished_at: "2026-12-02T00:00:10Z",
        configuration: {},
        result_ready: true,
      },
    };
    generativeMocks.sample.mockResolvedValue(SAMPLE_RESULT);
    await openPriorSampleLane();

    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeGenerate.trainPriorButton,
      }),
    );
    // the request rides the backend's own PriorTrainRequest shape —
    // the inline corpus, the page's own prior-name default
    await waitFor(() => {
      expect(generativeMocks.trainPrior).toHaveBeenCalledWith({
        smiles: INLINE_CORPUS,
        datasetId: null,
        column: null,
        name: "smiles-prior",
        embeddingDim: 48,
        hiddenDim: 96,
        nLayers: 1,
        epochs: 8,
        batchSize: 32,
        lr: 0.005,
        gradClip: 5,
        seed: 42,
        representation: "smiles",
      });
    });

    // the job relay's result label rides the dictionary; the
    // pending-metrics note rides it too (no training.metrics envelope
    // arrived over the mocked stream)
    expect(
      await screen.findByText(en.generativeGenerate.priorResultLabel, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeGenerate.trainingMetricsPendingNote),
    ).toBeInTheDocument();

    // the trained prior's card opens: the machine name + the machine
    // measured description line (the backend's own values verbatim)
    expect(await screen.findByText("smiles-prior")).toBeInTheDocument();
    expect(
      screen.getByText(
        "prior-000550 · 5 training SMILES · 8 epochs · final loss 0.7391 · corpus inline",
      ),
    ).toBeInTheDocument();

    // the five sample knobs ride the dictionary with their machine
    // defaults (top_k and seed empty IS off / random)
    expect(
      screen.getByLabelText(en.generativeGenerate.sampleCountLabel),
    ).toHaveValue("20");
    expect(
      screen.getByLabelText(en.generativeGenerate.temperatureLabel),
    ).toHaveValue("1");
    expect(screen.getByLabelText(en.generativeGenerate.topKLabel)).toHaveValue("");
    expect(
      screen.getByLabelText(en.generativeGenerate.sampleSeedLabel),
    ).toHaveValue("");
    expect(
      screen.getByLabelText(en.generativeGenerate.maxLengthLabel),
    ).toHaveValue("120");
    // the schema-anchored explanations ride the dictionary (the
    // component's own range/default tails stay machine)
    expect(
      screen.getByText(en.generativeGenerate.sampleCountExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeGenerate.temperatureExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeGenerate.topKExplanation, { exact: false }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeGenerate.sampleSeedExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeGenerate.maxLengthExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    // the empty state is gone — the trained prior replaced it
    expect(
      screen.queryByText(en.generativeGenerate.noPriorEmptyState),
    ).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeGenerate.sampleMoleculesButton,
      }),
    );
    // the request rides the backend's own SampleRequest shape
    await waitFor(() => {
      expect(generativeMocks.sample).toHaveBeenCalledWith({
        priorId: "prior-000550",
        n: 20,
        temperature: 1,
        topK: null,
        seed: null,
        maxLength: 120,
      });
    });

    // the sampled telemetry line stays machine (the request-vocabulary
    // echoes and the em-dash null readouts), with the SELFIES suffix
    // riding the dictionary
    expect(
      screen.getByText(/20 sampled · 5 unique · temperature 1 · top_k —/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/SELFIES genomes decoded for the working set/),
    ).toBeInTheDocument();
    // the honest round-trip accounting rides the dictionary template
    // with the machine counts
    expect(
      screen.getByText(
        fmtN(en.generativeGenerate.roundtripTemplate, ["16", "20", "4"]),
      ),
    ).toBeInTheDocument();
    // the samples themselves stay machine, verbatim
    expect(screen.getByText("CCO")).toBeInTheDocument();
    expect(screen.getByText("CC(C)Cc1ccc(O)cc1")).toBeInTheDocument();
    // the working-set pointer rides the dictionary template with the
    // machine working-set label
    expect(
      screen.getByText(
        fmt(
          en.generativeGenerate.workingSetTemplate,
          "20 sampled SMILES off smiles-prior (sync lane)",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("rides the busy label from the dictionary while the prior trains", async () => {
    generativeMocks.trainPrior.mockImplementation(
      () => new Promise(() => undefined),
    );
    await openPriorSampleLane();
    const button = screen.getByRole("button", {
      name: en.generativeGenerate.trainPriorButton,
    });

    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(screen.getByText(en.generativeGenerate.trainingBusyLabel)).toBeInTheDocument();
    expect(button).toBeDisabled();
    // no card yet — the machine payload has not landed
    expect(screen.queryByText("smiles-prior")).not.toBeInTheDocument();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    generativeMocks.trainPrior.mockRejectedValue(
      new Error("rnn train failed: engine offline"),
    );
    await openPriorSampleLane();
    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeGenerate.trainPriorButton,
      }),
    );

    // the backend's own error string stays machine, verbatim
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Request failed: rnn train failed: engine offline");
    expect(screen.getByText("rnn train failed: engine offline")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    generativeMocks.trainPrior.mockResolvedValue({
      mode: "sync",
      prior: TRAINED_PRIOR,
    });
    generativeMocks.sample.mockResolvedValue(SAMPLE_RESULT);
    await openPriorSampleLane();
    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeGenerate.trainPriorButton,
      }),
    );
    await waitFor(() => {
      expect(screen.getByText("smiles-prior")).toBeInTheDocument();
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeGenerate.sampleMoleculesButton,
      }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(/20 sampled · 5 unique · temperature 1/),
      ).toBeInTheDocument();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(
      screen.getByRole("button", { name: fa.generativeGenerate.trainPriorButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fa.generativeGenerate.sampleMoleculesButton,
      }),
    ).toBeInTheDocument();
    // the route notes ride the Persian with the machine route tokens
    // kept Latin inside the Persian prose
    expect(screen.getByText(fa.generativeGenerate.trainRouteNote)).toBeInTheDocument();
    expect(screen.getByText(fa.generativeGenerate.sampleRouteNote)).toBeInTheDocument();
    // the five knobs ride the Persian labels + explanations
    expect(
      screen.getByLabelText(fa.generativeGenerate.sampleCountLabel),
    ).toHaveValue("20");
    expect(
      screen.getByLabelText(fa.generativeGenerate.temperatureLabel),
    ).toHaveValue("1");
    expect(screen.getByLabelText(fa.generativeGenerate.topKLabel)).toHaveValue("");
    expect(
      screen.getByText(fa.generativeGenerate.sampleCountExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    // the round-trip accounting rides the Persian template with the
    // machine counts
    expect(
      screen.getByText(fmtN(fa.generativeGenerate.roundtripTemplate, ["16", "20", "4"])),
    ).toBeInTheDocument();
    // the working-set template rides the Persian with the machine label
    expect(
      screen.getByText(
        fmt(
          fa.generativeGenerate.workingSetTemplate,
          "20 sampled SMILES off smiles-prior (sync lane)",
        ),
      ),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByRole("button", {
        name: en.generativeGenerate.trainPriorButton,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeGenerate.sampleCountLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.generativeGenerate.trainRouteNote),
    ).not.toBeInTheDocument();
    // every VALUE stays machine: the prior's own name + measured
    // description, the sampled telemetry line, the SELFIES suffix's
    // machine token, and the sample strings survive the switch
    expect(screen.getByText("smiles-prior")).toBeInTheDocument();
    expect(
      screen.getByText(
        "prior-000550 · 5 training SMILES · 8 epochs · final loss 0.7391 · corpus inline",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/20 sampled · 5 unique · temperature 1 · top_k —/),
    ).toBeInTheDocument();
    expect(screen.getByText("CCO")).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the RL lane: the payload pin, the job relay, and the machine verdict", async () => {
    await openMethodLane("RL optimization (REINVENT-style)");

    // the prior select's visible label rides the dictionary; the
    // accessible name stays the machine aria-label
    expect(screen.getByText(en.generativeGenerate.priorSelectLabel)).toBeInTheDocument();
    const priorSelect = screen.getByLabelText("the RL lane's prior");
    // the engine's-own option rides the dictionary (DEFAULT_CORPUS
    // stays Latin inside); the registry option stays machine
    expect(
      within(priorSelect).getByText(en.generativeGenerate.engineOwnPriorOption),
    ).toBeInTheDocument();
    expect(within(priorSelect).getByText("smiles-prior · 10 SMILES")).toBeInTheDocument();
    // the four RL knobs ride the dictionary with their machine
    // defaults and schema-anchored explanations
    expect(
      screen.getByLabelText(en.generativeGenerate.rlIterationsLabel),
    ).toHaveValue("30");
    expect(
      screen.getByLabelText(en.generativeGenerate.rlBatchSizeLabel),
    ).toHaveValue("32");
    expect(screen.getByLabelText(en.generativeGenerate.rlSeedLabel)).toHaveValue("42");
    expect(screen.getByLabelText(en.generativeGenerate.rlTopNLabel)).toHaveValue("20");
    expect(
      screen.getByText(en.generativeGenerate.rlIterationsExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    // the run pair + the route note ride the dictionary
    expect(
      screen.getByRole("button", { name: en.generativeGenerate.runRlButton }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.generativeGenerate.rlRouteNote)).toBeInTheDocument();

    generativeMocks.rlOptimize.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-r550-rl",
        operation: "generative.rl-optimize",
        category: "generative-ai",
        state: "RUNNING",
        progress: 0,
        stage: "queued",
        error: null,
        created_at: "2026-12-02T00:00:00Z",
        started_at: "2026-12-02T00:00:01Z",
        finished_at: null,
        configuration: {},
        result_ready: false,
      },
    });
    jobsMocks.result.mockResolvedValue({ result: RL_RESULT_RAW });
    jobState.snapshots["job-r550-rl"] = {
      view: {
        job_id: "job-r550-rl",
        operation: "generative.rl-optimize",
        category: "generative-ai",
        state: "COMPLETED",
        progress: 100,
        stage: "done",
        error: null,
        created_at: "2026-12-02T00:00:00Z",
        started_at: "2026-12-02T00:00:01Z",
        finished_at: "2026-12-02T00:00:10Z",
        configuration: {},
        result_ready: true,
      },
    };

    await userEvent.click(
      screen.getByRole("button", { name: en.generativeGenerate.runRlButton }),
    );
    // the request rides the backend's own RlOptimizeRequest shape —
    // the engine's-own on-the-fly prior (no prior id) and the page's
    // own fixed hyperparameters
    await waitFor(() => {
      expect(generativeMocks.rlOptimize).toHaveBeenCalledWith(
        expect.objectContaining({
          objective: { kind: "qed" },
          priorId: null,
          // trued r785: the inline corpus (the page's built-in seed
          // SMILES) rides the RL request since the representation
          // absorption; the on-the-fly prior stays engine-side
          smiles: ["CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"],
          iterations: 30,
          batchSize: 32,
          seed: 42,
          topN: 20,
          mode: "job",
        }),
      );
    });

    // the job relay's result label rides the dictionary
    expect(
      await screen.findByText(en.generativeGenerate.rlResultLabel, {
        exact: false,
      }),
    ).toBeInTheDocument();
    // the verdict card: the title + the step-curve title ride the
    // dictionary; the measured description line stays machine (the
    // four-decimal score honesty)
    expect(
      await screen.findByText(en.generativeGenerate.rlVerdictTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "best Clc1ccccc1 · score 0.4830 · 6 iterations · 2 ranked molecules",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeGenerate.rlStepCurveTitle),
    ).toBeInTheDocument();
    // the verdict table's headers mirror the backend's top-row fields
    // — machine, verbatim
    const table = screen.getByRole("table");
    for (const header of ["#", "SMILES", "score", "breakdown"]) {
      expect(within(table).getByText(header)).toBeInTheDocument();
    }
    // the machine rows render verbatim (the four-decimal scores + the
    // breakdown echo)
    expect(within(table).getByText("Clc1ccccc1")).toBeInTheDocument();
    expect(within(table).getByText("0.4830")).toBeInTheDocument();
    expect(within(table).getByText("qed=0.4830")).toBeInTheDocument();
    // the chart's instrumentation stays machine (the aria label and
    // the trace names never localize)
    expect(
      screen
        .getAllByTestId("plotly-stub")
        .filter(
          (node) =>
            node.getAttribute("data-aria-label") ===
            "the RL run's per-iteration step curve",
        ),
    ).toHaveLength(1);
    // the working-set pointer rides the dictionary template with the
    // machine label the RL relay composed
    expect(
      screen.getByText(
        fmt(en.generativeGenerate.workingSetTemplate, "the RL run's top 2 molecules"),
      ),
    ).toBeInTheDocument();
  });

  it("drives the MCTS lane in Persian from the start: the tree policy, the prefix, the verdict", async () => {
    await renderAtStage("Select Generation Method");
    const mctsCard = await screen.findByRole("heading", {
      name: "MCTS designer (ChemTSv2-style)",
    });
    await userEvent.click(mctsCard.closest("div")!);
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(fa.stageVocabulary["generative-ai"].generate.label);

    // the tree-policy select's visible label rides the Persian; the
    // accessible name follows the locale too (the r562-591 aria
    // long-tail class)
    expect(screen.getByText(fa.generativeGenerate.treePolicyLabel)).toBeInTheDocument();
    const priorSelect = screen.getByLabelText(
      fa.generativeGenerate.mctsPriorAria,
    );
    expect(
      within(priorSelect).getByText(fa.generativeGenerate.engineOwnPriorOption),
    ).toBeInTheDocument();
    expect(within(priorSelect).getByText("smiles-prior · 10 SMILES")).toBeInTheDocument();
    // the prefix label + placeholder ride the Persian (the SMILES
    // example token stays Latin inside)
    expect(screen.getByText(fa.generativeGenerate.prefixLabel)).toBeInTheDocument();
    const prefixInput = screen.getByLabelText(fa.generativeGenerate.mctsPrefixAria);
    expect(prefixInput).toHaveAttribute(
      "placeholder",
      fa.generativeGenerate.prefixPlaceholder,
    );
    // the tree-policy rule select rides the Persian label; its options
    // stay the engine's own machine vocabulary
    expect(screen.getByText(fa.generativeGenerate.treePolicyRuleLabel)).toBeInTheDocument();
    const ruleSelect = screen.getByLabelText(fa.generativeGenerate.mctsTreePolicyRuleAria);
    expect(within(ruleSelect).getByText("UCT (v2)")).toBeInTheDocument();
    expect(within(ruleSelect).getByText("PUCT (v1)")).toBeInTheDocument();
    // the three knobs ride the Persian labels
    expect(
      screen.getByLabelText(fa.generativeGenerate.mctsCyclesLabel),
    ).toHaveValue("16");
    expect(screen.getByLabelText(fa.generativeGenerate.mctsSeedLabel)).toHaveValue("42");
    expect(screen.getByLabelText(fa.generativeGenerate.mctsTopNLabel)).toHaveValue("20");
    // the route note rides the Persian (the route + engine names stay
    // Latin inside the Persian prose)
    expect(screen.getByText(fa.generativeGenerate.mctsRouteNote)).toBeInTheDocument();

    // the extension mode: root the tree at a real prefix
    await userEvent.type(prefixInput, "CC(=O)O");

    generativeMocks.mctsOptimize.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-r550-mcts",
        operation: "generative.mcts-optimize",
        category: "generative-ai",
        state: "RUNNING",
        progress: 0,
        stage: "queued",
        error: null,
        created_at: "2026-12-02T00:00:00Z",
        started_at: "2026-12-02T00:00:01Z",
        finished_at: null,
        configuration: {},
        result_ready: false,
      },
    });
    jobsMocks.result.mockResolvedValue({ result: MCTS_RESULT_RAW });
    jobState.snapshots["job-r550-mcts"] = {
      view: {
        job_id: "job-r550-mcts",
        operation: "generative.mcts-optimize",
        category: "generative-ai",
        state: "COMPLETED",
        progress: 100,
        stage: "done",
        error: null,
        created_at: "2026-12-02T00:00:00Z",
        started_at: "2026-12-02T00:00:01Z",
        finished_at: "2026-12-02T00:00:10Z",
        configuration: {},
        result_ready: true,
      },
    };

    await userEvent.click(
      screen.getByRole("button", {
        name: fa.generativeGenerate.runTreeSearchButton,
      }),
    );
    // the request rides the backend's own MctsOptimizeRequest shape
    // (the uct default, the extension prefix, the machine knobs)
    await waitFor(() => {
      expect(generativeMocks.mctsOptimize).toHaveBeenCalledWith(
        expect.objectContaining({
          objective: { kind: "qed" },
          priorId: null,
          prefix: "CC(=O)O",
          iterations: 16,
          treePolicy: "uct",
          seed: 42,
          topN: 20,
          mode: "job",
        }),
      );
    });

    // the Persian verdict card: the title + the step-curve title ride
    // the dictionary; the measured description stays machine
    expect(
      await screen.findByText(fa.generativeGenerate.mctsVerdictTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "best Clc1ccccc1 · score 0.4830 · 6 cycles · 2 ranked molecules · 60 tree nodes",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeGenerate.mctsStepCurveTitle),
    ).toBeInTheDocument();
    // the machine table headers + rows render verbatim under the
    // Persian chrome
    const table = screen.getByRole("table");
    for (const header of ["#", "SMILES", "score", "breakdown"]) {
      expect(within(table).getByText(header)).toBeInTheDocument();
    }
    expect(within(table).getByText("Clc1ccccc1")).toBeInTheDocument();
    // the chart's aria label stays machine
    expect(
      screen
        .getAllByTestId("plotly-stub")
        .filter(
          (node) =>
            node.getAttribute("data-aria-label") ===
            "the MCTS run's per-cycle step curve",
        ),
    ).toHaveLength(1);
    // the working-set pointer rides the Persian template with the
    // machine label the MCTS relay composed
    expect(
      screen.getByText(
        fmt(
          fa.generativeGenerate.workingSetTemplate,
          "the MCTS run's top 2 molecules",
        ),
      ),
    ).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.generativeGenerate.mctsRouteNote),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.generativeGenerate.runTreeSearchButton,
      }),
    ).not.toBeInTheDocument();
  });

  it("drives the GA lane: the route note, the progress note, and the machine verdict", async () => {
    await openMethodLane("Genetic optimization");

    // the run pair + the route note ride the dictionary
    expect(
      screen.getByRole("button", { name: en.generativeGenerate.runEvolutionButton }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.generativeGenerate.gaRouteNote)).toBeInTheDocument();
    // the progress note is absent until the job lands
    expect(
      screen.queryByText(en.generativeGenerate.gaProgressPendingNote),
    ).not.toBeInTheDocument();

    generativeMocks.optimize.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-r550-ga",
        operation: "generative.optimize",
        category: "generative-ai",
        state: "RUNNING",
        progress: 0,
        stage: "queued",
        error: null,
        created_at: "2026-12-02T00:00:00Z",
        started_at: "2026-12-02T00:00:01Z",
        finished_at: null,
        configuration: {},
        result_ready: false,
      },
    });
    jobsMocks.result.mockResolvedValue({ result: GA_RESULT_RAW });
    jobState.snapshots["job-r550-ga"] = {
      view: {
        job_id: "job-r550-ga",
        operation: "generative.optimize",
        category: "generative-ai",
        state: "COMPLETED",
        progress: 100,
        stage: "done",
        error: null,
        created_at: "2026-12-02T00:00:00Z",
        started_at: "2026-12-02T00:00:01Z",
        finished_at: "2026-12-02T00:00:10Z",
        configuration: {},
        result_ready: true,
      },
    };

    await userEvent.click(
      screen.getByRole("button", { name: en.generativeGenerate.runEvolutionButton }),
    );
    // the request rides the backend's own OptimizeRequest shape — the
    // inline seed corpus rides the objective spec
    await waitFor(() => {
      expect(generativeMocks.optimize).toHaveBeenCalledWith(
        expect.objectContaining({
          objective: { kind: "qed" },
          seedSmiles: INLINE_CORPUS,
          populationSize: 64,
          generations: 20,
          seed: 42,
          topN: 10,
          representation: "smiles",
        }),
      );
    });

    // the job relay's result label + the progress pending note ride
    // the dictionary (no iteration.update envelope arrived yet)
    expect(
      await screen.findByText(en.generativeGenerate.gaResultLabel, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeGenerate.gaProgressPendingNote),
    ).toBeInTheDocument();
    // the verdict card: the title rides the dictionary; the measured
    // description line stays machine
    expect(
      await screen.findByText(en.generativeGenerate.gaVerdictTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "best CC(C)Cc1ccc(O)cc1 · score 0.6200 · 20 generations · 2 ranked molecules",
      ),
    ).toBeInTheDocument();
    // the GA table's headers ride the backend's top-row fields —
    // machine, verbatim
    const table = screen.getByRole("table");
    for (const header of ["SMILES", "Score", "Breakdown"]) {
      expect(within(table).getByText(header)).toBeInTheDocument();
    }
    expect(within(table).getByText("CC(C)Cc1ccc(O)cc1")).toBeInTheDocument();
    // the working-set pointer rides the dictionary template
    expect(
      screen.getByText(
        fmt(
          en.generativeGenerate.workingSetTemplate,
          "the evolution's top 2 molecules",
        ),
      ),
    ).toBeInTheDocument();
  });
});

describe("the r550 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.generativeGenerate).sort()).toEqual(
      Object.keys(en.generativeGenerate).sort(),
    );
    expect(Object.keys(en.generativeGenerate)).toHaveLength(65);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // normalized to the rendered characters)
    expect(en.generativeGenerate.trainPriorButton).toBe("Train prior");
    expect(en.generativeGenerate.trainingBusyLabel).toBe("training…");
    expect(en.generativeGenerate.submittingLabel).toBe("submitting…");
    expect(en.generativeGenerate.runRlButton).toBe("Run the RL optimization");
    expect(en.generativeGenerate.runTreeSearchButton).toBe("Run the tree search");
    expect(en.generativeGenerate.runEvolutionButton).toBe("Run evolution");
    expect(en.generativeGenerate.engineOwnPriorOption).toBe(
      "the engine's own (on-the-fly, DEFAULT_CORPUS)",
    );
    expect(en.generativeGenerate.roundtripTemplate).toBe(
      "round-trip: {0}/{1} genomes decoded · {2} rejected (the honest accounting — a genome that fails to decode, or decodes to a molecule RDKit refuses, is counted, never silently dropped)",
    );
    expect(en.generativeGenerate.workingSetTemplate).toBe(
      "Working set: {0} — continue to Validate below.",
    );
    expect(en.generativeGenerate.rlRouteNote).toBe(
      "POST /api/v1/generative/rl-optimize (job mode) — the REAL REINVENT-style engine: the policy-gradient fine-tuning of the prior against the objective spec, with the prior-drift anchor and the experience-replay buffer; cancellation lands BETWEEN iterations (the population-route precedent).",
    );
    expect(en.generativeGenerate.noPriorEmptyState).toBe(
      "Train a prior above (or select one from the session registry in the Configure stage) — the sample lane opens with the registered prior view.",
    );

    // the machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.generativeGenerate.trainRouteNote).toContain("POST /api/v1/generative/rnn/train");
    expect(fa.generativeGenerate.trainRouteNote).toContain("SmilesRnn.train_prior");
    expect(fa.generativeGenerate.sampleRouteNote).toContain("POST /api/v1/generative/rnn/sample");
    expect(fa.generativeGenerate.rlRouteNote).toContain("POST /api/v1/generative/rl-optimize");
    expect(fa.generativeGenerate.rlRouteNote).toContain("REINVENT-style");
    expect(fa.generativeGenerate.mctsRouteNote).toContain("POST /api/v1/generative/mcts-optimize");
    expect(fa.generativeGenerate.mctsRouteNote).toContain("ChemTSv2-style");
    expect(fa.generativeGenerate.mctsRouteNote).toContain("UCB1/PUCT");
    expect(fa.generativeGenerate.gaRouteNote).toContain("POST /api/v1/generative/optimize");
    expect(fa.generativeGenerate.gaRouteNote).toContain("GeneticOptimizer");
    expect(fa.generativeGenerate.engineOwnPriorOption).toContain("DEFAULT_CORPUS");
    expect(fa.generativeGenerate.selfiesWorkingSetSuffix).toContain("SELFIES");
    expect(fa.generativeGenerate.selfiesWorkingSetSuffix).toContain(" · ");
    expect(fa.generativeGenerate.maxLengthExplanation).toContain("SMILES");
    expect(fa.generativeGenerate.roundtripTemplate).toContain("RDKit");
    expect(fa.generativeGenerate.roundtripTemplate).toContain("{0}/{1}");
    expect(fa.generativeGenerate.trainingMetricsPendingNote).toContain("training.metrics");
    expect(fa.generativeGenerate.gaProgressPendingNote).toContain("iteration.update");
    expect(fa.generativeGenerate.workingSetTemplate).toContain("{0}");
    expect(fa.generativeGenerate.mctsCyclesLabel).toContain("MCTS");
    expect(fa.generativeGenerate.rlIterationsLabel).toContain("RL");

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.generativeGenerate)) {
      expect(
        fa.generativeGenerate[key as keyof typeof fa.generativeGenerate],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the shared busy label)
    expect(fa.generativeGenerate.submittingLabel).toBe("در حالِ ارسال…");
  });
});

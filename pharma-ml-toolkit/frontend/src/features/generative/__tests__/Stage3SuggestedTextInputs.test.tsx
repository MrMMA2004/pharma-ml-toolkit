import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";

/**
 * part25 Phase 11 item 66 — stage 3's two TEXT controls ride the
 * suggested-TEXT twin (SuggestedTextValueInput), as a user flow over
 * the real page mount:
 *
 *   the prior lane   — the "name" field: the three conventional
 *                      prior labels ride as suggestions (the default
 *                      carries the badge), the field stays freely
 *                      typeable, and a picked name rides the train
 *                      request under the SAME wire key;
 *   the optimize lane — the objective-spec params: the registry's
 *                      own example value rides as the single
 *                      suggestion with an identical placeholder (an
 *                      honestly null example offers nothing — the
 *                      chevron stays disabled, never a fabricated
 *                      "null" string); a picked + typed param rides
 *                      the optimize request's objective spec.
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
  prior_id: "prior-stage3-text",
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
      {
        kind: "qed",
        class: "QedObjective",
        params: {},
        description: "quantified drug-likeness (0..1, higher better)",
      },
      {
        kind: "similarity",
        class: "SimilarityObjective",
        params: { seed_smiles: null, radius: 2, n_bits: 2048 },
        description: "Tanimoto similarity to a seed molecule",
      },
    ],
  });
  generativeMocks.priors.mockResolvedValue({ priors: [] });
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockResolvedValue(null);
});

describe("part25 Phase 11 item 66 — stage 3's suggested TEXT inputs", () => {
  it("renders the prior name as the suggested-text twin and rides the picked name through the train request", async () => {
    generativeMocks.trainPrior.mockResolvedValue({
      mode: "sync",
      prior: PRIOR_VIEW,
    });
    await renderAtStage("Configure Constraints/Objectives");

    // the prior card is the default method's configure lane
    await screen.findByRole("heading", {
      name: "Prior architecture + training",
    });

    // the name field renders as the suggested-text component: the
    // honest explanation with the default folded in, freely typeable
    const nameField = screen.getByLabelText("name");
    expect(nameField).toHaveValue("smiles-prior");
    expect(screen.getByText(/· default smiles-prior/)).toBeInTheDocument();

    // the chevron opens the list; the current value's option is
    // aria-selected and the default carries the badge
    await userEvent.click(
      screen.getByRole("button", { name: "name: show suggested values" }),
    );
    const list = screen.getByRole("listbox", {
      name: "name suggested values",
    });
    const current = within(list).getByRole("option", {
      name: /smiles-prior\(default\)/,
    });
    expect(current.getAttribute("aria-selected")).toBe("true");
    expect(within(list).getByRole("option", { name: "qed-prior" })).toBeInTheDocument();

    // picking selfies-prior updates the field (the suggestions never
    // constrain it — the input stays freely typeable)
    await userEvent.click(within(list).getByRole("option", { name: "selfies-prior" }));
    expect(nameField).toHaveValue("selfies-prior");

    // the picked name rides the train request; the untouched numeric
    // knobs carry their defaults under the SAME wire keys
    await gotoStage("Generate");
    await userEvent.click(screen.getByRole("button", { name: /Train prior/ }));
    await waitFor(() => {
      expect(generativeMocks.trainPrior).toHaveBeenCalledTimes(1);
    });
    const options = generativeMocks.trainPrior.mock.calls[0]![0] as Record<
      string,
      unknown
    >;
    expect(options["name"]).toBe("selfies-prior");
    expect(options["embeddingDim"]).toBe(48);
    expect(options["epochs"]).toBe(8);
  });

  it("renders the objective-spec params as the suggested-text twin and rides them through the optimize request", async () => {
    await renderAtStage("Select Generation Method");

    // stage 1: select the Genetic optimization method (its configure
    // lane carries the objective spec card)
    const gaCard = await screen.findByRole("heading", {
      name: "Genetic optimization",
    });
    await userEvent.click(gaCard.closest("div")!);
    await gotoStage("Configure Constraints/Objectives");

    // pick the similarity objective (its catalog row carries the
    // three params: seed_smiles null, radius 2, n_bits 2048)
    const kindSelect = screen
      .getByRole("option", { name: "similarity" })
      .closest("select") as HTMLSelectElement;
    await userEvent.selectOptions(kindSelect, "similarity");

    // the params render as the suggested-text twin: the registry's
    // own example rides as the single suggestion; an honestly null
    // example offers nothing (disabled chevron, empty placeholder) —
    // never a fabricated "null" string
    const seedSmiles = screen.getByLabelText("seed_smiles");
    expect(seedSmiles).toHaveAttribute("placeholder", "");
    expect(
      screen.getByRole("button", { name: "seed_smiles: show suggested values" }),
    ).toBeDisabled();
    const radius = screen.getByLabelText("radius");
    expect(radius).toHaveAttribute("placeholder", "2");
    expect(screen.getByText(/e\.g\. 2 · freeform entry/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "n_bits: show suggested values" }),
    ).toBeEnabled();

    // picking the suggested radius + typing a freeform seed SMILES
    await userEvent.click(
      screen.getByRole("button", { name: "radius: show suggested values" }),
    );
    const list = screen.getByRole("listbox", {
      name: "radius suggested values",
    });
    await userEvent.click(within(list).getByRole("option", { name: "2" }));
    expect(radius).toHaveValue("2");
    await userEvent.type(seedSmiles, "CCO");

    // the spec preview carries the picked + typed values verbatim
    expect(screen.getByText(/spec:/)).toHaveTextContent('"kind":"similarity"');
    expect(screen.getByText(/spec:/)).toHaveTextContent('"radius":2');
    expect(screen.getByText(/spec:/)).toHaveTextContent('"seed_smiles":"CCO"');

    // the objective rides the optimize request — the backend's own
    // 422 is the honest validation (no frontend validate prop)
    generativeMocks.optimize.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-stage3-text",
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
    await userEvent.click(screen.getByRole("button", { name: /Run evolution/ }));
    await waitFor(() => {
      expect(generativeMocks.optimize).toHaveBeenCalledTimes(1);
    });
    const options = generativeMocks.optimize.mock.calls[0]![0] as Record<
      string,
      unknown
    >;
    expect(options["objective"]).toMatchObject({
      kind: "similarity",
      radius: 2,
      seed_smiles: "CCO",
    });
  });
});

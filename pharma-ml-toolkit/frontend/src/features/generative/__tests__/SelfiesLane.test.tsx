import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";

/**
 * GEN-5 — the roadmap's row 39: the representation switch as a
 * component-level user flow over the real page mount.
 *
 *   the chips          — the SMILES/SELFIES pair on BOTH configure
 *                        cards (the prior lane's and the evolution
 *                        lane's), one shared state;
 *   the visible reset  — switching to SELFIES resets the structural
 *                        operator modes to the uniform/splice pair the
 *                        codec's symbol-level lane rides (a visible
 *                        change in the selects, never a silent
 *                        server-side coercion);
 *   the passthrough    — the train + optimize requests carry the
 *                        picked representation through the typed
 *                        service layer verbatim;
 *   the round-trip     — the sample answer's honest decode accounting
 *                        (n_decoded/n_raw + the rejected count) renders
 *                        beside the working set for a SELFIES prior.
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
  ganTrain: vi.fn(),
  ganSample: vi.fn(),
  diffusionTrain: vi.fn(),
  diffusionSample: vi.fn(),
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
      ganTrain: generativeMocks.ganTrain,
      ganSample: generativeMocks.ganSample,
      diffusionTrain: generativeMocks.diffusionTrain,
      diffusionSample: generativeMocks.diffusionSample,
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

const SELFIES_PRIOR_VIEW = {
  prior_id: "prior-selfies0001",
  name: "selfies-prior-test",
  kind: "smiles_rnn",
  params: { tokenizer: "selfies" },
  n_train_smiles: 6,
  n_epochs: 2,
  final_loss: 1.25,
  losses: [1.9, 1.25],
  corpus_source: {
    source: "inline",
    n: 6,
    representation: "selfies",
    selfies_encode: { n_input: 6, n_encoded: 6, n_failed: 0, errors: [] },
  },
  representation: "selfies",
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

describe("the GEN-5 representation switch of the Generative workspace", () => {
  it("switches both cards, resets the structural operators visibly, and carries the representation on the wire", async () => {
    await renderAtStage("Select Generation Method");

    // stage 1: select the Genetic optimization method
    const gaCard = await screen.findByRole("heading", {
      name: "Genetic optimization",
    });
    await userEvent.click(gaCard.closest("div")!);
    await gotoStage("Configure Constraints/Objectives");

    // pick the structural pair first (topology + scaffold_hop) so the
    // SELFIES reset is observable in the selects
    const mutationSelect = await screen.findByLabelText("ga mutation mode");
    const crossoverSelect = screen.getByLabelText("ga crossover mode");
    await userEvent.selectOptions(mutationSelect, "topology");
    await userEvent.selectOptions(crossoverSelect, "scaffold_hop");
    expect(mutationSelect).toHaveValue("topology");
    expect(crossoverSelect).toHaveValue("scaffold_hop");

    // the SELFIES chip in the Evolution parameters card (the Card
    // root -- the chips live in the CardContent beside the header)
    const evolutionCard = screen
      .getByRole("heading", { name: "Evolution parameters" })
      .closest("div.rounded-lg") as HTMLElement;
    const selfiesChip = within(evolutionCard).getByRole("button", {
      name: "SELFIES",
    });
    const smilesChip = within(evolutionCard).getByRole("button", {
      name: "SMILES",
    });
    expect(smilesChip).toHaveAttribute("aria-pressed", "true");
    expect(selfiesChip).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(selfiesChip);
    expect(selfiesChip).toHaveAttribute("aria-pressed", "true");

    // the visible reset: the structural modes fell back to the
    // codec's symbol-level pair
    expect(mutationSelect).toHaveValue("uniform");
    expect(crossoverSelect).toHaveValue("splice");

    // the honest hint rides the card
    expect(
      within(evolutionCard).getByText(
        /the evolution runs over SELFIES genomes/i,
      ),
    ).toBeTruthy();

    // run the evolution — the request carries the representation and
    // the reset pair
    generativeMocks.optimize.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-gen5a",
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
    const options = generativeMocks.optimize.mock.calls[0]![0] as {
      representation: string;
      mutationMode: string;
      crossoverMode: string;
    };
    expect(options.representation).toBe("selfies");
    expect(options.mutationMode).toBe("uniform");
    expect(options.crossoverMode).toBe("splice");
  });

  it("trains the SELFIES prior on the wire and renders the sample round-trip accounting", async () => {
    await renderAtStage("Configure Constraints/Objectives");

    // the default method (prior-sample) opens the prior lane; the
    // SELFIES chip on the Prior architecture + training card
    const priorCard = await screen
      .getByRole("heading", { name: "Prior architecture + training" })
      .closest("div.rounded-lg") as HTMLElement;
    const selfiesChip = within(priorCard).getByRole("button", {
      name: "SELFIES",
    });
    await userEvent.click(selfiesChip);
    expect(
      within(priorCard).getByText(/encoded through the SELFIES codec/i),
    ).toBeTruthy();

    // train (sync) — the request carries representation: "selfies"
    generativeMocks.trainPrior.mockResolvedValue({
      mode: "sync",
      prior: SELFIES_PRIOR_VIEW,
    });
    await gotoStage("Generate");
    await userEvent.click(
      screen.getByRole("button", { name: /Train prior/ }),
    );
    await waitFor(() => {
      expect(generativeMocks.trainPrior).toHaveBeenCalledTimes(1);
    });
    const options = generativeMocks.trainPrior.mock.calls[0]![0] as {
      representation: string;
    };
    expect(options.representation).toBe("selfies");

    // the sync lane registers the prior and opens the sample card
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Sample molecules/ }));
    });

    // sample — the honest decode accounting renders beside the
    // working set (18/24 decoded, 6 rejected)
    generativeMocks.sample.mockResolvedValue({
      prior_id: "prior-selfies0001",
      n_requested: 24,
      n_sampled: 18,
      unique: 17,
      samples: ["CCO", "CCN", "c1ccccc1O"],
      representation: "selfies",
      roundtrip: {
        n_raw: 24,
        n_decoded: 18,
        n_rejected: 6,
        rejected: ["[C][C][O][#F]"],
      },
      params: {
        temperature: 1,
        top_k: null,
        seed: 7,
        max_length: 120,
      },
    });
    await userEvent.click(
      screen.getByRole("button", { name: /Sample molecules/ }),
    );
    await waitFor(() => {
      expect(generativeMocks.sample).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByText(/SELFIES genomes decoded for the working set/i),
    ).toBeTruthy();
    expect(screen.getByText(/round-trip: 18\/24 genomes decoded/i)).toBeTruthy();
    expect(screen.getByText(/6 rejected/i)).toBeTruthy();
  });
});

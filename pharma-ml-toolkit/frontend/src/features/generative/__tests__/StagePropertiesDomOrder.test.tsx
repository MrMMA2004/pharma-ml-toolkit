import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GenerativePage } from "@/features/generative/GenerativePage";

/**
 * r737 (part31 §8.3 / §12.4) — the stage-level Visualization + Download
 * DOM-order guard for the generative properties stage the
 * machine-readable coverage matrix honestly carried as PARTIAL (no
 * suite had ever matched "properties"): the Calculate Properties
 * stage (generative-properties), whose result is the REAL descriptor
 * frame the Validate lane computed.
 *
 * The part31 §4.5 placement contract, pinned against the REAL page
 * DOM: after the producing chain completes (prior selection → Sample
 * molecules → Validate generated molecules — the descriptor engine),
 * the properties stage's Visualization section card renders and the
 * stage-specific Download section card renders AFTER it in document
 * order. The descriptor values in the visualization table are the
 * backend's own computation mirrored row-for-row — the sampled
 * SMILES strings the working set carries.
 *
 * Services are mocked at the network boundary only; the page, its
 * state machines, and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

const generativeMocks = vi.hoisted(() => ({
  objectives: vi.fn(),
  priors: vi.fn(),
  sample: vi.fn(),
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
      sample: generativeMocks.sample,
    },
  };
});

const chemistryMocks = vi.hoisted(() => ({ descriptors: vi.fn() }));
vi.mock("@/services/chemistry/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/chemistry/client")>();
  return {
    ...actual,
    chemistryApi: {
      ...actual.chemistryApi,
      descriptors: chemistryMocks.descriptors,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({
    snapshot: null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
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

vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: { ...actual.vizApi, chem: vi.fn(), table: vi.fn() },
  };
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

/** The prior registry's one session prior (the drive's target). */
const PRIOR = {
  prior_id: "prior-1",
  name: "corpus-rnn",
  kind: "rnn",
  params: {},
  n_train_smiles: 120,
  n_epochs: 8,
  final_loss: 1.2,
  losses: [2.0, 1.6, 1.4, 1.3, 1.25, 1.22, 1.21, 1.2],
  corpus_source: { source: "corpus.csv" },
  representation: "smiles",
  created_at: "2026-12-21T00:00:00Z",
  sample_url: "/api/v1/generative/rnn/prior-1/sample",
};

/** The sampled working set — the backend's own sampled SMILES. */
const SAMPLE_ANSWER = {
  prior_id: "prior-1",
  n_requested: 4,
  n_sampled: 4,
  unique: 4,
  samples: ["CCO", "CC(=O)O", "c1ccccc1", "CCN"],
  representation: "smiles",
  roundtrip: null,
  params: { temperature: 1, top_k: 50, seed: 42, max_length: 120 },
};

/** The descriptor engine's sync answer — the REAL rdkit_all frame the
 *  Validate lane computes and the properties stage mirrors. */
const DESCRIPTOR_ANSWER = {
  mode: "sync",
  result: {
    shape: [4, 4],
    columns: ["SMILES", "MolWt", "MolLogP", "TPSA"],
    rows: [
      ["CCO", 46.07, -0.28, 20.23],
      ["CC(=O)O", 60.05, -0.31, 37.3],
      ["c1ccccc1", 78.11, 1.47, 0.0],
      ["CCN", 45.08, -0.13, 26.02],
    ],
    index: ["CCO", "CC(=O)O", "c1ccccc1", "CCN"],
    rejected: [],
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  generativeMocks.objectives.mockResolvedValue({ objectives: [] });
  generativeMocks.priors.mockResolvedValue({ priors: [PRIOR] });
  generativeMocks.sample.mockResolvedValue(SAMPLE_ANSWER);
  chemistryMocks.descriptors.mockResolvedValue(DESCRIPTOR_ANSWER);
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("3 · Configure Constraints/Objectives"). */
async function gotoStage(label: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\d+ · ${escapeRegex(label)}$`),
    }),
  );
}

describe("the generative properties stage (part31 §8.3 — generative-properties)", () => {
  it("renders the properties stage's Visualization section and its Download section, in that DOM order, after the real descriptor frame lands", async () => {
    render(<GenerativePage />);

    // the prior selection on the constraints stage (the registry select)
    await gotoStage("Configure Constraints/Objectives");
    await userEvent.selectOptions(
<<<<<<< HEAD
      screen.getByRole("combobox", { name: /prior/i }),
=======
      screen.getByLabelText("the session registry's prior"),
>>>>>>> origin/feat/windows-md-gromacs-multiligand-import-2026-12-30
      "prior-1",
    );

    // the generating operation: the sample lane seeds the working set
    await gotoStage("Generate");
    await userEvent.click(
      screen.getByRole("button", { name: "Sample molecules" }),
    );
    await waitFor(() =>
      expect(generativeMocks.sample).toHaveBeenCalledTimes(1),
    );

    // the descriptor engine the properties stage mirrors
    await gotoStage("Validate");
    await userEvent.click(
      screen.getByRole("button", { name: "Validate generated molecules" }),
    );
    await waitFor(() =>
      expect(chemistryMocks.descriptors).toHaveBeenCalledTimes(1),
    );

    // the properties stage — the part31 §4.5 placement contract on
    // this producer's section: Visualization first, its own Download
    // section after it, in the document order
    await gotoStage("Calculate Properties");
    const vizCard = screen
      .getByText("Visualization — Computed properties")
      .closest("[data-stage-visualization]");
    const dlCard = screen
      .getByText("Download — Computed properties")
      .closest("[data-stage-download]");
    expect(vizCard).not.toBeNull();
    expect(dlCard).not.toBeNull();
    expect(
      (vizCard as HTMLElement).compareDocumentPosition(dlCard as HTMLElement),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      (vizCard as HTMLElement).closest("[data-stage-visualization-download]"),
    ).not.toBeNull();

    // the visualization content itself carries the backend's own
    // descriptor rows — the SMILES and the rdkit_all columns
    expect(screen.getByText("c1ccccc1")).toBeInTheDocument();
    expect(screen.getByText("MolWt")).toBeInTheDocument();
  });
});

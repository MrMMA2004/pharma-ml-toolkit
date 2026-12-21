import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";
import type { PriorView } from "@/services/generative/client";
import { en, fa, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r551 — the thirty-rounds firing continuing, the
 * Generative page-body's second lane) — the Configure
 * Constraints/Objectives stage's own chrome rides the live locale
 * through the ``generativeConstraints`` branch across the two method
 * bodies: the prior-sample pair (the prior-architecture card with its
 * description, the representation label, the SELFIES prior hint, the
 * prior-name explanation, the eight prior knobs with their
 * schema-anchored explanations, the session-registry card with its
 * empty option), and the optimize pair (the objective-spec card with
 * its description, the objective-param explanation template, the
 * evolution card with its description, the SELFIES evolution hint,
 * the ten evolution knobs with their explanations, the
 * mutation/crossover mode labels with their option glosses, and the
 * conditional min-heavy-atoms knob behind scaffold_hop) — while every
 * VALUE stays machine: the objective-kind names (the catalog's own
 * nine rows: qed, sas, logp_band, mw_band, tpsa_band, similarity,
 * substructure, novelty, multi), the catalog's own description
 * strings, the objective-param field names (seed_smiles, radius,
 * n_bits) and the prior-name field, the prior registry's own option
 * text and measured report lines (kind/corpus/created/losses), the
 * representation tokens (SMILES/SELFIES), the GA operator-mode values
 * (uniform, scaffold, topology, bioisostere, splice, scaffold_hop),
 * the request schema names (generative.py `PriorTrainRequest`,
 * `OptimizeRequest`), the spec echo, the suggestion numbers/bounds/
 * defaults, and the mode selects' machine aria-labels — so only the
 * chrome localizes.
 *
 * PROVENANCE (the honest split of r551): the ride (the Configure
 * Constraints/Objectives stage region of GenerativePage.tsx), this
 * twin, and the staged en/fa ``generativeConstraints`` branches were
 * authored together by the r551 wave-2 session; the main session lands
 * the staged dictionaries and verifies tsc/vitest after the wave
 * merges. The English values are byte-identical to the stage's
 * pre-flight literals (the JSX ``&apos;`` entities normalized to the
 * rendered apostrophes); the Persian is a real translation under the
 * flight-1 rules (generative.py, PriorTrainRequest, OptimizeRequest,
 * GEN-5, SELFIES, SMILES, RNN, LSTM, RNG, QED, BREED-style, and the
 * operator-mode values stay Latin inside the Persian prose). The
 * stage is a configure stage — it owns NO busy label and fires NO
 * request of its own; the honest interaction pins are the
 * representation toggle, the registry select, the operator-mode
 * selects, the objective-spec suggestion drive, and the two
 * cross-stage request pins (the representation riding the train
 * request, the objective spec riding the optimize request). Services
 * are mocked at the network boundary only; the page, its state
 * machines, and the DOM are the real ones. The stage nav rides the
 * shared genStageNav helpers (the number-prefixed nav button, the way
 * a user drives the shell).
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

/** The backend's own prior registry row (the session registry select
 *  lists it verbatim, its measured values machine). */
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

/** The inline corpus the page ships by default (the configure stage's
 *  knobs ride it forward into the train/optimize requests). */
const INLINE_CORPUS = ["CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"];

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

/** Open the prior-sample configure lane the way a user does: the
 *  shipped default method straight to the Configure stage. */
async function openPriorLane(): Promise<void> {
  await renderAtStage("Configure Constraints/Objectives");
  await waitFor(() => {
    expect(generativeMocks.objectives).toHaveBeenCalled();
    expect(generativeMocks.priors).toHaveBeenCalled();
  });
}

/** Open the GA configure lane: click the method card (the
 *  select-method stage's own registry titles stay machine there),
 *  then the Configure nav. */
async function openGaLane(): Promise<void> {
  await renderAtStage("Select Generation Method");
  const card = await screen.findByRole("heading", {
    name: "Genetic optimization",
  });
  await userEvent.click(card.closest("div")!);
  await gotoStage("Configure Constraints/Objectives");
  await waitFor(() => {
    expect(generativeMocks.objectives).toHaveBeenCalled();
  });
}

describe("the Configure Constraints/Objectives stage lane under the live locale (phase 6 r551)", () => {
  it("renders the prior-sample configure chrome from the dictionary with the registry armed", async () => {
    await openPriorLane();

    // the chrome rides the dictionary (the English values are the
    // pre-flight literals verbatim)
    expect(
      screen.getByRole("heading", {
        name: en.generativeConstraints.priorArchCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeConstraints.priorArchCardDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeConstraints.representationLabel),
    ).toBeInTheDocument();
    // the representation tokens stay machine (the request's own values)
    const smilesButton = screen.getByRole("button", { name: "SMILES" });
    expect(smilesButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "SELFIES" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    // the SELFIES hint is closed behind the smiles default
    expect(
      screen.queryByText(en.generativeConstraints.selfiesPriorHint),
    ).not.toBeInTheDocument();

    // the prior-name field stays machine (the route's own field) with
    // its dictionary explanation and machine default badge
    const nameField = screen.getByLabelText("name");
    expect(nameField).toHaveValue("smiles-prior");
    expect(
      screen.getByText(en.generativeConstraints.priorNameExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/· default smiles-prior/)).toBeInTheDocument();

    // the eight prior knobs ride the dictionary with their machine
    // defaults; the schema-anchored explanations ride too (the
    // component's own range/default tails stay machine)
    expect(
      screen.getByLabelText(en.generativeConstraints.embeddingDimLabel),
    ).toHaveValue("48");
    expect(
      screen.getByLabelText(en.generativeConstraints.hiddenDimLabel),
    ).toHaveValue("96");
    expect(screen.getByLabelText(en.generativeConstraints.nLayersLabel)).toHaveValue(
      "1",
    );
    expect(screen.getByLabelText(en.generativeConstraints.epochsLabel)).toHaveValue(
      "8",
    );
    expect(
      screen.getByLabelText(en.generativeConstraints.batchSizeLabel),
    ).toHaveValue("32");
    expect(screen.getByLabelText(en.generativeConstraints.lrLabel)).toHaveValue(
      "0.005",
    );
    expect(
      screen.getByLabelText(en.generativeConstraints.gradClipLabel),
    ).toHaveValue("5");
    expect(
      screen.getByLabelText(en.generativeConstraints.priorSeedLabel),
    ).toHaveValue("42");
    expect(
      screen.getByText(en.generativeConstraints.embeddingDimExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeConstraints.priorSeedExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();

    // the session registry card rides the dictionary; the registry's
    // own row stays machine (the backend's values verbatim)
    expect(
      screen.getByRole("heading", {
        name: en.generativeConstraints.priorRegistryCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeConstraints.priorRegistryCardDescription),
    ).toBeInTheDocument();
    const registrySelect = screen.getByLabelText(
      "the session registry's prior",
    );
    expect(
      within(registrySelect).getByText(
        en.generativeConstraints.registryEmptyOption,
      ),
    ).toBeInTheDocument();
    expect(
      within(registrySelect).getByText(
        "smiles-prior · 10 SMILES · 8 epochs · final loss 0.7391",
      ),
    ).toBeInTheDocument();
    // nothing selected — no measured report renders
    expect(screen.queryByText(/kind SmilesRnn/)).not.toBeInTheDocument();
    // the configure stage never fires a request on its own
    expect(generativeMocks.trainPrior).not.toHaveBeenCalled();
    expect(generativeMocks.optimize).not.toHaveBeenCalled();
  });

  it("drives the representation toggle and the registry select: the SELFIES hint, the machine report, and the train-request representation pin", async () => {
    generativeMocks.trainPrior.mockImplementation(
      () => new Promise(() => undefined),
    );
    await openPriorLane();

    // the SELFIES toggle opens the codec hint from the dictionary
    await userEvent.click(screen.getByRole("button", { name: "SELFIES" }));
    expect(
      screen.getByText(en.generativeConstraints.selfiesPriorHint),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "SELFIES" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // back to SMILES — the hint leaves
    await userEvent.click(screen.getByRole("button", { name: "SMILES" }));
    expect(
      screen.queryByText(en.generativeConstraints.selfiesPriorHint),
    ).not.toBeInTheDocument();

    // the registry select drives the prior: the measured report stays
    // machine (the PriorView's own values verbatim)
    const registrySelect = screen.getByLabelText(
      "the session registry's prior",
    );
    await userEvent.selectOptions(registrySelect, "prior-000550");
    expect(registrySelect).toHaveValue("prior-000550");
    expect(
      screen.getByText(
        "prior-000550 · kind SmilesRnn · corpus inline · created 2026-12-02T00:00:00Z",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("losses: 0.9000, 0.5000")).toBeInTheDocument();

    // the representation rides the train request: switch to SELFIES
    // and run the generate stage's train lane
    await userEvent.click(screen.getByRole("button", { name: "SELFIES" }));
    await gotoStage("Generate");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeGenerate.trainPriorButton,
      }),
    );
    // the request rides the backend's own PriorTrainRequest shape —
    // the inline corpus, the page's own prior-name default, and the
    // SELFIES representation the configure stage armed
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
        representation: "selfies",
      });
    });
  });

  it("renders the GA configure chrome from the dictionary with the machine objective catalog", async () => {
    await openGaLane();

    // the objective-spec card rides the dictionary
    expect(
      screen.getByRole("heading", {
        name: en.generativeConstraints.objectiveCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeConstraints.objectiveCardDescription),
    ).toBeInTheDocument();
    // the objective-kind names stay the catalog's own machine rows
    const objectiveSelect = screen.getByLabelText("the objective kind");
    expect(objectiveSelect).toHaveValue("qed");
    for (const kind of [
      "qed",
      "sas",
      "logp_band",
      "mw_band",
      "tpsa_band",
      "similarity",
      "substructure",
      "novelty",
      "multi",
    ]) {
      expect(
        within(objectiveSelect).getByRole("option", { name: kind }),
      ).toBeInTheDocument();
    }
    // the catalog's own description stays machine (the backend's string)
    expect(
      screen.getByText("quantified drug-likeness (0..1, higher better)"),
    ).toBeInTheDocument();
    // the spec echo stays machine
    expect(screen.getByText(/spec:/)).toHaveTextContent('"kind":"qed"');

    // the evolution card rides the dictionary with the shared
    // representation label
    expect(
      screen.getByRole("heading", {
        name: en.generativeConstraints.evolutionCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeConstraints.evolutionCardDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeConstraints.representationLabel),
    ).toBeInTheDocument();

    // the ten evolution knobs ride the dictionary with their machine
    // defaults and schema-anchored explanations
    expect(
      screen.getByLabelText(en.generativeConstraints.populationSizeLabel),
    ).toHaveValue("64");
    expect(
      screen.getByLabelText(en.generativeConstraints.generationsLabel),
    ).toHaveValue("20");
    expect(
      screen.getByLabelText(en.generativeConstraints.mutationRateLabel),
    ).toHaveValue("0.08");
    expect(
      screen.getByLabelText(en.generativeConstraints.crossoverRateLabel),
    ).toHaveValue("0.7");
    expect(screen.getByLabelText(en.generativeConstraints.elitismLabel)).toHaveValue(
      "4",
    );
    expect(
      screen.getByLabelText(en.generativeConstraints.tournamentKLabel),
    ).toHaveValue("3");
    expect(
      screen.getByLabelText(en.generativeConstraints.maxSmilesLengthLabel),
    ).toHaveValue("120");
    expect(
      screen.getByLabelText(en.generativeConstraints.evolutionSeedLabel),
    ).toHaveValue("42");
    expect(screen.getByLabelText(en.generativeConstraints.topNLabel)).toHaveValue(
      "10",
    );
    expect(
      screen.getByText(en.generativeConstraints.maxSmilesLengthExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    // the scaffold-hop gate is closed behind the splice default
    expect(
      screen.queryByLabelText(en.generativeConstraints.minHeavyAtomsLabel),
    ).not.toBeInTheDocument();

    // the SELFIES toggle opens the evolution hint from the dictionary
    await userEvent.click(screen.getByRole("button", { name: "SELFIES" }));
    expect(
      screen.getByText(en.generativeConstraints.selfiesEvolutionHint),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "SMILES" }));
    expect(
      screen.queryByText(en.generativeConstraints.selfiesEvolutionHint),
    ).not.toBeInTheDocument();

    // the operator-mode selects: visible labels + option glosses ride
    // the dictionary; the aria-labels and the option values stay
    // machine (the engine's own Literal vocabulary)
    const mutationSelect = screen.getByLabelText("ga mutation mode");
    expect(
      screen.getByText(en.generativeConstraints.mutationModeLabel),
    ).toBeInTheDocument();
    expect(mutationSelect).toHaveValue("uniform");
    expect(
      within(mutationSelect).getByText(
        en.generativeConstraints.mutationModeUniformOption,
      ),
    ).toBeInTheDocument();
    expect(
      within(mutationSelect).getByText(
        en.generativeConstraints.mutationModeScaffoldOption,
      ),
    ).toBeInTheDocument();
    expect(
      within(mutationSelect).getByText(
        en.generativeConstraints.mutationModeTopologyOption,
      ),
    ).toBeInTheDocument();
    expect(
      within(mutationSelect).getByText(
        en.generativeConstraints.mutationModeBioisostereOption,
      ),
    ).toBeInTheDocument();
    const crossoverSelect = screen.getByLabelText("ga crossover mode");
    expect(
      screen.getByText(en.generativeConstraints.crossoverModeLabel),
    ).toBeInTheDocument();
    expect(crossoverSelect).toHaveValue("splice");
    expect(
      within(crossoverSelect).getByText(
        en.generativeConstraints.crossoverModeSpliceOption,
      ),
    ).toBeInTheDocument();
    expect(
      within(crossoverSelect).getByText(
        en.generativeConstraints.crossoverModeScaffoldHopOption,
      ),
    ).toBeInTheDocument();

    // drive the operator modes: the machine values ride the select
    // state, the scaffold-hop gate opens behind scaffold_hop
    await userEvent.selectOptions(mutationSelect, "bioisostere");
    expect(mutationSelect).toHaveValue("bioisostere");
    await userEvent.selectOptions(crossoverSelect, "scaffold_hop");
    expect(crossoverSelect).toHaveValue("scaffold_hop");
    expect(
      screen.getByLabelText(en.generativeConstraints.minHeavyAtomsLabel),
    ).toHaveValue("1");
    expect(
      screen.getByText(en.generativeConstraints.minHeavyAtomsExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    // nothing fired — the configure stage only configures
    expect(generativeMocks.optimize).not.toHaveBeenCalled();
  });

  it("drives the objective spec: the similarity params, the suggestion pick, and the optimize-request pin", async () => {
    generativeMocks.optimize.mockImplementation(
      () => new Promise(() => undefined),
    );
    await openGaLane();

    // pick the similarity objective (its catalog row carries the
    // three params: seed_smiles null, radius 2, n_bits 2048)
    const objectiveSelect = screen.getByLabelText("the objective kind");
    await userEvent.selectOptions(objectiveSelect, "similarity");
    // the catalog's own description follows the row — machine
    expect(
      screen.getByText("Tanimoto similarity to a seed molecule"),
    ).toBeInTheDocument();

    // the params render as the machine-field suggested-text twins
    // with the dictionary explanation template
    const seedSmiles = screen.getByLabelText("seed_smiles");
    expect(seedSmiles).toHaveAttribute("placeholder", "");
    const radius = screen.getByLabelText("radius");
    expect(radius).toHaveAttribute("placeholder", "2");
    expect(
      screen.getByText(
        fmtN(en.generativeConstraints.objectiveParamExplanationTemplate, [
          "2",
        ]),
        { exact: false },
      ),
    ).toBeInTheDocument();

    // pick the suggested radius + type a freeform seed SMILES
    await userEvent.click(
      screen.getByRole("button", { name: "radius: show suggested values" }),
    );
    await userEvent.click(screen.getByRole("option", { name: "2" }));
    expect(radius).toHaveValue("2");
    await userEvent.type(seedSmiles, "CCO");

    // the spec preview carries the picked + typed values verbatim
    const specLine = screen.getByText(/spec:/);
    expect(specLine).toHaveTextContent('"kind":"similarity"');
    expect(specLine).toHaveTextContent('"radius":2');
    expect(specLine).toHaveTextContent('"seed_smiles":"CCO"');

    // the objective spec rides the backend's own OptimizeRequest
    // shape (the backend's honest 422 is the validation — the
    // configure stage never validates on its own)
    await gotoStage("Generate");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeGenerate.runEvolutionButton,
      }),
    );
    await waitFor(() => {
      expect(generativeMocks.optimize).toHaveBeenCalledWith(
        expect.objectContaining({
          objective: { kind: "similarity", radius: 2, seed_smiles: "CCO" },
          seedSmiles: INLINE_CORPUS,
          mutationMode: "uniform",
          crossoverMode: "splice",
          topN: 10,
        }),
      );
    });
  });

  it("switches to Persian at runtime: the prior-sample configure chrome follows, the machine payload stays", async () => {
    await openPriorLane();
    expect(
      screen.getByLabelText(en.generativeConstraints.embeddingDimLabel),
    ).toHaveValue("48");

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(
      screen.getByRole("heading", {
        name: fa.generativeConstraints.priorArchCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeConstraints.priorArchCardDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeConstraints.representationLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeConstraints.priorRegistryCardDescription),
    ).toBeInTheDocument();
    // the knobs ride the Persian labels with their machine defaults
    expect(
      screen.getByLabelText(fa.generativeConstraints.embeddingDimLabel),
    ).toHaveValue("48");
    expect(screen.getByLabelText(fa.generativeConstraints.epochsLabel)).toHaveValue(
      "8",
    );
    expect(
      screen.getByText(fa.generativeConstraints.priorSeedExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    // the prior-name field stays machine under the Persian chrome
    expect(screen.getByLabelText("name")).toHaveValue("smiles-prior");
    // the registry's own option text stays machine; the empty option
    // rides the Persian; the select's aria chrome follows the locale
    // (the r562-591 aria long-tail class)
    const registrySelect = screen.getByLabelText(
      fa.generativeConstraints.registryPriorAria,
    );
    expect(
      within(registrySelect).getByText(
        "smiles-prior · 10 SMILES · 8 epochs · final loss 0.7391",
      ),
    ).toBeInTheDocument();
    expect(
      within(registrySelect).getByText(
        fa.generativeConstraints.registryEmptyOption,
      ),
    ).toBeInTheDocument();
    // the representation tokens stay machine; the SELFIES hint rides
    // the Persian with the Latin tokens kept inside
    expect(screen.getByRole("button", { name: "SMILES" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "SELFIES" }));
    expect(
      screen.getByText(fa.generativeConstraints.selfiesPriorHint),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByRole("heading", {
        name: en.generativeConstraints.priorArchCardTitle,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeConstraints.embeddingDimLabel),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the GA configure lane in Persian from the start: the operator glosses and the machine catalog", async () => {
    await renderAtStage("Select Generation Method");
    const gaCard = await screen.findByRole("heading", {
      name: "Genetic optimization",
    });
    await userEvent.click(gaCard.closest("div")!);
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(
      fa.stageVocabulary["generative-ai"]["constraints-objectives"].label,
    );
    await waitFor(() => {
      expect(generativeMocks.objectives).toHaveBeenCalled();
    });

    // the Persian chrome renders from the start
    expect(
      screen.getByRole("heading", {
        name: fa.generativeConstraints.objectiveCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: fa.generativeConstraints.evolutionCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeConstraints.objectiveCardDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeConstraints.representationLabel),
    ).toBeInTheDocument();
    // the knobs ride the Persian labels with their machine defaults
    expect(
      screen.getByLabelText(fa.generativeConstraints.populationSizeLabel),
    ).toHaveValue("64");
    expect(screen.getByLabelText(fa.generativeConstraints.topNLabel)).toHaveValue(
      "10",
    );
    // the objective-kind options stay the catalog's own machine rows;
    // the select's aria chrome follows the locale (the r562-591 aria
    // long-tail class)
    const objectiveSelect = screen.getByLabelText(fa.generativeConstraints.objectiveKindAria);
    expect(objectiveSelect).toHaveValue("qed");
    for (const kind of ["sas", "similarity", "multi"]) {
      expect(
        within(objectiveSelect).getByRole("option", { name: kind }),
      ).toBeInTheDocument();
    }
    // the catalog's own description + the spec echo stay machine
    expect(
      screen.getByText("quantified drug-likeness (0..1, higher better)"),
    ).toBeInTheDocument();
    expect(screen.getByText(/spec:/)).toHaveTextContent('"kind":"qed"');

    // the operator-mode selects: Persian visible labels + glosses
    // (the mode values stay Latin inside), the aria chrome following
    // the locale (the r562-591 aria long-tail class) and machine
    // option values
    const mutationSelect = screen.getByLabelText(fa.generativeConstraints.gaMutationModeAria);
    expect(
      screen.getByText(fa.generativeConstraints.mutationModeLabel),
    ).toBeInTheDocument();
    expect(mutationSelect).toHaveValue("uniform");
    expect(
      within(mutationSelect).getByText(
        fa.generativeConstraints.mutationModeUniformOption,
      ),
    ).toBeInTheDocument();
    expect(
      within(mutationSelect).getByText(
        fa.generativeConstraints.mutationModeBioisostereOption,
      ),
    ).toBeInTheDocument();
    // drive the mutation mode: the machine value rides, the Persian
    // gloss follows
    await userEvent.selectOptions(mutationSelect, "bioisostere");
    expect(mutationSelect).toHaveValue("bioisostere");

    // the English chrome never rendered in this drive
    expect(
      screen.queryByRole("heading", {
        name: en.generativeConstraints.evolutionCardTitle,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeConstraints.populationSizeLabel),
    ).not.toBeInTheDocument();
  });

  it("renders the empty registry state from the dictionary when no prior is registered", async () => {
    generativeMocks.priors.mockResolvedValue({ priors: [] });
    await openPriorLane();

    // the registry's empty state rides the dictionary — the select
    // carries ONLY the dictionary's empty option
    const registrySelect = screen.getByLabelText(
      "the session registry's prior",
    );
    expect(within(registrySelect).getAllByRole("option")).toHaveLength(1);
    expect(
      within(registrySelect).getByText(
        en.generativeConstraints.registryEmptyOption,
      ),
    ).toBeInTheDocument();
    // no report renders — nothing is selected
    expect(screen.queryByText(/losses:/)).not.toBeInTheDocument();
  });
});

describe("the r551 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.generativeConstraints).sort()).toEqual(
      Object.keys(en.generativeConstraints).sort(),
    );
    expect(Object.keys(en.generativeConstraints)).toHaveLength(62);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // normalized to the rendered characters)
    expect(en.generativeConstraints.priorArchCardTitle).toBe(
      "Prior architecture + training",
    );
    expect(en.generativeConstraints.representationLabel).toBe(
      "representation",
    );
    expect(en.generativeConstraints.registryEmptyOption).toBe(
      "train a new prior below…",
    );
    expect(en.generativeConstraints.objectiveCardTitle).toBe("Objective spec");
    expect(en.generativeConstraints.evolutionCardTitle).toBe(
      "Evolution parameters",
    );
    expect(en.generativeConstraints.objectiveParamExplanationTemplate).toBe(
      "e.g. {0} · freeform entry; the backend's honest 422 is the validation",
    );
    expect(en.generativeConstraints.crossoverModeScaffoldHopOption).toBe(
      "scaffold_hop (BREED-style hop)",
    );
    expect(en.generativeConstraints.evolutionCardDescription).toBe(
      "The genetic optimizer's knobs — population, selection, and variation budget over the corpus's genomes. Every bound is the route's own (generative.py `OptimizeRequest`), mirrored verbatim.",
    );
    expect(en.generativeConstraints.minHeavyAtomsExplanation).toBe(
      "The scaffold-hop child gate — hops below this atom count are rejected as degenerate (1 = off, the engine's own default).",
    );
    expect(en.generativeConstraints.priorArchCardDescription).toBe(
      "The character-level RNN prior learned over the corpus — its embedding/LSTM capacity and the optimization knobs. Every bound below is the route's own (generative.py `PriorTrainRequest`), mirrored verbatim.",
    );

    // the machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.generativeConstraints.priorArchCardDescription).toContain(
      "generative.py",
    );
    expect(fa.generativeConstraints.priorArchCardDescription).toContain(
      "PriorTrainRequest",
    );
    expect(fa.generativeConstraints.evolutionCardDescription).toContain(
      "OptimizeRequest",
    );
    expect(fa.generativeConstraints.priorArchCardDescription).toContain(
      "RNN",
    );
    expect(fa.generativeConstraints.priorArchCardDescription).toContain(
      "LSTM",
    );
    expect(fa.generativeConstraints.hiddenDimExplanation).toContain("LSTM");
    expect(fa.generativeConstraints.hiddenDimExplanation).toContain("SMILES");
    expect(fa.generativeConstraints.selfiesPriorHint).toContain("GEN-5");
    expect(fa.generativeConstraints.selfiesPriorHint).toContain("SELFIES");
    expect(fa.generativeConstraints.selfiesEvolutionHint).toContain("SELFIES");
    expect(fa.generativeConstraints.selfiesEvolutionHint).toContain("SMILES");
    expect(fa.generativeConstraints.priorSeedExplanation).toContain("RNG");
    expect(fa.generativeConstraints.evolutionSeedExplanation).toContain("RNG");
    expect(fa.generativeConstraints.objectiveCardDescription).toContain("QED");
    expect(fa.generativeConstraints.objectiveParamExplanationTemplate).toContain(
      "{0}",
    );
    expect(fa.generativeConstraints.objectiveParamExplanationTemplate).toContain(
      "422",
    );
    expect(fa.generativeConstraints.mutationModeUniformOption).toContain(
      "uniform",
    );
    expect(fa.generativeConstraints.mutationModeScaffoldOption).toContain(
      "scaffold",
    );
    expect(fa.generativeConstraints.mutationModeTopologyOption).toContain(
      "topology",
    );
    expect(fa.generativeConstraints.mutationModeBioisostereOption).toContain(
      "bioisostere",
    );
    expect(fa.generativeConstraints.crossoverModeSpliceOption).toContain(
      "splice",
    );
    expect(fa.generativeConstraints.crossoverModeScaffoldHopOption).toContain(
      "scaffold_hop",
    );
    expect(fa.generativeConstraints.crossoverModeScaffoldHopOption).toContain(
      "BREED-style",
    );
    expect(fa.generativeConstraints.minHeavyAtomsExplanation).toContain(
      "scaffold-hop",
    );
    expect(fa.generativeConstraints.mutationRateExplanation).toContain(
      "[0, 1]",
    );
    expect(fa.generativeConstraints.maxSmilesLengthExplanation).toContain(
      "SMILES",
    );

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.generativeConstraints)) {
      expect(
        fa.generativeConstraints[key as keyof typeof fa.generativeConstraints],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the shared representation
    // label)
    expect(fa.generativeConstraints.representationLabel).toBe("نمایندگی");
  });
});

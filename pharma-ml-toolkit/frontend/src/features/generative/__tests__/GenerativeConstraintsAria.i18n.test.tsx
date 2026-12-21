import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";
import type { PriorView } from "@/services/generative/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r574 — the aria-label long tail, the thirty-rounds
 * firing r562-r591) — the Configure Constraints/Objectives stage's
 * FOUR aria-label chrome rides the live locale through the
 * ``generativeConstraints`` branch:
 *
 * - ``registryPriorAria`` — the session registry's prior select
 *   (the prior-sample pair's registry card);
 * - ``objectiveKindAria`` — the objective-kind select (the optimize
 *   pair's objective-spec card);
 * - ``gaMutationModeAria`` — the GA mutation-mode select;
 * - ``gaCrossoverModeAria`` — the GA crossover-mode select.
 *
 * The r551 flight closed this stage's visible chrome and adjudicated
 * the four selects' arias machine page-local hooks; this lane
 * re-adjudicates them dictionary chrome (the accessible names follow
 * the live locale) while every VALUE stays machine — the objective-kind
 * names (the catalog's own nine kinds), the prior registry's own
 * option text and measured report lines, the GA operator-mode values
 * (uniform, scaffold, topology, bioisostere, splice, scaffold_hop)
 * behind the localized glosses, and the representation tokens.
 *
 * PROVENANCE (the honest split of r574): the ride (the aria
 * attribute swaps inside the Configure Constraints/Objectives stage
 * region of GenerativePage.tsx), this twin, and the staged
 * ``generativeConstraints`` key-appends were authored together by the
 * r574 wave-1 GEN-PAGE session; the main session lands the staged
 * dictionaries and verifies tsc/vitest after the wave merges. The
 * English values are byte-identical to the stage's pre-flight aria
 * literals; the Persian is a real translation under the flight-1
 * rules (GA stays Latin inside the Persian prose). Services are
 * mocked at the network boundary only; the stage nav rides the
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
  prior_id: "prior-000574",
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
  sample_url: "/api/v1/generative/priors/prior-000574/sample",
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

describe("the Configure Constraints/Objectives aria lane under the live locale (phase 6 r574)", () => {
  it("rides the registry select's aria from the dictionary with the machine registry rows", async () => {
    await openPriorLane();

    // the session registry's prior select carries the dictionary aria
    // (the English value is the pre-flight literal verbatim)
    const registrySelect = screen.getByLabelText(
      en.generativeConstraints.registryPriorAria,
    );
    expect(registrySelect).toHaveValue("");
    // the empty option rides the dictionary; the registry's own row
    // stays machine (the backend's measured values verbatim)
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
    // the objective-kind select is the optimize pair's own — the
    // prior-sample method never renders it
    expect(
      screen.queryByLabelText(en.generativeConstraints.objectiveKindAria),
    ).not.toBeInTheDocument();
    // no request fired — a configure stage owns none
    expect(generativeMocks.trainPrior).not.toHaveBeenCalled();
    expect(generativeMocks.optimize).not.toHaveBeenCalled();
  });

  it("rides the objective and operator-mode arias from the dictionary with the machine vocabularies", async () => {
    await openGaLane();

    // the objective-kind select carries the dictionary aria; the
    // catalog's own rows stay machine
    const objectiveSelect = screen.getByLabelText(
      en.generativeConstraints.objectiveKindAria,
    );
    expect(objectiveSelect).toHaveValue("qed");
    for (const kind of ["sas", "similarity", "multi"]) {
      expect(
        within(objectiveSelect).getByRole("option", { name: kind }),
      ).toBeInTheDocument();
    }
    // the operator-mode selects carry the dictionary arias; their
    // VALUES stay the engine's own vocabulary behind the glosses
    const mutationSelect = screen.getByLabelText(
      en.generativeConstraints.gaMutationModeAria,
    );
    expect(mutationSelect).toHaveValue("uniform");
    expect(
      within(mutationSelect).getByText(
        en.generativeConstraints.mutationModeUniformOption,
      ),
    ).toBeInTheDocument();
    const crossoverSelect = screen.getByLabelText(
      en.generativeConstraints.gaCrossoverModeAria,
    );
    expect(crossoverSelect).toHaveValue("splice");
    expect(
      within(crossoverSelect).getByText(
        en.generativeConstraints.crossoverModeSpliceOption,
      ),
    ).toBeInTheDocument();
    // the registry select is the prior-sample pair's own — the GA
    // method never renders it
    expect(
      screen.queryByLabelText(en.generativeConstraints.registryPriorAria),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the arias follow the locale, the machine values stay", async () => {
    await openGaLane();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the three selects' accessible names follow the Persian; their
    // VALUES stay the machine vocabulary
    const objectiveSelect = screen.getByLabelText(
      fa.generativeConstraints.objectiveKindAria,
    );
    expect(objectiveSelect).toHaveValue("qed");
    expect(within(objectiveSelect).getByText("sas")).toBeInTheDocument();
    const mutationSelect = screen.getByLabelText(
      fa.generativeConstraints.gaMutationModeAria,
    );
    expect(mutationSelect).toHaveValue("uniform");
    const crossoverSelect = screen.getByLabelText(
      fa.generativeConstraints.gaCrossoverModeAria,
    );
    expect(crossoverSelect).toHaveValue("splice");
    // the English accessible names are gone
    expect(
      screen.queryByLabelText(en.generativeConstraints.objectiveKindAria),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeConstraints.gaMutationModeAria),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeConstraints.gaCrossoverModeAria),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the prior lane in Persian from the start: the registry aria follows, the registry row stays machine", async () => {
    await renderAtStage("Select Generation Method");
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(
      fa.stageVocabulary["generative-ai"]["constraints-objectives"].label,
    );
    await waitFor(() => {
      expect(generativeMocks.objectives).toHaveBeenCalled();
    });

    // the registry select's accessible name follows the Persian; the
    // registry's own row stays the backend's measured text verbatim
    const registrySelect = screen.getByLabelText(
      fa.generativeConstraints.registryPriorAria,
    );
    expect(
      within(registrySelect).getByText(
        "smiles-prior · 10 SMILES · 8 epochs · final loss 0.7391",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeConstraints.registryPriorAria),
    ).not.toBeInTheDocument();
  });
});

describe("the r574 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen aria anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.generativeConstraints).sort()).toEqual(
      Object.keys(en.generativeConstraints).sort(),
    );
    expect(Object.keys(en.generativeConstraints)).toHaveLength(62);

    // the frozen English aria anchors (the pre-flight aria literals
    // verbatim)
    expect(en.generativeConstraints.registryPriorAria).toBe(
      "the session registry's prior",
    );
    expect(en.generativeConstraints.objectiveKindAria).toBe(
      "the objective kind",
    );
    expect(en.generativeConstraints.gaMutationModeAria).toBe(
      "ga mutation mode",
    );
    expect(en.generativeConstraints.gaCrossoverModeAria).toBe(
      "ga crossover mode",
    );

    // the machine tokens stay Latin inside the Persian arias
    expect(fa.generativeConstraints.gaMutationModeAria).toContain("GA");
    expect(fa.generativeConstraints.gaCrossoverModeAria).toContain("GA");

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.generativeConstraints)) {
      expect(
        fa.generativeConstraints[
          key as keyof typeof fa.generativeConstraints
        ],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian aria anchor pinned literally (the registry aria)
    expect(fa.generativeConstraints.registryPriorAria).toBe(
      "پیشینِ رجیستریِ نشست",
    );
  });
});

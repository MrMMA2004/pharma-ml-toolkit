import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";
import type { PriorView } from "@/services/generative/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r575 — the aria-label long tail, the thirty-rounds
 * firing r562-r591) — the Generate stage's FOUR aria-label chrome
 * rides the live locale through the ``generativeGenerate`` branch:
 *
 * - ``rlPriorAria`` — the RL lane's prior select;
 * - ``mctsPriorAria`` — the MCTS lane's prior select (the tree
 *   policy);
 * - ``mctsPrefixAria`` — the MCTS lane's prefix input (the
 *   extension-mode root);
 * - ``mctsTreePolicyRuleAria`` — the MCTS tree policy rule select;
 * - ``requestFailedPrefix`` — the page-level shared ErrorBanner's
 *   hard-coded "Request failed:" prefix (the datasetsImport
 *   precedent: the shared subcomponent's key rides the page's first
 *   body branch, the banner binds its own useTranslation hook; the
 *   message itself stays the machine error string, verbatim).
 *
 * The r550 flight closed this stage's visible chrome and adjudicated
 * the four selects' arias machine page-local hooks; this lane
 * re-adjudicates them dictionary chrome (the accessible names follow
 * the live locale) while every VALUE stays machine — the prior
 * registry's own option text, the UCT (v2)/PUCT (v1) options, the
 * prefix placeholder's SMILES example token, and the chart
 * instrumentation (the RL/MCTS step-curve ariaLabels stay machine per
 * the chart-aria precedent).
 *
 * PROVENANCE (the honest split of r575): the ride (the aria
 * attribute swaps inside the Generate stage region of
 * GenerativePage.tsx plus the ErrorBanner prefix), this twin, and
 * the staged ``generativeGenerate`` key-appends were authored
 * together by the r575 wave-1 GEN-PAGE session; the main session
 * lands the staged dictionaries and verifies tsc/vitest after the
 * wave merges. The English values are byte-identical to the page's
 * pre-flight aria literals; the Persian is a real translation under
 * the flight-1 rules (RL, MCTS stay Latin inside the Persian prose).
 * Services are mocked at the network boundary only; the stage nav
 * rides the shared genStageNav helpers.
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

/** The backend's own prior registry row (the RL / MCTS selects list
 *  it verbatim). */
const REGISTRY_PRIOR: PriorView = {
  prior_id: "prior-000575",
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
  sample_url: "/api/v1/generative/priors/prior-000575/sample",
};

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

/** Open one of the three optimize lanes: click the method card (the
 *  select-method stage's own registry titles stay machine there),
 *  then the Generate nav. */
async function openMethodLane(cardTitle: string): Promise<void> {
  await renderAtStage("Select Generation Method");
  const card = await screen.findByRole("heading", { name: cardTitle });
  await userEvent.click(card.closest("div")!);
  await gotoStage("Generate");
  await waitFor(() => {
    expect(generativeMocks.objectives).toHaveBeenCalled();
  });
}

describe("the Generate stage aria lane under the live locale (phase 6 r575)", () => {
  it("rides the RL prior select's aria from the dictionary with the machine registry rows", async () => {
    await openMethodLane("RL optimization (REINVENT-style)");

    // the RL lane's prior select carries the dictionary aria (the
    // English value is the pre-flight literal verbatim)
    const priorSelect = screen.getByLabelText(
      en.generativeGenerate.rlPriorAria,
    );
    expect(priorSelect).toHaveValue("");
    // the engine's-own option rides the dictionary; the registry's
    // own row stays machine (the backend's measured text verbatim)
    expect(
      within(priorSelect).getByText(en.generativeGenerate.engineOwnPriorOption),
    ).toBeInTheDocument();
    expect(
      within(priorSelect).getByText("smiles-prior · 10 SMILES"),
    ).toBeInTheDocument();
    // the MCTS lane's controls never render here
    expect(
      screen.queryByLabelText(en.generativeGenerate.mctsPriorAria),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeGenerate.mctsPrefixAria),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeGenerate.mctsTreePolicyRuleAria),
    ).not.toBeInTheDocument();
  });

  it("rides the MCTS lane's three control arias from the dictionary with the machine vocabularies", async () => {
    await openMethodLane("MCTS designer (ChemTSv2-style)");

    // the tree-policy prior select carries the dictionary aria
    const priorSelect = screen.getByLabelText(
      en.generativeGenerate.mctsPriorAria,
    );
    expect(priorSelect).toHaveValue("");
    expect(
      within(priorSelect).getByText("smiles-prior · 10 SMILES"),
    ).toBeInTheDocument();
    // the prefix input carries the dictionary aria with the
    // dictionary placeholder (the SMILES example token stays Latin
    // inside)
    const prefixInput = screen.getByLabelText(
      en.generativeGenerate.mctsPrefixAria,
    );
    expect(prefixInput).toHaveValue("");
    expect(prefixInput).toHaveAttribute(
      "placeholder",
      en.generativeGenerate.prefixPlaceholder,
    );
    // the tree-policy rule select carries the dictionary aria; the
    // options stay the engine's own machine vocabulary
    const ruleSelect = screen.getByLabelText(
      en.generativeGenerate.mctsTreePolicyRuleAria,
    );
    expect(ruleSelect).toHaveValue("uct");
    expect(within(ruleSelect).getByText("UCT (v2)")).toBeInTheDocument();
    expect(within(ruleSelect).getByText("PUCT (v1)")).toBeInTheDocument();
    // the RL lane's select never renders here
    expect(
      screen.queryByLabelText(en.generativeGenerate.rlPriorAria),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the arias follow the locale, the machine values stay", async () => {
    await openMethodLane("MCTS designer (ChemTSv2-style)");
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the three controls' accessible names follow the Persian; the
    // UCT/PUCT options stay the engine's own machine vocabulary
    const priorSelect = screen.getByLabelText(
      fa.generativeGenerate.mctsPriorAria,
    );
    expect(priorSelect).toHaveValue("");
    expect(
      within(priorSelect).getByText("smiles-prior · 10 SMILES"),
    ).toBeInTheDocument();
    const prefixInput = screen.getByLabelText(
      fa.generativeGenerate.mctsPrefixAria,
    );
    expect(prefixInput).toHaveAttribute(
      "placeholder",
      fa.generativeGenerate.prefixPlaceholder,
    );
    const ruleSelect = screen.getByLabelText(
      fa.generativeGenerate.mctsTreePolicyRuleAria,
    );
    expect(ruleSelect).toHaveValue("uct");
    expect(within(ruleSelect).getByText("UCT (v2)")).toBeInTheDocument();
    // the English accessible names are gone
    expect(
      screen.queryByLabelText(en.generativeGenerate.mctsPriorAria),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeGenerate.mctsPrefixAria),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeGenerate.mctsTreePolicyRuleAria),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("rides the shared error banner's prefix from the dictionary; the machine error stays verbatim", async () => {
    generativeMocks.rlOptimize.mockRejectedValue(
      new Error("rl lane failed: engine offline"),
    );
    await openMethodLane("RL optimization (REINVENT-style)");

    await userEvent.click(
      screen.getByRole("button", { name: en.generativeGenerate.runRlButton }),
    );
    // the banner's prefix rides the dictionary (the English value is
    // the pre-flight literal verbatim); the backend's own error
    // string stays machine, verbatim
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Request failed: rl lane failed: engine offline",
    );

    // the runtime locale switch moves the prefix; the machine error
    // string never moves
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(alert).toHaveTextContent(
      `${fa.generativeGenerate.requestFailedPrefix} rl lane failed: engine offline`,
    );
    expect(alert).toHaveTextContent("rl lane failed: engine offline");
  });
});

describe("the r575 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen aria anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.generativeGenerate).sort()).toEqual(
      Object.keys(en.generativeGenerate).sort(),
    );
    expect(Object.keys(en.generativeGenerate)).toHaveLength(65);

    // the frozen English aria anchors (the pre-flight aria literals
    // and the banner prefix verbatim)
    expect(en.generativeGenerate.rlPriorAria).toBe("the RL lane's prior");
    expect(en.generativeGenerate.mctsPriorAria).toBe(
      "the MCTS lane's prior (the tree policy)",
    );
    expect(en.generativeGenerate.mctsPrefixAria).toBe(
      "the MCTS lane's prefix",
    );
    expect(en.generativeGenerate.mctsTreePolicyRuleAria).toBe(
      "the MCTS tree policy rule",
    );
    expect(en.generativeGenerate.requestFailedPrefix).toBe("Request failed:");

    // the machine tokens stay Latin inside the Persian arias
    expect(fa.generativeGenerate.rlPriorAria).toContain("RL");
    expect(fa.generativeGenerate.mctsPriorAria).toContain("MCTS");
    expect(fa.generativeGenerate.mctsPrefixAria).toContain("MCTS");
    expect(fa.generativeGenerate.mctsTreePolicyRuleAria).toContain("MCTS");

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.generativeGenerate)) {
      expect(
        fa.generativeGenerate[key as keyof typeof fa.generativeGenerate],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian aria anchor pinned literally (the banner prefix,
    // the datasetsImport precedent's own value)
    expect(fa.generativeGenerate.requestFailedPrefix).toBe(
      "درخواست شکست خورد:",
    );
  });
});

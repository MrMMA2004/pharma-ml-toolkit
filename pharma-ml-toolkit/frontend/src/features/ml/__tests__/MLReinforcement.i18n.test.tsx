import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReinforceLane } from "@/features/ml/UnsupervisedLearningLane";
import type { ReinforceRunView } from "@/services/ml/unsupervised";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 46 — the ML page-body's Reinforcement Learning
 * lane, the Machine Learning workspace continuing, the thirty-rounds
 * firing continuing) — the EXPERIMENTAL lane rides the live locale
 * through the new ``mlReinforcement`` branch (the FeatureChips
 * precedent: the component itself binds the dictionary, so the
 * standalone render IS the page's lane): the experimental header with
 * its scientific-honesty note, the agent select's prose parentheticals,
 * the episodes/seed labels, the Train button with its busy label, and
 * the result lines' chrome templates (the experimental-result line,
 * the success-rate line with its never-settled verdict, the reward
 * curve, the greedy-policy line) localize.
 *
 * Every VALUE stays machine — the algorithm names on the option
 * displays (Q-Learning, SARSA, DQN, REINFORCE, Actor-Critic), the env
 * string, the engine's own notes, the success rate and the reward
 * numbers. The machine tokens stay Latin inside the Persian prose.
 *
 * Services are mocked at the network boundary only; the component, its
 * state machine, and the DOM are the real ones.
 */

const reinforceMocks = vi.hoisted(() => ({
  train: vi.fn(),
  evaluate: vi.fn(),
  methods: vi.fn(),
}));

vi.mock("@/services/ml/unsupervised", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/unsupervised")>();
  return {
    ...actual,
    reinforceApi: {
      ...actual.reinforceApi,
      train: reinforceMocks.train,
      evaluate: reinforceMocks.evaluate,
      methods: reinforceMocks.methods,
    },
    unsupervisedApi: actual.unsupervisedApi,
  };
});

const RL_RESULT: ReinforceRunView = {
  method: "q_learning",
  env: "GridWorldEnv(rows=4, cols=5)",
  success_rate: 1.0,
  reward_curve: {
    episodes: 150,
    first_20_mean: -1.2,
    last_20_mean: 0.69,
    max: 1.0,
    min: -2.0,
  },
  convergence_episode: 95,
  hyperparams: { alpha: 0.1, gamma: 0.99, epsilon: 0.1, seed: 42 },
  policy: { "0": 0, "1": 0, "2": 2 },
  value_table_preview: [0.98, 0.96],
  notes: ["tabular q_learning, deterministic grid world"],
  experimental: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  reinforceMocks.train.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML Reinforcement Learning lane under the live locale (phase 6 flight 46)", () => {
  it("renders the lane chrome from the dictionary with the machine rows standing", async () => {
    reinforceMocks.train.mockResolvedValue({ result: RL_RESULT });
    render(<ReinforceLane />);

    // the experimental header rides the branch (the English values are
    // the pre-flight literals verbatim)
    expect(screen.getByText(en.mlReinforcement.title)).toBeInTheDocument();
    expect(screen.getByText(en.mlReinforcement.headerNote)).toBeInTheDocument();
    expect(screen.getByText(en.mlReinforcement.agentLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlReinforcement.episodesLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlReinforcement.seedLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlReinforcement.trainButton }),
    ).toBeInTheDocument();

    // the agent select's displays ride the branch with the canonical
    // algorithm names standing
    for (const option of [
      en.mlReinforcement.agentOptionQLearning,
      en.mlReinforcement.agentOptionSarsa,
      en.mlReinforcement.agentOptionDqn,
      en.mlReinforcement.agentOptionReinforce,
      en.mlReinforcement.agentOptionActorCritic,
    ]) {
      expect(
        screen.getByRole("option", { name: option }),
      ).toBeInTheDocument();
    }

    // the training round trip: the result lines ride the branch
    // templates with the machine values standing
    await userEvent.click(
      screen.getByRole("button", { name: en.mlReinforcement.trainButton }),
    );
    expect(
      await screen.findByText(/experimental result — q_learning over GridWorldEnv\(rows=4, cols=5\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/success rate 100\.0% · convergence episode 95/)).toBeInTheDocument();
    expect(
      screen.getByText(/reward curve: 150 episodes · first-20 mean -1\.200 → last-20 mean 0\.690 · max 1\.000/),
    ).toBeInTheDocument();
    expect(screen.getByText(/greedy policy over 3 states; actions 0\/2/)).toBeInTheDocument();

    // the engine's own notes stay machine (rendered verbatim)
    expect(
      screen.getByText(/tabular q_learning, deterministic grid world/),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens and the machine rows survive", async () => {
    reinforceMocks.train.mockResolvedValue({ result: RL_RESULT });
    render(<ReinforceLane />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlReinforcement.trainButton }),
    );
    expect(
      await screen.findByText(/success rate 100\.0% · convergence episode 95/),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch
    expect(screen.getByText(fa.mlReinforcement.title)).toBeInTheDocument();
    expect(screen.getByText(fa.mlReinforcement.headerNote)).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlReinforcement.title),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlReinforcement.trainButton }),
    ).toBeInTheDocument();

    // the result-line templates re-render Persian with the machine
    // values standing and the tokens Latin
    expect(
      screen.getByText(/نتیجهٔ آزمایشی — q_learning بر GridWorldEnv\(rows=4, cols=5\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/نرخِ موفقیت 100\.0% · اپیزودِ همگرایی 95/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/منحنیِ پاداش: 150 اپیزود · میانگینِ ۲۰-نخست -1\.200/),
    ).toBeInTheDocument();

    // the algorithm names on the option displays stay Latin inside the
    // Persian branch (the canonical names never localize)
    expect(
      screen.getByRole("option", { name: fa.mlReinforcement.agentOptionQLearning }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "SARSA (TDِ on-policy)" }),
    ).toBeInTheDocument();

    // the engine's own notes survive verbatim
    expect(
      screen.getByText(/tabular q_learning, deterministic grid world/),
    ).toBeInTheDocument();
  });

  it("the honest never-settled verdict and the request vocabulary stay machine under both locales", async () => {
    reinforceMocks.train.mockResolvedValue({
      result: { ...RL_RESULT, convergence_episode: null, success_rate: 0.42 },
    });
    render(<ReinforceLane />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlReinforcement.trainButton }),
    );

    // the English branch's honest verdict rides the success-rate template
    expect(
      await screen.findByText(/success rate 42\.0% · convergence episode never settled \(reported honestly\)/),
    ).toBeInTheDocument();

    // the request vocabulary the route receives stays machine
    const body = reinforceMocks.train.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(body).toMatchObject({
      method: "q_learning",
      rows: 4,
      cols: 5,
      episodes: 150,
      seed: 42,
      mode: "sync",
    });

    // under Persian: the same degenerate answer rides the Persian verdict
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    reinforceMocks.train.mockClear();
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlReinforcement.trainButton }),
    );
    expect(
      await screen.findByText(/هرگز جا نیفتاد \(صادقانه گزارش شد\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/42\.0%/)).toBeInTheDocument();
    expect((reinforceMocks.train.mock.calls[0]?.[0] as Record<string, unknown>)["method"]).toBe("q_learning");
  });

  it("renders the lane in Persian from the start with the machine vocabulary standing", async () => {
    getSettingsStore().update({ language: "fa" });
    reinforceMocks.train.mockResolvedValue({ result: RL_RESULT });
    render(<ReinforceLane />);

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(screen.getByText(fa.mlReinforcement.title)).toBeInTheDocument();
    expect(screen.getByText(fa.mlReinforcement.agentLabel)).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlReinforcement.title),
    ).not.toBeInTheDocument();

    // the canonical algorithm names stay Latin under the Persian branch
    expect(
      screen.getByRole("option", { name: fa.mlReinforcement.agentOptionDqn }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "REINFORCE (گرادیانِ سیاست)" })).toBeInTheDocument();

    // the training round trip rides the Persian templates with the
    // machine values standing
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlReinforcement.trainButton }),
    );
    expect(
      await screen.findByText(/سیاستِ حریصانه بر 3 حالت؛ کنش‌ها 0\/2/),
    ).toBeInTheDocument();
    expect(screen.getByText(/GridWorldEnv\(rows=4, cols=5\)/)).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlReinforcement).sort()).toEqual(
      Object.keys(en.mlReinforcement).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim)
    expect(en.mlReinforcement.title).toBe("Reinforcement Learning — experimental");
    expect(en.mlReinforcement.headerNote).toBe(
      "The reinforcement-learning lane over the REAL engine: Q-learning · SARSA · a compact DQN (NumPy MLP + replay + frozen target) · REINFORCE · actor-critic on the deterministic grid world — NOT supervised registry entries and NOT pharmaceutical models (the scientific honesty the lane carries)",
    );
    expect(en.mlReinforcement.agentOptionQLearning).toBe("Q-Learning (off-policy TD)");
    expect(en.mlReinforcement.agentOptionActorCritic).toBe("Actor-Critic (tabular)");
    expect(en.mlReinforcement.trainButton).toBe("Train agent");
    expect(en.mlReinforcement.jobSubmittedTemplate).toBe(
      "submitted as job {0} — watch the Job Center; sync mode re-runs inline",
    );
    expect(en.mlReinforcement.successRateTemplate).toBe(
      "success rate {0} · convergence episode {1}",
    );
    expect(en.mlReinforcement.neverSettled).toBe(
      "never settled (reported honestly)",
    );
    expect(en.mlReinforcement.rewardCurveTemplate).toBe(
      "reward curve: {0} episodes · first-20 mean {1} → last-20 mean {2} · max {3}",
    );
    expect(en.mlReinforcement.policyTemplate).toBe(
      "greedy policy over {0} states; actions {1}",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlReinforcement.headerNote).toContain("Q-learning");
    expect(fa.mlReinforcement.headerNote).toContain("REINFORCE");
    expect(fa.mlReinforcement.agentOptionQLearning).toContain("Q-Learning");
    expect(fa.mlReinforcement.agentOptionDqn).toContain("NumPy");
    expect(fa.mlReinforcement.rewardCurveTemplate).toContain("اپیزود");
    expect(fa.mlReinforcement.policyTemplate).toContain("حالت");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlReinforcement)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});

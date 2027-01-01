import { describe, expect, it } from "vitest";

import { parseMctsOptimizeView } from "@/services/generative/client";

/**
 * GEN-4 (the roadmap's row 18) — the MCTS client pair: the strict
 * parser over the route's own answer.
 *
 * The honest clauses the roadmap pins:
 *
 *   the history rows' absent statistics stay null, never implied
 *   zeros; the leaderboard rows parse over the GA lane's own row
 *   parser; the prior view rides parsed (or stays null on the
 *   on-the-fly lane); a malformed answer is the parser's own
 *   refusal.
 */

const MCTS_ANSWER = {
  mode: "sync",
  optimization: {
    best: "Clc1ccccc1",
    best_score: 0.483,
    iterations: 6,
    history: [
      { cycle: 0, best_score: 0.396, best_smiles: "OF", mean_score: 0.025, n_unique: 1, n_nodes: 17, cache_hits: 2 },
      { cycle: 1, best_score: 0.483, best_smiles: "Clc1ccccc1", mean_score: 0.08, n_unique: 3, n_nodes: 41, cache_hits: 7 },
    ],
    metadata: { method: "mcts", seed: 42, iterations: 6, n_nodes: 58 },
    top: [
      { smiles: "Clc1ccccc1", score: 0.483, breakdown: {} },
    ],
  },
  prior: {
    prior_id: "prior-000111",
    name: "smiles-prior",
    n_train_smiles: 10,
    params: {},
    losses: [0.9, 0.5],
    corpus_source: { source: "inline", n: 10 },
    created_at: "2026-11-28T00:00:00Z",
  },
  note: "the ChemTSv2-style tree search over the REAL engine",
};

describe("parseMctsOptimizeView — the GEN-4 client pair", () => {
  it("mirrors the answer field-for-field (the history + the prior view)", () => {
    const parsed = parseMctsOptimizeView(MCTS_ANSWER, "mcts-optimize");
    expect(parsed.mode).toEqual("sync");
    expect(parsed.optimization.best).toEqual("Clc1ccccc1");
    expect(parsed.optimization.best_score).toEqual(0.483);
    expect(parsed.optimization.iterations).toEqual(6);
    expect(parsed.optimization.history).toHaveLength(2);
    expect(parsed.optimization.history[0]).toEqual({
      cycle: 0,
      best_score: 0.396,
      best_smiles: "OF",
      mean_score: 0.025,
      n_unique: 1,
      n_nodes: 17,
      cache_hits: 2,
    });
    expect(parsed.optimization.metadata["method"]).toEqual("mcts");
    expect(parsed.optimization.top[0]?.smiles).toEqual("Clc1ccccc1");
    expect(parsed.prior?.prior_id).toEqual("prior-000111");
    expect(parsed.note).toContain("tree search");
  });

  it("keeps absent statistics honestly null (never implied zeros)", () => {
    const parsed = parseMctsOptimizeView(
      {
        ...MCTS_ANSWER,
        optimization: {
          ...MCTS_ANSWER.optimization,
          history: [
            { cycle: 0, mean_score: 0.1 },
            { cycle: 1, mean_score: 0.2, n_unique: 4 },
          ],
        },
      },
      "mcts-optimize",
    );
    expect(parsed.optimization.history[0]?.n_unique).toBeNull();
    expect(parsed.optimization.history[0]?.best_score).toBeNull();
    expect(parsed.optimization.history[0]?.best_smiles).toBeNull();
    expect(parsed.optimization.history[1]?.n_unique).toEqual(4);
  });

  it("keeps the prior honestly null on the on-the-fly lane", () => {
    const parsed = parseMctsOptimizeView(
      { ...MCTS_ANSWER, prior: null },
      "mcts-optimize",
    );
    expect(parsed.prior).toBeNull();
  });

  it("refuses an answer without its optimization block", () => {
    expect(() =>
      parseMctsOptimizeView({ mode: "sync" }, "mcts-optimize"),
    ).toThrow(/the optimization block is missing/);
  });

  it("refuses an answer that lost its iterations/note", () => {
    const broken = {
      ...MCTS_ANSWER,
      optimization: { ...MCTS_ANSWER.optimization, iterations: null },
    };
    expect(() => parseMctsOptimizeView(broken, "mcts-optimize")).toThrow(
      /lost its iterations\/note/,
    );
  });

  it("refuses a non-object answer outright", () => {
    expect(() =>
      parseMctsOptimizeView("not-an-object", "mcts-optimize"),
    ).toThrow();
  });
});

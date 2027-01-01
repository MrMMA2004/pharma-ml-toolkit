import { beforeEach, describe, expect, it, vi } from "vitest";

import { saScoreApi } from "@/services/chemistry/client";
import { api } from "@/services/api/client";

/**
 * part25 Phase 4 — the SA-score client's own contract: the one POST to
 * /api/v1/chemistry/sa-score, the generated SAScoreRequest shape
 * (snake_case bounds, omitted when absent), and the provenance the card
 * must read before it shows a number (located.verified).
 */

vi.mock("@/services/api/client", () => ({
  api: { post: vi.fn() },
}));

const METHOD = "Ertl-Schuffenhauer synthetic accessibility score";

const PAYLOAD = {
  results: [
    {
      smiles: "CC(=O)Oc1ccccc1C(=O)O",
      score: 1.58,
      valid: true,
      error: null,
      canonicalSmiles: "CC(=O)Oc1ccccc1C(=O)O",
      method: METHOD,
      direction: "lower = estimated easier to synthesise",
    },
    {
      smiles: "bad",
      score: null,
      valid: false,
      error: "SMILES did not parse to a valid molecule",
      canonicalSmiles: null,
      method: METHOD,
      direction: "lower = estimated easier to synthesise",
    },
  ],
  n_total: 2,
  n_scored: 1,
  n_invalid: 1,
  filter: {
    min_sa: null,
    max_sa: null,
    active: false,
    kept_indices: [0, 1],
    rejected_indices: [],
  },
  statistics: { min: 1.58, max: 1.58, mean: 1.58, median: 1.58, std: 0 },
  method: METHOD,
  direction: "lower = estimated easier to synthesise",
  limitations: "not a synthesis route prediction",
  provenance: {
    file: "fpscores.pkl.gz",
    path: "Contrib/SA_Score/fpscores.pkl.gz",
    upstream:
      "https://github.com/rdkit/rdkit/blob/master/Contrib/SA_Score/fpscores.pkl.gz",
    license: "BSD-3-Clause",
    known_sha256: ["a".repeat(64)],
    located: {
      path: "/bundle/_internal/rdkit/Contrib/SA_Score/fpscores.pkl.gz",
      source: "rdkit-wheel",
      size_bytes: 3848394,
      sha256: "a".repeat(64),
      verified: true,
      matched_pin: "rdkit 2026.9.1",
    },
  },
  elapsed_seconds: 0.01,
};

describe("saScoreApi", () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset();
    vi.mocked(api.post).mockResolvedValue(PAYLOAD);
  });

  it("posts the generated request shape without absent bounds", async () => {
    const out = await saScoreApi.score(["CCO", "bad"]);
    expect(api.post).toHaveBeenCalledWith("/api/v1/chemistry/sa-score", {
      smiles: ["CCO", "bad"],
    });
    expect(out.n_scored).toBe(1);
    expect(out.n_invalid).toBe(1);
    expect(out.results[1]?.score).toBeNull();
  });

  it("carries the filter bounds as snake_case fields", async () => {
    await saScoreApi.score(["CCO"], { minSa: 1.5, maxSa: 4 });
    expect(api.post).toHaveBeenCalledWith("/api/v1/chemistry/sa-score", {
      smiles: ["CCO"],
      min_sa: 1.5,
      max_sa: 4,
    });
  });

  it("exposes the database provenance the card must verify", async () => {
    const out = await saScoreApi.score(["CCO"]);
    expect(out.provenance.located?.verified).toBe(true);
    expect(out.provenance.located?.source).toBe("rdkit-wheel");
    expect(out.provenance.license).toBe("BSD-3-Clause");
    expect(out.provenance.path).toBe("Contrib/SA_Score/fpscores.pkl.gz");
  });
});

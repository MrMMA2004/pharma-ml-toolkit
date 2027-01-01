import { describe, expect, it } from "vitest";

import { parsePlifResponse } from "@/services/md/client";

/**
 * MD-2 (the roadmap's row 33) — the plif client pair: the strict
 * parser over the route's own answer.
 *
 * The honest clauses the roadmap pins:
 *
 *   the full payload     — the per-frame fingerprint matrix (0/1
 *                          codes in the engine's own order), the
 *                          per-frame counts, the census rows
 *                          (worst-first, occupancy <= 1) and the
 *                          frames-with-any totals narrow
 *                          field-for-field, the matrix length agreeing
 *                          with the frame count the route itself
 *                          reported;
 *   the empty census     — no interaction family in any frame is the
 *                          engine's own verdict, never an error: the
 *                          empty table parses;
 *   the refusals         — a non-bit matrix entry, a matrix row count
 *                          disagreeing with n_frames, a census
 *                          occupancy out of range, and a totals entry
 *                          above the frame count are the parser's own
 *                          labeled refusals.
 */

interface PlifFixture {
  source: string;
  n_frames: number;
  n_atoms: number;
  n_ligand: number;
  n_protein: number;
  interaction_order: string[];
  matrix: number[][];
  counts: number[][];
  census: Array<{
    ligand: number;
    protein: number;
    interaction: string;
    frames: number;
    occupancy: number;
  }>;
  totals: Record<string, number>;
}

const INTERACTION_ORDER = [
  "hydrophobic",
  "hbond_donor",
  "hbond_acceptor",
  "ionic",
  "pi_stack",
];

const PLIF_ANSWER: PlifFixture = {
  source: "inline",
  n_frames: 6,
  n_atoms: 8,
  n_ligand: 4,
  n_protein: 4,
  interaction_order: INTERACTION_ORDER,
  matrix: [
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
  ],
  counts: [
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
  ],
  census: [
    {
      ligand: 2, protein: 2, interaction: "ionic",
      frames: 6, occupancy: 1.0,
    },
    {
      ligand: 0, protein: 0, interaction: "hbond_donor",
      frames: 3, occupancy: 0.5,
    },
    {
      ligand: 1, protein: 1, interaction: "pi_stack",
      frames: 3, occupancy: 0.5,
    },
  ],
  totals: {
    hydrophobic: 0,
    hbond_donor: 3,
    hbond_acceptor: 0,
    ionic: 6,
    pi_stack: 3,
  },
};

describe("parsePlifResponse — the MD-2 client pair", () => {
  it("mirrors the full answer field-for-field (matrix + census + totals)", () => {
    const parsed = parsePlifResponse(PLIF_ANSWER, "plif");
    expect(parsed.source).toEqual("inline");
    expect(parsed.n_frames).toEqual(6);
    expect(parsed.n_atoms).toEqual(8);
    expect(parsed.n_ligand).toEqual(4);
    expect(parsed.n_protein).toEqual(4);
    expect(parsed.interaction_order).toEqual(INTERACTION_ORDER);
    // the per-frame fingerprint codes, verbatim
    expect(parsed.matrix).toEqual(PLIF_ANSWER.matrix);
    expect(parsed.counts).toEqual(PLIF_ANSWER.counts);
    // the census rows, worst-first, field-for-field
    expect(parsed.census).toEqual(PLIF_ANSWER.census);
    // the frames-with-any totals per family
    expect(parsed.totals).toEqual(PLIF_ANSWER.totals);
  });

  it("accepts the empty-census branch (the engine's own zero verdict)", () => {
    const noInteractions = structuredClone(PLIF_ANSWER);
    noInteractions.matrix = [[0, 0, 0, 0, 0]] as unknown as number[][];
    noInteractions.counts = [[0, 0, 0, 0, 0]] as unknown as number[][];
    noInteractions.n_frames = 1;
    noInteractions.census = [];
    noInteractions.totals = {
      hydrophobic: 0, hbond_donor: 0, hbond_acceptor: 0,
      ionic: 0, pi_stack: 0,
    };
    const parsed = parsePlifResponse(noInteractions, "plif");
    expect(parsed.census).toEqual([]);
    expect(parsed.matrix).toEqual([[0, 0, 0, 0, 0]]);
    expect(parsed.totals.pi_stack).toEqual(0);
  });

  it("refuses a non-bit matrix entry", () => {
    const badBit = structuredClone(PLIF_ANSWER);
    badBit.matrix[0] = [0, 2, 0, 1, 1];
    expect(() => parsePlifResponse(badBit, "plif")).toThrow(/non-bit/);
  });

  it("refuses a matrix that disagrees with n_frames", () => {
    const short = structuredClone(PLIF_ANSWER);
    short.matrix = short.matrix.slice(0, 3);
    expect(() => parsePlifResponse(short, "plif")).toThrow(
      /the matrix carries 3 rows, the trajectory has 6 frames/,
    );
  });

  it("refuses a census occupancy above 1", () => {
    const inflated = structuredClone(PLIF_ANSWER);
    inflated.census[0]!.occupancy = 1.5;
    expect(() => parsePlifResponse(inflated, "plif")).toThrow(
      /occupancy is out of range/,
    );
  });

  it("refuses a totals entry above the frame count", () => {
    const inflated = structuredClone(PLIF_ANSWER);
    inflated.totals.ionic = 9;
    expect(() => parsePlifResponse(inflated, "plif")).toThrow(
      /totals: ionic is not a frames-with-any count/,
    );
  });

  it("refuses a non-string interaction family", () => {
    const malformed = structuredClone(PLIF_ANSWER) as unknown as {
      interaction_order: unknown[];
    };
    malformed.interaction_order[0] = 42;
    expect(() => parsePlifResponse(malformed, "plif")).toThrow(
      /interaction_order\[0\] is not a string/,
    );
  });
});

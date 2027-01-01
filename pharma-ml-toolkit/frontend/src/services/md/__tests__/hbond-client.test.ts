import { describe, expect, it } from "vitest";

import { parseHbondResponse } from "@/services/md/client";

/**
 * MD-1 (the roadmap's row 31) — the hbond client pair: the strict
 * parser over the route's own answer.
 *
 * The honest clauses the roadmap pins:
 *
 *   the full payload     — the per-frame timeline, the pair-occupancy
 *                          table (worst-first), and the salt-bridge
 *                          block narrow field-for-field, the timeline
 *                          lengths agreeing with the frame count the
 *                          route itself reported;
 *   the null salt branch  — the charged lists were not given, so
 *                          `salt_bridges` is null, never a fabricated
 *                          zero timeline;
 *   the empty-pairs table — a criterion no pair satisfies answers an
 *                          empty table (the zero timeline is the
 *                          engine's own verdict, never an error);
 *   the refusals          — a missing timeline, a non-numeric
 *                          occupancy, a malformed pairs row, and a
 *                          timeline that disagrees with `n_frames` are
 *                          the parser's own labeled refusals.
 */

/**
 * The route's own answer shape, typed loosely enough that the
 * malformed-payload branches below can hold the broken values the
 * parser must refuse.
 */
interface HbondFixture {
  source: string;
  n_frames: number;
  n_atoms: number;
  distance_cutoff: number;
  angle_cutoff: number;
  salt_bridge_cutoff: number;
  hbond: {
    timeline: number[];
    mean: number;
    min: number;
    max: number;
  };
  pairs: Array<{
    donor: number;
    acceptor: number;
    frames: number;
    occupancy: number;
  } | null>;
  salt_bridges: { timeline: number[]; mean: number } | null;
}

const HBOND_ANSWER: HbondFixture = {
  source: "inline",
  n_frames: 6,
  n_atoms: 8,
  distance_cutoff: 3.5,
  angle_cutoff: 130.0,
  salt_bridge_cutoff: 4.0,
  hbond: {
    timeline: [2.0, 2.0, 2.0, 1.0, 1.0, 1.0],
    mean: 1.5,
    min: 1.0,
    max: 2.0,
  },
  pairs: [
    { donor: 0, acceptor: 2, frames: 6, occupancy: 1.0 },
    { donor: 3, acceptor: 5, frames: 3, occupancy: 0.5 },
  ],
  salt_bridges: { timeline: [1.0, 1.0, 1.0, 1.0, 1.0, 1.0], mean: 1.0 },
};

describe("parseHbondResponse — the MD-1 client pair", () => {
  it("mirrors the full answer field-for-field (pairs + salt_bridges)", () => {
    const parsed = parseHbondResponse(HBOND_ANSWER, "hbond");
    expect(parsed.source).toEqual("inline");
    expect(parsed.n_frames).toEqual(6);
    expect(parsed.n_atoms).toEqual(8);
    expect(parsed.distance_cutoff).toEqual(3.5);
    expect(parsed.angle_cutoff).toEqual(130.0);
    expect(parsed.salt_bridge_cutoff).toEqual(4.0);
    expect(parsed.hbond.timeline).toEqual([2, 2, 2, 1, 1, 1]);
    expect(parsed.hbond.mean).toEqual(1.5);
    expect(parsed.hbond.min).toEqual(1.0);
    expect(parsed.hbond.max).toEqual(2.0);
    // the pair table, worst-first, field-for-field
    expect(parsed.pairs).toEqual([
      { donor: 0, acceptor: 2, frames: 6, occupancy: 1.0 },
      { donor: 3, acceptor: 5, frames: 3, occupancy: 0.5 },
    ]);
    // the salt-bridge timeline rides the answer's own block
    expect(parsed.salt_bridges?.timeline).toEqual([1, 1, 1, 1, 1, 1]);
    expect(parsed.salt_bridges?.mean).toEqual(1.0);
  });

  it("accepts the null salt_bridges branch (the charged lists were not given)", () => {
    const noSalt = structuredClone(HBOND_ANSWER);
    noSalt.salt_bridges = null;
    const parsed = parseHbondResponse(noSalt, "hbond");
    expect(parsed.salt_bridges).toEqual(null);
    // the H-bond lane itself still carries its verdict
    expect(parsed.hbond.timeline).toHaveLength(6);
    expect(parsed.pairs).toHaveLength(2);
  });

  it("accepts the empty-pairs branch (the engine's own zero verdict)", () => {
    const zeroTimeline = structuredClone(HBOND_ANSWER);
    zeroTimeline.hbond = {
      timeline: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
      mean: 0.0,
      min: 0.0,
      max: 0.0,
    };
    zeroTimeline.pairs = [];
    zeroTimeline.salt_bridges = null;
    const parsed = parseHbondResponse(zeroTimeline, "hbond");
    expect(parsed.pairs).toEqual([]);
    expect(parsed.hbond.max).toEqual(0);
    expect(parsed.salt_bridges).toEqual(null);
  });

  it("refuses a missing timeline", () => {
    const missing = structuredClone(HBOND_ANSWER);
    delete (missing.hbond as Record<string, unknown>)["timeline"];
    expect(() => parseHbondResponse(missing, "hbond")).toThrow(/timeline/);
  });

  it("refuses a non-numeric occupancy in a pairs row", () => {
    const badOccupancy = structuredClone(HBOND_ANSWER);
    (badOccupancy.pairs[1]! as Record<string, unknown>)["occupancy"] =
      "half";
    expect(() => parseHbondResponse(badOccupancy, "hbond")).toThrow(
      /pairs\[1\].*not a finite number/,
    );
  });

  it("refuses a malformed pairs row (a missing donor field)", () => {
    const badRow = structuredClone(HBOND_ANSWER);
    delete (badRow.pairs[0]! as Record<string, unknown>)["donor"];
    expect(() => parseHbondResponse(badRow, "hbond")).toThrow(
      /pairs\[0\].*not a finite number/,
    );
    // a pairs row that is not even an object is its own refusal
    const notObject = structuredClone(HBOND_ANSWER);
    notObject.pairs = [null];
    expect(() => parseHbondResponse(notObject, "hbond")).toThrow(/object/);
  });

  it("refuses a timeline that disagrees with the route's own n_frames", () => {
    const ragged = structuredClone(HBOND_ANSWER);
    (ragged.hbond as Record<string, unknown>)["timeline"] = [2.0, 2.0];
    expect(() => parseHbondResponse(ragged, "hbond")).toThrow(
      /timeline carries 2 points, the trajectory has 6 frames/,
    );
    // the salt timeline is held to the same agreement
    const raggedSalt = structuredClone(HBOND_ANSWER);
    (raggedSalt.salt_bridges as Record<string, unknown>)["timeline"] = [
      1.0, 1.0, 1.0,
    ];
    expect(() => parseHbondResponse(raggedSalt, "hbond")).toThrow(
      /salt timeline carries 3 points, the trajectory has 6 frames/,
    );
  });

  it("refuses a non-object answer and a bogus source lane", () => {
    expect(() => parseHbondResponse(null, "hbond")).toThrow(/object/);
    // an array is not an answer object either — its own refusal
    expect(() => parseHbondResponse([1, 2], "hbond")).toThrow(/source/);
    const bogus = structuredClone(HBOND_ANSWER);
    (bogus as unknown as Record<string, unknown>)["source"] = "file";
    expect(() => parseHbondResponse(bogus, "hbond")).toThrow(/source/);
  });
});

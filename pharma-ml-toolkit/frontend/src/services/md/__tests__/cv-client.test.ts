import { describe, expect, it } from "vitest";

import { parseCvResponse } from "@/services/md/client";

/**
 * MD-3 (the roadmap's row 34) — the cv client pair: the strict parser
 * over the route's own answer.
 *
 * The honest clauses the roadmap pins:
 *
 *   the full payload     — the engine's own CVTable (time axis, the
 *                          named columns, one series row per frame),
 *                          the per-CV stats rows, and the COLVAR text
 *                          narrow field-for-field, the series row count
 *                          agreeing with n_frames and every row
 *                          carrying the declared CV count;
 *   the structured lane  — definitions_mode "structured" parses the
 *                          same way (the lane is a request-side
 *                          distinction, the answer shape identical);
 *   the refusals         — a table with a ragged row, a series count
 *                          disagreeing with n_frames, a missing stats
 *                          row, and a colvar without PLUMED's own
 *                          `#! FIELDS` header are the parser's own
 *                          labeled refusals.
 */

interface CvFixture {
  source: string;
  n_frames: number;
  n_atoms: number;
  n_cvs: number;
  definitions_mode: string;
  table: {
    time: number[];
    names: string[];
    series: number[][];
    source: string;
  };
  stats: Record<string, { mean: number; std: number; min: number; max: number }>;
  colvar: string;
}

const CV_ANSWER: CvFixture = {
  source: "synthetic",
  n_frames: 3,
  n_atoms: 8,
  n_cvs: 2,
  definitions_mode: "plumed",
  table: {
    time: [0.0, 1.0, 2.0],
    names: ["d", "rg"],
    series: [
      [3.0, 1.5],
      [3.2, 1.6],
      [3.4, 1.7],
    ],
    source: "",
  },
  stats: {
    d: { mean: 3.2, std: 0.16329931618554522, min: 3.0, max: 3.4 },
    rg: { mean: 1.6, std: 0.08164965809277261, min: 1.5, max: 1.7 },
  },
  colvar:
    "#! FIELDS time d rg\n" +
    "0.000000 3.000000 1.500000\n" +
    "1.000000 3.200000 1.600000\n" +
    "2.000000 3.400000 1.700000\n",
};

describe("parseCvResponse — the MD-3 client pair", () => {
  it("mirrors the full answer field-for-field (table + stats + colvar)", () => {
    const parsed = parseCvResponse(CV_ANSWER, "cv");
    expect(parsed.source).toEqual("synthetic");
    expect(parsed.n_frames).toEqual(3);
    expect(parsed.n_cvs).toEqual(2);
    expect(parsed.definitions_mode).toEqual("plumed");
    expect(parsed.table.time).toEqual([0, 1, 2]);
    expect(parsed.table.names).toEqual(["d", "rg"]);
    expect(parsed.table.series).toEqual(CV_ANSWER.table.series);
    expect(parsed.stats.d).toEqual(CV_ANSWER.stats.d);
    expect(parsed.stats.rg).toEqual(CV_ANSWER.stats.rg);
    expect(parsed.colvar.startsWith("#! FIELDS time d rg")).toEqual(true);
  });

  it("accepts the structured lane's answer (the same shape)", () => {
    const structured = structuredClone(CV_ANSWER);
    structured.definitions_mode = "structured";
    const parsed = parseCvResponse(structured, "cv");
    expect(parsed.definitions_mode).toEqual("structured");
    expect(parsed.table.names).toEqual(["d", "rg"]);
  });

  it("refuses a series row that misses the declared CV count", () => {
    const ragged = structuredClone(CV_ANSWER);
    ragged.table.series[1] = [3.2]; // one column, not two
    expect(() => parseCvResponse(ragged, "cv")).toThrow(
      /a series row does not carry the declared 2 CVs/,
    );
  });

  it("refuses a series count that disagrees with n_frames", () => {
    const short = structuredClone(CV_ANSWER);
    short.table.series = short.table.series.slice(0, 1);
    expect(() => parseCvResponse(short, "cv")).toThrow(
      /the table carries 1 rows, the trajectory has 3 frames/,
    );
  });

  it("refuses a missing stats row", () => {
    const missing = structuredClone(CV_ANSWER);
    delete missing.stats.rg;
    expect(() => parseCvResponse(missing, "cv")).toThrow(/stats/);
  });

  it("refuses a colvar without PLUMED's own header", () => {
    const notColvar = structuredClone(CV_ANSWER);
    notColvar.colvar = "time d rg\n0.0 3.0 1.5\n";
    expect(() => parseCvResponse(notColvar, "cv")).toThrow(
      /colvar is not the engine's COLVAR text/,
    );
  });

  it("refuses an unknown definitions_mode", () => {
    const bad = structuredClone(CV_ANSWER);
    bad.definitions_mode = "yaml";
    expect(() => parseCvResponse(bad, "cv")).toThrow(
      /definitions_mode is neither plumed nor structured/,
    );
  });
});

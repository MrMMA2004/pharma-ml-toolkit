import { describe, expect, it } from "vitest";

import { parseDdiResponse } from "@/services/pkpd/client";

/**
 * PK-3 (the roadmap's row 29) — the DDI client pair: the strict parser
 * over the route's own answer (either lane).
 *
 * The honest clauses the roadmap pins:
 *
 *   the full inhibition payload with the observed anchor + the network
 *   block mirrors field-for-field (every scalar, the FDA vocabulary
 *   badge, the Guest window, both within-verdicts, the per-group
 *   network rows with the optional median_cmax_ratio); the
 *   qualification payload carries the GMFE scorecard; the null
 *   branches (no observed anchor, no network) answer null, never a
 *   fabricated verdict; a malformed answer is the parser's own
 *   refusal (a missing scalar, a non-numeric GMFE, an out-of-vocabulary
 *   classification, a non-boolean within_guest, a bogus ki_source).
 */

const INHIBITION_ANSWER: Record<string, unknown> = {
  mode: "inhibition",
  ki: 1.0,
  ki_source: "direct",
  inhibitor_conc: 10.0,
  fm: 1.0,
  r_inhibition: 11.0,
  clint_multiplier: 0.09090909090909091,
  auc_ratio: 11.0,
  classification: "strong inhibitor",
  observed: {
    ratio: 11.0,
    guest_limits: { lower: 9.0, upper: 13.5 },
    within_guest: true,
    within_twofold: true,
    classification: "strong inhibitor",
    qualification: {
      n: 1,
      gmfe: 1.0,
      fraction_within_twofold: 1.0,
      fraction_within_guest: 1.0,
    },
  },
  network: {
    victim: "Digoxin",
    n_records: 34,
    groups: [
      {
        perpetrator: "Rifampicin",
        route: "PO",
        n: 11,
        median_auc_ratio: 0.844,
        min_auc_ratio: 0.683,
        max_auc_ratio: 1.462,
        median_cmax_ratio: 0.771,
      },
      {
        // the engine's own optional per-group field: absent here
        perpetrator: "Verapamil",
        route: "IV",
        n: 2,
        median_auc_ratio: 1.613336,
        min_auc_ratio: 1.1,
        max_auc_ratio: 2.0,
      },
    ],
  },
};

const QUALIFICATION_ANSWER: Record<string, unknown> = {
  mode: "qualification",
  n_pairs: 3,
  metrics: {
    n: 3,
    gmfe: 1.0729,
    fraction_within_twofold: 1.0,
    fraction_within_guest: 0.6667,
  },
  network: null,
};

describe("parseDdiResponse — the PK-3 client pair", () => {
  it("mirrors the full inhibition answer field-for-field", () => {
    const parsed = parseDdiResponse(
      structuredClone(INHIBITION_ANSWER),
      "ddi",
    );
    if (parsed.mode !== "inhibition") {
      throw new Error("the parser narrowed the wrong lane");
    }
    expect(parsed.ki).toEqual(1.0);
    expect(parsed.ki_source).toEqual("direct");
    expect(parsed.inhibitor_conc).toEqual(10.0);
    expect(parsed.fm).toEqual(1.0);
    expect(parsed.r_inhibition).toEqual(11.0);
    expect(parsed.clint_multiplier).toEqual(0.09090909090909091);
    expect(parsed.auc_ratio).toEqual(11.0);
    expect(parsed.classification).toEqual("strong inhibitor");
    // the observed-anchor verdict
    expect(parsed.observed).not.toBeNull();
    expect(parsed.observed?.ratio).toEqual(11.0);
    expect(parsed.observed?.guest_limits.lower).toEqual(9.0);
    expect(parsed.observed?.guest_limits.upper).toEqual(13.5);
    expect(parsed.observed?.within_guest).toBe(true);
    expect(parsed.observed?.within_twofold).toBe(true);
    expect(parsed.observed?.classification).toEqual("strong inhibitor");
    expect(parsed.observed?.qualification.gmfe).toEqual(1.0);
    // the real network block
    expect(parsed.network?.victim).toEqual("Digoxin");
    expect(parsed.network?.n_records).toEqual(34);
    expect(parsed.network?.groups).toHaveLength(2);
    expect(parsed.network?.groups[0]?.median_cmax_ratio).toEqual(0.771);
    expect(parsed.network?.groups[1]?.median_cmax_ratio).toBeNull();
    expect(parsed.network?.groups[1]?.median_auc_ratio).toEqual(1.613336);
  });

  it("mirrors the qualification scorecard", () => {
    const parsed = parseDdiResponse(
      structuredClone(QUALIFICATION_ANSWER),
      "ddi",
    );
    if (parsed.mode !== "qualification") {
      throw new Error("the parser narrowed the wrong lane");
    }
    expect(parsed.n_pairs).toEqual(3);
    expect(parsed.metrics.n).toEqual(3);
    expect(parsed.metrics.gmfe).toEqual(1.0729);
    expect(parsed.metrics.fraction_within_twofold).toEqual(1.0);
    expect(parsed.metrics.fraction_within_guest).toEqual(0.6667);
    expect(parsed.network).toBeNull();
  });

  it("answers null for the absent observed anchor and network", () => {
    const bare = structuredClone(INHIBITION_ANSWER);
    bare.observed = null;
    bare.network = null;
    const parsed = parseDdiResponse(bare, "ddi");
    if (parsed.mode !== "inhibition") {
      throw new Error("the parser narrowed the wrong lane");
    }
    expect(parsed.observed).toBeNull();
    expect(parsed.network).toBeNull();
    // the verdict itself still renders from the engine's own numbers
    expect(parsed.auc_ratio).toEqual(11.0);
  });

  it("keeps the Cheng-Prusoff ki_source branch", () => {
    const derived = structuredClone(INHIBITION_ANSWER);
    derived.ki = 1.5375;
    derived.ki_source = "chen_prusoff";
    const parsed = parseDdiResponse(derived, "ddi");
    if (parsed.mode !== "inhibition") {
      throw new Error("the parser narrowed the wrong lane");
    }
    expect(parsed.ki).toEqual(1.5375);
    expect(parsed.ki_source).toEqual("chen_prusoff");
  });

  it("refuses a missing or non-numeric inhibition scalar", () => {
    const missing = structuredClone(INHIBITION_ANSWER);
    delete (missing as Record<string, unknown>)["auc_ratio"];
    expect(() => parseDdiResponse(missing, "ddi")).toThrow(
      /inhibition scalar/,
    );
    const malformed = structuredClone(INHIBITION_ANSWER);
    malformed.auc_ratio = "not a number";
    expect(() => parseDdiResponse(malformed, "ddi")).toThrow(
      /inhibition scalar/,
    );
    const nanKi = structuredClone(INHIBITION_ANSWER);
    nanKi.ki = Number.NaN;
    expect(() => parseDdiResponse(nanKi, "ddi")).toThrow(/inhibition scalar/);
  });

  it("refuses a non-numeric or missing GMFE metric", () => {
    const broken = structuredClone(QUALIFICATION_ANSWER);
    (broken["metrics"] as Record<string, unknown>)["gmfe"] = "1.07";
    expect(() => parseDdiResponse(broken, "ddi")).toThrow(
      /qualification metric/,
    );
    const missing = structuredClone(QUALIFICATION_ANSWER);
    delete (missing["metrics"] as Record<string, unknown>)["gmfe"];
    expect(() => parseDdiResponse(missing, "ddi")).toThrow(
      /qualification metric/,
    );
    // the observed anchor's own qualification block is narrowed too
    const anchor = structuredClone(INHIBITION_ANSWER);
    const anchorQualification = (anchor["observed"] as Record<string, unknown>)[
      "qualification"
    ] as Record<string, unknown>;
    anchorQualification["fraction_within_guest"] = null;
    expect(() => parseDdiResponse(anchor, "ddi")).toThrow(
      /qualification metric/,
    );
  });

  it("refuses an out-of-vocabulary classification", () => {
    const bogus = structuredClone(INHIBITION_ANSWER);
    bogus["classification"] = "very strong inhibitor";
    expect(() => parseDdiResponse(bogus, "ddi")).toThrow(
      /FDA 2020 vocabulary/,
    );
    const anchorBogus = structuredClone(INHIBITION_ANSWER);
    (anchorBogus["observed"] as Record<string, unknown>)["classification"] =
      "none";
    expect(() => parseDdiResponse(anchorBogus, "ddi")).toThrow(
      /FDA 2020 vocabulary/,
    );
  });

  it("refuses a bogus ki_source or a bogus mode", () => {
    const bogusSource = structuredClone(INHIBITION_ANSWER);
    bogusSource["ki_source"] = "guess";
    expect(() => parseDdiResponse(bogusSource, "ddi")).toThrow(/ki_source/);
    const bogusMode = structuredClone(INHIBITION_ANSWER);
    bogusMode["mode"] = "induction";
    expect(() => parseDdiResponse(bogusMode, "ddi")).toThrow(/mode/);
    expect(() => parseDdiResponse(null, "ddi")).toThrow(/object/);
    // a non-object answer fails the mode narrowing (an array is an
    // object to typeof, but carries no mode)
    expect(() => parseDdiResponse([1, 2], "ddi")).toThrow(/mode/);
  });

  it("refuses a non-boolean within verdict or a malformed Guest limit", () => {
    const nonBoolean = structuredClone(INHIBITION_ANSWER);
    (nonBoolean["observed"] as Record<string, unknown>)["within_guest"] =
      "yes";
    expect(() => parseDdiResponse(nonBoolean, "ddi")).toThrow(
      /within_guest is not a boolean/,
    );
    const badLimit = structuredClone(INHIBITION_ANSWER);
    ((badLimit["observed"] as Record<string, unknown>)["guest_limits"] as Record<
      string,
      unknown
    >)["upper"] = null;
    expect(() => parseDdiResponse(badLimit, "ddi")).toThrow(
      /Guest limit/,
    );
    const noLimits = structuredClone(INHIBITION_ANSWER);
    (noLimits["observed"] as Record<string, unknown>)["guest_limits"] = {};
    expect(() => parseDdiResponse(noLimits, "ddi")).toThrow(
      /Guest limit/,
    );
  });

  it("refuses a malformed network block", () => {
    const noGroups = structuredClone(INHIBITION_ANSWER);
    (noGroups["network"] as Record<string, unknown>)["groups"] =
      "not an array";
    expect(() => parseDdiResponse(noGroups, "ddi")).toThrow(
      /groups is not an array/,
    );
    const badGroup = structuredClone(INHIBITION_ANSWER);
    (
      (badGroup["network"] as Record<string, unknown>)["groups"] as Array<
        Record<string, unknown>
      >
    )[0]!["perpetrator"] = "";
    expect(() => parseDdiResponse(badGroup, "ddi")).toThrow(/perpetrator/);
    const badN = structuredClone(INHIBITION_ANSWER);
    (
      (badN["network"] as Record<string, unknown>)["groups"] as Array<
        Record<string, unknown>
      >
    )[0]!["n"] = "eleven";
    expect(() => parseDdiResponse(badN, "ddi")).toThrow(
      /groups\[0\]: n is not a finite number/,
    );
    const badRecords = structuredClone(INHIBITION_ANSWER);
    delete (badRecords["network"] as Record<string, unknown>)["n_records"];
    expect(() => parseDdiResponse(badRecords, "ddi")).toThrow(
      /n_records/,
    );
    const qualificationNetwork = structuredClone(QUALIFICATION_ANSWER);
    qualificationNetwork["network"] = {
      victim: "Digoxin",
      n_records: 34,
      groups: [],
    };
    // an empty groups array is a valid (if degenerate) network answer
    const parsed = parseDdiResponse(qualificationNetwork, "ddi");
    if (parsed.mode !== "qualification") {
      throw new Error("the parser narrowed the wrong lane");
    }
    expect(parsed.network?.groups).toHaveLength(0);
  });

  it("refuses a qualification answer without n_pairs or metrics", () => {
    const noPairs = structuredClone(QUALIFICATION_ANSWER);
    delete (noPairs as Record<string, unknown>)["n_pairs"];
    expect(() => parseDdiResponse(noPairs, "ddi")).toThrow(/n_pairs/);
    const noMetrics = structuredClone(QUALIFICATION_ANSWER);
    delete (noMetrics as Record<string, unknown>)["metrics"];
    expect(() => parseDdiResponse(noMetrics, "ddi")).toThrow(
      /expected an object/,
    );
  });
});

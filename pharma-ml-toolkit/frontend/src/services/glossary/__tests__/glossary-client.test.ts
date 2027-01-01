import { describe, expect, it } from "vitest";

import { parseGlossaryView } from "@/services/glossary/client";

/**
 * INT-3 (the roadmap's row 21) — the glossary client pair: the strict
 * parser over the route's own answer.
 *
 * The honest clauses the roadmap pins:
 *
 *   every row carries exactly {term, short, long}, all non-empty
 *   strings; the terms are unique (a duplicate slug would make the
 *   Qt tooltips and the web lookup disagree about which entry wins);
 *   the total must AGREE with the row count (a stale count is a
 *   projection bug); a malformed answer is the parser's own refusal.
 */

const GLOSSARY_ANSWER: {
  total: number;
  source: string;
  terms: Array<Record<string, string>>;
} = {
  total: 3,
  source: "pharmaml.studio.glossary.GLOSSARY",
  terms: [
    {
      term: "auc_pk",
      short: "AUC (pharmacokinetic)",
      long: "The area under the concentration-time curve — the total exposure.",
    },
    {
      term: "half_life",
      short: "Half-life",
      long: "The time plasma concentration takes to halve (terminal phase).",
    },
    {
      term: "n_jobs",
      short: "Worker processes",
      long: "How many CPU workers the job may use. 1 = sequential; -1 = all cores.",
    },
  ],
};

describe("parseGlossaryView — the INT-3 client pair", () => {
  it("mirrors the answer field-for-field", () => {
    const parsed = parseGlossaryView(GLOSSARY_ANSWER, "glossary");
    expect(parsed.total).toEqual(3);
    expect(parsed.source).toEqual("pharmaml.studio.glossary.GLOSSARY");
    expect(parsed.rows.map((row) => row.term)).toEqual([
      "auc_pk",
      "half_life",
      "n_jobs",
    ]);
    expect(parsed.rows[0]!.short).toEqual("AUC (pharmacokinetic)");
    expect(parsed.rows[0]!.long).toContain("total exposure");
  });

  it("rejects a row with a missing or empty field", () => {
    for (const field of ["term", "short", "long"]) {
      const broken = structuredClone(GLOSSARY_ANSWER);
      (broken.terms[0]! as Record<string, unknown>)[field] = "";
      expect(() => parseGlossaryView(broken, "glossary")).toThrow(/field/);
      const missing = structuredClone(GLOSSARY_ANSWER);
      delete (missing.terms[1]! as Record<string, unknown>)[field];
      expect(() => parseGlossaryView(missing, "glossary")).toThrow(/field/);
    }
  });

  it("rejects duplicate terms — the engine's keys must stay unique", () => {
    const duplicated = structuredClone(GLOSSARY_ANSWER);
    duplicated.terms[2]!["term"] = "auc_pk";
    expect(() => parseGlossaryView(duplicated, "glossary")).toThrow(/duplicate/);
  });

  it("rejects a total that disagrees with the row count", () => {
    const stale = structuredClone(GLOSSARY_ANSWER);
    stale.total = 45;
    expect(() => parseGlossaryView(stale, "glossary")).toThrow(/total/);
  });

  it("rejects a non-array terms block or a non-object answer", () => {
    expect(() => parseGlossaryView({ total: 0, terms: {} }, "glossary")).toThrow(
      /array/,
    );
    expect(() => parseGlossaryView(null, "glossary")).toThrow(/object/);
    expect(() => parseGlossaryView([1, 2], "glossary")).toThrow(/object/);
  });

  it("rejects a missing or empty source string", () => {
    const noSource = structuredClone(GLOSSARY_ANSWER);
    delete (noSource as Record<string, unknown>)["source"];
    expect(() => parseGlossaryView(noSource, "glossary")).toThrow(/source/);
    const emptySource = structuredClone(GLOSSARY_ANSWER);
    emptySource.source = "";
    expect(() => parseGlossaryView(emptySource, "glossary")).toThrow(/source/);
  });
});

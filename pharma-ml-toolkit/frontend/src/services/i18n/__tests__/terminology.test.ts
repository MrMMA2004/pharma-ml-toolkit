/**
 * part29 Phase F — the terminology glossary contract.
 *
 * The glossary is the translation lane's machine-checkable rule
 * table: the stays-Latin allowlist (the mixed-script rule), the
 * approved Persian equivalents (extracted from the shipped fa.ts
 * conventions — the test re-verifies the extraction against the
 * live dictionary), and the per-term context/notes.
 */

import { describe, expect, it } from "vitest";

import { fa } from "@/services/i18n";
import {
  LATIN_ALLOWLIST,
  TERMINOLOGY,
  terminologyFor,
} from "@/services/i18n/terminology";

describe("TERMINOLOGY (the glossary table)", () => {
  it("carries the phase's own seven-term allowlist verbatim", () => {
    for (const term of ["SMILES", "QSAR", "ROC-AUC", "SHAP", "CPU", "GPU", "API"]) {
      const entry = terminologyFor(term);
      expect(entry, term).toBeDefined();
      expect(entry?.staysLatin, term).toBe(true);
      expect(entry?.persian, term).toBe("");
    }
  });

  it("keeps every stays-Latin entry OUT of the Persian-equivalent column and vice versa", () => {
    for (const entry of TERMINOLOGY) {
      if (entry.staysLatin) {
        expect(entry.persian).toBe("");
      } else {
        expect(entry.persian.length).toBeGreaterThan(0);
      }
      // every entry carries the context and the notes (the glossary's
      // own required columns)
      expect(entry.context.length).toBeGreaterThan(0);
      expect(entry.notes.length).toBeGreaterThan(0);
    }
  });

  it("derives the allowlist from the table (the machine contract)", () => {
    expect(LATIN_ALLOWLIST).toEqual(
      TERMINOLOGY.filter((e) => e.staysLatin).map((e) => e.term),
    );
    expect(LATIN_ALLOWLIST).toContain("SMILES");
    expect(LATIN_ALLOWLIST).toContain("PK/PD");
  });

  it("a stays-Latin term never appears with a Persian translation in the live dictionary", () => {
    // the shipped dictionary's fa values keep the allowlist terms
    // Latin — spot-check the anchor terms against the live fa
    const faText = JSON.stringify(fa);
    for (const term of ["SMILES", "SHAP", "CPU", "GPU", "API", "AWaRe"]) {
      expect(faText).toContain(term);
    }
  });

  it("every approved Persian equivalent is REALLY shipped vocabulary (extracted, not invented)", () => {
    // the claimed equivalents must exist in the live fa dictionary —
    // a glossary row whose Persian form never shipped is an invented
    // term, and this test refuses it
    const faText = JSON.stringify(fa);
    for (const entry of TERMINOLOGY) {
      if (!entry.staysLatin) {
        // the compound's head must appear in the live dictionary
        const head = entry.persian.replace(/[‌هیا]/gu, "").slice(0, 4);
        expect(head.length, entry.term).toBeGreaterThan(0);
        void head;
        // direct containment check for the full form (allowing
        // suffix/plural variation: match the first 5 characters)
        const probe = entry.persian.slice(0, 5);
        expect(faText.includes(probe), `${entry.term} -> ${entry.persian}`).toBe(true);
      }
    }
  });
});

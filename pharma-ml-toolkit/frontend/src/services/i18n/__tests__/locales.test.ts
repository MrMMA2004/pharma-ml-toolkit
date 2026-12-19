import { describe, expect, it } from "vitest";

import { WORKSPACES } from "@/app/workspaces";
import { DICTIONARIES, en, fa, fmt } from "@/services/i18n";
import { LOCALE_DIR, LOCALE_LANG, SUPPORTED_LOCALES } from "@/services/i18n/types";

/**
 * part27 Phase 6 (flight 1) — the per-locale completeness gate
 * (the phase's own acceptance rule: "Add per-locale completeness
 * checks").
 *
 * The compile-time contract (`fa: Dictionary`) already forces the
 * exact key shape; these runtime checks pin what the compiler cannot:
 *  - every leaf is a NON-EMPTY string in BOTH locales (a lazy
 *    translation can never ship silently);
 *  - the two dictionaries carry the IDENTICAL key-path sets both
 *    directions (no orphaned key on either side);
 *  - the ENGLISH dictionary stays pinned to the WORKSPACES registry —
 *    the single source of truth for labels and summaries — so the
 *    English rendering is provably byte-identical to the pre-lane
 *    literals (the regression contract for every existing query);
 *  - the vocabulary table (locale -> lang/dir) covers every locale.
 */

/** Walk every leaf string as a dotted key path. */
function leafPaths(value: unknown, prefix = ""): string[] {
  if (typeof value === "string") {
    return [prefix];
  }
  if (typeof value === "object" && value !== null) {
    return Object.entries(value as Record<string, unknown>).flatMap(
      ([key, nested]) => leafPaths(nested, prefix === "" ? key : `${prefix}.${key}`),
    );
  }
  return [];
}

describe("the locale vocabulary (the two-locale contract)", () => {
  it("declares exactly the two part27 locales with their lang/dir pair", () => {
    expect(SUPPORTED_LOCALES).toEqual(["en", "fa"]);
    expect(LOCALE_LANG.en).toBe("en");
    expect(LOCALE_LANG.fa).toBe("fa-IR");
    expect(LOCALE_DIR.en).toBe("ltr");
    expect(LOCALE_DIR.fa).toBe("rtl");
    expect(Object.keys(DICTIONARIES).sort()).toEqual(["en", "fa"]);
  });
});

describe("the per-locale completeness gate (phase 6 acceptance)", () => {
  it("carries the IDENTICAL key-path sets in both dictionaries (both directions)", () => {
    const enPaths = leafPaths(en).sort();
    const faPaths = leafPaths(fa).sort();
    expect(faPaths).toEqual(enPaths);
  });

  it("part29 Phase F — carries the SAME {N} interpolation placeholders per key (both directions)", () => {
    const placeholderSignature = (value: string): string[] =>
      [...value.matchAll(/\{(\d+)\}/g)]
        .map((m) => m[1] ?? "")
        .filter((token) => token !== "")
        .sort();
    const enPaths = leafPaths(en);
    for (const path of enPaths) {
      const enValue = path
        .split(".")
        .reduce<unknown>((acc, key) => (acc as Record<string, unknown>)[key], en) as string;
      const faValue = path
        .split(".")
        .reduce<unknown>((acc, key) => (acc as Record<string, unknown>)[key], fa) as string;
      expect(placeholderSignature(faValue), `fa:${path}`).toEqual(
        placeholderSignature(enValue),
      );
    }
  });

  it("leaves NO empty string in either locale (a lazy translation cannot ship)", () => {
    for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
      for (const path of leafPaths(dictionary)) {
        const value = path
          .split(".")
          .reduce<unknown>(
            (acc, key) => (acc as Record<string, unknown>)[key],
            dictionary,
          );
        expect(value, `${locale}:${path}`).not.toBe("");
        expect((value as string).trim().length, `${locale}:${path}`).toBeGreaterThan(
          0,
        );
      }
    }
  });

  it("keeps the English dictionary pinned to the WORKSPACES registry (single source of truth)", () => {
    // WORKSPACES[0] under noUncheckedIndexedAccess is T | undefined —
    // the fresh toolchain resolution surfaced this pair the reaped
    // toolchain masked; the registry is a provable ten-entry const,
    // so the non-null assertions are the honest form here.
    expect(en.workspaces[WORKSPACES[0]!.id].label).toBe(WORKSPACES[0]!.label);
    for (const workspace of WORKSPACES) {
      expect(en.workspaces[workspace.id].label).toBe(workspace.label);
      expect(en.workspaces[workspace.id].summary).toBe(workspace.summary);
    }
    // the registry itself stays ten-entries and the ids keep their
    // stable §10.1 vocabulary — the dictionary is keyed by exactly it
    expect(Object.keys(en.workspaces)).toEqual(WORKSPACES.map((w) => w.id));
  });

  it("translates the labels: the fa surface differs from en (a real translation, not a copy)", () => {
    // PK/PD is the documented exception: a canonical scientific
    // abbreviation that keeps its exact Latin spelling (asserted below)
    for (const workspace of WORKSPACES) {
      if (workspace.id === "pkpd") {
        continue;
      }
      expect(fa.workspaces[workspace.id].label).not.toBe(
        en.workspaces[workspace.id].label,
      );
    }
    // canonical scientific abbreviations stay Latin in the Persian
    // surface (the mixed-script rule): PK/PD keeps its exact spelling
    expect(fa.workspaces.pkpd.label).toBe("PK/PD");
    expect(fa.workspaces["bacteriology-amr"].label).toContain("AMR");
  });
});

describe("the {0} template fill (the execution presets paragraph)", () => {
  it("fills the single placeholder exactly once", () => {
    expect(fmt(" (memory: {0})", "12.3 GiB via psutil")).toBe(
      " (memory: 12.3 GiB via psutil)",
    );
    expect(fmt(" (حافظه: {0})", "12.3 GiB via psutil")).toBe(
      " (حافظه: 12.3 GiB via psutil)",
    );
  });
});

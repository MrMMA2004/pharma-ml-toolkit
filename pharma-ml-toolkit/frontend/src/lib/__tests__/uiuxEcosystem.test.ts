/**
 * The UI/UX ecosystem policy tests — part25 Phase 17 (items 103–108).
 *
 * The pins these tests enforce:
 *
 *   the board   — every governed name carries its item number, its
 *                 status and its admission rule;
 *   the live    — the REAL package.json feeds the report: the six
 *                 foundations present, every conditional admission
 *                 honestly absent, zero duplicate animation runtimes,
 *                 zero untracked UI dependencies;
 *   the rules   — research references can never be dependencies
 *                 (item 108), duplicate animation runtimes are
 *                 violations while Motion is present (item 104),
 *                 and the gallery review always names its four gates
 *                 (item 106);
 *   the ledger  — admission checklists exist per status, and an
 *                 ungoverned name is told to write its row first.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  FOUNDATIONS,
  GALLERY_ADMISSION_GATES,
  GALLERY_CANDIDATES,
  ILLUSTRATION_SETS,
  MARKETING_ONLY,
  OUT_OF_SCOPE,
  RESEARCH_REFERENCES,
  SCOPED_ADMISSIONS,
  UIUX_ECOSYSTEM,
  admissionChecklist,
  uiuxEcosystemReport,
} from "@/lib/uiuxEcosystem";

const PACKAGE_JSON = JSON.parse(
  readFileSync(resolve(process.cwd(), "package.json"), "utf-8"),
) as {
  dependencies: Record<string, string>;
};

/**
 * The live dependency map — RUNTIME dependencies only. The dev
 * toolchain (vite, vitest, testing-library, @types/*, tailwind's
 * build plugin, openapi-typescript) never ships in the app bundle,
 * so items 103–108 — which govern the shipped UI/UX ecosystem — do
 * not police it here (it rides the dependency-policy lane instead).
 */
const LIVE_DEPS: Record<string, boolean> = Object.fromEntries(
  Object.keys(PACKAGE_JSON.dependencies).map((k) => [k, true]),
);

describe("the ecosystem board (items 103–108)", () => {
  it("carries every governed name with item + status + rule", () => {
    for (const entry of UIUX_ECOSYSTEM) {
      expect(entry.item).toBeGreaterThanOrEqual(103);
      expect(entry.item).toBeLessThanOrEqual(108);
      expect(entry.status).toBeTruthy();
      expect(entry.rule.length).toBeGreaterThan(10);
    }
  });

  it("spans all six items", () => {
    const items = new Set(UIUX_ECOSYSTEM.map((e) => e.item));
    expect([...items].sort((a, b) => a - b)).toEqual([103, 104, 105, 106, 107, 108]);
  });

  it("item 104 names mapcn plus the two duplicate-runtime prohibitions", () => {
    const names = SCOPED_ADMISSIONS.map((e) => e.name);
    expect(names).toContain("mapcn");
    expect(names).toContain("anime.js");
    expect(names).toContain("motion-primitives");
    const mapcn = SCOPED_ADMISSIONS.find((e) => e.name === "mapcn")!;
    expect(mapcn.rule).toContain("epidemiology map");
  });

  it("item 105 names Spline and liquid-glass-studio as marketing-only", () => {
    const names = MARKETING_ONLY.map((e) => e.name);
    expect(names).toContain("@splinetool/react-spline");
    expect(names).toContain("liquid-glass-studio");
    for (const entry of MARKETING_ONLY) {
      expect(entry.rule).toContain("static fallback");
      expect(entry.rule).toContain("never core scientific workflow");
    }
  });

  it("item 106 names the five gallery candidates", () => {
    expect(GALLERY_CANDIDATES).toHaveLength(5);
  });

  it("item 107 names the three illustration sets with the ledger rule", () => {
    expect(ILLUSTRATION_SETS).toHaveLength(3);
    for (const entry of ILLUSTRATION_SETS) {
      expect(entry.rule).toContain("per-asset license");
    }
  });

  it("item 108 names the six research references", () => {
    expect(RESEARCH_REFERENCES).toHaveLength(6);
    for (const entry of RESEARCH_REFERENCES) {
      expect(entry.status).toBe("research_only");
      expect(entry.rule).toContain("no proprietary screen/asset copying");
    }
  });
});

describe("the live report over the real package.json", () => {
  const report = uiuxEcosystemReport(LIVE_DEPS);

  it("all six foundations are installed (item 103 holds)", () => {
    expect(report.foundations_present.sort()).toEqual(
      FOUNDATIONS.map((f) => f.name).sort(),
    );
  });

  it("zero violations on the live tree", () => {
    expect(report.violations).toBe(0);
  });

  it("no duplicate animation runtimes (item 104)", () => {
    expect(report.duplicate_animation_runtimes).toEqual([]);
  });

  it("no untracked UI dependencies", () => {
    expect(report.untracked_installed).toEqual([]);
  });

  it("no research reference is a dependency (item 108)", () => {
    for (const ref of RESEARCH_REFERENCES) {
      expect(LIVE_DEPS[ref.name]).toBeUndefined();
    }
  });

  it("the scope boundary covers the platform + scientific-viz deps", () => {
    // every OUT_OF_SCOPE name that IS installed stays unflagged (the
    // live report already asserts zero untracked); the boundary itself
    // is pinned so it cannot silently shrink
    for (const name of Object.keys(OUT_OF_SCOPE)) {
      expect(LIVE_DEPS[name]).toBe(true);
    }
  });
});

describe("the policy rules", () => {
  it("a research reference installed is a violation", () => {
    const report = uiuxEcosystemReport({ mobbin: true, motion: true });
    expect(report.violations).toBeGreaterThanOrEqual(1);
    const mobbin = report.findings.find((f) => f.name === "mobbin")!;
    expect(mobbin.verdict).toBe("violation");
    expect(mobbin.detail).toContain("item 108");
  });

  it("anime.js alongside Motion is flagged as a duplicate runtime", () => {
    const report = uiuxEcosystemReport({ motion: true, "anime.js": true });
    expect(report.duplicate_animation_runtimes).toContain("anime.js");
    const finding = report.findings.find((f) => f.name === "anime.js")!;
    expect(finding.verdict).toBe("violation");
  });

  it("a scoped admission is ok only when its rule is satisfied", () => {
    const unsatisfied = uiuxEcosystemReport({ mapcn: true, motion: true });
    expect(unsatisfied.findings.find((f) => f.name === "mapcn")!.verdict).toBe(
      "violation",
    );
    const satisfied = uiuxEcosystemReport(
      { mapcn: true, motion: true },
      { mapcn: true },
    );
    expect(satisfied.findings.find((f) => f.name === "mapcn")!.verdict).toBe(
      "ok",
    );
  });

  it("an ungoverned dependency is an untracked violation", () => {
    const report = uiuxEcosystemReport({ "shiny-new-thing": true });
    expect(report.untracked_installed).toContain("shiny-new-thing");
    const finding = report.findings.find((f) => f.name === "shiny-new-thing")!;
    expect(finding.detail).toContain("policy precedes the package");
  });

  it("the gallery review names its four gates (item 106)", () => {
    expect(GALLERY_ADMISSION_GATES).toHaveLength(4);
    const gates = GALLERY_ADMISSION_GATES.join(" ");
    expect(gates).toContain("license");
    expect(gates).toContain("accessibility");
    expect(gates).toContain("reduced-motion");
    expect(gates).toContain("bundle");
  });
});

describe("the admission checklist", () => {
  it("a gallery candidate gets the four gates plus its rule", () => {
    const checklist = admissionChecklist("aceternity-ui");
    expect(checklist).toHaveLength(5);
    expect(checklist[0]).toContain("item 106");
  });

  it("a marketing-only entry gets the lazy + fallback gates", () => {
    const checklist = admissionChecklist("@splinetool/react-spline");
    expect(checklist.join(" ")).toContain("lazy-loading verified");
    expect(checklist.join(" ")).toContain("static fallback verified");
  });

  it("an illustration set gets the license-ledger gate", () => {
    expect(admissionChecklist("undraw").join(" ")).toContain(
      "per-asset license ledger",
    );
  });

  it("an ungoverned name is told to write its row first", () => {
    expect(admissionChecklist("totally-unknown-pkg")[0]).toContain(
      "write the admission row first",
    );
  });
});

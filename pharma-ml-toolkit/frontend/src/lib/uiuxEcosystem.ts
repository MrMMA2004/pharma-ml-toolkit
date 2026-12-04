/**
 * The UI/UX ecosystem policy — part25 Phase 17 (items 103–108),
 * executable.
 *
 * The master prompt's Phase-17 text is a governance clause over the
 * frontend's visual/animation/illustration ecosystem. This module is
 * that policy as code — the registries + the live report the review
 * runs, mirroring the part25 Phase-12 dependency-policy pattern:
 *
 *   item 103 — the FOUNDATIONS that stay: the shadcn/Radix pattern
 *              (cva + clsx + tailwind-merge + @radix-ui primitives),
 *              Motion for React, lucide icons. Verified LIVE against
 *              the shipped dependency map.
 *   item 104 — SCOPED_ADMISSIONS: mapcn ONLY for the AMR
 *              epidemiology map; anime.js and motion-primitives are
 *              duplicate animation runtimes while Motion is present
 *              (prohibited without a specific, reviewed use-case).
 *   item 105 — MARKETING_ONLY: Spline and liquid-glass-studio may
 *              ride ONLY marketing/onboarding surfaces, lazy-loaded
 *              with a static fallback — never the core scientific
 *              workflow.
 *   item 106 — GALLERY_CANDIDATES: Uiverse / React Bits / Aceternity /
 *              Magic UI / 21st.dev components are adopted ONLY in
 *              isolation after the four-part review (license, a11y,
 *              reduced-motion, bundle).
 *   item 107 — ILLUSTRATION_SETS: Open Peeps / 3dicons / unDraw are
 *              empty-state/illustration assets only, with a per-asset
 *              license ledger.
 *   item 108 — RESEARCH_REFERENCES: getdesign.md / Refero / Mobbin /
 *              Httpster / Land-book / Component Gallery are
 *              research-only — proprietary screens/assets are never
 *              copied or vendored.
 *
 * The honest scope, stated once: this module POLICIES the ecosystem,
 * it never installs anything. The report is computed from the
 * dependency map it is handed (the live check feeds the real
 * package.json), so the policy is testable without a network.
 */

export type AdmissionStatus =
  | "foundation"
  | "scoped"
  | "marketing_only"
  | "gallery_candidate"
  | "illustration"
  | "research_only"
  | "absent";

export interface EcosystemEntry {
  /** The package/asset name as it would appear in package.json. */
  readonly name: string;
  readonly status: AdmissionStatus;
  /** Item 103–108 the entry is governed by. */
  readonly item: 103 | 104 | 105 | 106 | 107 | 108;
  /** The admission rule — what must be true to keep/install it. */
  readonly rule: string;
}

/** Item 103 — the foundations that stay (verified live, not assumed). */
export const FOUNDATIONS: readonly EcosystemEntry[] = [
  {
    name: "@radix-ui/react-tabs",
    status: "foundation",
    item: 103,
    rule: "the Radix primitive layer of the shadcn/Radix pattern — stays",
  },
  {
    name: "class-variance-authority",
    status: "foundation",
    item: 103,
    rule: "the shadcn variant utility — stays",
  },
  {
    name: "clsx",
    status: "foundation",
    item: 103,
    rule: "the class merge half of the shadcn pattern — stays",
  },
  {
    name: "tailwind-merge",
    status: "foundation",
    item: 103,
    rule: "the tailwind-aware class merge — stays",
  },
  {
    name: "motion",
    status: "foundation",
    item: 103,
    rule: "Motion for React — the ONE animation runtime (item 104's no-duplicate rule keys off it)",
  },
  {
    name: "lucide-react",
    status: "foundation",
    item: 103,
    rule: "the icon set — stays",
  },
];

/** Item 104 — scoped admissions + the duplicate-runtime prohibition. */
export const SCOPED_ADMISSIONS: readonly EcosystemEntry[] = [
  {
    name: "mapcn",
    status: "scoped",
    item: 104,
    rule: "ONLY the AMR epidemiology map lane; never a general charting layer",
  },
  {
    name: "anime.js",
    status: "scoped",
    item: 104,
    rule: "duplicate animation runtime while Motion is present — prohibited without a specific reviewed use-case",
  },
  {
    name: "motion-primitives",
    status: "scoped",
    item: 104,
    rule: "duplicate animation runtime while Motion is present — prohibited without a specific reviewed use-case",
  },
];

/** Item 105 — marketing/onboarding only, lazy + static fallback. */
export const MARKETING_ONLY: readonly EcosystemEntry[] = [
  {
    name: "@splinetool/react-spline",
    status: "marketing_only",
    item: 105,
    rule: "marketing/onboarding only; lazy-loaded; static fallback; never core scientific workflow",
  },
  {
    name: "liquid-glass-studio",
    status: "marketing_only",
    item: 105,
    rule: "marketing/onboarding only; lazy-loaded; static fallback; never core scientific workflow",
  },
];

/** Item 106 — the gallery candidates (isolated adoption review). */
export const GALLERY_CANDIDATES: readonly EcosystemEntry[] = [
  { name: "uiverse", status: "gallery_candidate", item: 106, rule: "isolated after license/a11y/reduced-motion/bundle review" },
  { name: "react-bits", status: "gallery_candidate", item: 106, rule: "isolated after license/a11y/reduced-motion/bundle review" },
  { name: "aceternity-ui", status: "gallery_candidate", item: 106, rule: "isolated after license/a11y/reduced-motion/bundle review" },
  { name: "magicui", status: "gallery_candidate", item: 106, rule: "isolated after license/a11y/reduced-motion/bundle review" },
  { name: "21st.dev", status: "gallery_candidate", item: 106, rule: "isolated after license/a11y/reduced-motion/bundle review" },
];

/** Item 107 — illustration sets (empty states only + license ledger). */
export const ILLUSTRATION_SETS: readonly EcosystemEntry[] = [
  { name: "open-peeps", status: "illustration", item: 107, rule: "empty-state/illustration only; per-asset license recorded" },
  { name: "3dicons", status: "illustration", item: 107, rule: "empty-state/illustration only; per-asset license recorded" },
  { name: "undraw", status: "illustration", item: 107, rule: "empty-state/illustration only; per-asset license recorded" },
];

/** Item 108 — research references (never vendored). */
export const RESEARCH_REFERENCES: readonly EcosystemEntry[] = [
  { name: "getdesign.md", status: "research_only", item: 108, rule: "research reference — no proprietary screen/asset copying" },
  { name: "refero", status: "research_only", item: 108, rule: "research reference — no proprietary screen/asset copying" },
  { name: "mobbin", status: "research_only", item: 108, rule: "research reference — no proprietary screen/asset copying" },
  { name: "httpster", status: "research_only", item: 108, rule: "research reference — no proprietary screen/asset copying" },
  { name: "land-book", status: "research_only", item: 108, rule: "research reference — no proprietary screen/asset copying" },
  { name: "component-gallery", status: "research_only", item: 108, rule: "research reference — no proprietary screen/asset copying" },
];

/**
 * The scope boundary, stated honestly: dependencies that are NOT
 * part of the items-103–108 aesthetic/animation/illustration
 * ecosystem — the platform core and the scientific-visualization
 * stack, each governed by its own review lane (the part25 Phase-12
 * dependency policy + the viz lanes). The untracked check never
 * flags these; it exists to catch ungoverned UI/UX additions.
 */
export const OUT_OF_SCOPE: Readonly<Record<string, string>> = {
  react: "the platform runtime (its own lane)",
  "react-dom": "the platform runtime (its own lane)",
  "@tauri-apps/api": "the desktop host bridge (its own lane)",
  "plotly.js-dist-min": "scientific charting (the viz lanes)",
  three: "3D molecular visualization (the molecular3d lane)",
  "@fontsource/ibm-plex-sans": "the typographic base (the design tokens lane)",
  "@fontsource/jetbrains-mono": "the typographic base (the design tokens lane)",
};

/** The whole governed ecosystem (items 103–108 in one board). */
export const UIUX_ECOSYSTEM: readonly EcosystemEntry[] = [
  ...FOUNDATIONS,
  ...SCOPED_ADMISSIONS,
  ...MARKETING_ONLY,
  ...GALLERY_CANDIDATES,
  ...ILLUSTRATION_SETS,
  ...RESEARCH_REFERENCES,
];

/** The four-part gallery admission review (item 106). */
export const GALLERY_ADMISSION_GATES: readonly string[] = [
  "license review — the component's license is compatible and recorded",
  "accessibility review — keyboard + screen-reader behavior verified",
  "reduced-motion review — prefers-reduced-motion honored by default",
  "bundle review — the size cost is measured and stated",
];

/**
 * The admission checklist every NEW UI dependency must pass before
 * install (items 104–107 specialized per status).
 */
export function admissionChecklist(name: string): string[] {
  const entry = UIUX_ECOSYSTEM.find(
    (e) => e.name.toLowerCase() === name.toLowerCase(),
  );
  if (!entry) {
    return [
      `${name}: not in the governed ecosystem — write the admission row first (which item governs it, what rule admits it), then run the review`,
    ];
  }
  const gates = [`admission rule (item ${entry.item}): ${entry.rule}`];
  if (entry.status === "gallery_candidate") {
    gates.push(...GALLERY_ADMISSION_GATES);
  }
  if (entry.status === "marketing_only") {
    gates.push(
      "lazy-loading verified — the marketing bundle does not load on scientific surfaces",
      "static fallback verified — the surface renders without the library",
    );
  }
  if (entry.status === "illustration") {
    gates.push(
      "per-asset license ledger entry recorded (source, license, attribution)",
    );
  }
  return gates;
}

export interface EcosystemReportFinding {
  name: string;
  item: number;
  status: AdmissionStatus;
  installed: boolean;
  verdict: "ok" | "violation";
  detail: string;
}

export interface EcosystemReport {
  findings: EcosystemReportFinding[];
  foundations_present: string[];
  duplicate_animation_runtimes: string[];
  untracked_installed: string[];
  violations: number;
}

/**
 * The live ecosystem report over a dependency map (name → installed?).
 *
 * The verdict rules:
 *   foundations      — installed ⇒ ok, missing ⇒ violation (item 103);
 *   scoped/marketing_only/gallery/illustration — absent ⇒ ok (the
 *   honest default: nothing conditional is installed); present ⇒ ok
 *   only when the entry's admission rule is stated satisfied
 *   (the caller passes `satisfiedRules` — the review evidence);
 *   research_only   — NEVER installed (item 108: references stay
 *   references); installed ⇒ violation;
 *   anything installed but not in the governed board ⇒ an untracked
 *   finding (the policy must be written BEFORE the dependency).
 */
export function uiuxEcosystemReport(
  dependencies: Readonly<Record<string, boolean>>,
  satisfiedRules: Readonly<Record<string, boolean>> = {},
): EcosystemReport {
  const findings: EcosystemReportFinding[] = [];
  const foundationsPresent: string[] = [];
  const duplicateRuntimes: string[] = [];
  const untracked: string[] = [];

  const motionPresent = dependencies["motion"] === true;
  for (const entry of UIUX_ECOSYSTEM) {
    const installed = dependencies[entry.name] === true;
    let verdict: "ok" | "violation" = "ok";
    let detail: string;
    if (entry.status === "foundation") {
      if (installed) {
        foundationsPresent.push(entry.name);
        detail = "foundation present (item 103 holds)";
      } else {
        verdict = "violation";
        detail = "foundation MISSING — the pattern degraded (item 103)";
      }
    } else if (entry.status === "research_only") {
      detail = installed
        ? "VIOLATION — research reference vendored as a dependency (item 108)"
        : "absent — correct: references stay references (item 108)";
      if (installed) verdict = "violation";
    } else if (!installed) {
      detail = `absent — the honest default; admission rule on file: ${entry.rule}`;
    } else {
      const satisfied = satisfiedRules[entry.name] === true;
      verdict = satisfied ? "ok" : "violation";
      detail = satisfied
        ? `installed WITH the admission rule satisfied: ${entry.rule}`
        : `installed but the admission rule is NOT satisfied: ${entry.rule}`;
      if (
        entry.item === 104 &&
        installed &&
        entry.name !== "mapcn" &&
        motionPresent
      ) {
        duplicateRuntimes.push(entry.name);
      }
    }
    findings.push({
      name: entry.name,
      item: entry.item,
      status: entry.status,
      installed,
      verdict,
      detail,
    });
  }
  const governed = new Set(UIUX_ECOSYSTEM.map((e) => e.name.toLowerCase()));
  const outOfScope = new Set(Object.keys(OUT_OF_SCOPE));
  for (const [name, installed] of Object.entries(dependencies)) {
    if (installed && !governed.has(name.toLowerCase()) && !outOfScope.has(name)) {
      untracked.push(name);
      findings.push({
        name,
        item: 0,
        status: "absent",
        installed: true,
        verdict: "violation",
        detail:
          "untracked UI dependency — write the ecosystem admission row BEFORE installing (the policy precedes the package)",
      });
    }
  }
  return {
    findings,
    foundations_present: foundationsPresent,
    duplicate_animation_runtimes: duplicateRuntimes,
    untracked_installed: untracked,
    violations: findings.filter((f) => f.verdict === "violation").length,
  };
}

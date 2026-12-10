import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * part23 Stage D §6.2 — the width lockstep guard (the 1440p rule).
 *
 * The Mineral re-width widens the workspace pages' main containers to
 * `max-w-screen-2xl` so the canvas stops rendering a narrow centered
 * column on 1440p+ displays. The boundary is source-text, not CSS:
 * the vitest lane stubs style imports (no Tailwind pipeline in tests),
 * so the compiled class is only verifiable in the source. Each
 * assertion names the requirement it pins; the scope is exactly the
 * part23 Stage D surface — the three pages this stage widened
 * (MDPage, PKPDPage, VisualizationPage), the already-widened app shell
 * with its MineralMark brand import, and the Mineral token block.
 */
function readSource(specifier: string): string {
  return readFileSync(fileURLToPath(new URL(specifier, import.meta.url)), "utf8");
}

describe("part23 Stage D §6.2 width lockstep (the 1440p rule)", () => {
  it("MDPage main container uses max-w-screen-2xl and never max-w-5xl", () => {
    const source = readSource("../../features/md/MDPage.tsx");
    // r455 — the seventh shell migration moved the page's main
    // container into the shared WorkflowShell (which itself carries
    // the max-w-screen-2xl rule); the page must ride the shell and
    // never reintroduce its own narrower container
    const shell = readSource("../../components/workflow/WorkflowShell.tsx");
    expect(
      shell.includes("max-w-screen-2xl"),
      "part23 Stage D §6.2: the WorkflowShell container must use max-w-screen-2xl (the 1440p width rule)",
    ).toBe(true);
    expect(
      source.includes("<WorkflowShell"),
      "part27 Phase 5: MDPage must render through the shared WorkflowShell (the seventh shell migration)",
    ).toBe(true);
    expect(
      source.includes("max-w-5xl"),
      "part23 Stage D §6.2: MDPage must not keep a max-w-5xl main container (the 1440p width rule)",
    ).toBe(false);
  });

  it("PKPDPage main container uses max-w-screen-2xl and never max-w-5xl", () => {
    const source = readSource("../../features/pkpd/PKPDPage.tsx");
    // part26 R02 — the pilot migration moved the page's main container
    // into the shared WorkflowShell (which itself carries the
    // max-w-screen-2xl rule); the page must ride the shell and never
    // reintroduce its own narrower container
    const shell = readSource("../../components/workflow/WorkflowShell.tsx");
    expect(
      shell.includes("max-w-screen-2xl"),
      "part23 Stage D §6.2: the WorkflowShell container must use max-w-screen-2xl (the 1440p width rule)",
    ).toBe(true);
    expect(
      source.includes("<WorkflowShell"),
      "part26 R02: PKPDPage must render through the shared WorkflowShell (the pilot migration)",
    ).toBe(true);
    expect(
      source.includes("max-w-5xl"),
      "part23 Stage D §6.2: PKPDPage must not keep a max-w-5xl main container (the 1440p width rule)",
    ).toBe(false);
  });

  it("DatasetsPage rides the shared WorkflowShell container and never max-w-5xl (r456)", () => {
    const source = readSource("../../features/datasets/DatasetsPage.tsx");
    // r456 — the eighth shell migration moved the page's main
    // container into the shared WorkflowShell (which itself carries
    // the max-w-screen-2xl rule); the page must ride the shell and
    // never reintroduce its own narrower container
    const shell = readSource("../../components/workflow/WorkflowShell.tsx");
    expect(
      shell.includes("max-w-screen-2xl"),
      "part23 Stage D §6.2: the WorkflowShell container must use max-w-screen-2xl (the 1440p width rule)",
    ).toBe(true);
    expect(
      source.includes("<WorkflowShell"),
      "part27 Phase 5: DatasetsPage must render through the shared WorkflowShell (the eighth shell migration)",
    ).toBe(true);
    expect(
      source.includes("max-w-5xl"),
      "part23 Stage D §6.2: DatasetsPage must not keep a max-w-5xl main container (the 1440p width rule)",
    ).toBe(false);
  });

  it("IntroductionPage rides the shared WorkflowShell container and never max-w-5xl (r457)", () => {
    const source = readSource("../../features/introduction/IntroductionPage.tsx");
    // r457 — the ninth shell migration moved the page's main
    // container into the shared WorkflowShell (which itself carries
    // the max-w-screen-2xl rule); the page must ride the shell and
    // never reintroduce its own narrower container (the pre-migration
    // page carried its own mx-auto max-w-screen-2xl wrapper — the
    // §6.2 rule now rides the shell like every other migrated
    // workspace)
    const shell = readSource("../../components/workflow/WorkflowShell.tsx");
    expect(
      shell.includes("max-w-screen-2xl"),
      "part23 Stage D §6.2: the WorkflowShell container must use max-w-screen-2xl (the 1440p width rule)",
    ).toBe(true);
    expect(
      source.includes("<WorkflowShell"),
      "part27 Phase 5: IntroductionPage must render through the shared WorkflowShell (the ninth shell migration)",
    ).toBe(true);
    expect(
      source.includes("max-w-5xl"),
      "part23 Stage D §6.2: IntroductionPage must not keep a max-w-5xl main container (the 1440p width rule)",
    ).toBe(false);
  });

  it("VisualizationPage main container uses max-w-screen-2xl and never max-w-5xl", () => {
    const source = readSource("../../features/visualization/VisualizationPage.tsx");
    // r458 — the TENTH and last shell migration moved the page's main
    // container into the shared WorkflowShell (which itself carries
    // the max-w-screen-2xl rule); the page must ride the shell and
    // never reintroduce its own narrower container
    const shell = readSource("../../components/workflow/WorkflowShell.tsx");
    expect(
      shell.includes("max-w-screen-2xl"),
      "part23 Stage D §6.2: the WorkflowShell container must use max-w-screen-2xl (the 1440p width rule)",
    ).toBe(true);
    expect(
      source.includes("<WorkflowShell"),
      "part27 Phase 5: VisualizationPage must render through the shared WorkflowShell (the tenth shell migration)",
    ).toBe(true);
    expect(
      source.includes("max-w-screen-2xl") || source.includes("max-w-5xl") || source.includes("max-w-7xl"),
      "part23 Stage D §6.2: the shell-mounted page must never reintroduce its own container class",
    ).toBe(false);
  });

  it("the app shell is widened with the MineralMark brand import", () => {
    const source = readSource("../../app/App.tsx");
    expect(
      source.includes("max-w-screen-2xl"),
      "part23 Stage D §6.2: App.tsx shell must use max-w-screen-2xl (the 1440p width rule)",
    ).toBe(true);
    expect(
      source.includes('from "@/components/brand/MineralMark"'),
      "part23 Stage D §6.2: App.tsx must import the MineralMark brand mark (the Mineral identity)",
    ).toBe(true);
  });

  it("globals.css carries the Mineral primary and radius tokens", () => {
    const source = readSource("../../styles/globals.css");
    expect(
      source.includes("--primary: #076f73"),
      "part23 Stage D §6.2: globals.css must carry the Mineral primary token --primary: #076f73",
    ).toBe(true);
    expect(
      source.includes("--radius: 0.375rem"),
      "part23 Stage D §6.2: globals.css must carry the Mineral radius token --radius: 0.375rem",
    ).toBe(true);
  });
});

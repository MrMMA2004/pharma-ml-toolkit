/**
 * Full-app keyboard-accessibility guard — part24 G-8 residue, closed at
 * r722.
 *
 * The r410 G-8 lane audited the AMR workspace's keyboard-only walk and
 * pinned its guards.  The full-app pass beyond AMR was the recorded
 * residue.  This guard records the source-level audit across every
 * workspace page:
 *
 *   1. every workspace page renders through the shared WorkflowShell,
 *      so the keyboard contract is owned in ONE place (stage buttons
 *      with aria-current="step", the Escape-aware section menu, the
 *      2px focus-visible ring, natural tab order);
 *   2. no positive tabIndex exists anywhere in the shipped frontend
 *      source (a positive tab index breaks natural reading order);
 *   3. the shared shell keeps its keyboard invariants pinned.
 *
 * The live-browser keyboard walk in a real WebView remains the owner's
 * Windows acceptance check; this guard prevents source-level drift.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(process.cwd(), "src");

const WORKSPACE_PAGES = [
  "features/introduction/IntroductionPage.tsx",
  "features/datasets/DatasetsPage.tsx",
  "features/ml/MLPage.tsx",
  "features/dl/DLPage.tsx",
  "features/generative/GenerativePage.tsx",
  "features/docking/DockingPage.tsx",
  "features/pkpd/PKPDPage.tsx",
  "features/md/MDPage.tsx",
  "features/bacteriology/BacteriologyPage.tsx",
  "features/visualization/VisualizationPage.tsx",
] as const;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "__tests__" || entry === "node_modules") {
      continue;
    }
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (full.endsWith(".ts") || full.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

describe("the full-app keyboard-accessibility audit (part24 G-8)", () => {
  it("every workspace page rides the shared WorkflowShell", () => {
    for (const rel of WORKSPACE_PAGES) {
      const text = readFileSync(join(SRC, rel), "utf-8");
      expect(text, rel).toMatch(/WorkflowShell/);
    }
  });

  it("no shipped frontend source uses a positive tabIndex", () => {
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      const text = readFileSync(file, "utf-8");
      if (/tabIndex=\{\s*[1-9]/.test(text)) {
        offenders.push(relative(SRC, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("the shell keeps the shared keyboard contract (aria-current, Escape, focus ring)", () => {
    const shell = readFileSync(
      join(SRC, "components/workflow/WorkflowShell.tsx"),
      "utf-8",
    );
    expect(shell).toMatch(/aria-current=\{[^}]*"step"/);
    const ringCount = (shell.match(/focus-visible:ring-\[var\(--color-ring\)\]/g) ?? []).length;
    expect(ringCount).toBeGreaterThanOrEqual(3);
    // part33 Phase 5 — Escape / menu disclosure moved to the active
    // workspace tab in WorkspaceNav
    const nav = readFileSync(
      join(SRC, "components/layout/WorkspaceNav.tsx"),
      "utf-8",
    );
    expect(nav).toContain('event.key === "Escape"');
    expect(nav).toContain("aria-haspopup");
    expect(nav).toContain("aria-expanded");
    expect(nav).toContain("role=\"menu\"");
    expect(nav).toContain("flex-wrap");
    expect(nav).not.toContain("overflow-x-auto");
  });

  it("the shared Button primitive carries the focus-visible ring", () => {
    const button = readFileSync(
      join(SRC, "components/ui/button.tsx"),
      "utf-8",
    );
    expect(button).toContain("focus-visible:ring-[var(--color-ring)]");
  });
});

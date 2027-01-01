import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { WorkflowShell, type WorkflowStageDef } from "@/components/workflow/WorkflowShell";
import { en, fa, stageVocabularyFor } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 4 — the page-registry stage vocabulary) —
 * the stage surface rides the live locale.
 *
 * The shell resolves every stage it renders (the rail, the overview
 * cards, the active stage's heading, the section menu) from the
 * dictionaries through `stageVocabularyFor`, keyed by the STABLE ids.
 * The English dictionary values are byte-identical to the pages' own
 * STAGES registries (the Python twin pins that parity source-level —
 * the r480 extractor generated them mechanically); this suite pins
 * the runtime half: the shell renders the DICTIONARY's strings (not
 * the registry props it was handed), the runtime locale switch
 * carries the stage surface into Persian, and a stage id the
 * dictionary does not know falls back to the page registry's own
 * literal (never a blank) — the r459 defensive rule.
 */

// real pkpd stage ids (the dictionary resolves them), a placeholder
// registry literal (the shell must NOT render it for known ids), and
// one unknown id (the fallback contract renders the registry's own
// literal verbatim).
const STAGES: readonly WorkflowStageDef[] = [
  {
    id: "import",
    label: "REGISTRY-PLACEHOLDER-IMPORT",
    description: "registry placeholder import",
  },
  {
    id: "fit",
    label: "REGISTRY-PLACEHOLDER-FIT",
    description: "registry placeholder fit",
  },
  {
    id: "not-a-dictionary-id",
    label: "REGISTRY-FALLBACK-LABEL",
    description: "registry fallback description",
  },
];

function renderShell(activeStage = "overview") {
  return render(
    <WorkflowShell
      workflowId="pkpd"
      title="PK/PD"
      purpose="the pharmacometrics sequential workflow"
      stages={STAGES}
      activeStage={activeStage}
      onStageChange={() => undefined}
    >
      <p>stage content marker</p>
    </WorkflowShell>,
  );
}

describe("the page-registry stage vocabulary (phase 6 flight 4)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the DICTIONARY's stage strings, not the registry props it was handed", () => {
    renderShell();
    // the two known ids render the English dictionary entries
    expect(screen.getByText(`1 · ${en.stageVocabulary.pkpd.import!.label}`)).toBeInTheDocument();
    expect(screen.getByText(`2 · ${en.stageVocabulary.pkpd.fit!.label}`)).toBeInTheDocument();
    // the overview cards carry the dictionary label + description
    expect(screen.getByText(en.stageVocabulary.pkpd.import!.description)).toBeInTheDocument();
    // the rail button's tooltip carries the dictionary description
    expect(
      screen.getByRole("button", { name: `1 · ${en.stageVocabulary.pkpd.import!.label}` }),
    ).toHaveAttribute("title", en.stageVocabulary.pkpd.import!.description);
    // the unknown id falls back to the registry's own literal
    expect(screen.getByText("3 · REGISTRY-FALLBACK-LABEL")).toBeInTheDocument();
    expect(screen.getByText("registry fallback description")).toBeInTheDocument();
    // the placeholder registry literals for KNOWN ids never render
    expect(screen.queryByText(/REGISTRY-PLACEHOLDER/)).not.toBeInTheDocument();
  });

  it("carries the active stage's heading from the dictionary too", () => {
    renderShell("fit");
    expect(
      screen.getByRole("heading", { level: 2, name: en.stageVocabulary.pkpd.fit!.label }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.stageVocabulary.pkpd.fit!.description)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the stage surface follows the live locale", () => {
    renderShell();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(`1 · ${fa.stageVocabulary.pkpd.import!.label}`)).toBeInTheDocument();
    expect(screen.getByText(`2 · ${fa.stageVocabulary.pkpd.fit!.label}`)).toBeInTheDocument();
    expect(screen.getByText(fa.stageVocabulary.pkpd.import!.description)).toBeInTheDocument();
    // the unknown id keeps the registry fallback under the Persian
    // locale as well (the dictionary never guesses)
    expect(screen.getByText("3 · REGISTRY-FALLBACK-LABEL")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("resolves null for a synthetic workflow id (the r459 defensive rule)", () => {
    expect(stageVocabularyFor("en", "synthetic-workflow", "import")).toBeNull();
    expect(stageVocabularyFor("fa", "pkpd", "not-a-dictionary-id")).toBeNull();
    expect(stageVocabularyFor("en", "pkpd", "import")).toEqual({
      label: en.stageVocabulary.pkpd.import!.label,
      description: en.stageVocabulary.pkpd.import!.description,
    });
  });
});

describe("the stage vocabulary dictionaries (the data guards)", () => {
  const WORKSPACE_IDS = Object.keys(en.stageVocabulary);

  it("covers all ten workspaces in registry order", () => {
    expect(WORKSPACE_IDS).toEqual([
      "introduction",
      "datasets",
      "machine-learning",
      "deep-learning",
      "generative-ai",
      "molecular-docking",
      "pkpd",
      "molecular-dynamics",
      "bacteriology-amr",
      "visualization",
    ]);
  });

  it("carries the identical per-workspace stage-id inventory in both locales (both directions)", () => {
    for (const id of WORKSPACE_IDS) {
      const enBranch = en.stageVocabulary[id as keyof typeof en.stageVocabulary];
      const faBranch = fa.stageVocabulary[id as keyof typeof fa.stageVocabulary];
      expect(Object.keys(faBranch).sort()).toEqual(Object.keys(enBranch).sort());
    }
  });

  it("keeps the English entries non-empty and the Persian entries real translations", () => {
    for (const id of WORKSPACE_IDS) {
      const enBranch = en.stageVocabulary[id as keyof typeof en.stageVocabulary];
      const faBranch = fa.stageVocabulary[id as keyof typeof fa.stageVocabulary];
      for (const [stageId, entry] of Object.entries(enBranch)) {
        expect(entry.label.length, `en ${id}.${stageId}.label`).toBeGreaterThan(0);
        expect(entry.description.length, `en ${id}.${stageId}.description`).toBeGreaterThan(0);
        // the dynamic-id boundary widens the union branch to the
        // plain record form (the accessor's own documented cast)
        const faMap = faBranch as Record<string, { label: string; description: string }>;
        const persian = faMap[stageId]!;
        // a real Persian translation: Persian script present, and
        // distinct from the English source
        expect(persian.label).toMatch(/[\u0600-\u06FF]/);
        expect(persian.description).toMatch(/[\u0600-\u06FF]/);
        expect(persian.description).not.toBe(entry.description);
      }
    }
  });

  it("keeps the canonical Latin scientific tokens Latin inside the Persian prose", () => {
    // the mixed-script rule: GNN/MPNN, SELFIES, SMILES, AST/MIC stay
    // Latin; the Persian stage surface renders them verbatim
    expect(fa.stageVocabulary["deep-learning"]["graph-neural-network"]!.label).toContain("GNN");
    expect(fa.stageVocabulary["generative-ai"]["selfies-robustness"]!.label).toContain("SELFIES");
    expect(fa.stageVocabulary["bacteriology-amr"].ast!.description).toContain("AST/MIC");
    expect(fa.stageVocabulary["bacteriology-amr"].ast!.description).toContain("S/I/R");
  });
});

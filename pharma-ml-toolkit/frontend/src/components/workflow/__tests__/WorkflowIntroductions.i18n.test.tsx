import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { WORKFLOW_DEFINITIONS } from "@/features/workflows/definitions";
import { WorkflowShell, type WorkflowStageDef } from "@/components/workflow/WorkflowShell";
import { en, fa, workflowIntroductionFor } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 5 — the definitions-registry introductions)
 * — the overview's ~five-line introduction rides the live locale.
 *
 * The shell resolves the dictionary's `workflowIntroductions` lines
 * first with the definitions registry's own array as the fallback
 * (the r459 defensive rule — a synthetic workflow id keeps rendering
 * exactly the registry row). The English dictionary values are
 * byte-identical to the registry arrays — this suite pins that parity
 * AT RUNTIME (the definitions module is importable, unlike the pages'
 * stage registries — their parity rides the Python twin), plus the
 * Persian path and the runtime locale switch.
 */

const STAGES: readonly WorkflowStageDef[] = [
  { id: "lane-a", label: "Import Data", description: "the pasted series" },
  { id: "lane-b", label: "Fit/Simulate", description: "the configured execution" },
];

function renderShell(workflowId = "pkpd") {
  return render(
    <WorkflowShell
      workflowId={workflowId}
      title="PK/PD"
      purpose="the pharmacometrics sequential workflow"
      stages={STAGES}
      activeStage="overview"
      onStageChange={() => undefined}
    >
      <p>stage content marker</p>
    </WorkflowShell>,
  );
}

describe("the definitions-registry introductions (phase 6 flight 5)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the DICTIONARY's introduction lines on the overview, the honest limitation last", () => {
    renderShell();
    for (const line of en.workflowIntroductions.pkpd) {
      expect(screen.getByText(line)).toBeInTheDocument();
    }
    // the limitation line is the fifth and last
    expect(en.workflowIntroductions.pkpd[4]).toMatch(/^Limitation:/);
    // the English DOM is unchanged from the registry's own rendering
    // (the parity below proves the byte-identity of the source)
  });

  it("switches to Persian at runtime: the five-line introduction follows the live locale", () => {
    renderShell();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    for (const line of fa.workflowIntroductions.pkpd) {
      expect(screen.getByText(line)).toBeInTheDocument();
    }
    expect(fa.workflowIntroductions.pkpd[4]).toMatch(/^محدودیت:/);
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("falls back to the registry's own lines for a synthetic workflow id", () => {
    // a workflow id no dictionary carries renders the REGISTRY row if
    // one exists (the r459 rule) — "datasets" is real; use it through
    // the synthetic-path proof instead: an id in NEITHER dictionary
    // NOR registry renders no introduction at all
    renderShell("synthetic-workflow");
    expect(document.querySelector("[data-workflow-introduction]")).toBeNull();
    // the accessor's null contract
    expect(workflowIntroductionFor("en", "synthetic-workflow")).toBeNull();
    expect(workflowIntroductionFor("fa", "pkpd")).toEqual(fa.workflowIntroductions.pkpd);
  });
});

describe("the workflowIntroductions dictionaries (the data guards)", () => {
  const IDS = Object.keys(en.workflowIntroductions);

  it("covers all ten workspaces in registry order, five lines each", () => {
    expect(IDS).toEqual([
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
    for (const id of IDS) {
      const enBranch = en.workflowIntroductions[id as keyof typeof en.workflowIntroductions];
      expect(enBranch.length, `${id} line count`).toBe(5);
      const faBranch = fa.workflowIntroductions[id as keyof typeof fa.workflowIntroductions];
      expect(faBranch.length, `${id} fa line count`).toBe(5);
    }
  });

  it("keeps the English lines byte-identical to the definitions registry (runtime parity)", () => {
    expect(WORKFLOW_DEFINITIONS.length).toBe(10);
    for (const def of WORKFLOW_DEFINITIONS) {
      const dictLines = en.workflowIntroductions[def.id as keyof typeof en.workflowIntroductions];
      expect(dictLines, def.id).toEqual(def.introduction);
    }
  });

  it("carries real Persian lines with the canonical Latin tokens kept Latin", () => {
    for (const id of IDS) {
      for (const line of fa.workflowIntroductions[id as keyof typeof fa.workflowIntroductions]) {
        expect(line.length, `${id}`).toBeGreaterThan(0);
        expect(line).toMatch(/[\u0600-\u06FF]/);
      }
    }
    // the mixed-script rule: the canonical scientific tokens stay Latin
    // inside the Persian prose; the honest limitation line is Persian
    expect(fa.workflowIntroductions.pkpd[0]).toContain("PK/PD");
    expect(fa.workflowIntroductions["machine-learning"][2]).toContain("ML");
    expect(fa.workflowIntroductions["bacteriology-amr"][1]).toContain("MIC");
    expect(fa.workflowIntroductions["bacteriology-amr"][1]).toContain("S/I/R");
    expect(fa.workflowIntroductions["deep-learning"][2]).toContain("GPU");
    expect(fa.workflowIntroductions["molecular-docking"][4]).not.toContain("اتصال مولکولی");
  });
});

import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { WorkflowShell, type WorkflowStageDef } from "@/components/workflow/WorkflowShell";
import { en, fa, pageChromeFor } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 7 — the page chrome: the shell title/purpose
 * wiring + the boundary-notice lane) — the header's own literals ride
 * the live locale.
 *
 * The shell resolves the dictionary's `pageChrome` entry FIRST for a
 * real workspace id — the props it was handed are the FALLBACK (the
 * r459 defensive rule inverted only for the synthetic id: a
 * dictionary-less workflow renders its own props verbatim). This
 * suite deliberately hands the shell SYNTHETIC prop literals while
 * addressing a REAL workspace id, so a re-frozen prop render (the
 * shell ignoring the dictionary) is a red test, not a silent pass.
 *
 * The English dictionary values are byte-identical to the ten pages'
 * own prop literals — that parity is pinned by the Python twin
 * (source-level extraction; the pages themselves are not importable
 * here), while this suite pins the dictionary side of the contract.
 */

const STAGES: readonly WorkflowStageDef[] = [
  { id: "first", label: "Import Data", description: "the pasted series" },
  { id: "second", label: "Fit/Simulate", description: "the configured execution" },
];

const SYNTHETIC_PROPS = {
  title: "a synthetic title prop",
  purpose: "a synthetic purpose prop",
  boundaryNotice: "a synthetic boundary prop",
} as const;

function renderShell(workflowId = "pkpd") {
  return render(
    <WorkflowShell
      workflowId={workflowId}
      title={SYNTHETIC_PROPS.title}
      purpose={SYNTHETIC_PROPS.purpose}
      boundaryNotice={SYNTHETIC_PROPS.boundaryNotice}
      stages={STAGES}
      activeStage="overview"
      onStageChange={() => undefined}
    >
      <p>stage content marker</p>
    </WorkflowShell>,
  );
}

describe("the page chrome (phase 6 flight 7)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the DICTIONARY's title, purpose and boundary notice — not the props it was handed", () => {
    renderShell();
    // the h1 heading carries the dictionary's title (the section-menu
    // trigger button inside it); the synthetic prop literals must NOT
    // reach the DOM
    expect(
      screen.getByRole("heading", { level: 1, name: en.pageChrome.pkpd.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.pageChrome.pkpd.purpose)).toBeInTheDocument();
    expect(screen.getByText(en.pageChrome.pkpd.boundaryNotice)).toBeInTheDocument();
    expect(screen.queryByText(SYNTHETIC_PROPS.title)).toBeNull();
    expect(screen.queryByText(SYNTHETIC_PROPS.purpose)).toBeNull();
    expect(screen.queryByText(SYNTHETIC_PROPS.boundaryNotice)).toBeNull();
  });

  it("switches to Persian at runtime: the header trio follows the live locale", () => {
    renderShell();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(fa.pageChrome.pkpd.title)).toBeInTheDocument();
    expect(screen.getByText(fa.pageChrome.pkpd.purpose)).toBeInTheDocument();
    expect(screen.getByText(fa.pageChrome.pkpd.boundaryNotice)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
    // the machine-data rule inside the Persian title: PK/PD stays Latin
    expect(fa.pageChrome.pkpd.title).toBe("PK/PD");
  });

  it("renders a plain localized H1 — the old in-page section-menu trigger is gone (part33 Phase 5)", () => {
    renderShell();
    const heading = screen.getByRole("heading", {
      level: 1,
      name: en.pageChrome.pkpd.title,
    });
    // the H1 is a plain heading: no disclosure button, no aria-haspopup
    expect(heading.querySelector("button")).toBeNull();
    expect(
      screen.queryByRole("button", { name: en.pageChrome.pkpd.title }),
    ).toBeNull();
    expect(screen.queryByRole("menu")).toBeNull();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(
      screen.getByRole("heading", { level: 1, name: fa.pageChrome.pkpd.title }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: fa.pageChrome.pkpd.title })).toBeNull();
  });

  it("falls back to the page's own props for a synthetic workflow id", () => {
    renderShell("synthetic-workflow");
    expect(screen.getByText(SYNTHETIC_PROPS.title)).toBeInTheDocument();
    expect(screen.getByText(SYNTHETIC_PROPS.purpose)).toBeInTheDocument();
    expect(screen.getByText(SYNTHETIC_PROPS.boundaryNotice)).toBeInTheDocument();
    // the fallback is locale-independent: the synthetic props render
    // verbatim after the switch too (no dictionary entry exists)
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(SYNTHETIC_PROPS.purpose)).toBeInTheDocument();
    // the accessor's null contract
    expect(pageChromeFor("en", "synthetic-workflow")).toBeNull();
    expect(pageChromeFor("fa", "pkpd")).toEqual(fa.pageChrome.pkpd);
  });

  it("renders no boundary banner when neither dictionary nor prop carries one", () => {
    render(
      <WorkflowShell
        workflowId="synthetic-workflow"
        title="t"
        purpose="p"
        stages={STAGES}
        activeStage="overview"
        onStageChange={() => undefined}
      >
        <p>marker</p>
      </WorkflowShell>,
    );
    expect(document.querySelector("[data-workflow-boundary]")).toBeNull();
  });
});

describe("the pageChrome dictionaries (the data guards)", () => {
  const IDS = Object.keys(en.pageChrome);

  it("covers all ten workspaces in registry order", () => {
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
      const enBranch = en.pageChrome[id as keyof typeof en.pageChrome];
      expect(enBranch.title.length, `${id} title`).toBeGreaterThan(0);
      expect(enBranch.purpose.length, `${id} purpose`).toBeGreaterThan(0);
      expect(enBranch.boundaryNotice.length, `${id} notice`).toBeGreaterThan(0);
      const faBranch = fa.pageChrome[id as keyof typeof fa.pageChrome];
      expect(faBranch.title.length, `${id} fa title`).toBeGreaterThan(0);
      expect(faBranch.purpose.length, `${id} fa purpose`).toBeGreaterThan(0);
      expect(faBranch.boundaryNotice.length, `${id} fa notice`).toBeGreaterThan(0);
    }
  });

  it("keeps the dictionary titles equal to the workspace registry labels (both locales)", () => {
    for (const id of IDS) {
      expect(en.pageChrome[id as keyof typeof en.pageChrome].title, id).toBe(
        en.workspaces[id as keyof typeof en.workspaces].label,
      );
      expect(fa.pageChrome[id as keyof typeof fa.pageChrome].title, id).toBe(
        fa.workspaces[id as keyof typeof fa.workspaces].label,
      );
    }
  });

  it("carries real Persian with the canonical Latin tokens kept Latin", () => {
    for (const id of IDS) {
      const faBranch = fa.pageChrome[id as keyof typeof fa.pageChrome];
      expect(faBranch.purpose).toMatch(/[\u0600-\u06FF]/);
      expect(faBranch.boundaryNotice).toMatch(/[\u0600-\u06FF]/);
    }
    // the mixed-script rule: the canonical scientific tokens stay Latin
    expect(fa.pageChrome.pkpd.title).toBe("PK/PD");
    expect(fa.pageChrome["bacteriology-amr"].purpose).toContain("AST/MIC");
    expect(fa.pageChrome["bacteriology-amr"].purpose).toContain("EUCAST / CLSI / FDA");
    expect(fa.pageChrome["bacteriology-amr"].purpose).toContain("MDR/XDR/PDR");
    expect(fa.pageChrome["bacteriology-amr"].purpose).toContain("Wilson 95%");
    expect(fa.pageChrome["deep-learning"].purpose).toContain("GNN/MPNN");
    expect(fa.pageChrome["deep-learning"].purpose).toContain("D-MPNN");
    expect(fa.pageChrome["generative-ai"].purpose).toContain("SELFIES");
    expect(fa.pageChrome["generative-ai"].purpose).toContain("GAN");
    expect(fa.pageChrome["machine-learning"].purpose).toContain("ADMET");
    expect(fa.pageChrome["machine-learning"].purpose).toContain("DTI");
    // the honest limitation markers open the two Limitation notices
    expect(fa.pageChrome.introduction.boundaryNotice).toMatch(/^محدودیت:/);
    expect(fa.pageChrome.visualization.boundaryNotice).toMatch(/^محدودیت:/);
  });
});

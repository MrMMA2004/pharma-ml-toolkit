import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { WorkflowShell, type WorkflowStageDef } from "@/components/workflow/WorkflowShell";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 2) — the shared workflow chrome rides the
 * live locale. The shell's OWN vocabulary (Overview, the honest
 * status labels, the accessibility names, the honesty note) renders
 * from the dictionary in BOTH locales, while the registry-owned
 * title/purpose/stage labels keep their page-provided literals in
 * every locale (their localization is a later flight). The stage
 * labels became flight 4's own dimension — resolved through the
 * dictionary for KNOWN ids — and this suite's synthetic stages
 * deliberately ride the fallback path (non-colliding ids). The
 * English path is byte-identical to the pre-lane literals — the
 * existing WorkflowShell contract suite pins it; this suite pins
 * the Persian path and the runtime switch.
 */

const STAGES: readonly WorkflowStageDef[] = [
  { id: "lane-a", label: "Import Data", description: "the pasted series" },
  { id: "lane-b", label: "Fit/Simulate", description: "the configured execution" },
];

function renderShell() {
  return render(
    <WorkflowShell
      workflowId="pkpd"
      title="PK/PD"
      purpose="the pharmacometrics sequential workflow"
      stages={STAGES}
      stageStatus={{ "lane-a": "todo", "lane-b": "in-progress" }}
      activeStage="overview"
      onStageChange={() => undefined}
    >
      <p>stage content marker</p>
    </WorkflowShell>,
  );
}

describe("the workflow chrome under the live locale (phase 6 flight 2)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the English chrome byte-identical to the pre-lane literals", () => {
    renderShell();
    // the section menu is closed by default — the ONE Overview is
    // the rail's (the menu's own joins when the menu opens)
    expect(screen.getAllByRole("button", { name: "Overview" }).length).toBe(1);
    expect(screen.getByRole("button", { name: "go to stage 1" })).toBeInTheDocument();
    expect(screen.getAllByText("not started").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("in progress").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(
        /stage statuses are honest progress markers only/i,
      ),
    ).toBeInTheDocument(); // the overview note renders once
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("switches to Persian at runtime: the chrome, the status badges and the aria names follow", () => {
    renderShell();

    // the runtime switch through the real settings store (the same
    // protocol every locale consumer rides — a settings change); the
    // direct store mutation wraps in act() so React flushes the
    // useSyncExternalStore re-render before the queries run
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the shell chrome is now Persian — Overview (both the rail and
    // the section menu), the status badges, the honesty note
    expect(screen.getAllByRole("button", { name: "نمای کلی" }).length).toBe(1);
    expect(screen.getAllByText("شروع نشده").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("در حال اجرا").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/وضعیتِ مراحل فقط نشانگرِ صادقانهٔ پیشرفت است/),
    ).toBeInTheDocument();
    // the accessibility names carry the Persian templates around the
    // registry-owned title
    expect(
      screen.getByRole("navigation", { name: "مراحلِ PK/PD" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "رفتن به مرحلهٔ 1" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "نمای کلیِ جریان‌کار" }),
    ).toBeInTheDocument();
    // the document protocol rides the store's own applyToDocument pass
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("switches back to English and the chrome is byte-identical again", async () => {
    renderShell();
    act(() => {
      getSettingsStore().update({ language: "fa" });
      getSettingsStore().update({ language: "en" });
    });

    expect(screen.getAllByRole("button", { name: "Overview" }).length).toBe(1);
    expect(screen.getAllByText("not started").length).toBeGreaterThanOrEqual(1);
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
  });
});

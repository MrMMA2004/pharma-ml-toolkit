/**
 * Keyboard interaction guard — part24 G-8 residue (r722), updated by
 * part33 Phase 5: the section menu now opens from the ACTIVE workspace
 * tab in the top navigation (the old in-page H1 disclosure is gone).
 *
 * The suite drives the shared keyboard contract with real keyboard
 * input (Tab / ArrowDown / Escape / Enter) over the provider + nav +
 * WorkflowShell composition.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { WorkspaceNav } from "@/components/layout/WorkspaceNav";
import { WorkflowSectionProvider } from "@/components/workflow/WorkflowSectionContext";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import type { WorkspaceId } from "@/app/workspaces";

const STAGES: readonly WorkflowStageDef[] = [
  { id: "first", label: "Import Data", description: "the input stage" },
  { id: "second", label: "Inspect", description: "the result stage" },
];

function KeyboardAuditHarness() {
  const [activeStage, setActiveStage] = useState("overview");
  const [workspace, setWorkspace] = useState<WorkspaceId>("introduction");
  return (
    <WorkflowSectionProvider>
      <WorkspaceNav active={workspace} onSelect={setWorkspace} />
      <WorkflowShell
        workflowId="introduction"
        title="Introduction"
        purpose="the keyboard-only shell interaction audit"
        stages={STAGES}
        activeStage={activeStage}
        onStageChange={setActiveStage}
      >
        <p>active stage content marker</p>
      </WorkflowShell>
    </WorkflowSectionProvider>
  );
}

describe("full-app keyboard interaction audit (part24 G-8, part33 Phase 5)", () => {
  it("opens the tab-anchored section menu with ArrowDown, closes it with Escape, and activates a stage with Enter", async () => {
    const user = userEvent.setup();
    render(<KeyboardAuditHarness />);
    const trigger = screen.getByRole("button", { name: "Introduction" });

    // Tab into the page — the active workspace tab is the first stop.
    await user.tab();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.keyboard("{ArrowDown}");
    expect(
      screen.getByRole("menu", { name: "Introduction sections" }),
    ).toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    // ArrowDown moves focus into the menu's first item.
    expect(
      screen.getByRole("menuitem", { name: "Overview" }),
    ).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("menu", { name: "Introduction sections" }),
    ).toBeNull();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    // Reopen with the keyboard and activate a stage with Enter.
    await user.keyboard("{ArrowDown}");
    const menu = screen.getByRole("menu", { name: "Introduction sections" });
    const stageItem = within(menu).getByRole("menuitem", {
      name: "Import Data",
    });
    stageItem.focus();
    await user.keyboard("{Enter}");
    expect(
      screen.getByRole("button", { name: "1 · Import Data" }),
    ).toHaveAttribute("aria-current", "step");
    expect(screen.getByText("active stage content marker")).toBeInTheDocument();
    expect(
      screen.queryByRole("menu", { name: "Introduction sections" }),
    ).toBeNull();
    expect(trigger).toHaveFocus();
  });
});

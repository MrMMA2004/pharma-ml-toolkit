/**
 * Keyboard interaction guard — part24 G-8 residue (r722).
 *
 * The static audit guard proves every workspace wires the shared
 * WorkflowShell.  This suite drives the shell with real keyboard input
 * (Tab / Escape / Enter) and a live active-stage state, so the shared
 * keyboard contract is exercised, not only scanned.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";

const STAGES: readonly WorkflowStageDef[] = [
  { id: "first", label: "Import Data", description: "the input stage" },
  { id: "second", label: "Inspect", description: "the result stage" },
];

function KeyboardAuditHarness() {
  const [activeStage, setActiveStage] = useState("overview");
  return (
    <WorkflowShell
      workflowId="keyboard-audit-shell"
      title="Keyboard Audit"
      purpose="the keyboard-only shell interaction audit"
      stages={STAGES}
      activeStage={activeStage}
      onStageChange={setActiveStage}
    >
      <p>active stage content marker</p>
    </WorkflowShell>
  );
}

describe("full-app keyboard interaction audit (part24 G-8)", () => {
  it("opens the section menu with Tab, closes it with Escape, and activates a stage with Enter", async () => {
    const user = userEvent.setup();
    render(<KeyboardAuditHarness />);
    const trigger = screen.getByRole("button", { name: "Keyboard Audit" });
    await user.tab();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("menu", { name: "Keyboard Audit sections" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("menu", { name: "Keyboard Audit sections" }),
    ).toBeNull();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    let stageButton: HTMLElement | null = null;
    for (let step = 0; step < 15; step += 1) {
      await user.tab();
      if (
        document.activeElement instanceof HTMLElement &&
        /1 · Import Data/.test(document.activeElement.textContent ?? "")
      ) {
        stageButton = document.activeElement;
        break;
      }
    }
    expect(stageButton).not.toBeNull();
    await user.keyboard("{Enter}");
    expect(
      screen.getByRole("button", { name: "1 · Import Data" }),
    ).toHaveAttribute("aria-current", "step");
    expect(screen.getByText("active stage content marker")).toBeInTheDocument();
  });
});

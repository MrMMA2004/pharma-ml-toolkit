/**
 * part33 Phase 5 + Part 3 design update — the row-anchored workflow
 * section menu, responsive desktop sidebar and compact wrapped nav.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";

import { WorkspaceNav } from "@/components/layout/WorkspaceNav";
import { WorkflowSectionProvider } from "@/components/workflow/WorkflowSectionContext";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import type { WorkspaceId } from "@/app/workspaces";

const STAGES: readonly WorkflowStageDef[] = [
  { id: "select-source", label: "Select source", description: "pick the source" },
  { id: "generate", label: "Generate", description: "post the lane" },
  { id: "export", label: "Export", description: "download the artifacts" },
];

function SectionMenuHarness({
  initialWorkspace = "visualization",
  onStages,
}: {
  initialWorkspace?: WorkspaceId;
  onStages?: (stage: string) => void;
}) {
  const [workspace, setWorkspace] = useState<WorkspaceId>(initialWorkspace);
  const [stage, setStage] = useState("overview");
  return (
    <div>
      <WorkflowSectionProvider>
        <WorkspaceNav active={workspace} onSelect={setWorkspace} />
        <WorkflowShell
          workflowId="visualization"
          title="Visualization"
          purpose="the section menu harness"
          stages={STAGES}
          activeStage={stage}
          onStageChange={(next) => {
            setStage(next);
            onStages?.(next);
          }}
        >
          <p>stage content marker</p>
        </WorkflowShell>
      </WorkflowSectionProvider>
    </div>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
});

describe("workspace navigation — responsive rail and section menu", () => {
  it("the active workspace tab owns the menu trigger; inactive tabs do not", () => {
    render(<SectionMenuHarness />);
    const activeTab = screen.getByRole("button", { name: "Visualization" });
    expect(activeTab).toHaveAttribute("aria-haspopup", "menu");
    expect(activeTab).toHaveAttribute("aria-expanded", "false");
    expect(activeTab).toHaveAttribute("aria-current", "page");
    const otherTab = screen.getByRole("button", { name: "Datasets" });
    expect(otherTab).not.toHaveAttribute("aria-haspopup");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens the section menu beside the active desktop row with Overview + stages in registry order", async () => {
    const user = userEvent.setup();
    render(<SectionMenuHarness />);
    const activeTab = screen.getByRole("button", { name: "Visualization" });
    await user.click(activeTab);
    const menu = screen.getByRole("menu", { name: "Visualization sections" });
    const items = within(menu).getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Overview",
      "Select Dataset/Analysis Result",
      "Generate",
      "Export",
    ]);
    expect(menu).toHaveStyle({ position: "fixed" });
    expect(menu.className).toMatch(/overflow-y-auto/);
    expect(menu.style.maxHeight).toMatch(/px$/);
    expect(activeTab).toHaveAttribute("aria-expanded", "true");
    expect(activeTab).toHaveAttribute("aria-controls", menu.id);
    expect(activeTab.title).toBe("Visualization — show sections");
  });

  it("choosing a stage changes only the workspace's internal stage and closes the menu", async () => {
    const user = userEvent.setup();
    const stages: string[] = [];
    render(<SectionMenuHarness onStages={(stage) => stages.push(stage)} />);
    const activeTab = screen.getByRole("button", { name: "Visualization" });
    await user.click(activeTab);
    const menu = screen.getByRole("menu", { name: "Visualization sections" });
    await user.click(within(menu).getByRole("menuitem", { name: "Generate" }));
    expect(stages).toEqual(["generate"]);
    expect(screen.getByRole("button", { name: "Visualization" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByText("stage content marker")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(activeTab).toHaveFocus();
  });

  it("Escape closes the menu and restores focus to the active tab", async () => {
    const user = userEvent.setup();
    render(<SectionMenuHarness />);
    const activeTab = screen.getByRole("button", { name: "Visualization" });
    await user.click(activeTab);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(activeTab).toHaveFocus();
    expect(activeTab).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on outside pointer down and on focus leaving the trigger/menu", async () => {
    const user = userEvent.setup();
    render(<SectionMenuHarness />);
    const activeTab = screen.getByRole("button", { name: "Visualization" });
    await user.click(activeTab);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();

    await user.click(activeTab);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    const other = screen.getByRole("button", { name: "Datasets" });
    fireEvent.focusIn(other);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("closes on workspace change and does not attach the old workflow's stages to the new tab", async () => {
    const user = userEvent.setup();
    render(<SectionMenuHarness />);
    const activeTab = screen.getByRole("button", { name: "Visualization" });
    await user.click(activeTab);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Datasets" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Datasets" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("button", { name: "Visualization" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("uses a vertical icon rail at desktop widths and keeps a wrapped compact nav", () => {
    render(<SectionMenuHarness />);
    const nav = screen.getByRole("navigation", { name: "Workspaces" });
    const strip = nav.firstElementChild as HTMLElement;
    expect(nav.className).toMatch(/\blg:w-60\b/);
    expect(nav.className).toMatch(/\blg:border-e\b/);
    expect(strip.className).toMatch(/\bflex-wrap\b/);
    expect(strip.className).toMatch(/\blg:flex-col\b/);
    expect(strip.className).not.toMatch(/overflow-x-auto/);
    const buttons = within(nav).getAllByRole("button");
    expect(buttons).toHaveLength(10);
    for (const button of buttons) {
      expect(button.className).toMatch(/\blg:w-full\b/);
      expect(button.querySelector("svg[aria-hidden='true']")).not.toBeNull();
      expect(button.className).not.toMatch(/\bshrink-0\b/);
    }
    // no horizontal scroll affordance/arrow controls exist in the nav
    expect(within(nav).queryByRole("button", { name: /scroll/i })).toBeNull();
  });
});

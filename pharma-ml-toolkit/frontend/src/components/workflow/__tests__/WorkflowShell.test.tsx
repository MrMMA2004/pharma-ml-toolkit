import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  WorkflowShell,
  WorkflowEmptyState,
  WorkflowErrorState,
  WorkflowLoadingState,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";

/**
 * part26 §4 R02 — the shared workflow shell as a component-level
 * contract (the framework bacteriology inspired, generic and
 * domain-free by design — the synthetic stage ids below are
 * deliberately NON-colliding with the real registry ids: part27
 * flight 4 resolves known (workflowId, stageId) pairs through the
 * dictionaries, so a mechanics suite that borrowed real pkpd ids
 * would silently test the dictionary path instead of the fallback
 * registry rendering this suite exists to pin; part27 flight 7
 * extended the same rule to the header trio — the title/purpose/
 * boundary-notice test below carries its own synthetic workflow id
 * too, because a REAL workspace id now resolves the pageChrome
 * dictionary entry over the props the test hands the shell):
 *
 *   the chrome      — title + purpose + the optional boundary notice
 *                     render on every stage;
 *   the nav         — one button per stage plus Overview, number-
 *                     prefixed labels (never colliding with the active
 *                     stage's own heading text), aria-current="step"
 *                     on the active one only;
 *   the overview    — the default stage lists every stage's label +
 *                     description + honest status and navigates on
 *                     click;
 *   the stage       — the active non-overview stage renders the
 *                     registry's own heading (number + label) around
 *                     the caller's children; the shell itself carries
 *                     zero domain logic;
 *   the states      — the shared error/empty/loading surfaces state
 *                     their contracts (part26 §4's "consistent
 *                     error/loading/empty states").
 */

const STAGES: readonly WorkflowStageDef[] = [
  {
    id: "first",
    label: "Import Data",
    description: "the pasted series or a registered dataset bridge",
  },
  {
    id: "second",
    label: "Inspect",
    description: "the non-compartmental analysis over the series",
  },
  {
    id: "third",
    label: "Fit/Simulate",
    description: "the configured model execution",
  },
];

function renderShell(
  overrides?: Partial<Parameters<typeof WorkflowShell>[0]>,
) {
  return render(
    <WorkflowShell
      workflowId="pkpd"
      title="PK/PD"
      purpose="the pharmacometrics sequential workflow"
      stages={STAGES}
      activeStage="overview"
      onStageChange={() => undefined}
      {...overrides}
    >
      <p>stage content marker</p>
    </WorkflowShell>,
  );
}

/** The render + userEvent pair the interaction tests share. */
function renderShellWithUser(
  overrides?: Partial<Parameters<typeof WorkflowShell>[0]>,
) {
  const view = renderShell(overrides);
  return { ...view, user: userEvent.setup() };
}

describe("WorkflowShell (part26 R02 — the shared shell contract)", () => {
  it("renders the workflow title, purpose, and boundary notice on every stage", () => {
    renderShell({
      // flight 7: a synthetic workflow id keeps this pinning the
      // prop-fallback path — a real id would resolve the pageChrome
      // dictionary entry over these props (the r480 non-colliding
      // rule, extended to the header trio)
      workflowId: "mechanics-shell",
      boundaryNotice: "Research pharmacometrics — not a clinical dosing tool.",
    });
    expect(screen.getByRole("heading", { level: 1, name: "PK/PD" })).toBeInTheDocument();
    expect(
      screen.getByText("the pharmacometrics sequential workflow"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Research pharmacometrics — not a clinical dosing tool."),
    ).toBeInTheDocument();
  });

  it("renders one number-prefixed nav button per stage plus Overview", () => {
    renderShell();
    expect(
      screen.getByRole("button", { name: "1 · Import Data" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2 · Inspect" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "3 · Fit/Simulate" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Overview" })).toBeInTheDocument();
  });

  it("marks only the active stage with aria-current=step", () => {
    renderShell({ activeStage: "second" });
    const active = screen.getByRole("button", { name: "2 · Inspect" });
    expect(active).toHaveAttribute("aria-current", "step");
    expect(
      screen.getByRole("button", { name: "1 · Import Data" }),
    ).not.toHaveAttribute("aria-current");
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("fires onStageChange with the stable stage id on nav click", async () => {
    const onStageChange = vi.fn();
    const user = userEvent.setup();
    renderShell({ onStageChange });
    await user.click(screen.getByRole("button", { name: "3 · Fit/Simulate" }));
    expect(onStageChange).toHaveBeenCalledWith("third");
  });

  it("the overview stage lists every stage's label, description, and honest status", () => {
    renderShell({
      stageStatus: { first: "done", second: "in-progress", third: "todo" },
    });
    const overview = screen.getByRole("region", { name: "workflow overview" });
    expect(within(overview).getByText("Import Data")).toBeInTheDocument();
    expect(
      within(overview).getByText(
        "the pasted series or a registered dataset bridge",
      ),
    ).toBeInTheDocument();
    expect(within(overview).getByText("done")).toBeInTheDocument();
    expect(within(overview).getByText("in progress")).toBeInTheDocument();
    expect(within(overview).getByText("not started")).toBeInTheDocument();
  });

  it("the overview stage cards navigate on click", async () => {
    const onStageChange = vi.fn();
    const user = userEvent.setup();
    renderShell({ onStageChange });
    await user.click(screen.getByRole("button", { name: /go to stage 1/i }));
    expect(onStageChange).toHaveBeenCalledWith("first");
  });

  // r459 — the Phase-5 exit-gate catch: the shell's own chrome list
  // ("workflow title, original five-line introduction, accessible
  // section menu, step navigation…") names the five-line introduction
  // as SHELL chrome, but since r442 it existed only in the registry and
  // the search index — never rendered. The Overview now renders the
  // registry's introduction (the single source — the same verbatim
  // rule the section menu follows); this pin holds the rendering.
  it("the overview renders the registry's ~five-line introduction above the stage grid (r459)", () => {
    renderShell();
    const overview = screen.getByRole("region", { name: "workflow overview" });
    // the fixture's workflowId IS the real "pkpd" — the registry row
    // renders: the opening line (beginner) and the limitation line.
    expect(
      within(overview).getByText(/quantified pharmacology/i),
    ).toBeInTheDocument();
    expect(
      within(overview).getByText(/identification-limited/i),
    ).toBeInTheDocument();
    // the introduction block rides ABOVE the stage grid (the front
    // door reads what-this-is before the map).
    const introBlock = overview.querySelector("[data-workflow-introduction]");
    expect(introBlock).not.toBeNull();
    const firstCard = within(overview).getByText("Import Data");
    expect(
      introBlock!.compareDocumentPosition(firstCard) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });

  it("the introduction renders on the Overview only — never on a stage view", () => {
    renderShell({ activeStage: "third" });
    expect(
      screen.queryByText(/quantified pharmacology/i),
    ).toBeNull();
  });

  it("a workflowId outside the registry renders no introduction (the graceful absence)", () => {
    const { container } = renderShell({ workflowId: "synthetic-unit-workflow" });
    expect(
      container.querySelector("[data-workflow-introduction]"),
    ).toBeNull();
    const overview = screen.getByRole("region", { name: "workflow overview" });
    // the stage grid still renders — the shell stays functional.
    expect(within(overview).getByText("Import Data")).toBeInTheDocument();
  });

  it("the active non-overview stage renders the registry heading around the caller's children", () => {
    renderShell({ activeStage: "third" });
    expect(
      screen.getByRole("heading", { level: 2, name: "Fit/Simulate" }),
    ).toBeInTheDocument();
    expect(screen.getByText("stage content marker")).toBeInTheDocument();
  });

  it("the overview does not render the children slot (no stage is active)", () => {
    renderShell({ activeStage: "overview" });
    expect(screen.queryByText("stage content marker")).toBeNull();
  });

  // r444 — the overview's caller-owned domain slot: Bacteriology & AMR's
  // live module-status board is the first consumer; the slot rides UNDER
  // the registry cards and never replaces the shell's own chrome.
  it("the overview renders the caller's overviewExtra content under the registry cards (r444)", () => {
    renderShell({
      activeStage: "overview",
      overviewExtra: <p>the live module-status board marker</p>,
    });
    const overview = screen.getByRole("region", { name: "workflow overview" });
    expect(
      within(overview).getByText("the live module-status board marker"),
    ).toBeInTheDocument();
    // the registry cards still render above the extra slot
    expect(within(overview).getByText("Import Data")).toBeInTheDocument();
    // and the children slot stays out of the overview
    expect(screen.queryByText("stage content marker")).toBeNull();
  });

  it("the overviewExtra slot renders only on the overview stage (r444)", () => {
    renderShell({
      activeStage: "third",
      overviewExtra: <p>the live module-status board marker</p>,
    });
    expect(
      screen.queryByText("the live module-status board marker"),
    ).toBeNull();
    expect(screen.getByText("stage content marker")).toBeInTheDocument();
  });

  it("every nav and overview-card button carries the keyboard focus ring class (the G-8 invariant, shell-wide since r444)", () => {
    renderShell({
      stageStatus: { import: "done" },
    });
    const nav = screen.getByRole("navigation", { name: "PK/PD stages" });
    for (const b of within(nav).getAllByRole("button")) {
      expect(b.className).toMatch(/focus-visible:ring/);
    }
    // the overview card Open buttons carry it too
    const open = screen.getByRole("button", { name: /go to stage 2/i });
    expect(open.className).toMatch(/focus-visible:ring/);
  });

  it("renders an honest stage-status legend when statuses are supplied", () => {
    renderShell({ stageStatus: { import: "done" } });
    expect(
      screen.getByText(/stage statuses are honest/i),
    ).toBeInTheDocument();
  });

  it("the workflow header typography is the increased Phase-5 scale (r443)", () => {
    renderShell();
    expect(screen.getByRole("heading", { level: 1 })).toHaveClass("text-3xl");
  });

  it("the active stage renders its explanatory subtitle under the heading (r443)", () => {
    renderShell({ activeStage: "third" });
    expect(
      screen.getByRole("heading", { level: 2, name: "Fit/Simulate" }),
    ).toBeInTheDocument();
    // the stage's own registry description rides the heading — the
    // concise nav label never has to carry the whole scientific task
    expect(
      screen.getByText("the configured model execution"),
    ).toBeInTheDocument();
  });
});

describe("the workflow-title section menu (part27 Phase 5, r443)", () => {
  it("the title is a menu disclosure, closed by default", () => {
    renderShell();
    const trigger = screen.getByRole("button", { name: "PK/PD" });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu", { name: "PK/PD sections" })).toBeNull();
  });

  it("hover opens the menu with Overview + every registry stage in display order", async () => {
    const { user } = renderShellWithUser();
    const trigger = screen.getByRole("button", { name: "PK/PD" });
    await user.hover(trigger);
    const menu = screen.getByRole("menu", { name: "PK/PD sections" });
    const items = within(menu).getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Overview",
      "Import Data",
      "Inspect",
      "Fit/Simulate",
    ]);
  });

  it("click opens the menu (the touch path) and re-clicks keep it open — hover is never the only interaction", async () => {
    const { user } = renderShellWithUser();
    const trigger = screen.getByRole("button", { name: "PK/PD" });
    await user.click(trigger);
    expect(screen.getByRole("menu", { name: "PK/PD sections" })).toBeInTheDocument();
    // idempotent provide: a second tap keeps the menu (a tap usually
    // fires focus before click — the open must survive both)
    await user.click(trigger);
    expect(screen.getByRole("menu", { name: "PK/PD sections" })).toBeInTheDocument();
    // Escape is the keyboard close (and refocuses the title)
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu", { name: "PK/PD sections" })).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("keyboard focus opens the menu and Escape closes it, returning focus to the title", async () => {
    const { user } = renderShellWithUser();
    const trigger = screen.getByRole("button", { name: "PK/PD" });
    // Tab into the page — the title trigger is the shell's first tabbable
    await user.tab();
    expect(trigger).toHaveFocus();
    expect(screen.getByRole("menu", { name: "PK/PD sections" })).toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu", { name: "PK/PD sections" })).toBeNull();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
  });

  it("choosing a menu item navigates with the stable stage id, closes, and refocuses the title", async () => {
    const onStageChange = vi.fn();
    const { user } = renderShellWithUser({ onStageChange });
    await user.click(screen.getByRole("button", { name: "PK/PD" }));
    const menu = screen.getByRole("menu", { name: "PK/PD sections" });
    await user.click(within(menu).getByRole("menuitem", { name: "Fit/Simulate" }));
    expect(onStageChange).toHaveBeenCalledWith("third");
    expect(screen.queryByRole("menu", { name: "PK/PD sections" })).toBeNull();
    expect(screen.getByRole("button", { name: "PK/PD" })).toHaveFocus();
  });

  it("the menu routes to Overview directly too", async () => {
    const onStageChange = vi.fn();
    const { user } = renderShellWithUser({ onStageChange });
    await user.click(screen.getByRole("button", { name: "PK/PD" }));
    const menu = screen.getByRole("menu", { name: "PK/PD sections" });
    await user.click(within(menu).getByRole("menuitem", { name: "Overview" }));
    expect(onStageChange).toHaveBeenCalledWith("overview");
  });

  it("focus leaving the whole disclosure closes the menu", async () => {
    const { user } = renderShellWithUser();
    const trigger = screen.getByRole("button", { name: "PK/PD" });
    await user.tab();
    expect(screen.getByRole("menu", { name: "PK/PD sections" })).toBeInTheDocument();
    // focusout bubbles where blur does not — React's onBlur rides it
    fireEvent.focusOut(trigger, { relatedTarget: document.body });
    expect(screen.queryByRole("menu", { name: "PK/PD sections" })).toBeNull();
  });

  it("a real pointer exit to an outside target closes the menu", async () => {
    const { user } = renderShellWithUser();
    const trigger = screen.getByRole("button", { name: "PK/PD" });
    await user.hover(trigger);
    expect(screen.getByRole("menu", { name: "PK/PD sections" })).toBeInTheDocument();
    // a real browser's mouseout carries the outside target — the
    // relatedTarget-guarded close fires; null-related out events
    // (programmatic pointer moves) deliberately keep the menu
    fireEvent.mouseOut(trigger, {
      relatedTarget: screen.getByRole("button", { name: "Overview" }),
    });
    expect(screen.queryByRole("menu", { name: "PK/PD sections" })).toBeNull();
  });
});

describe("the shared workflow states (part26 §4)", () => {
  it("the error state states the message verbatim with a role", () => {
    render(<WorkflowErrorState message="the backend refused the series" />);
    expect(
      screen.getByRole("alert", { name: /workflow error/i }),
    ).toHaveTextContent("the backend refused the series");
  });

  it("the empty state states its guidance", () => {
    render(<WorkflowEmptyState guidance="import a series first" />);
    expect(screen.getByText("import a series first")).toBeInTheDocument();
  });

  it("the loading state labels what is loading", () => {
    render(<WorkflowLoadingState label="fitting the model" />);
    expect(screen.getByText("fitting the model…")).toBeInTheDocument();
  });
});

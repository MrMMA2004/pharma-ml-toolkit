import { render, screen, within } from "@testing-library/react";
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

  it("uses Mineral semantic status tokens and exposes each status as an accessible description", () => {
    renderShell({
      stageStatus: { first: "done", second: "in-progress", third: "todo" },
    });

    const completed = screen.getByRole("button", { name: "1 · Import Data" });
    const running = screen.getByRole("button", { name: "2 · Inspect" });
    const pending = screen.getByRole("button", { name: "3 · Fit/Simulate" });

    expect(completed).toHaveAttribute("aria-describedby", "pkpd-first-nav-status");
    expect(running).toHaveAttribute("aria-describedby", "pkpd-second-nav-status");
    expect(pending).toHaveAttribute("aria-describedby", "pkpd-third-nav-status");
    expect(document.getElementById("pkpd-first-nav-status")).toHaveTextContent("done");
    expect(document.getElementById("pkpd-second-nav-status")).toHaveTextContent("in progress");
    expect(document.getElementById("pkpd-third-nav-status")).toHaveTextContent("not started");

    expect(completed.querySelector('[data-stage-status="done"]')).toHaveClass(
      "text-[var(--color-status-success)]",
      "bg-[var(--color-status-success-bg)]",
    );
    expect(running.querySelector('[data-stage-status="in-progress"]')).toHaveClass(
      "text-[var(--color-primary)]",
      "bg-[var(--color-accent)]",
    );
    expect(pending.querySelector('[data-stage-status="todo"]')).toHaveClass(
      "text-[var(--color-muted-foreground)]",
      "bg-[var(--color-muted)]",
    );
  });

  it("uses the Mineral accent tokens for the active stage control", () => {
    renderShell({ activeStage: "second" });
    const active = screen.getByRole("button", { name: "2 · Inspect" });
    expect(active).toHaveAttribute("aria-current", "step");
    expect(active).toHaveClass(
      "border-[var(--color-primary)]",
      "bg-[var(--color-accent)]",
      "text-[var(--color-primary)]",
    );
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
  it("does not render generic Visualization and Download panels without a stage result", () => {
    const { container } = renderShell({ activeStage: "second" });
    expect(container.querySelector("[data-stage-visualization-download]")).toBeNull();
    expect(screen.queryByText("No result data yet. Run this stage to see its visualization.")).toBeNull();
  });

  it("hides result panels for setup/configuration stages even when they have catalog rows", () => {
    const { container } = renderShell({
      stages: [
        { id: "configure-hyperparameters", label: "Configure Hyperparameters", description: "Choose model parameters" },
      ],
      activeStage: "configure-hyperparameters",
      stageResult: {
        title: "Suggested search parameters",
        rows: [{ parameter: "max_depth", range: "2–12" }],
      },
    });
    expect(container.querySelector("[data-stage-visualization-download]")).toBeNull();
  });

  it("hides Visualization and Export for constraints setup even when choices are present", () => {
    const { container } = renderShell({
      stages: [
        { id: "constraints-objectives", label: "Constraints & objectives", description: "Configure search goals" },
      ],
      activeStage: "constraints-objectives",
      stageResult: {
        title: "Search configuration",
        rows: [{ objective: "maximize activity", weight: 1 }],
      },
    });
    expect(container.querySelector("[data-stage-visualization-download]")).toBeNull();
  });

  it("hides result panels when a result payload contains only empty collections", () => {
    const { container } = renderShell({
      activeStage: "second",
      stageResult: { title: "Empty result", rows: [], figures: [], artifacts: [] },
    });
    expect(container.querySelector("[data-stage-visualization-download]")).toBeNull();
  });

  it("renders stage-specific Visualization and Download after real computed output", () => {
    const { container } = renderShell({
      activeStage: "second",
      stageResult: {
        title: "Prediction inspection",
        rows: [{ molecule: "CCO", prediction: 0.82 }],
      },
    });
    const section = container.querySelector("[data-stage-visualization-download]");
    expect(section).not.toBeNull();
    expect(section?.querySelector("[data-stage-visualization]")).not.toBeNull();
    expect(section?.querySelector("[data-stage-download]")).not.toBeNull();
    expect(section?.getAttribute("data-producer-id")).toBe("pkpd:second");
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

describe("part33 Phase 5 — the in-page H1 section menu is gone", () => {
  it("renders the workflow title as a plain heading (no disclosure button)", () => {
    renderShell();
    const heading = screen.getByRole("heading", { level: 1, name: "PK/PD" });
    expect(heading.querySelector("button")).toBeNull();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByRole("button", { name: "PK/PD" })).toBeNull();
  });

  it("keeps the stage rail and overview cards as the direct in-page navigation", () => {
    renderShell();
    expect(
      screen.getByRole("button", { name: "1 · Import Data" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /go to stage 1/i }),
    ).toBeInTheDocument();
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

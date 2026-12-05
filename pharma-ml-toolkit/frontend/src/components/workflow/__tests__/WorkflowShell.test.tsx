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
 * domain-free by design):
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
    id: "import",
    label: "Import Data",
    description: "the pasted series or a registered dataset bridge",
  },
  {
    id: "inspect",
    label: "Inspect",
    description: "the non-compartmental analysis over the series",
  },
  {
    id: "run",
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
    renderShell({ activeStage: "inspect" });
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
    expect(onStageChange).toHaveBeenCalledWith("run");
  });

  it("the overview stage lists every stage's label, description, and honest status", () => {
    renderShell({
      stageStatus: { import: "done", inspect: "in-progress", run: "todo" },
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
    expect(onStageChange).toHaveBeenCalledWith("import");
  });

  it("the active non-overview stage renders the registry heading around the caller's children", () => {
    renderShell({ activeStage: "run" });
    expect(
      screen.getByRole("heading", { level: 2, name: "Fit/Simulate" }),
    ).toBeInTheDocument();
    expect(screen.getByText("stage content marker")).toBeInTheDocument();
  });

  it("the overview does not render the children slot (no stage is active)", () => {
    renderShell({ activeStage: "overview" });
    expect(screen.queryByText("stage content marker")).toBeNull();
  });

  it("renders an honest stage-status legend when statuses are supplied", () => {
    renderShell({ stageStatus: { import: "done" } });
    expect(
      screen.getByText(/stage statuses are honest/i),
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

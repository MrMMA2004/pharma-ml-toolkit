import { render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DatasetsPage } from "@/features/datasets/DatasetsPage";

/**
 * part27 Phase 5 (r456) — the Datasets workspace rides the shared
 * WorkflowShell: this suite pins the shell mount (the boundary banner,
 * the eight-lane stage rail, the overviewExtra content that must
 * survive the migration) and the global-search stage-request plumbing
 * (the exact-section pair honored once, a non-stage id degrading to
 * the Overview, the nonce re-fire) — the r450/r455 pattern carried to
 * the eighth migrated workspace.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, the shell and the DOM are real.
 */

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  preview: vi.fn(),
}));
vi.mock("@/services/datasets/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/datasets/client")>();
  return {
    ...actual,
    datasetsApi: {
      ...actual.datasetsApi,
      list: datasetsMocks.list,
      view: datasetsMocks.view,
      preview: datasetsMocks.preview,
    },
  };
});

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { status: vi.fn(), cancel: vi.fn(), list: vi.fn(), result: vi.fn() },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: { ...actual.vizApi, stats: vi.fn(), chem: vi.fn() },
  };
});

vi.mock("@/services/chemistry/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/chemistry/client")>();
  return actual;
});

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
});

describe("the Datasets shell mount (part27 Phase 5, r456)", () => {
  it("renders the boundary banner, the stage rail, and the overview content that survives the migration", async () => {
    render(<DatasetsPage />);

    // the standardization boundary banner rides the shell on every
    // stage (the workflow's own honest-limitation statement). Scoped
    // to the shell's boundary banner at r459: the registry
    // introduction's limitation line renders the same honest
    // statement on the Overview (the r459 exit-gate catch — the
    // five-line introduction finally renders), so the banner itself
    // is the every-stage surface this assertion pins.
    const boundary = document.querySelector("[data-workflow-boundary]");
    expect(boundary).not.toBeNull();
    expect(
      within(boundary as HTMLElement).getByText(
        /Standardization follows documented cheminformatics rules/i,
      ),
    ).toBeInTheDocument();
    expect(
      within(boundary as HTMLElement).getByText(
        /record the standardization settings with every export/i,
      ),
    ).toBeInTheDocument();

    // the stage rail: Overview + the eight number-prefixed lanes (the
    // first, the folded clean lane, the descriptor lane, the split
    // lane, and the last numbered stage)
    for (const label of [
      "Overview",
      "1 · Import",
      "2 · Inspect",
      "3 · Validate",
      "4 · Clean / Standardize / Select Columns",
      "5 · Descriptor / Fingerprint Generation",
      "6 · Split / Leakage Audit",
      "7 · Visualize",
      "8 · Export",
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }

    // the registry cards render the trued stage vocabulary (the r442
    // draft's standalone Feature Selection lane is gone — folded into
    // the Clean / Standardize / Select Columns card, the r444 BACT
    // precedent)
    expect(
      screen.getByRole("heading", { name: "Import" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Clean / Standardize / Select Columns" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Descriptor / Fingerprint Generation" }),
    ).toBeInTheDocument();

    // the overviewExtra slot: the demo-data entry point + the page's
    // own §11.1 orientation, verbatim from the pre-migration header
    // (dropping real overview content was never an option)
    expect(
      screen.getByRole("heading", { name: "Demo data" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/The complete sequential workflow — import, inspect/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/runs the real Python backend through the local API/i),
    ).toBeInTheDocument();

    // the registry fetch fired on mount
    await waitFor(() => expect(datasetsMocks.list).toHaveBeenCalled());
  });
});

describe("the global-search stage-request plumbing (part27 Phase 5, r456)", () => {
  it("routes a known stage id to that exact stage and consumes the request once", async () => {
    const onConsumed = vi.fn();
    render(
      <DatasetsPage
        stageRequest={{ stageId: "clean", nonce: 1 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the Clean / Standardize / Select Columns stage is active: the
    // nav button carries aria-current and the stage's own content
    // renders (the DS-2 standardize card's lane)
    expect(
      screen.getByRole("button", { name: "4 · Clean / Standardize / Select Columns" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("degrades a non-stage id to the Overview — never a wrong-section jump", async () => {
    const onConsumed = vi.fn();
    render(
      <DatasetsPage
        stageRequest={{ stageId: "featurize", nonce: 2 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // "featurize" is the chemistry-lane verb the descriptor stage
    // wraps (the featurize route family), never a stage id — a
    // plausible confusion the registry guard must not honor: the
    // Overview stands
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    await waitFor(() => expect(onConsumed).toHaveBeenCalledTimes(1));
  });

  it("a null request is a no-op (no consumption, overview stands)", () => {
    const onConsumed = vi.fn();
    render(
      <DatasetsPage stageRequest={null} onStageRequestConsumed={onConsumed} />,
    );
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).not.toHaveBeenCalled();
  });

  it("repeated requests to the same stage re-fire through the nonce", async () => {
    const onConsumed = vi.fn();
    const view = render(
      <DatasetsPage
        stageRequest={{ stageId: "split-leakage-audit", nonce: 3 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "6 · Split / Leakage Audit" }),
    ).toHaveAttribute("aria-current", "step");
    // a second request with the same stage id but a new nonce re-routes
    // (the user navigated away in between; the pair re-consumes)
    view.rerender(
      <DatasetsPage
        stageRequest={{ stageId: "split-leakage-audit", nonce: 4 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "6 · Split / Leakage Audit" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).toHaveBeenCalledTimes(2);
  });
});

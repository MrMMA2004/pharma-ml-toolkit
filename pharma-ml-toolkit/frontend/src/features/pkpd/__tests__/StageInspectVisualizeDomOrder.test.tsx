import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PKPDPage } from "@/features/pkpd/PKPDPage";

/**
 * r737 (part31 §8.3 / §12.4) — the stage-level Visualization + Download
 * DOM-order guards for the two PK/PD stages the machine-readable
 * coverage matrix honestly carried as PARTIAL (no suite had ever
 * matched "inspect" or "visualize"): the Non-Compartmental Analysis
 * stage (pkpd-inspect) and the Exposure/Response Visualization stage
 * (pkpd-visualize).
 *
 * The part31 §4.5 placement contract, pinned against the REAL page
 * DOM: for each producing operation the Visualization section card
 * (``Visualization — <title>``) renders and the stage-specific
 * Download section card (``Download — <title>``) renders AFTER it —
 * the document order itself, never CSS repositioning. The drives are
 * the user's own: the import stage's sample lane + Import series
 * button, the inspect stage's Run NCA button, and the fit stage's
 * Simulate button feeding the visualize stage's export rows.
 *
 * Services are mocked at the network boundary only; the page, its
 * state machines, and the DOM are the real ones.
 */

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  nca: vi.fn(),
  bateman: vi.fn(),
}));

vi.mock("@/services/pkpd/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/pkpd/client")>();
  return {
    ...actual,
    pkpdApi: {
      ...actual.pkpdApi,
      catalog: pkpdMocks.catalog,
      nca: pkpdMocks.nca,
      bateman: pkpdMocks.bateman,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

/** The NCA lane's answer — the route's own summary/terminal shape. */
const NCA_ANSWER = {
  summary: {
    AUC: 18.52,
    AUMC: 42.1,
    MRT: 2.27,
    Cmax: 8.0,
    Tmax: 0,
    t_half_terminal: 1.98,
  },
  auc_trapezoid_linear: 18.52,
  auc_trapezoid_log: 18.6,
  terminal: {
    start_index: 4,
    end_index: 8,
    n_points: 5,
    lambda_z: 0.35,
    r2: 0.99,
    r2_adj: 0.98,
    half_life: 1.98,
    clast_pred: 1.2,
    span_half_lives: 3.03,
    span_low: false,
    method: "auto",
  },
  n_points: 9,
};

/** The bateman lane's answer over the shared 0…24 h grid (49 points). */
const GRID_TIMES = Array.from({ length: 49 }, (_, i) => i * 0.5);
const BATEMAN_ANSWER = {
  dose_per_volume: 5,
  ka: 1.5,
  ke: 0.25,
  n_points: 49,
  times: GRID_TIMES,
  concentration: GRID_TIMES.map(
    (t) => 5 * (Math.exp(-0.25 * t) - Math.exp(-1.5 * t)),
  ),
};

beforeEach(() => {
  vi.clearAllMocks();
  pkpdMocks.catalog.mockResolvedValue({
    groups: [
      { group: "noncompartmental", routes: ["nca"], backend: "pk.nca" },
    ],
  });
  pkpdMocks.nca.mockResolvedValue(NCA_ANSWER);
  pkpdMocks.bateman.mockResolvedValue(BATEMAN_ANSWER);
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  jobsMocks.result.mockResolvedValue({});
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("2 · Non-Compartmental Analysis"). */
async function gotoStage(label: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\d+ · ${escapeRegex(label)}$`),
    }),
  );
}

/** Assert the part31 §4.5 placement contract on the live DOM:
 *  the Visualization section card renders, the stage-specific
 *  Download section card renders, and the document order puts every
 *  visualization before the download group for this producer. */
function expectVisualizationBeforeDownload(title: string): void {
  const vizCard = screen.getByText(
    `Visualization — ${title}`,
  ).closest("[data-stage-visualization]");
  const dlCard = screen.getByText(
    `Download — ${title}`,
  ).closest("[data-stage-download]");
  expect(vizCard).not.toBeNull();
  expect(dlCard).not.toBeNull();
  // the part31 §4.5 DOM-order rule: the visualization group precedes
  // the download section in the actual document order
  expect(
    (vizCard as HTMLElement).compareDocumentPosition(dlCard as HTMLElement),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  // and the whole pair rides one identifiable stage section container
  const pair = (vizCard as HTMLElement).closest(
    "[data-stage-visualization-download]",
  );
  expect(pair).not.toBeNull();
}

describe("the PK/PD inspect stage (part31 §8.3 — pkpd-inspect)", () => {
  it("renders the NCA stage's Visualization section and its Download section, in that DOM order, after Run NCA", async () => {
    render(<PKPDPage />);

    // stage 1 — the import lane: open the stage, load the
    // single-dose sample + import
    await gotoStage("Import Data");
    await userEvent.click(
      screen.getByRole("button", { name: "Load single-dose sample" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Import series" }),
    );

    // the inspect stage — Run NCA drives the producer
    await gotoStage("Non-Compartmental Analysis");
    // the imported series is live on the inspect stage's own span
    await waitFor(() =>
      expect(screen.getByText(/points · the series the backend sees/i)).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole("button", { name: "Run NCA" }));
    await waitFor(() =>
      expect(pkpdMocks.nca).toHaveBeenCalledTimes(1),
    );

    // the stage-local contract: Visualization then Download, in the
    // document order the section menu and the DOM carry
    expectVisualizationBeforeDownload("Non-compartmental analysis");

    // the visualization content itself is the stage's real NCA table —
    // the metrics the backend returned, rendered on the stage (the
    // page's own nca_summary readout feeds the Visualization rows)
    await waitFor(() =>
      expect(screen.getByText(/auc_trapezoid_linear/i)).toBeInTheDocument(),
    );
  });
});

describe("the PK/PD visualize stage (part31 §8.3 — pkpd-visualize)", () => {
  it("renders the exposure/response stage's Visualization section and its Download section, in that DOM order, after a real simulation feeds the curve rows", async () => {
    render(<PKPDPage />);

    // the fit stage feeds the visualize stage's export rows: the
    // default bateman model over the shared grid
    await gotoStage("Fit/Simulate");
    await userEvent.click(
      screen.getByRole("button", { name: new RegExp("^Simulate$") }),
    );
    await waitFor(() =>
      expect(pkpdMocks.bateman).toHaveBeenCalledTimes(1),
    );

    // the visualize stage — the curve rows are the stage's result
    await gotoStage("Exposure/Response Visualization");

    // the same §4.5 placement contract on this producer's section
    expectVisualizationBeforeDownload("Exposure / response figures");
  });
});

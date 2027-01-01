import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MDPage } from "@/features/md/MDPage";

/**
 * r737 (part31 §8.3 / §12.4) — the stage-level Visualization + Download
 * DOM-order guards for the two Molecular Dynamics stages the
 * machine-readable coverage matrix honestly carried as PARTIAL (no
 * suite had ever matched "execute" or "visualize"): the Run Selected
 * Analysis stage (md-execute) and the trajectory-visualization stage
 * (md-visualize).
 *
 * The part31 §4.5 placement contract, pinned against the REAL page
 * DOM: after the stage's producing operation completes (the Execute
 * analysis button over the seeded synthetic trajectory — the page's
 * default source), the Visualization section card renders and the
 * stage-specific Download section card renders AFTER it in document
 * order. The visualize stage rides the same completed run: its curves
 * (RMSD/Rg/Q/RMSF) are the bundle's own columns, so its
 * Visualization + Download pair renders off the SAME real state —
 * never a fabricated chart.
 *
 * Services are mocked at the network boundary only; the page, its
 * state machines, and the DOM are the real ones.
 */

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  synthetic: vi.fn(),
}));

vi.mock("@/services/md/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/md/client")>();
  return {
    ...actual,
    mdApi: {
      ...actual.mdApi,
      catalog: mdMocks.catalog,
      synthetic: mdMocks.synthetic,
    },
  };
});

const samplesMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: { list: samplesMocks.list },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { status: vi.fn(), cancel: vi.fn(), list: vi.fn(), result: vi.fn() },
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

/** The synthetic bundle — the route's own MetricBundleView over the
 *  seeded demo trajectory (80 frames × 12 residues, the page defaults). */
const FRAMES = 80;
const BUNDLE_ANSWER = {
  source: "synthetic",
  n_frames: FRAMES,
  n_atoms: 12,
  rmsd: Array.from({ length: FRAMES }, (_, i) => 0.1 + i * 0.01),
  rmsf: Array.from({ length: 12 }, () => 1.4),
  radius_of_gyration: Array.from({ length: FRAMES }, () => 1.9),
  native_contact_fraction: Array.from({ length: FRAMES }, () => 0.82),
  contact_map: { n_pairs: 66, strong_pairs: 40, strong_pair_fraction: 0.61 },
  pca: {
    method: null,
    explained_variance_ratio: null,
    projections: null,
    note: "single-frame honest-degrade note",
  },
  rdf: null,
  dihedrals: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mdMocks.catalog.mockResolvedValue({ groups: [] });
  mdMocks.synthetic.mockResolvedValue(BUNDLE_ANSWER);
  samplesMocks.list.mockResolvedValue({ samples: [] });
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("4 · Run Selected Analysis"). */
async function gotoStage(label: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\d+ · ${escapeRegex(label)}$`),
    }),
  );
}

/** Assert the part31 §4.5 placement contract on the live DOM:
 *  Visualization section first, the stage-specific Download section
 *  after it — the document order, never CSS repositioning. */
function expectVisualizationBeforeDownload(title: string): void {
  const vizCard = screen
    .getByText(`Visualization — ${title}`)
    .closest("[data-stage-visualization]");
  const dlCard = screen
    .getByText(`Download — ${title}`)
    .closest("[data-stage-download]");
  expect(vizCard).not.toBeNull();
  expect(dlCard).not.toBeNull();
  expect(
    (vizCard as HTMLElement).compareDocumentPosition(dlCard as HTMLElement),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(
    (vizCard as HTMLElement).closest("[data-stage-visualization-download]"),
  ).not.toBeNull();
}

describe("the MD execute stage (part31 §8.3 — md-execute)", () => {
  it("renders the run's Visualization section and its Download section, in that DOM order, after Execute analysis completes", async () => {
    render(<MDPage />);

    // the execute stage over the page's default source (the seeded
    // synthetic trajectory) and default analysis (trajectory-metrics)
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: "Execute analysis" }),
    );
    await waitFor(() =>
      expect(mdMocks.synthetic).toHaveBeenCalledTimes(1),
    );

    // the stage-local contract: Visualization then Download in the
    // document order for this producer's result
    expectVisualizationBeforeDownload("Analysis output");
  });
});

describe("the MD visualize stage (part31 §8.3 — md-visualize)", () => {
  it("renders the trajectory-visualization stage's Visualization section and its Download section, in that DOM order, fed by the completed run's own curves", async () => {
    render(<MDPage />);

    // the run that feeds every downstream stage
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: "Execute analysis" }),
    );
    await waitFor(() =>
      expect(mdMocks.synthetic).toHaveBeenCalledTimes(1),
    );

    // the visualize stage — the curves (RMSD/Rg/Q/RMSF) are the
    // bundle's own columns, so the figures render off the real state
    await gotoStage("Visualize");
    expectVisualizationBeforeDownload("Trajectory curves and figures");
  });
});

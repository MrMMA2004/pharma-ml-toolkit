import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderAtStage, gotoStage } from "./vizStageNav";
import type { ArtifactView } from "@/services/artifacts/client";

/**
 * The VIZ-5 figure-as-data lane (the roadmap's row 42) — the
 * family-chip, source-switch, payload, preview and pre-flight clauses
 * as a component-level flow:
 *
 *   the family chip  — the Configure stage gains the interactive
 *                      family with its two source chips (pasted
 *                      traces / express over a registered dataset);
 *   the traces lane  — the editable JSON sample + the layout fields
 *                      ride the typed client (the payload carries the
 *                      route's own fields, the layout record the
 *                      engine's own six-key vocabulary);
 *   the preview      — the Inspect stage renders the echoed
 *                      figure-as-data through the house PlotlyFigure
 *                      beside the determinism line (the sha256
 *                      fingerprint) and the HTML artifact row;
 *   the pre-flight   — invalid JSON in the textarea is the page's own
 *                      labeled error, never a request.
 *
 * Services are mocked at the network boundary only.
 */

const artifactsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  delete: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      list: artifactsMocks.list,
      view: artifactsMocks.view,
      delete: artifactsMocks.delete,
      download: artifactsMocks.download,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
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
      column: datasetsMocks.column,
    },
  };
});

const vizMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  stat: vi.fn(),
  chem: vi.fn(),
  concentrationProfile: vi.fn(),
  doseAccumulation: vi.fn(),
  mdSeries: vi.fn(),
  interactive: vi.fn(),
  exportTable: vi.fn(),
  report: vi.fn(),
}));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: {
      ...actual.vizApi,
      catalog: vizMocks.catalog,
      stat: vizMocks.stat,
      chem: vizMocks.chem,
      concentrationProfile: vizMocks.concentrationProfile,
      doseAccumulation: vizMocks.doseAccumulation,
      mdSeries: vizMocks.mdSeries,
      interactive: vizMocks.interactive,
      exportTable: vizMocks.exportTable,
      report: vizMocks.report,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({ snapshot: null, cancel: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({ subscribe: () => () => undefined, onStateChange: () => () => undefined }),
}));

// the plotly chunk is stubbed at the component boundary (the md/dl
// tests' own pattern) — the interactive preview renders through it
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
  ),
}));

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return {
    ...actual,
    api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  };
});

const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: ["box", "histogram", "ecdf", "regression", "clustermap", "pairgrid"],
      formats: ["PNG", "SVG"],
      backend: "pharmaml.viz.statplots",
    },
    {
      family: "interactive",
      kinds: [
        "traces (scatter|bar|heatmap)",
        "express (scatter|line|bar|histogram)",
      ],
      formats: ["html"],
      backend: "pharmaml.viz.interactive",
    },
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto"],
};

const DATASET = {
  dataset_id: "ds-test-0001",
  name: "mols",
  source_filename: "mols.csv",
  size_bytes: 256,
  shape: [8, 4] as [number, number],
  columns: ["mol_id", "smiles", "MW", "logP"],
  target: "MW",
  task: "regression",
  n_features: 2,
  feature_names: ["MW", "logP"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
};

const artifact = (overrides: Partial<ArtifactView> = {}): ArtifactView => ({
  artifact_id: "art-0300",
  kind: "figure",
  filename: "interactive-figure.html",
  content_type: "text/html; charset=utf-8",
  size_bytes: 8192,
  sha256: "e".repeat(64),
  created_at: "2026-11-30T10:00:00Z",
  meta: { family: "interactive", source: "traces", n_traces: 2 },
  provenance: {},
  download_url: "/api/v1/artifacts/art-0300/download",
  ...overrides,
});

const INTERACTIVE_RESULT = {
  source: "traces",
  figure: {
    data: [
      {
        type: "scatter",
        name: "parabola",
        mode: "markers",
        x: [0, 1, 2, 3, 4],
        y: [0, 1, 4, 9, 16],
      },
      { type: "bar", name: "delta", x: ["a", "b", "c"], y: [3, 5, 2] },
    ],
    layout: {
      title: "Study 42",
      x_title: "dose",
      y_title: "response",
      x_log: false,
      y_log: false,
      template: "plotly",
    },
    json: '{"data": [], "layout": {}}',
  },
  n_traces: 2,
  trace_types: ["bar", "scatter"],
  html_sha256: "780eaf507ffadc3b" + "0".repeat(48),
  html_bytes: 4244,
  row_cap_applied: false,
  artifact: artifact(),
};

async function setup() {
  const user = userEvent.setup();
  // part27 Phase 5 (r458) — the walkthrough opens at the Choose
  // Visualization stage (the family chips + the catalog live there);
  // the source chips + traces/layout fields ride the Variables stage,
  // the Generate button the Generate stage, and the result the
  // Inspect stage — each drive walks the rail exactly as a user does.
  await renderAtStage("Choose Visualization");
  await screen.findByRole("button", {
    name: /Interactive figure \(traces \/ express/,
  });
  return user;
}

async function openInteractiveFamily(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    screen.getByRole("button", {
      name: /Interactive figure \(traces \/ express/,
    }),
  );
}

/** The family chip click (stage 2) + the walk onto the Variables stage
 *  where the family's own configuration lanes render. */
async function openInteractiveVariables(
  user: ReturnType<typeof userEvent.setup>,
) {
  await openInteractiveFamily(user);
  await gotoStage("Variables");
}

describe("the VIZ-5 interactive figure lane", () => {
  beforeEach(() => {
    artifactsMocks.list.mockReset();
    artifactsMocks.view.mockReset();
    artifactsMocks.delete.mockReset();
    artifactsMocks.download.mockReset();
    datasetsMocks.list.mockReset();
    datasetsMocks.view.mockReset();
    datasetsMocks.column.mockReset();
    vizMocks.catalog.mockReset();
    vizMocks.interactive.mockReset();
    artifactsMocks.list.mockResolvedValue([]);
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    vizMocks.catalog.mockResolvedValue(CATALOG);
    vizMocks.interactive.mockResolvedValue(INTERACTIVE_RESULT);
  });

  it("the catalog inventory renders the interactive family row", async () => {
    await setup();
    expect(await screen.findByText("interactive")).toBeInTheDocument();
    expect(screen.getByText("pharmaml.viz.interactive")).toBeInTheDocument();
  });

  it("the family chip opens the two source chips and the traces textarea", async () => {
    const user = await setup();
    await openInteractiveVariables(user);
    expect(
      screen.getByRole("button", { name: /pasted traces/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /express over a registered dataset/ }),
    ).toBeInTheDocument();
    // the editable sample rides the textarea (the engine's own
    // docstring figure)
    const textarea = screen.getByLabelText(/traces \(a JSON array/) as HTMLTextAreaElement;
    expect(textarea.value).toContain('"type": "scatter"');
    expect(textarea.value).toContain('"type": "bar"');
  });

  it("the traces generate rides the parsed sample + the layout fields", async () => {
    const user = await setup();
    await openInteractiveVariables(user);
    await user.clear(screen.getByLabelText(/layout title/));
    await user.type(screen.getByLabelText(/layout title/), "My study");
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(vizMocks.interactive).toHaveBeenCalledTimes(1));
    const payload = vizMocks.interactive.mock.calls[0]?.[0];
    expect(payload.traces).toHaveLength(2);
    expect(payload.traces[0].type).toBe("scatter");
    expect(payload.traces[1].type).toBe("bar");
    expect(payload.layout.title).toBe("My study");
    expect(payload.layout.x_title).toBe("dose");
    expect(payload.layout.template).toBe("plotly");
    expect(payload.datasetId).toBeNull();
    expect(payload.expressKind).toBeNull();
  });

  it("the result renders the preview + the determinism line + the artifact", async () => {
    const user = await setup();
    await openInteractiveVariables(user);
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    // the result renders on the Inspect stage (the walk follows the
    // user's own reading order)
    await gotoStage("Inspect");
    expect(
      await screen.findByText(
        /interactive figure — 2 trace\(s\) · bar, scatter · traces lane/,
      ),
    ).toBeInTheDocument();
    // the sha256 fingerprint line (the engine's determinism pin)
    expect(
      screen.getByText(/sha256 780eaf507ffadc3b/),
    ).toBeInTheDocument();
    expect(screen.getByText(/4244 B/)).toBeInTheDocument();
    // the preview renders through the house PlotlyFigure stub
    expect(
      screen.getByLabelText(
        "the exported interactive figure's own traces, inline",
      ),
    ).toBeInTheDocument();
    // the HTML artifact row carries the download lane
    expect(screen.getByText("interactive-figure.html")).toBeInTheDocument();
  });

  it("the express source chip swaps in the dataset picker + kind chips", async () => {
    const user = await setup();
    await openInteractiveVariables(user);
    await user.click(
      screen.getByRole("button", { name: /express over a registered dataset/ }),
    );
    for (const kind of ["scatter", "line", "bar", "histogram"]) {
      expect(screen.getByRole("button", { name: kind })).toBeInTheDocument();
    }
    expect(screen.getByText(/— pick a registered dataset —/)).toBeInTheDocument();
    // the dataset select is the first combobox (the template select follows)
    const select = screen.getAllByRole("combobox")[0]!;
    await user.selectOptions(select, "ds-test-0001");
    await user.type(screen.getByLabelText(/x column/), "MW");
    await user.type(screen.getByLabelText(/y column/), "logP");
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(vizMocks.interactive).toHaveBeenCalledTimes(1));
    const payload = vizMocks.interactive.mock.calls[0]?.[0];
    expect(payload.traces).toBeNull();
    expect(payload.datasetId).toBe("ds-test-0001");
    expect(payload.expressKind).toBe("scatter");
    expect(payload.x).toBe("MW");
    expect(payload.y).toBe("logP");
  });

  it("invalid JSON is the page's own labeled error, never a request", async () => {
    const user = await setup();
    await openInteractiveVariables(user);
    await user.clear(screen.getByLabelText(/traces \(a JSON array/));
    // user-event parses `{` as a keyboard descriptor — doubling it
    // types the literal brace
    await user.type(screen.getByLabelText(/traces \(a JSON array/), "{{oops");
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    expect(
      await screen.findByText(/the traces lane is not valid JSON/),
    ).toBeInTheDocument();
    expect(vizMocks.interactive).not.toHaveBeenCalled();
  });

  it("the express lane without a dataset is the pre-flight's own error", async () => {
    const user = await setup();
    await openInteractiveVariables(user);
    await user.click(
      screen.getByRole("button", { name: /express over a registered dataset/ }),
    );
    await user.type(screen.getByLabelText(/x column/), "MW");
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    expect(
      await screen.findByText(/interactive: pick a registered dataset first/),
    ).toBeInTheDocument();
    expect(vizMocks.interactive).not.toHaveBeenCalled();
  });
});

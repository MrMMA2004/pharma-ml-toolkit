import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderAtStage, gotoStage } from "./vizStageNav";
import type { ArtifactView } from "@/services/artifacts/client";

/**
 * The VIZ-2 matrix-kind lane (the roadmap's row 35) — the stat
 * family's two DataFrame-wide kinds as a component-level user flow:
 *
 *   the chips      — the Configure stage renders all six statplots
 *                    kinds (the four values kinds + clustermap +
 *                    pairgrid), mirroring the route's own literal;
 *   the clustermap — selecting the chip and generating rides the
 *                    pasted matrix lane (rows + the optional labels)
 *                    through the typed client; the values lanes stay
 *                    out of the payload;
 *   the pairgrid   — the same over the column-labels lane;
 *   the pre-flight — an empty matrix lane is the page's own labeled
 *                    error, and no request leaves;
 *   the fixture    — the Select stage's Load samples button fills the
 *                    matrix lane (the demo descriptor matrix).
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, and the DOM are the real ones.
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

const vizMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  stat: vi.fn(),
  concentrationProfile: vi.fn(),
  doseAccumulation: vi.fn(),
  mdSeries: vi.fn(),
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
      concentrationProfile: vizMocks.concentrationProfile,
      doseAccumulation: vizMocks.doseAccumulation,
      mdSeries: vizMocks.mdSeries,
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
// tests' own pattern): the stub exposes the traces it received so the
// "receives exactly those arrays" clause is assertable
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly {
      readonly type?: string;
      readonly z?: readonly (readonly unknown[])[];
      readonly y?: readonly unknown[];
    }[];
    readonly ariaLabel: string;
  }) => (
    <div>
      <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
      {props.data.map((trace, i) => (
        <div key={i} data-testid={`plotly-trace-${i}`}>
          {trace.type}::{"z" in trace && trace.z
            ? (trace.z as readonly (readonly number[])[])
                .map((row) => row.join(","))
                .join(";")
            : (trace.y ?? []).join(",")}
        </div>
      ))}
    </div>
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
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto"],
};

const artifact = (overrides: Partial<ArtifactView> = {}): ArtifactView => ({
  artifact_id: "art-0100",
  kind: "figure",
  filename: "stat-clustermap.png",
  content_type: "image/png",
  size_bytes: 4096,
  sha256: "c".repeat(64),
  created_at: "2026-11-30T09:00:00Z",
  meta: { family: "statplots", kind: "clustermap" },
  provenance: {},
  download_url: "/api/v1/artifacts/art-0100/download",
  ...overrides,
});

const MATRIX_SAMPLE = [
  "312.4 2.10 68.1",
  "289.7 1.55 74.9",
  "341.2 3.02 51.3",
  "266.3 0.87 92.6",
  "377.8 2.64 63.0",
].join("\n");

async function setup() {
  const user = userEvent.setup();
  // part27 Phase 5 (r458) — the multi-stage walkthrough: the kind
  // chips ride the Variables stage (the walk opens there); the
  // matrix/labels paste lanes ride the select-source stage, the
  // Generate button the Generate stage, and the stats verdict + the
  // PlotlyFigure echo the Inspect stage.
  await renderAtStage("Variables");
  await screen.findByRole("button", { name: "clustermap" });
  return user;
}

describe("the VIZ-2 matrix kinds on the stat family", () => {
  beforeEach(() => {
    artifactsMocks.list.mockReset();
    artifactsMocks.view.mockReset();
    artifactsMocks.delete.mockReset();
    artifactsMocks.download.mockReset();
    vizMocks.catalog.mockReset();
    vizMocks.stat.mockReset();
    artifactsMocks.list.mockResolvedValue([]);
    vizMocks.catalog.mockResolvedValue(CATALOG);
    vizMocks.stat.mockResolvedValue({
      kind: "clustermap",
      n_points: 15,
      stats: { n_rows: 5, n_cols: 3 },
      artifact: artifact(),
      data: {
        values: null,
        x: null,
        y: null,
        matrix: [
          [312.4, 2.1, 68.1],
          [289.7, 1.55, 74.9],
          [341.2, 3.02, 51.3],
          [266.3, 0.87, 92.6],
          [377.8, 2.64, 63.0],
        ],
        row_labels: null,
        col_labels: null,
      },
    });
  });

  it("renders all six statplots kind chips", async () => {
    const user = await setup();
    for (const kind of [
      "box", "histogram", "ecdf", "regression", "clustermap", "pairgrid",
    ]) {
      expect(screen.getByRole("button", { name: kind })).toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "clustermap" }));
    expect(screen.getByRole("button", { name: "clustermap" })).toHaveClass(
      "bg-[var(--color-primary)]",
    );
  });

  it("the clustermap generate rides the pasted matrix lane", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "clustermap" }));
    // the paste lanes (the matrix + its labels) ride the select-source
    // stage — the walk follows the user's own path
    await gotoStage("Select Dataset/Analysis Result");
    const matrix = screen.getByPlaceholderText(
      /matrix — one row per line/,
    );
    await user.type(matrix, MATRIX_SAMPLE);
    await user.type(
      screen.getByPlaceholderText(/row labels/),
      "cmp-01, cmp-02, cmp-03, cmp-04, cmp-05",
    );
    await user.type(
      screen.getByPlaceholderText(/column labels/),
      "MW, logP, TPSA",
    );
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(vizMocks.stat).toHaveBeenCalledTimes(1));
    const payload = vizMocks.stat.mock.calls[0]?.[0];
    expect(payload.kind).toBe("clustermap");
    expect(payload.matrix).toEqual([
      [312.4, 2.1, 68.1],
      [289.7, 1.55, 74.9],
      [341.2, 3.02, 51.3],
      [266.3, 0.87, 92.6],
      [377.8, 2.64, 63.0],
    ]);
    expect(payload.rowLabels).toEqual([
      "cmp-01", "cmp-02", "cmp-03", "cmp-04", "cmp-05",
    ]);
    expect(payload.colLabels).toEqual(["MW", "logP", "TPSA"]);
    expect(payload.values).toBeNull();
    expect(payload.x).toBeNull();
    expect(payload.y).toBeNull();
    // the stats verdict + the PlotlyFigure echo render on the Inspect
    // stage (the artifact rides rememberGenerated's compare strip,
    // which needs two generations to paint)
    await gotoStage("Inspect");
    expect(await screen.findByText(/clustermap stats — 15 points/)).toBeInTheDocument();
    // the VIZ-4 clause: the rendered PlotlyFigure receives exactly the
    // arrays the response echoed
    expect(screen.getByTestId("plotly-stub")).toBeInTheDocument();
    expect(screen.getByTestId("plotly-trace-0").textContent).toBe(
      "heatmap::312.4,2.1,68.1;289.7,1.55,74.9;341.2,3.02,51.3;266.3,0.87,92.6;377.8,2.64,63",
    );
  });

  it("the pairgrid generate carries the column set", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "pairgrid" }));
    await gotoStage("Select Dataset/Analysis Result");
    await user.type(
      screen.getByPlaceholderText(/matrix — one row per line/),
      MATRIX_SAMPLE,
    );
    await user.type(
      screen.getByPlaceholderText(/column labels/),
      "MW, logP, TPSA",
    );
    vizMocks.stat.mockResolvedValue({
      kind: "pairgrid",
      n_points: 5,
      stats: { names: ["MW", "logP", "TPSA"] },
      artifact: artifact({ filename: "stat-pairgrid.png" }),
    });
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(vizMocks.stat).toHaveBeenCalledTimes(1));
    const payload = vizMocks.stat.mock.calls[0]?.[0];
    expect(payload.kind).toBe("pairgrid");
    expect(payload.colLabels).toEqual(["MW", "logP", "TPSA"]);
    expect(payload.rowLabels).toBeNull();
  });

  it("an empty matrix lane is the page's own labeled error, never a request", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "clustermap" }));
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    // part33 Phase 3.2 — the refusal now renders twice: the field
    // echo (role="alert") on the Generate stage + the diagnostics'
    // raw-detail lane; both carry the page's own labeled words verbatim
    const copies = await screen.findAllByText(
      /the matrix lane: no rows pasted/,
    );
    expect(copies.length).toBe(2);
    expect(
      copies.some((element) => element.getAttribute("role") === "alert"),
    ).toBe(true);
    expect(vizMocks.stat).not.toHaveBeenCalled();
  });

  it("the Load samples fixture fills the matrix lane", async () => {
    const user = await setup();
    await gotoStage("Select Dataset/Analysis Result");
    await user.click(screen.getByRole("button", { name: "Load samples" }));
    const matrix = screen.getByPlaceholderText(
      /matrix — one row per line/,
    ) as HTMLTextAreaElement;
    expect(matrix.value).toBe(MATRIX_SAMPLE);
  });
});

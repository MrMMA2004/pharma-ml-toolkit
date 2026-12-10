import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./mdStageNav";

/**
 * part23 §5.2 + §5.3 — the MD workspace's result charts as a
 * component-level user flow over the full MDPage mount:
 *
 *   the rmsf curve    — the metric bundle's own rmsf series (the
 *                       engine's per-atom verdict) renders as a REAL
 *                       inline line chart, not the summary table's
 *                       "N entries · max X" text row;
 *   the PCA figures   — the standalone-PCA lane's projections render
 *                       as the PC1 × PC2 scatter (customdata the frame
 *                       index, click inspects the frame) beside the
 *                       explained-variance bar chart; a one-component
 *                       answer is the honest stated note, never a
 *                       fabricated plane;
 *   the ANM curve     — the ENM lane's per-atom fluctuations render
 *                       as a real curve beside the table;
 *   the click detail  — the RMSD/Rg/q curves answer a point click
 *                       with the clicked frame's own customdata record
 *                       ("frame N · rmsd X Å").
 *
 * PlotlyFigure is stubbed at the component boundary with a capture
 * probe (the GnnLane/LossCurveChart convention): every render's real
 * trace arrays are captured by ariaLabel and the interactive probe
 * fires the REAL onPointSelect payload per point, so the trace and
 * click assertions run on the REAL component wiring.
 */

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  analyze: vi.fn(),
  enm: vi.fn(),
  pca: vi.fn(),
}));

vi.mock("@/services/md/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/md/client")
  >();
  return {
    ...actual,
    mdApi: {
      ...actual.mdApi,
      catalog: mdMocks.catalog,
      analyze: mdMocks.analyze,
      enm: mdMocks.enm,
      pca: mdMocks.pca,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

const samplesMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: { list: samplesMocks.list },
}));

const stubState = vi.hoisted(() => ({
  // every figure the page rendered, keyed by its ariaLabel — the
  // trace-data assertions read them directly
  figures: new Map<
    string,
    { readonly data: readonly Record<string, unknown>[] }
  >(),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly {
      readonly type?: string;
      readonly name?: string;
      readonly x?: readonly unknown[];
      readonly y?: readonly unknown[];
      readonly customdata?: readonly unknown[];
      readonly hovertemplate?: string;
    }[];
    readonly ariaLabel: string;
    readonly onPointSelect?: (point: {
      pointIndex: number | null;
      pointNumber: number | readonly number[];
      curveNumber: number | null;
      traceName: string | null;
      x: unknown;
      y: unknown;
      customdata: unknown;
    }) => void;
  }) => {
    stubState.figures.set(props.ariaLabel, { data: [...props.data] });
    return (
      <div>
        <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
        <span>{props.ariaLabel}</span>
        {props.onPointSelect !== undefined
          ? props.data.flatMap((trace, traceIndex) =>
              (trace.x ?? []).map((_, pointIndex) => (
                <button
                  key={`${traceIndex}-${pointIndex}`}
                  type="button"
                  onClick={() =>
                    props.onPointSelect?.({
                      pointIndex,
                      pointNumber: pointIndex,
                      curveNumber: traceIndex,
                      traceName: trace.name ?? null,
                      x: trace.x?.[pointIndex],
                      y: trace.y?.[pointIndex],
                      customdata: Array.isArray(trace.customdata)
                        ? trace.customdata[pointIndex]
                        : undefined,
                    })
                  }
                >
                  {`select-${traceIndex}-${pointIndex}`}
                </button>
              )),
            )
          : null}
      </div>
    );
  },
}));

/** The inline-lane metric bundle the analyze route answers. */
const METRIC_BUNDLE = {
  source: "inline",
  n_frames: 6,
  n_atoms: 8,
  rmsd: [0, 1, 2, 3, 2, 1],
  rmsf: [0.1, 0.2, 0.3, 0.2, 0.1, 0.2, 0.3, 0.1],
  radius_of_gyration: [1, 1.1, 1.2, 1.2, 1.1, 1.0],
  native_contact_fraction: [1, 0.9, 0.8, 0.8, 0.9, 1],
  contact_map: { n_pairs: 28, strong_pairs: 7, strong_pair_fraction: 0.25 },
  pca: {
    method: "pca",
    explained_variance_ratio: [0.6, 0.25],
    projections: [
      [0, 0], [1, 1], [2, 0.5], [3, 0.2], [2, 0.1], [1, 0],
    ],
  },
  rdf: null,
  dihedrals: null,
};

/** The standalone-PCA route's answer (four frames, two components). */
const PCA_ANSWER = {
  method: "pca",
  n_frames: 4,
  n_components: 2,
  explained_variance_ratio: [0.62, 0.24],
  projections: [
    [0.1, 0.2],
    [0.4, -0.1],
    [-0.2, 0.5],
    [0.0, 0.0],
  ],
};

/** The ENM route's answer (ten atoms, the paste lane's own sample). */
const ENM_ANSWER = {
  n_atoms: 10,
  cutoff: 13,
  gamma: 1,
  fluctuations: [0.12, 0.15, 0.11, 0.4, 0.42, 0.4, 0.11, 0.14, 0.13, 0.16],
};

beforeEach(() => {
  vi.clearAllMocks();
  stubState.figures.clear();
  samplesMocks.list.mockResolvedValue({ samples: [] });
  mdMocks.catalog.mockResolvedValue({
    groups: [
      {
        group: "trajectory",
        routes: ["/synthetic", "/analyze"],
        backend: "pharmaml.md.trajectory + pharmaml.md.metrics",
      },
      {
        group: "interactions",
        routes: ["/hbond", "/plif"],
        backend: "pharmaml.md.hbond + pharmaml.md.plif",
      },
      {
        group: "collective-variables",
        routes: ["/cv"],
        backend: "pharmaml.md.cv",
      },
      { group: "xvg", routes: ["/xvg"], backend: "pharmaml.md.xvg" },
      { group: "enm", routes: ["/enm"], backend: "pharmaml.md.enm" },
      { group: "dimred", routes: ["/pca"], backend: "pharmaml.md.dimred" },
      { group: "study", routes: ["/study"], backend: "the md study job" },
    ],
  });
});

/** Load + validate the inline stack through the page's own stages. */
async function loadInlineStack() {
  await userEvent.click(
    await screen.findByRole("button", {
      name: "Inline coordinate stack",
    }),
  );
  await userEvent.click(
    screen.getByRole("button", { name: /Load & validate/ }),
  );
  await waitFor(() => {
    expect(screen.getByText(/loaded: \d+ frames/)).toBeInTheDocument();
  });
}

describe("part23 §5.2/§5.3 — the MD result charts", () => {
  it("renders the bundle's rmsf as a real per-atom curve (not the text row)", async () => {
    mdMocks.analyze.mockResolvedValue(structuredClone(METRIC_BUNDLE));
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.analyze).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the inline rmsf curve renders through the shared PlotlyFigure
    const traces = await waitFor(() => {
      const figure = stubState.figures.get("rmsf versus atom");
      expect(figure).toBeDefined();
      return figure!.data;
    });
    expect(traces).toHaveLength(1);
    // a real line trace over the engine's own per-atom series: the x
    // axis the atom index, the y axis the rmsf values themselves
    expect(traces[0]!["type"]).toBe("scatter");
    expect(traces[0]!["mode"]).toBe("lines+markers");
    expect(traces[0]!["x"]).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(traces[0]!["y"]).toEqual(METRIC_BUNDLE.rmsf);
    // §22.5 — every point carries [atomIndex, value] in customdata
    expect(traces[0]!["customdata"]).toEqual(
      METRIC_BUNDLE.rmsf.map((v, i) => [i, v]),
    );
    expect(traces[0]!["hovertemplate"]).toContain("atom");
    expect(traces[0]!["hovertemplate"]).toContain("rmsf");
  });

  it("renders the PCA projections scatter + the explained-variance bars, with the click detail", async () => {
    mdMocks.pca.mockResolvedValue(structuredClone(PCA_ANSWER));
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Standalone trajectory PCA/ }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.pca).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the PC1 × PC2 scatter: one marker per frame over the first two
    // projection columns, customdata the frame index
    const scatter = await waitFor(() => {
      const figure = stubState.figures.get(
        "the trajectory's PC1 versus PC2 projection scatter",
      );
      expect(figure).toBeDefined();
      return figure!.data;
    });
    expect(scatter).toHaveLength(1);
    expect(scatter[0]!["type"]).toBe("scatter");
    expect(scatter[0]!["mode"]).toBe("markers");
    expect(scatter[0]!["x"]).toEqual([0.1, 0.4, -0.2, 0.0]);
    expect(scatter[0]!["y"]).toEqual([0.2, -0.1, 0.5, 0.0]);
    expect(scatter[0]!["customdata"]).toEqual([[0], [1], [2], [3]]);
    expect(scatter[0]!["hovertemplate"]).toContain("frame %{customdata[0]}");
    // the explained-variance bar chart: one bar per component
    const bars = await waitFor(() => {
      const figure = stubState.figures.get(
        "the PCA explained-variance ratio per component",
      );
      expect(figure).toBeDefined();
      return figure!.data;
    });
    expect(bars).toHaveLength(1);
    expect(bars[0]!["type"]).toBe("bar");
    expect(bars[0]!["x"]).toEqual(["PC1", "PC2"]);
    expect(bars[0]!["y"]).toEqual([0.62, 0.24]);
    expect(bars[0]!["customdata"]).toEqual([[1], [2]]);
    // the hovertemplate states the percentage
    expect(bars[0]!["hovertemplate"]).toContain("%{y:.1%}");

    // §5.3 — a click on the scatter reads the frame's own customdata
    // index and renders the frame's PC1/PC2 record
    const chart = screen
      .getByText("the trajectory's PC1 versus PC2 projection scatter")
      .closest("div")!;
    await userEvent.click(within(chart).getByText("select-0-1"));
    expect(
      await screen.findByText("frame 1 · PC1 0.4000 · PC2 -0.1000"),
    ).toBeInTheDocument();
  });

  it("states the honest note when the PCA answer carries fewer than two components", async () => {
    mdMocks.pca.mockResolvedValue({
      method: "pca",
      n_frames: 3,
      n_components: 1,
      explained_variance_ratio: [0.5],
      projections: [[0.2], [0.5], [0.1]],
    });
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Standalone trajectory PCA/ }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.pca).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the honest stated note — no fabricated plane
    expect(
      await screen.findByText(
        /needs at least two components and at least one projected frame/,
      ),
    ).toBeInTheDocument();
    expect(
      stubState.figures.get(
        "the trajectory's PC1 versus PC2 projection scatter",
      ),
    ).toBeUndefined();
    // the variance bars still render (one real component)
    expect(
      stubState.figures.get("the PCA explained-variance ratio per component"),
    ).toBeDefined();
  });

  it("renders the ANM fluctuations as a real per-atom curve", async () => {
    mdMocks.enm.mockResolvedValue(structuredClone(ENM_ANSWER));
    await renderAtStage("Select Analysis");

    await gotoStage("Select Analysis");
    await userEvent.click(
      await screen.findByRole("button", {
        name: /Elastic-network ANM fluctuations/,
      }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.enm).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    const traces = await waitFor(() => {
      const figure = stubState.figures.get("fluctuation versus atom");
      expect(figure).toBeDefined();
      return figure!.data;
    });
    expect(traces).toHaveLength(1);
    expect(traces[0]!["type"]).toBe("scatter");
    expect(traces[0]!["x"]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(traces[0]!["y"]).toEqual(ENM_ANSWER.fluctuations);
    expect(traces[0]!["customdata"]).toEqual(
      ENM_ANSWER.fluctuations.map((v, i) => [i, v]),
    );
    // §5.3 — a click reads the atom's own customdata pair
    const chart = screen
      .getByText("fluctuation versus atom")
      .closest("div")!;
    await userEvent.click(within(chart).getByText("select-0-3"));
    expect(
      await screen.findByText("atom 3 · fluctuation 0.4000"),
    ).toBeInTheDocument();
  });

  it("answers a click on the Visualize-stage RMSD curve with the frame's own record", async () => {
    mdMocks.analyze.mockResolvedValue(structuredClone(METRIC_BUNDLE));
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );
    await waitFor(() => {
      expect(mdMocks.analyze).toHaveBeenCalledTimes(1);
    });

    await gotoStage("Visualize");
    // the Visualize-stage RMSD curve carries the same customdata pairs
    const chart = await waitFor(() => {
      const el = screen.getByText("rmsd versus frame").closest("div")!;
      expect(el).toBeDefined();
      return el;
    });
    await userEvent.click(within(chart).getByText("select-0-2"));
    // the clicked frame's own record: frame 2 · rmsd 2 Å
    expect(await screen.findByText("frame 2 · rmsd 2 Å")).toBeInTheDocument();
  });
});

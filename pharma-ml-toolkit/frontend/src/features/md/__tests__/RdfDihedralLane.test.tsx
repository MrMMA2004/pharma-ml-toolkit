import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./mdStageNav";

/**
 * MD-4 (the roadmap's row 35) — the structure-selections card of the
 * Molecular Dynamics workspace (the g(r) + dihedral include lanes on
 * the trajectory-metrics and study analyses), as a complete
 * component-level user flow over the full MDPage mount:
 *
 *   the card        — the include checkboxes + the g(r) group
 *                     inputs + the dihedral quadruple paste lane
 *                     render on the trajectory-metrics lane, with the
 *                     g(r) inputs disabled until the checkbox is on;
 *   the regression  — both unchecked: `mdApi.analyze` fires with
 *                     include: null (the byte-identical pre-MD-4
 *                     bundle, the roadmap's own clause) and the
 *                     response renders WITHOUT the g(r)/dihedral
 *                     blocks;
 *   the rdf lane    — checked: the groups + r_max/bins ride the
 *                     request and the g(r) curve renders through the
 *                     shared PlotlyFigure;
 *   the dihedral lane — checked: the quadruples ride the request and
 *                     the histogram renders as the engine's own bins;
 *   the pre-flight  — a quadruple that is not four indices is
 *                     refused HERE (the labeled parser error), the
 *                     request never fires.
 */

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  analyze: vi.fn(),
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

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly {
      readonly type?: string;
      readonly name?: string;
      readonly x?: readonly unknown[];
      readonly y?: readonly unknown[];
    }[];
    readonly ariaLabel: string;
  }) => (
    <div>
      <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
      {props.data.map((trace, i) => (
        <div key={i} data-testid={`plotly-trace-${i}`}>
          {trace.name}::{(trace.y ?? []).join(",")}
        </div>
      ))}
    </div>
  ),
}));

/** A pre-MD-4-shaped metric bundle (no rdf/dihedrals keys at all). */
const BASE_BUNDLE = {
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
};

const RDF_BLOCK = {
  r: [0.5, 1.5, 2.5],
  g: [0.0, 1.2, 0.8],
  r_max: 3.0,
  bins: 3,
  n_frames_averaged: 6,
  n_a: 2,
  n_b: 3,
};

const DIHEDRAL_ROWS = [
  {
    atoms: [0, 1, 2, 3],
    series: [0.0, 60.0, -120.0, 180.0, 60.0, 0.0],
    histogram: {
      bin_centers: [-165, -135, -105, -75, -45, -15, 15, 45, 75, 105, 135, 165],
      counts: [0, 0, 1, 0, 0, 2, 2, 0, 0, 0, 0, 1],
    },
  },
];

beforeEach(() => {
  vi.clearAllMocks();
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

/** Load + validate the inline stack through the page's own stages
 * (the inline source lane first — the page defaults to synthetic). */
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
    expect(
      screen.getByText(/loaded: \d+ frames/),
    ).toBeInTheDocument();
  });
}

describe("the MD-4 structure-selections card", () => {
  it("renders the include checkboxes with the g(r) inputs disabled until checked", async () => {
    await renderAtStage("Select Analysis");

    // the trajectory-metrics lane is the default analysis; the card
    // is there with both checkboxes off and the g(r) inputs disabled
    const rdfBox = await screen.findByLabelText("the g(r) include checkbox");
    expect(rdfBox).not.toBeChecked();
    const diheBox = screen.getByLabelText(
      "the dihedral-distributions include checkbox",
    );
    expect(diheBox).not.toBeChecked();
    expect(screen.getByLabelText("the g(r) group A indices")).toBeDisabled();
    expect(screen.getByLabelText(/^g\(r\) r_max(?!:)/)).toBeDisabled();
    // checking the box enables its inputs
    await userEvent.click(rdfBox);
    expect(screen.getByLabelText("the g(r) group A indices")).toBeEnabled();
    await userEvent.click(rdfBox);
    expect(screen.getByLabelText("the g(r) group A indices")).toBeDisabled();
  });

  it("the regression clause: both unchecked fires analyze with include: null and no structure blocks render", async () => {
    mdMocks.analyze.mockResolvedValue({
      ...structuredClone(BASE_BUNDLE),
      rdf: null,
      dihedrals: null,
    });
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.analyze).toHaveBeenCalledTimes(1);
    });
    const options = mdMocks.analyze.mock.calls[0]![0] as {
      include: readonly string[] | null;
      rdfA: readonly number[] | null;
      dihedrals: readonly (readonly number[])[] | null;
    };
    // the roadmap's own clause: absent include keeps the answer
    // byte-identical — the request carries the null include
    expect(options.include).toEqual(null);
    expect(options.rdfA).toEqual(null);
    expect(options.dihedrals).toEqual(null);
    await gotoStage("Inspect");
    // the bundle renders, the structure blocks do not (the card's own
    // checkbox label is not a result header)
    expect(
      await screen.findByText(/metric bundle summary \(inline lane\)/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/g\(r\) — time-averaged/)).toBeNull();
    expect(
      screen.queryByText(/dihedral distributions — \d+ selected torsion/),
    ).toBeNull();
  });

  it("the rdf lane: checked, the groups + r_max/bins ride the request and the curve renders", async () => {
    mdMocks.analyze.mockResolvedValue({
      ...structuredClone(BASE_BUNDLE),
      rdf: structuredClone(RDF_BLOCK),
      dihedrals: null,
    });
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByLabelText("the g(r) include checkbox"),
    );
    const groupA = screen.getByLabelText("the g(r) group A indices");
    await userEvent.clear(groupA);
    await userEvent.type(groupA, "0, 1");
    const groupB = screen.getByLabelText("the g(r) group B indices");
    await userEvent.clear(groupB);
    await userEvent.type(groupB, "2, 3, 4");
    const rMax = screen.getByLabelText(/^g\(r\) r_max(?!:)/);
    await userEvent.clear(rMax);
    await userEvent.type(rMax, "3");
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.analyze).toHaveBeenCalledTimes(1);
    });
    const options = mdMocks.analyze.mock.calls[0]![0] as {
      include: readonly string[];
      rdfA: readonly number[];
      rdfB: readonly number[];
      rdfRMax: number;
    };
    expect(options.include).toEqual(["rdf"]);
    expect(options.rdfA).toEqual([0, 1]);
    expect(options.rdfB).toEqual([2, 3, 4]);
    expect(options.rdfRMax).toEqual(3);

    await gotoStage("Inspect");
    // the g(r) block renders with the engine's own curve
    expect(
      await screen.findByText(/g\(r\) — time-averaged over 6 frames/),
    ).toBeInTheDocument();
    // the curve through the shared PlotlyFigure (the Visualize stage
    // renders its own curves — the g(r) trace is one of them)
    await waitFor(() => {
      const firstTraces = screen
        .getAllByTestId("plotly-trace-0")
        .map((el) => el.textContent);
      expect(firstTraces).toContain("g(r)::0,1.2,0.8");
    });
  });

  it("the dihedral lane: the quadruples ride the request and the histogram renders", async () => {
    mdMocks.analyze.mockResolvedValue({
      ...structuredClone(BASE_BUNDLE),
      rdf: null,
      dihedrals: structuredClone(DIHEDRAL_ROWS),
    });
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByLabelText("the dihedral-distributions include checkbox"),
    );
    const quads = screen.getByLabelText("the dihedral quadruples");
    expect(quads).toBeEnabled();
    await userEvent.clear(quads);
    await userEvent.type(quads, "0, 1, 2, 3");
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.analyze).toHaveBeenCalledTimes(1);
    });
    const options = mdMocks.analyze.mock.calls[0]![0] as {
      include: readonly string[];
      dihedrals: readonly (readonly number[])[];
      dihedralBins: number;
    };
    expect(options.include).toEqual(["dihedrals"]);
    expect(options.dihedrals).toEqual([[0, 1, 2, 3]]);
    expect(options.dihedralBins).toEqual(36);

    await gotoStage("Inspect");
    // the dihedral block renders: the header + the histogram bar
    // trace (the engine's own counts — one of the page's figures)
    expect(
      await screen.findByText(/dihedral distributions — 1 selected torsion/),
    ).toBeInTheDocument();
    await waitFor(() => {
      const firstTraces = screen
        .getAllByTestId("plotly-trace-0")
        .map((el) => el.textContent);
      expect(firstTraces).toContain(
        "dihedral 0-1-2-3::0,0,1,0,0,2,2,0,0,0,0,1",
      );
    });
    // the per-dihedral table row (atoms 0-1-2-3)
    expect(screen.getByText("0-1-2-3")).toBeInTheDocument();
  });

  it("refuses a quadruple that is not four indices HERE — the request never fires", async () => {
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByLabelText("the dihedral-distributions include checkbox"),
    );
    const quads = screen.getByLabelText("the dihedral quadruples");
    await userEvent.clear(quads);
    await userEvent.type(quads, "0, 1, 2");
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/is not four comma-separated indices/),
      ).toBeInTheDocument();
    });
    expect(mdMocks.analyze).not.toHaveBeenCalled();
  });
});

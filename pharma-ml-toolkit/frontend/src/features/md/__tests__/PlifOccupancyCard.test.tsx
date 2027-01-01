import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./mdStageNav";
import { ApiError } from "@/services/api/client";

/**
 * MD-2 (the roadmap's row 33) — the PLIF card of the Molecular
 * Dynamics workspace, as a complete component-level user flow over
 * the full MDPage mount:
 *
 *   the card        — the Select Analysis stage carries the two
 *                     typed-selection paste lanes (`index:TYPE`) over
 *                     the engine's own ProLIF vocabulary;
 *   the fixture     — the roadmap's fail-first demo button fills the
 *                     inline source and the typed selections in one
 *                     click, the Execute stage fires `mdApi.plif`
 *                     with the parsed request (the typed rows + the
 *                     six-frame coords stack), and the verdict
 *                     renders: the summary line, the occupancy
 *                     heatmap through the shared PlotlyFigure, the
 *                     totals chips, and the census rows;
 *   the 422         — an overlapping selection surfaces the backend's
 *                     own message verbatim through the banner;
 *   the pre-flight  — a malformed type is refused HERE (the labeled
 *                     parser error), the request never fires.
 */

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  plif: vi.fn(),
}));

vi.mock("@/services/md/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/md/client")
  >();
  return {
    ...actual,
    mdApi: { ...actual.mdApi, catalog: mdMocks.catalog, plif: mdMocks.plif },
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

/** The roadmap's own fail-first-fixture verdict, as the route answers it. */
const PLIF_ANSWER = {
  source: "inline",
  n_frames: 6,
  n_atoms: 8,
  n_ligand: 4,
  n_protein: 4,
  interaction_order: [
    "hydrophobic",
    "hbond_donor",
    "hbond_acceptor",
    "ionic",
    "pi_stack",
  ],
  matrix: [
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
  ],
  counts: [
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
  ],
  census: [
    {
      ligand: 2, protein: 2, interaction: "ionic",
      frames: 6, occupancy: 1.0,
    },
    {
      ligand: 0, protein: 0, interaction: "hbond_donor",
      frames: 3, occupancy: 0.5,
    },
    {
      ligand: 1, protein: 1, interaction: "pi_stack",
      frames: 3, occupancy: 0.5,
    },
  ],
  totals: {
    hydrophobic: 0,
    hbond_donor: 3,
    hbond_acceptor: 0,
    ionic: 6,
    pi_stack: 3,
  },
};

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

describe("the MD-2 PLIF card", () => {
  it("renders the typed-selection paste lanes + the demo fixture button", async () => {
    await renderAtStage("Select Analysis");

    const title = await screen.findByText(
      "Protein–ligand interaction fingerprint",
    );
    expect(title).toBeInTheDocument();
    const ligand = screen.getByLabelText("the PLIF ligand typed selection");
    expect((ligand as HTMLInputElement).value).toEqual("0:HBD, 1:PI, 2:POS, 3:HYD");
    expect(ligand).toBeEnabled();
    const protein = screen.getByLabelText(
      "the PLIF protein typed selection",
    );
    expect((protein as HTMLInputElement).value).toEqual(
      "0:HBA, 1:PI, 2:NEG, 3:HYD",
    );
    expect(
      screen.getByRole("button", { name: "Load the MD-2 demo fixture" }),
    ).toBeInTheDocument();
  });

  it("fills the demo fixture, fires mdApi.plif with the expected request, and renders the verdict", async () => {
    mdMocks.plif.mockResolvedValue(PLIF_ANSWER);
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Load the MD-2 demo fixture",
      }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.plif).toHaveBeenCalledTimes(1);
    });
    const options = mdMocks.plif.mock.calls[0]![0] as {
      source: "inline";
      coords: number[][][] | null;
      ligand: { index: number; type: string }[];
      protein: { index: number; type: string }[];
    };
    expect(options.source).toEqual("inline");
    // the typed selections ride the request verbatim
    expect(options.ligand).toEqual([
      { index: 0, type: "HBD" },
      { index: 1, type: "PI" },
      { index: 4, type: "POS" },
      { index: 6, type: "HYD" },
    ]);
    expect(options.protein).toEqual([
      { index: 2, type: "HBA" },
      { index: 3, type: "PI" },
      { index: 5, type: "NEG" },
      { index: 7, type: "HYD" },
    ]);
    // the inline source is the fixture's six frames of eight atoms
    expect(options.coords).toHaveLength(6);
    expect(options.coords?.[0]).toHaveLength(8);
    expect(options.coords?.[0]?.[0]).toEqual([0, 0, 0]);
    expect(options.coords?.[0]?.[2]).toEqual([2, 0, 0]);
    expect(options.coords?.[5]?.[2]).toEqual([9, 0, 0]);
    expect(options.coords?.[5]?.[3]).toEqual([8.5, 0, 0]);

    await gotoStage("Inspect");
    // the verdict renders: the summary line + the totals chips + the
    // census rows (occupancy as a percent)
    expect(
      await screen.findByText(
        /interaction fingerprint — 6 frames · 4 ligand rows × 4 protein rows/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("ionic: 6/6 frames")).toBeInTheDocument();
    expect(screen.getByText("pi_stack: 3/6 frames")).toBeInTheDocument();
    const fullRow = screen.getByText("100.0%").closest("tr");
    expect(fullRow?.textContent).toEqual("22ionic6100.0%");
    const halfRow = screen.getAllByText("50.0%")[0]!.closest("tr");
    expect(halfRow?.textContent).toEqual("00hbond_donor350.0%");
  });

  it("hands the occupancy heatmap to the shared PlotlyFigure (family-major z)", async () => {
    mdMocks.plif.mockResolvedValue(PLIF_ANSWER);
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Load the MD-2 demo fixture",
      }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await gotoStage("Inspect");
    // the heatmap trace rides the figure's data: one z row per
    // interaction family, one column per frame — the per-frame counts
    await waitFor(() => {
      expect(screen.getByTestId("plotly-trace-0").textContent).toEqual(
        "heatmap::0,0,0,0,0,0;1,1,1,0,0,0;0,0,0,0,0,0;1,1,1,1,1,1;1,1,1,0,0,0",
      );
    });
    expect(screen.getByTestId("plotly-stub")).toHaveAccessibleName(
      "the per-frame interaction-count heatmap",
    );
  });

  it("surfaces the route's own disjoint-selection 422 verbatim", async () => {
    mdMocks.plif.mockRejectedValue(
      new ApiError(422, {
        detail:
          "the ligand and protein selections must be disjoint — atom(s) [0] appear in both",
      }),
    );
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Load the MD-2 demo fixture",
      }),
    );
    // overlap: put atom 0 on both sides
    const protein = screen.getByLabelText("the PLIF protein typed selection");
    await userEvent.clear(protein);
    await userEvent.type(protein, "0:HBA");
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    // the page's own pre-flight fires first (the disjoint rule)
    await waitFor(() => {
      expect(
        screen.getByText(/the ligand and protein selections must be disjoint/),
      ).toBeInTheDocument();
    });
    expect(mdMocks.plif).not.toHaveBeenCalled();
  });

  it("refuses a malformed type HERE — the labeled error, the request never fires", async () => {
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Load the MD-2 demo fixture",
      }),
    );
    const ligand = screen.getByLabelText("the PLIF ligand typed selection");
    await userEvent.clear(ligand);
    await userEvent.type(ligand, "0:HBD, 3:XX");
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/is not in the ProLIF vocabulary/),
      ).toBeInTheDocument();
    });
    expect(mdMocks.plif).not.toHaveBeenCalled();
  });
});

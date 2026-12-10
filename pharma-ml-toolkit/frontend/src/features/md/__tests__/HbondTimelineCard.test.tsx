import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./mdStageNav";
import { ApiError } from "@/services/api/client";

/**
 * MD-1 (the roadmap's row 31) — the H-bond / salt-bridge timeline
 * card of the Molecular Dynamics workspace, as a complete
 * component-level user flow over the full MDPage mount:
 *
 *   the card        — the Select Analysis stage carries the two
 *                     timeline checkboxes (H-bond + salt-bridge),
 *                     the donor-pair paste lane, the acceptor and
 *                     charged-atom index inputs, and the engine's own
 *                     three cutoffs pre-filled at its defaults;
 *   the fixture     — the roadmap's fail-first demo button fills the
 *                     inline source and the lane's own selections in
 *                     one click, the Execute stage fires `mdApi.hbond`
 *                     with the parsed request (donors / acceptors /
 *                     positive / negative / the six-frame coords
 *                     stack), and the verdict renders: the summary
 *                     line, the pair-occupancy rows, and the timeline
 *                     through the shared PlotlyFigure;
 *   the 422         — an out-of-range donor index surfaces the
 *                     backend's own message verbatim through the
 *                     banner;
 *   the pre-flight  — a malformed donor row is refused HERE (the
 *                     labeled parser error), the request never fires.
 *
 * Services are mocked at the network boundary only (the OdeModelCard
 * convention); the page component, its state machine, the runtime
 * donor/index parsers, and the DOM are the real ones. The PlotlyFigure
 * is stubbed at the component boundary with an inspection probe that
 * renders the real trace payloads it receives.
 */

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  hbond: vi.fn(),
}));

vi.mock("@/services/md/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/md/client")
  >();
  // the REAL parsers and pre-flight bounds ride the page under test;
  // only the network boundary is faked
  return {
    ...actual,
    mdApi: { ...actual.mdApi, catalog: mdMocks.catalog, hbond: mdMocks.hbond },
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

/** The roadmap's own fail-first-fixture verdict, as the route answers it. */
const HBOND_ANSWER = {
  source: "inline",
  n_frames: 6,
  n_atoms: 8,
  distance_cutoff: 3.5,
  angle_cutoff: 130.0,
  salt_bridge_cutoff: 4.0,
  hbond: {
    timeline: [2.0, 2.0, 2.0, 1.0, 1.0, 1.0],
    mean: 1.5,
    min: 1.0,
    max: 2.0,
  },
  pairs: [
    { donor: 0, acceptor: 2, frames: 6, occupancy: 1.0 },
    { donor: 3, acceptor: 5, frames: 3, occupancy: 0.5 },
  ],
  salt_bridges: { timeline: [1.0, 1.0, 1.0, 1.0, 1.0, 1.0], mean: 1.0 },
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
        routes: ["/hbond"],
        backend:
          "pharmaml.md.hbond (the gmx hbond criterion + salt bridges)",
      },
      { group: "xvg", routes: ["/xvg"], backend: "pharmaml.md.xvg" },
      { group: "enm", routes: ["/enm"], backend: "pharmaml.md.enm" },
      { group: "dimred", routes: ["/pca"], backend: "pharmaml.md.dimred" },
      { group: "study", routes: ["/study"], backend: "the md study job" },
    ],
  });
});

describe("the MD-1 H-bond / salt-bridge timeline card", () => {
  it("renders the stage-3 checkboxes + the selection inputs at the engine's own defaults", async () => {
    await renderAtStage("Select Analysis");

    // the card title names the lane
    const title = await screen.findByText("H-bond / salt-bridge timeline");
    expect(title).toBeInTheDocument();
    // the two timeline checkboxes, both on by default
    const hbondBox = screen.getByLabelText("the H-bond timeline checkbox");
    expect(hbondBox).toBeChecked();
    const saltBox = screen.getByLabelText(
      "the salt-bridge timeline checkbox",
    );
    expect(saltBox).toBeChecked();
    // the interaction-selection inputs carry the fixture's own defaults
    const donors = screen.getByLabelText("the H-bond donor pairs");
    expect((donors as HTMLInputElement).value).toEqual("0:1, 3:4");
    expect(donors).toBeEnabled();
    const acceptors = screen.getByLabelText(
      "the H-bond acceptor indices",
    );
    expect((acceptors as HTMLInputElement).value).toEqual("2, 5");
    const positive = screen.getByLabelText(
      "the salt-bridge positive charged-atom indices",
    );
    expect((positive as HTMLInputElement).value).toEqual("6");
    const negative = screen.getByLabelText(
      "the salt-bridge negative charged-atom indices",
    );
    expect((negative as HTMLInputElement).value).toEqual("7");
    // the three cutoffs pre-filled at the engine's own defaults
    // (part23 Stage D §6.3 — they render through SuggestedValueInput;
    // the (?!:) anchor keeps the field's own label, not its chevron's
    // "…: show suggested values" aria-label)
    expect(
      (screen.getByLabelText(/^H-bond distance cutoff(?!:)/) as HTMLInputElement)
        .value,
    ).toEqual("3.5");
    expect(
      (screen.getByLabelText(/^H-bond angle cutoff(?!:)/) as HTMLInputElement)
        .value,
    ).toEqual("130");
    expect(
      (screen.getByLabelText(/^Salt-bridge distance cutoff(?!:)/) as HTMLInputElement)
        .value,
    ).toEqual("4");
    // the demo fixture button rides the card
    expect(
      screen.getByRole("button", { name: "Load the MD-1 demo fixture" }),
    ).toBeInTheDocument();
    // unchecking a timeline disables its own inputs (the salt lane)
    await userEvent.click(saltBox);
    expect(positive).toBeDisabled();
    expect(donors).toBeEnabled();
  });

  it("fills the demo fixture, fires mdApi.hbond with the expected request, and renders the verdict", async () => {
    mdMocks.hbond.mockResolvedValue(HBOND_ANSWER);
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-1 demo fixture" }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.hbond).toHaveBeenCalledTimes(1);
    });
    const options = mdMocks.hbond.mock.calls[0]![0] as {
      source: "inline";
      coords: number[][][] | null;
      donors: { donor: number; hydrogen: number }[];
      acceptors: number[];
      positive: number[];
      negative: number[];
      distanceCutoff: number;
      angleCutoff: number;
      saltBridgeCutoff: number;
    };
    // the interaction selections ride the request verbatim
    expect(options.source).toEqual("inline");
    expect(options.donors).toEqual([
      { donor: 0, hydrogen: 1 },
      { donor: 3, hydrogen: 4 },
    ]);
    expect(options.acceptors).toEqual([2, 5]);
    expect(options.positive).toEqual([6]);
    expect(options.negative).toEqual([7]);
    // the three cutoffs at the engine's own defaults
    expect(options.distanceCutoff).toEqual(3.5);
    expect(options.angleCutoff).toEqual(130);
    expect(options.saltBridgeCutoff).toEqual(4);
    // the inline source is the fixture's six frames of eight atoms
    expect(options.coords).toHaveLength(6);
    expect(options.coords?.[0]).toHaveLength(8);
    expect(options.coords?.[0]?.[0]).toEqual([0, 0, 0]);
    expect(options.coords?.[0]?.[2]).toEqual([2, 0, 0]);
    expect(options.coords?.[0]?.[5]).toEqual([12, 0, 0]);
    expect(options.coords?.[5]?.[5]).toEqual([17, 0, 0]);
    expect(options.coords?.[0]?.[6]).toEqual([0, 10, 0]);
    expect(options.coords?.[0]?.[7]).toEqual([3, 10, 0]);

    await gotoStage("Inspect");
    // the verdict renders: the summary line + the mean/min/max row
    expect(
      await screen.findByText(/H-bond \/ salt-bridge timeline — inline lane/),
    ).toBeInTheDocument();
    expect(screen.getByText("hbond mean / min / max")).toBeInTheDocument();
    expect(
      screen.getByText("1.5000 / 1 / 2"),
    ).toBeInTheDocument();
    expect(screen.getByText("salt-bridge mean")).toBeInTheDocument();
    // the pair-occupancy rows, occupancy as a percent, the route's own
    // columns (donor / acceptor / frames) carrying the fixture verdict
    const fullRow = screen.getByText("100.0%").closest("tr");
    expect(fullRow?.textContent).toEqual("026100.0%");
    const halfRow = screen.getByText("50.0%").closest("tr");
    expect(halfRow?.textContent).toEqual("35350.0%");
    // the pair table headers name the route's own columns
    expect(screen.getByText("donor")).toBeInTheDocument();
    expect(screen.getByText("acceptor")).toBeInTheDocument();
    expect(screen.getByText("occupancy")).toBeInTheDocument();
  });

  it("hands the timeline traces to the shared PlotlyFigure (with legend names)", async () => {
    mdMocks.hbond.mockResolvedValue(HBOND_ANSWER);
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-1 demo fixture" }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await gotoStage("Inspect");
    // the H-bond timeline trace rides the figure's data, verbatim
    await waitFor(() => {
      expect(screen.getByTestId("plotly-trace-0").textContent).toEqual(
        "H-bonds per frame::2,2,2,1,1,1",
      );
    });
    // the salt-bridge timeline rides the same chart as its own trace
    expect(screen.getByTestId("plotly-trace-1").textContent).toEqual(
      "Salt bridges per frame::1,1,1,1,1,1",
    );
    // the figure is the accessible per-frame timeline
    expect(
      screen.getByTestId("plotly-stub"),
    ).toHaveAccessibleName(
      "the H-bond and salt-bridge per-frame timeline",
    );
  });

  it("surfaces the engine's own out-of-range 422 verbatim through the banner", async () => {
    mdMocks.hbond.mockRejectedValue(
      new ApiError(422, {
        detail: "donor index 99 out of range for 8 atoms",
      }),
    );
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-1 demo fixture" }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    // the backend's own message, verbatim — never a client-side guess
    await waitFor(() => {
      expect(
        screen.getByText(/donor index 99 out of range for 8 atoms/),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Request failed:")).toBeInTheDocument();
    expect(mdMocks.hbond).toHaveBeenCalledTimes(1);
  });

  it("refuses a malformed donor row HERE — the labeled error, the request never fires", async () => {
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-1 demo fixture" }),
    );
    const donors = screen.getByLabelText("the H-bond donor pairs");
    await userEvent.clear(donors);
    await userEvent.type(donors, "0:1, junk");
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    // the paste lane's own labeled pre-flight parser refuses the row
    await waitFor(() => {
      expect(
        screen.getByText(/is not a donor:hydrogen index pair/),
      ).toBeInTheDocument();
    });
    expect(mdMocks.hbond).not.toHaveBeenCalled();
  });
});

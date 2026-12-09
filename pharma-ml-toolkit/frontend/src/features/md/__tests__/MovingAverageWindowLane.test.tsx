import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./mdStageNav";

/**
 * part23 Stage D §6.3 — the `.xvg` lane's moving-average window (the
 * one numeric option the SuggestedAnalysisOptions flow leaves
 * uncovered), as a component-level user flow over the full MDPage
 * mount:
 *
 *   the §6.3 contract — the display label, the one-line scientific
 *                       explanation, and the route's own bound ride
 *                       the field verbatim (md.py's
 *                       `moving_average_window: int = Field(default=3,
 *                       ge=1, le=101)`);
 *   the suggestions   — the chevron opens the engine's own smoother
 *                       windows (1 raw · 3 default · 5/11/21 wider),
 *                       and clicking one drives the real request
 *                       (`mdApi.xvg` carries the picked window);
 *   the honest range  — an out-of-range draft (500 > le=101) shows
 *                       the shared component's own alert AND the
 *                       lane's client-side pre-flight
 *                       (`assertXvgBounds`, the route's mirror)
 *                       blocks the request — the honest error is
 *                       surfaced, the value never silently discarded.
 *
 * The backend md routes declare no first/last-frame or stride fields
 * (MDAnalyzeRequest/XvgRequest/EnmRequest/PcaRequest/HbondRequest/
 * PlifRequest/CvRequest/StudyRequest all carry whole-trajectory
 * payloads), so the moving-average window — the lane's own
 * frame-averaging window — is the analysis-window field this lane
 * actually owns.
 */

vi.setConfig({ testTimeout: 20000 });

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  xvg: vi.fn(),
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
      xvg: mdMocks.xvg,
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
    readonly data: readonly unknown[];
    readonly ariaLabel: string;
  }) => (
    <div>
      <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
    </div>
  ),
}));

/** An XvgResponse-shaped answer (the page's curve lanes read
 * time/values and the moving_average overlay). */
const XVG_ANSWER = {
  source: "xvg",
  label: "RMSD",
  n_points: 3,
  time: [0, 100, 200],
  values: [0.1, 0.2, 0.3],
  stats: { mean: 0.2, std: 0.0816, cv: 0.408 },
  moving_average: [0.1, 0.15, 0.2],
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

describe("the §6.3 suggested-value moving-average window (MD `.xvg` lane)", () => {
  it("renders the route's own bounds at the engine default, and a suggestion drives the request", async () => {
    mdMocks.xvg.mockResolvedValue(structuredClone(XVG_ANSWER));
    await renderAtStage("Load Topology/Trajectory");

    // the label is the input's accessible name, pre-filled at the
    // engine's own default
    const field = screen.getByLabelText("Moving-average window");
    expect(field).toBeInTheDocument();
    expect(field).toHaveValue("3");

    // the one-line scientific explanation carries the route's own
    // mirrored range (md.py: default 3, ge=1, le=101)
    expect(
      screen.getByText(/Centered moving average over the pasted series/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/valid range 1–101 · default 3/),
    ).toBeInTheDocument();

    // the chevron opens the suggestion list — the raw value, the
    // engine default, and the wider smoother windows
    await userEvent.click(
      screen.getByRole("button", {
        name: "Moving-average window: show suggested values",
      }),
    );
    const listbox = screen.getByRole("listbox", {
      name: "Moving-average window suggested values",
    });
    expect(
      within(listbox).getByRole("option", { name: "1" }),
    ).toBeInTheDocument();
    expect(
      within(listbox).getByRole("option", { name: /^3\s*\(default\)$/ }),
    ).toBeInTheDocument();
    expect(
      within(listbox).getByRole("option", { name: "21" }),
    ).toBeInTheDocument();

    // clicking a suggestion drives the handler: the request carries it
    await userEvent.click(within(listbox).getByRole("option", { name: "21" }));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(field).toHaveValue("21");

    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByRole("button", {
        name: /series stats \+ moving average/,
      }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );
    await waitFor(() => {
      expect(mdMocks.xvg).toHaveBeenCalledTimes(1);
    });
    const options = mdMocks.xvg.mock.calls[0]![0] as {
      text: string;
      movingAverageWindow: number;
    };
    expect(options.movingAverageWindow).toEqual(21);
    expect(options.text.length).toBeGreaterThan(0);
  });

  it("an out-of-range window shows the honest alert and the pre-flight blocks the request", async () => {
    await renderAtStage("Load Topology/Trajectory");

    // a draft above the route's le=101: the shared component's own
    // honest alert, aria-invalid armed, the draft never discarded
    const field = screen.getByLabelText("Moving-average window");
    await userEvent.clear(field);
    await userEvent.type(field, "500");
    expect(
      screen.getByText(
        /The value is above the valid range \(maximum 101\) — fix it before running/,
      ),
    ).toBeInTheDocument();
    expect(field).toHaveAttribute("aria-invalid", "true");

    // the lane's own client-side mirror of the route bound blocks the
    // request — the honest error is surfaced verbatim, never a silent
    // discard and never a fabricated call
    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByRole("button", {
        name: /series stats \+ moving average/,
      }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(/the moving-average window must be an integer in 1…101/),
      ).toBeInTheDocument();
    });
    expect(mdMocks.xvg).not.toHaveBeenCalled();
  });
});

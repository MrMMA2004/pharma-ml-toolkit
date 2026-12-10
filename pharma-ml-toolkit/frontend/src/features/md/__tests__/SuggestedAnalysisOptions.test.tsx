import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./mdStageNav";

/**
 * part23 Stage D §6.3 — the MD analysis options wired through the
 * shared SuggestedValueInput, as a component-level user flow over the
 * full MDPage mount:
 *
 *   the wiring     — the PCA component-count field renders the §6.3
 *                    contract (display label · one-line scientific
 *                    explanation · the mirrored valid range · the
 *                    engine's own default), the chevron opens the
 *                    suggestion list, and clicking a suggestion drives
 *                    the real request (`mdApi.pca` carries the picked
 *                    nComponents);
 *   the cutoffs    — the H-bond distance cutoff renders at the
 *                    engine's own default with its mirrored maximum
 *                    (the route's lower bound is exclusive, so no
 *                    minimum is mirrored) — the same fields the
 *                    H-bond timeline card test reads by label.
 *
 * The bounds/defaults are the backend's own md.py fields, not client
 * inventions: `moving_average_window` (3, 1…101), `n_components`
 * (2, 1…10), `distance_cutoff` (3.5, gt 0, ≤ 20).
 */

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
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

/** A PcaResponse-shaped answer (three components requested, three back). */
const PCA_ANSWER = {
  method: "pca",
  n_frames: 4,
  n_components: 3,
  explained_variance_ratio: [0.62, 0.24, 0.08],
  projections: [
    [0.1, 0.2, 0.0],
    [0.4, -0.1, 0.1],
    [-0.2, 0.5, 0.0],
    [0.0, 0.0, 0.2],
  ],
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

describe("the §6.3 suggested-value analysis options (MD)", () => {
  it("the PCA component count: label, explanation, mirrored range, and a suggestion drives the request", async () => {
    mdMocks.pca.mockResolvedValue(structuredClone(PCA_ANSWER));
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Standalone trajectory PCA/ }),
    );

    // the display label is the input's accessible name
    const field = screen.getByLabelText("Principal components");
    expect(field).toBeInTheDocument();
    expect(field).toHaveValue("2");

    // the one-line scientific explanation carries the route's own
    // mirrored range and the engine's own default
    expect(
      screen.getByText(/Components projected from the coordinate covariance/),
    ).toBeInTheDocument();
    expect(screen.getByText(/valid range 1–10 · default 2/)).toBeInTheDocument();

    // the chevron opens the suggestion list
    await userEvent.click(
      screen.getByRole("button", {
        name: "Principal components: show suggested values",
      }),
    );
    const listbox = screen.getByRole("listbox", {
      name: "Principal components suggested values",
    });
    expect(
      within(listbox).getByRole("option", { name: "2(default)" }),
    ).toBeInTheDocument();

    // clicking a suggestion drives the handler: the request carries it
    await userEvent.click(
      within(listbox).getByRole("option", { name: "3" }),
    );
    expect(screen.queryByRole("listbox")).toBeNull();
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );
    await waitFor(() => {
      expect(mdMocks.pca).toHaveBeenCalledTimes(1);
    });
    const options = mdMocks.pca.mock.calls[0]![0] as {
      nComponents: number;
    };
    expect(options.nComponents).toEqual(3);
  });

  it("the H-bond distance cutoff: engine default pre-filled, unit chip, and the mirrored exclusive-bound maximum", async () => {
    await renderAtStage("Select Analysis");

    // the field pre-fills at the engine's own default (the (?!:) anchor
    // keeps the field's own label, not its chevron's aria-label)
    const cutoff = screen.getByLabelText(/^H-bond distance cutoff(?!:)/);
    expect(cutoff).toHaveValue("3.5");

    // the explanation mirrors the route's own bound: the lower bound is
    // exclusive (gt=0), so only the maximum rides the hint
    expect(
      screen.getByText(
        /Maximum donor–acceptor distance \(the gmx hbond criterion\)/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/maximum 20 Å · default 3.5/)).toBeInTheDocument();

    // the chevron's suggestions are the engine default and its neighbours
    await userEvent.click(
      screen.getByRole("button", {
        name: "H-bond distance cutoff: show suggested values",
      }),
    );
    const listbox = screen.getByRole("listbox", {
      name: "H-bond distance cutoff suggested values",
    });
    expect(
      within(listbox).getByRole("option", { name: "3.5(default)" }),
    ).toBeInTheDocument();
    expect(
      within(listbox).getByRole("option", { name: "4" }),
    ).toBeInTheDocument();
  });
});

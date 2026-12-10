import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./mdStageNav";
import { ApiError } from "@/services/api/client";

/**
 * MD-3 (the roadmap's row 34) — the collective-variables card of the
 * Molecular Dynamics workspace, as a complete component-level user
 * flow over the full MDPage mount:
 *
 *   the card        — the Select Analysis stage carries the mode
 *                     toggle (the PLUMED paste vs the structured
 *                     specs) and the two declaration textareas;
 *   the plumed lane — the demo fixture fills the inline source + the
 *                     two-CV PLUMED definitions, the Execute stage
 *                     fires `mdApi.cv` with the definitions text, and
 *                     the verdict renders: the series through the
 *                     shared PlotlyFigure, the per-CV stats table, and
 *                     the COLVAR reveal;
 *   the structured lane — the JSON specs ride the request parsed, the
 *                     same answer renders;
 *   the 422         — a malformed PLUMED definition surfaces the
 *                     engine's own error verbatim through the banner;
 *   the pre-flight  — invalid JSON specs are refused HERE (the
 *                     labeled parser error), the request never fires.
 */

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  cv: vi.fn(),
}));

vi.mock("@/services/md/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/md/client")
  >();
  return {
    ...actual,
    mdApi: { ...actual.mdApi, catalog: mdMocks.catalog, cv: mdMocks.cv },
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

const CV_ANSWER = {
  source: "inline",
  n_frames: 3,
  n_atoms: 8,
  n_cvs: 2,
  definitions_mode: "plumed",
  table: {
    time: [0.0, 1.0, 2.0],
    names: ["d", "rg"],
    series: [
      [3.0, 1.5],
      [3.2, 1.6],
      [3.4, 1.7],
    ],
    source: "",
  },
  stats: {
    d: { mean: 3.2, std: 0.16, min: 3.0, max: 3.4 },
    rg: { mean: 1.6, std: 0.08, min: 1.5, max: 1.7 },
  },
  colvar:
    "#! FIELDS time d rg\n" +
    "0.000000 3.000000 1.500000\n" +
    "1.000000 3.200000 1.600000\n" +
    "2.000000 3.400000 1.700000\n",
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

describe("the MD-3 collective-variables card", () => {
  it("renders the mode toggle + both declaration lanes + the demo button", async () => {
    await renderAtStage("Select Analysis");

    // the card title + the analysis-select button both carry the
    // lane name — both must be present
    const matches = await screen.findAllByText(
      "Collective variables (PLUMED-style)",
    );
    expect(matches.length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByRole("button", {
        name: "PLUMED definitions paste (1-based)",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Structured specs JSON (0-based)",
      }),
    ).toBeInTheDocument();
    // the PLUMED lane is the default
    expect(
      screen.getByLabelText("the PLUMED CV definitions text"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Load the MD-3 demo fixture" }),
    ).toBeInTheDocument();
  });

  it("fills the demo fixture, fires mdApi.cv with the PLUMED definitions, and renders the verdict", async () => {
    mdMocks.cv.mockResolvedValue(CV_ANSWER);
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-3 demo fixture" }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.cv).toHaveBeenCalledTimes(1);
    });
    const options = mdMocks.cv.mock.calls[0]![0] as {
      source: "inline";
      coords: number[][][] | null;
      definitions: string | null;
      specs: unknown[] | null;
    };
    expect(options.source).toEqual("inline");
    expect(options.definitions).toEqual("d: DISTANCE ATOMS=1,2\nrg: GYRATION ATOMS=1-3");
    expect(options.specs).toEqual(null);
    // the demo stack rides the request
    expect(options.coords).not.toBeNull();
    expect((options.coords ?? []).length).toBeGreaterThan(1);

    await gotoStage("Inspect");
    // the verdict renders: the summary line + the stats table + the
    // COLVAR reveal
    expect(
      await screen.findByText(
        /collective variables — 2 CVs over 3 frames/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("d")).toBeInTheDocument();
    // the COLVAR text behind its reveal
    expect(
      screen.getByText("the COLVAR text (PLUMED's own PRINT output)"),
    ).toBeInTheDocument();
  });

  it("hands the CV series to the shared PlotlyFigure (one trace per CV)", async () => {
    mdMocks.cv.mockResolvedValue(CV_ANSWER);
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-3 demo fixture" }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await gotoStage("Inspect");
    await waitFor(() => {
      expect(screen.getByTestId("plotly-trace-0").textContent).toEqual(
        "d::3,3.2,3.4",
      );
    });
    expect(screen.getByTestId("plotly-trace-1").textContent).toEqual(
      "rg::1.5,1.6,1.7",
    );
    expect(screen.getByTestId("plotly-stub")).toHaveAccessibleName(
      "the collective-variable series over time",
    );
  });

  it("switches to the structured lane and rides the parsed specs", async () => {
    mdMocks.cv.mockResolvedValue({
      ...structuredClone(CV_ANSWER),
      definitions_mode: "structured",
    });
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Collective variables (PLUMED-style)",
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Structured specs JSON (0-based)",
      }),
    );
    const specsArea = screen.getByLabelText(
      "the structured CV spec rows as JSON",
    );
    // JSON braces are special to userEvent.type — the change event is
    // the DOM contract the textarea honors
    fireEvent.change(specsArea, {
      target: { value: '[{"name": "d", "action": "DISTANCE", "atoms": [0, 1]}]' },
    });
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.cv).toHaveBeenCalledTimes(1);
    });
    const options = mdMocks.cv.mock.calls[0]![0] as {
      definitions: string | null;
      specs: {
        name: string;
        action: string;
        atoms: number[];
        groupA: readonly number[] | null;
        groupB: readonly number[] | null;
        r0: number | null;
        mass: boolean;
      }[];
    };
    expect(options.definitions).toEqual(null);
    expect(options.specs).toEqual([
      {
        name: "d",
        action: "DISTANCE",
        atoms: [0, 1],
        groupA: null,
        groupB: null,
        r0: null,
        mass: false,
      },
    ]);
  });

  it("surfaces the engine's own malformed-PLUMED 422 verbatim", async () => {
    mdMocks.cv.mockRejectedValue(
      new ApiError(422, {
        detail: "plumed line 1: DISTANCE needs exactly 2 atoms, got 1",
      }),
    );
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-3 demo fixture" }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/DISTANCE needs exactly 2 atoms, got 1/),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Request failed:")).toBeInTheDocument();
    expect(mdMocks.cv).toHaveBeenCalledTimes(1);
  });

  it("refuses invalid JSON specs HERE — the labeled error, the request never fires", async () => {
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Collective variables (PLUMED-style)",
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Structured specs JSON (0-based)",
      }),
    );
    const specsArea = screen.getByLabelText(
      "the structured CV spec rows as JSON",
    );
    fireEvent.change(specsArea, { target: { value: "{not json" } });
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/the structured CV specs are not valid JSON/),
      ).toBeInTheDocument();
    });
    expect(mdMocks.cv).not.toHaveBeenCalled();
  });
});

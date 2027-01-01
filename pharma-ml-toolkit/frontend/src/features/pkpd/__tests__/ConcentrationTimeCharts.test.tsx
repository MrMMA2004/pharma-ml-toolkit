import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PKPDPage } from "@/features/pkpd/PKPDPage";
import {
  parseIvBolusResponse,
  parsePdResponse,
} from "@/services/pkpd/client";

/**
 * part25 Phase 7 — the PK/PD concentration-time chart contract, as a
 * component-level user flow over the real page mount:
 *
 *   the X axis is the RESPONSE's own time grid (never the UI's mutable
 *   request-side grid, never an array index) — proven by mocking an
 *   answer whose times deliberately differ from the configured grid;
 *
 *   the PD lane zips concentration→effect into exact pairs, sorted
 *   ascending by X (each point keeps its own measured Y — nothing is
 *   recomputed, a missing Y is never fabricated as 0);
 *
 *   the population envelope charts the response's OWN three series
 *   (mean solid, p5/p95 dashed) over the response's OWN grid;
 *
 *   a single-point answer draws the honest two-point minimum message
 *   instead of a fabricated curve;
 *
 *   the strict parsers refuse mismatched series lengths (the honest
 *   transport error, never a silently-truncated chart).
 *
 * PlotlyFigure is stubbed at the component boundary with an attribute
 * probe exposing the real `data` the page feeds it.
 */

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  ivBolus: vi.fn(),
  pd: vi.fn(),
  population: vi.fn(),
}));

vi.mock("@/services/pkpd/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/pkpd/client")
  >();
  return {
    ...actual,
    pkpdApi: {
      ...actual.pkpdApi,
      catalog: pkpdMocks.catalog,
      ivBolus: pkpdMocks.ivBolus,
      pd: pkpdMocks.pd,
      population: pkpdMocks.population,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly {
      readonly name?: string;
      readonly x?: readonly number[];
      readonly y?: readonly number[];
      readonly line?: { readonly dash?: string };
    }[];
    readonly layout?: {
      readonly xaxis?: { readonly title?: { readonly text?: string } };
      readonly yaxis?: { readonly title?: { readonly text?: string } };
    };
    readonly ariaLabel: string;
  }) => (
    <div
      data-testid="plotly-stub"
      data-aria-label={props.ariaLabel}
      data-trace-count={String(props.data.length)}
      data-trace-names={JSON.stringify(
        props.data.map((trace) => trace.name ?? ""),
      )}
      data-trace-x={JSON.stringify(
        props.data.map((trace) => trace.x ?? []),
      )}
      data-trace-y={JSON.stringify(
        props.data.map((trace) => trace.y ?? []),
      )}
      data-trace-dash={JSON.stringify(
        props.data.map((trace) => trace.line?.dash ?? "solid"),
      )}
      data-xaxis-title={props.layout?.xaxis?.title?.text ?? ""}
      data-yaxis-title={props.layout?.yaxis?.title?.text ?? ""}
    />
  ),
}));

beforeEach(() => {
  vi.clearAllMocks();
  pkpdMocks.catalog.mockResolvedValue({
    groups: [
      { group: "nca", routes: ["/nca", "/steady-state"], backend: "pk" },
      { group: "models", routes: ["/iv-bolus", "/bateman", "/ode"], backend: "odesim" },
      { group: "pd", routes: ["/pd"], backend: "pd" },
      { group: "population", routes: ["/population"], backend: "population" },
    ],
  });
});

async function selectModel(label: string): Promise<void> {
  // part26 R02 — the shell splits the sequential scroll into stages:
  // the model radios live in stage 3, the run controls in stage 5
  await userEvent.click(screen.getByLabelText(label));
  await userEvent.click(
    screen.getByRole("button", { name: "5 · Fit/Simulate" }),
  );
}

describe("the PK/PD concentration-time chart contract (part25 Phase 7)", () => {
  it("charts the response's OWN times, never the request-side grid", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "3 · Select Model" }),
    );


    await selectModel("IV bolus (1-compartment)");
    // the answer carries a 3-point grid that deliberately differs from
    // the UI's configured 0…24 grid — the chart must draw THIS grid
    pkpdMocks.ivBolus.mockResolvedValue({
      c0: 5.0,
      ke: 0.25,
      n_points: 3,
      times: [0.0, 1.0, 2.0],
      concentration: [5.0, 3.9, 3.0],
    });
    await userEvent.click(
      screen.getByRole("button", { name: /^Simulate$/ }),
    );

    const stub = await waitFor(() => {
      const el = screen.getAllByTestId("plotly-stub")[0]!;
      expect(el).toHaveAttribute("data-trace-count", "1");
      return el;
    });
    // X = the response's own times (0/1/2 — NOT the 49-point 0…24 UI
    // grid, never array indices); Y = the response's concentrations
    expect(JSON.parse(stub.getAttribute("data-trace-x") ?? "[]")).toEqual([
      [0.0, 1.0, 2.0],
    ]);
    expect(JSON.parse(stub.getAttribute("data-trace-y") ?? "[]")).toEqual([
      [5.0, 3.9, 3.0],
    ]);
    // the axes state the units (the chart contract's own statement)
    expect(stub.getAttribute("data-xaxis-title")).toBe("time (h)");
    expect(stub.getAttribute("data-yaxis-title")).toBe(
      "concentration (mg/L)",
    );
    expect(stub.getAttribute("data-aria-label")).toBe(
      "concentration (mg/L) versus time (h) curve over 3 real points",
    );
  });

  it("sorts the PD pairs ascending by concentration, keeping each measured effect", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "3 · Select Model" }),
    );


    await selectModel("Pharmacodynamic (sigmoid Emax)");
    // an UNSORTED concentration grid with the paired effects — the
    // line must draw left-to-right without zigzag, every point
    // keeping its own effect
    pkpdMocks.pd.mockResolvedValue({
      e0: 0.0,
      emax: 80.0,
      ec50: 5.0,
      hill: 1.5,
      n_points: 3,
      concentration: [30.0, 1.0, 100.0],
      effect: [30.0, 12.6, 52.6],
    });
    await userEvent.click(
      screen.getByRole("button", { name: /^Simulate$/ }),
    );

    const stub = await waitFor(() => {
      const el = screen.getAllByTestId("plotly-stub")[0]!;
      expect(el).toHaveAttribute("data-trace-count", "1");
      return el;
    });
    expect(JSON.parse(stub.getAttribute("data-trace-x") ?? "[]")).toEqual([
      [1.0, 30.0, 100.0],
    ]);
    // the paired Y values travel with their own X (no recompute)
    expect(JSON.parse(stub.getAttribute("data-trace-y") ?? "[]")).toEqual([
      [12.6, 30.0, 52.6],
    ]);
    expect(stub.getAttribute("data-xaxis-title")).toBe(
      "concentration (mg/L)",
    );
    expect(stub.getAttribute("data-yaxis-title")).toBe(
      "effect (model units)",
    );
  });

  it("charts the population envelope as three real series over the response's OWN grid", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "3 · Select Model" }),
    );


    await selectModel("Population simulation (IIV on ka)");
    // the mode relay rides the Configure Parameters stage (stage 4);
    // the Simulate button lives in Fit/Simulate (stage 5)
    await userEvent.click(
      screen.getByRole("button", { name: "4 · Configure Parameters" }),
    );
    // the sync mode relay — the response carries its own times
    await userEvent.click(screen.getByLabelText("sync"));
    await userEvent.click(
      screen.getByRole("button", { name: "5 · Fit/Simulate" }),
    );
    pkpdMocks.population.mockResolvedValue({
      mode: "sync",
      n_subjects: 20,
      n_times: 3,
      seed: 42,
      times: [0.0, 6.0, 12.0],
      summary: {
        mean: [1.0, 2.0, 1.0],
        p5: [0.5, 1.0, 0.4],
        p95: [1.6, 3.2, 1.7],
      },
      subject_profiles: [[0.9, 1.8, 0.8]],
    });
    await userEvent.click(
      screen.getByRole("button", { name: /^Simulate$/ }),
    );

    const stub = await waitFor(() => {
      const el = screen.getAllByTestId("plotly-stub")[0]!;
      expect(el).toHaveAttribute("data-trace-count", "3");
      return el;
    });
    // three named real series: mean solid, the percentile bands dashed
    expect(JSON.parse(stub.getAttribute("data-trace-names") ?? "[]")).toEqual(
      ["mean", "p5", "p95"],
    );
    expect(JSON.parse(stub.getAttribute("data-trace-dash") ?? "[]")).toEqual([
      "solid",
      "dash",
      "dash",
    ]);
    // every series rides the response's own grid
    expect(JSON.parse(stub.getAttribute("data-trace-x") ?? "[]")).toEqual([
      [0.0, 6.0, 12.0],
      [0.0, 6.0, 12.0],
      [0.0, 6.0, 12.0],
    ]);
    expect(JSON.parse(stub.getAttribute("data-trace-y") ?? "[]")).toEqual([
      [1.0, 2.0, 1.0],
      [0.5, 1.0, 0.4],
      [1.6, 3.2, 1.7],
    ]);
    expect(stub.getAttribute("data-xaxis-title")).toBe("time (h)");
    expect(stub.getAttribute("data-yaxis-title")).toBe(
      "concentration (mg/L)",
    );
  });

  it("draws the honest two-point minimum message for a single-point answer", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "3 · Select Model" }),
    );


    await selectModel("IV bolus (1-compartment)");
    pkpdMocks.ivBolus.mockResolvedValue({
      c0: 5.0,
      ke: 0.25,
      n_points: 1,
      times: [0.0],
      concentration: [5.0],
    });
    await userEvent.click(
      screen.getByRole("button", { name: /^Simulate$/ }),
    );

    await waitFor(() => {
      // both the stage-5 curve and the stage-7 exposure lane carry the
      // honest minimum message for the single-point answer
      const messages = screen.getAllByText(
        /the curve draws only from points that actually arrived/,
      );
      expect(messages.length).toBeGreaterThanOrEqual(1);
    });
    // no chart stub mounts for the degenerate lane
    expect(screen.queryByTestId("plotly-stub")).not.toBeInTheDocument();
  });
});

describe("the strict series parsers (the honest transport errors)", () => {
  it("refuses an iv-bolus answer whose times and concentration lengths differ", () => {
    expect(() =>
      parseIvBolusResponse(
        {
          c0: 5, ke: 0.25, n_points: 3,
          times: [0, 1, 2],
          concentration: [5, 4],
        },
        "iv-bolus",
      ),
    ).toThrowError(/times carries 3 points but concentration carries 2/);
  });

  it("refuses a PD answer whose concentration and effect lengths differ", () => {
    expect(() =>
      parsePdResponse(
        {
          e0: 0, emax: 80, ec50: 5, hill: 1.5, n_points: 3,
          concentration: [1, 30, 100],
          effect: [12.6, 30.0],
        },
        "pd",
      ),
    ).toThrowError(/lengths differ/);
  });
});

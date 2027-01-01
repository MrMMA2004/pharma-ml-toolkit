import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/api/client";
import { PKPDPage } from "@/features/pkpd/PKPDPage";

/**
 * PK-4 (the WORKFLOW_ENHANCEMENT_ROADMAP's row 30) — the parameter
 * sensitivity tornado card of the Configure Parameters stage, as a
 * component-level user flow over the real page mount:
 *
 *   the card  — the stage renders the card (the model select, the
 *               model's own parameter inputs — CL/V for iv-bolus,
 *               CL/V/ka + the optional F for bateman — the
 *               pk_parameter select over the model's own supported
 *               subset, the dose input, the run button);
 *   the run   — the request carries the model's own vocabulary and
 *               the OSP defaults (±10%, 2 steps), and the ranking
 *               rows render from the mocked answer;
 *   the chart — the shared PlotlyFigure receives the tornado's own
 *               bar traces (one horizontal bar per parameter over the
 *               engine's elasticities, biggest first);
 *   the 422   — a backend refusal surfaces its own detail verbatim
 *               through the honest banner.
 *
 * PlotlyFigure is stubbed at the component boundary (the GnnLane
 * convention) with an attribute probe that exposes the real `data`
 * prop the page feeds it.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, and the DOM are the real ones.
 */

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  sensitivity: vi.fn(),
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
      sensitivity: pkpdMocks.sensitivity,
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
      readonly type?: string;
      readonly orientation?: string;
      readonly x?: readonly number[];
      readonly y?: readonly string[];
      readonly name?: string;
    }[];
    readonly layout?: {
      readonly xaxis?: { readonly title?: { readonly text?: string }; readonly zeroline?: boolean };
      readonly shapes?: readonly Record<string, unknown>[];
    };
    readonly ariaLabel: string;
  }) => (
    <div
      data-testid="plotly-stub"
      data-aria-label={props.ariaLabel}
      data-trace-count={String(props.data.length)}
      data-trace-type={props.data[0]?.type ?? "none"}
      data-trace-orientation={props.data[0]?.orientation ?? ""}
      data-values={JSON.stringify(props.data.map((trace) => trace.x ?? []))}
      data-parameters={JSON.stringify(props.data.map((trace) => trace.y ?? []))}
      data-xaxis-title={props.layout?.xaxis?.title?.text ?? ""}
      data-zeroline={String(props.layout?.xaxis?.zeroline ?? false)}
      data-shape-count={String(props.layout?.shapes?.length ?? 0)}
      data-shape-zero={JSON.stringify(
        (props.layout?.shapes ?? []).map((shape) => [shape["x0"], shape["x1"]]),
      )}
    />
  ),
}));

const SENSITIVITY_ANSWER = {
  model: "iv-bolus",
  pk_parameter: "AUC_inf",
  dose: 100.0,
  params: { CL: 5.0, V: 20.0 },
  number_of_steps: 2,
  variation_range: 0.1,
  output_path: "Organism|PeripheralVenousBlood|Drug",
  rows: [
    {
      QuantityPath: "Organism|PeripheralVenousBlood|Drug",
      Parameter: "CL",
      PKParameter: "AUC_inf",
      Value: -1.0,
    },
    {
      QuantityPath: "Organism|PeripheralVenousBlood|Drug",
      Parameter: "V",
      PKParameter: "AUC_inf",
      Value: 0.0,
    },
  ],
  thresholded_rows: [
    {
      QuantityPath: "Organism|PeripheralVenousBlood|Drug",
      Parameter: "CL",
      PKParameter: "AUC_inf",
      Value: -1.0,
    },
  ],
  registry: [
    { name: "C_max", displayName: "C_max", mode: "Always", dimension: "Concentration (molar)" },
    { name: "AUC_inf", displayName: "AUC_inf", mode: "Single", dimension: "AUC (molar)" },
    { name: "Vss", displayName: "Vss", mode: "Single", dimension: "Volume per body weight" },
  ],
};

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

describe("the PK-4 parameter-sensitivity tornado card", () => {
  it("renders the card in the Configure Parameters stage with the model's own inputs", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "4 · Configure Parameters" }),
    );


    expect(await screen.findByText("Parameter sensitivity")).toBeInTheDocument();
    const model = screen.getByLabelText("the sensitivity model");
    expect((model as HTMLSelectElement).value).toBe("iv-bolus");
    const pkParameter = screen.getByLabelText("the sensitivity PK parameter");
    expect((pkParameter as HTMLSelectElement).value).toBe("AUC_inf");
    // the iv-bolus parameter set is the model's own two (jest-dom's
    // number-input values read as numbers)
    expect(screen.getByLabelText("CL (L/h)")).toHaveValue(5);
    expect(screen.getByLabelText("V (L)")).toHaveValue(20);
    // the bateman-only inputs stay out of the iv-bolus card
    expect(
      screen.queryByLabelText(/ka \(1\/h, bateman\)/),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("dose")).toHaveValue(100);
    expect(
      screen.getByRole("button", { name: /Run sensitivity/ }),
    ).toBeInTheDocument();
  });

  it("swaps the parameter set and the supported metrics with the model", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "4 · Configure Parameters" }),
    );


    expect(await screen.findByText("Parameter sensitivity"));
    await userEvent.selectOptions(
      screen.getByLabelText("the sensitivity model"),
      "bateman",
    );
    // the bateman parameter set adds ka + the optional F
    expect(screen.getByLabelText(/ka \(1\/h, bateman\)/)).toBeInTheDocument();
    expect(screen.getByLabelText(/F \(optional\)/)).toBeInTheDocument();
    // the pk_parameter select lists the model's own supported subset
    const pkParameter = screen.getByLabelText(
      "the sensitivity PK parameter",
    ) as HTMLSelectElement;
    const choices = Array.from(pkParameter.options).map((o) => o.value);
    expect(choices).toEqual(["AUC_inf", "C_max", "t_max", "Thalf"]);
  });

  it("runs the lane and renders the ranking rows from the answer", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "4 · Configure Parameters" }),
    );


    expect(await screen.findByText("Parameter sensitivity"));
    pkpdMocks.sensitivity.mockResolvedValue(SENSITIVITY_ANSWER);
    await userEvent.click(
      screen.getByRole("button", { name: /Run sensitivity/ }),
    );

    await waitFor(() => {
      expect(pkpdMocks.sensitivity).toHaveBeenCalledTimes(1);
    });
    const options = pkpdMocks.sensitivity.mock.calls[0]![0] as {
      model: string;
      params: Record<string, number>;
      pkParameter: string;
      dose: number;
      variationRange: number;
      numberOfSteps: number;
    };
    expect(options.model).toBe("iv-bolus");
    expect(options.params).toEqual({ CL: 5, V: 20 });
    expect(options.pkParameter).toBe("AUC_inf");
    expect(options.dose).toBe(100);
    expect(options.variationRange).toBe(0.1);
    expect(options.numberOfSteps).toBe(2);

    // the ranking rows render (the |Value|-sorted elasticity table —
    // formatValue renders the integer elasticity -1.0 as "-1")
    await waitFor(() => {
      expect(screen.getByText("CL")).toBeInTheDocument();
    });
    expect(screen.getByText("V")).toBeInTheDocument();
    // the cumulative-0.9 note names the engine's own filter
    expect(
      screen.getByText(/the cumulative-0\.9 filter keeps 1 of 2 rows: CL/),
    ).toBeInTheDocument();
    // the registry rides the answer behind its own toggle
    await userEvent.click(
      screen.getByRole("button", { name: /Show the PK-parameter registry/ }),
    );
    expect(screen.getAllByText(/Vss/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Volume per body weight/)).toBeInTheDocument();
  });

  it("feeds the shared PlotlyFigure the tornado's own horizontal bar traces", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "4 · Configure Parameters" }),
    );


    expect(await screen.findByText("Parameter sensitivity"));
    pkpdMocks.sensitivity.mockResolvedValue(SENSITIVITY_ANSWER);
    await userEvent.click(
      screen.getByRole("button", { name: /Run sensitivity/ }),
    );

    const stub = await waitFor(() => {
      const el = screen.getByTestId("plotly-stub");
      expect(el).toHaveAttribute("data-trace-count", "2");
      return el;
    });
    // the traces are horizontal bars over the engine's elasticities
    expect(stub).toHaveAttribute("data-trace-type", "bar");
    expect(stub).toHaveAttribute("data-trace-orientation", "h");
    // one bar trace per parameter, x = the elasticity, y = the name
    // (plotly's horizontal axis draws bottom-up: the reversed ranking
    // puts the biggest elasticity at the top of the chart)
    expect(JSON.parse(stub.getAttribute("data-values") ?? "[]")).toEqual([
      [0.0],
      [-1.0],
    ]);
    expect(JSON.parse(stub.getAttribute("data-parameters") ?? "[]")).toEqual([
      ["V"],
      ["CL"],
    ]);
    // part25 Phase 7 — the signed-effect contract: the X axis names
    // the elasticity (dimensionless) and carries the zero baseline
    // (zeroline + an explicit full-height line at x = 0)
    expect(stub.getAttribute("data-xaxis-title")).toBe(
      "elasticity d ln(AUC_inf) / d ln(p) — dimensionless",
    );
    expect(stub.getAttribute("data-zeroline")).toBe("true");
    expect(stub.getAttribute("data-shape-count")).toBe("1");
    expect(JSON.parse(stub.getAttribute("data-shape-zero") ?? "[]")).toEqual(
      [[0, 0]],
    );
    expect(stub.getAttribute("data-aria-label")).toBe(
      "the AUC_inf sensitivity tornado over 2 parameters " +
        "(signed elasticity on X, zero baseline at 0)",
    );
  });

  it("surfaces the backend's own 422 detail verbatim", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "4 · Configure Parameters" }),
    );


    expect(await screen.findByText("Parameter sensitivity"));
    pkpdMocks.sensitivity.mockRejectedValue(
      new ApiError(422, {
        detail:
          "model 'iv-bolus' does not serve pk_parameter 't_max' — it " +
          "serves: AUC_inf, C_max, Thalf, MRT, Vss, Vd",
      }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Run sensitivity/ }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/does not serve pk_parameter 't_max'/),
      ).toBeInTheDocument();
    });
  });
});

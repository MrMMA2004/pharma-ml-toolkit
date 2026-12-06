import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PKPDPage } from "@/features/pkpd/PKPDPage";

/**
 * PK-2 (the WORKFLOW_ENHANCEMENT_ROADMAP's row 28) — the custom
 * compartmental model card of the Fit/Simulate stage, as a
 * component-level user flow over the real page mount:
 *
 *   the card       — the stage renders the card (the model source
 *                    textarea seeded with the engine's own grammar
 *                    sample, the event-list paste lane, the NCA
 *                    column input, the simulate button);
 *   the pre-flight — a malformed event row is refused HERE (the
 *                    labeled parser error), the request never fires;
 *   the simulate   — the request carries the model source verbatim,
 *                    the parsed events (the sample's one row expands
 *                    into the route's own vocabulary: time/amt/cmt/
 *                    ii/addl), the stage-4 time grid, and the NCA
 *                    column;
 *   the answer     — the states line + the NCA readout render from
 *                    the mocked backend answer.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, the runtime event parser, and the
 * DOM are the real ones.
 */

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  ode: vi.fn(),
}));

vi.mock("@/services/pkpd/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/pkpd/client")
  >();
  return {
    ...actual,
    pkpdApi: { ...actual.pkpdApi, catalog: pkpdMocks.catalog, ode: pkpdMocks.ode },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

const ODE_ANSWER = {
  states: ["depot", "centr"],
  n_points: 49,
  times: Array.from({ length: 49 }, (_, i) => i * 0.5),
  profiles: {
    depot: Array.from({ length: 49 }, (_, i) => 100 * Math.exp(-1.0 * i * 0.5)),
    centr: Array.from({ length: 49 }, () => 5),
  },
  outputs: {
    C2: Array.from({ length: 49 }, () => 0.5),
  },
  nca: {
    column: "C2",
    summary: {
      AUC: 24.5,
      AUMC: 240.1,
      Cmax: 0.5,
      MRT: 9.8,
      Tmax: 0,
      t_half_terminal: 2.31,
    },
  },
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

describe("the PK-2 custom compartmental model card", () => {
  it("renders the card over the engine's own sample", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "5 · Fit/Simulate" }),
    );


    const model = await screen.findByLabelText("the ODE model source");
    expect(model).toBeInTheDocument();
    expect((model as HTMLTextAreaElement).value).toContain(
      "d/dt(depot) = -KA * depot",
    );
    expect((model as HTMLTextAreaElement).value).toContain("C2 = centr / V");
    const events = screen.getByLabelText("the ODE dosing event list");
    expect((events as HTMLTextAreaElement).value).toContain(
      "0 100 cmt=depot ii=12 addl=2",
    );
    expect(
      screen.getByRole("button", { name: /Simulate ODE/ }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("the ODE NCA column")).toHaveValue("C2");
  });

  it("refuses a malformed event row HERE (never fired)", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "5 · Fit/Simulate" }),
    );


    await screen.findByLabelText("the ODE model source");
    await userEvent.clear(screen.getByLabelText("the ODE dosing event list"));
    await userEvent.type(
      screen.getByLabelText("the ODE dosing event list"),
      "not numbers here",
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Simulate ODE/ }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/time and amt must be two numbers/i),
      ).toBeInTheDocument();
    });
    expect(pkpdMocks.ode).not.toHaveBeenCalled();
  });

  it("simulates the model with the parsed events + the shared grid", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "5 · Fit/Simulate" }),
    );


    await screen.findByLabelText("the ODE model source");
    pkpdMocks.ode.mockResolvedValue(ODE_ANSWER);
    await userEvent.click(
      screen.getByRole("button", { name: /Simulate ODE/ }),
    );

    await waitFor(() => {
      expect(pkpdMocks.ode).toHaveBeenCalledTimes(1);
    });
    const options = pkpdMocks.ode.mock.calls[0]![0] as {
      model: string;
      events: { time: number; amt: number; cmt?: string; ii?: number; addl?: number }[];
      times: number[];
      ncaColumn: string | null;
    };
    // the model source rides verbatim
    expect(options.model).toContain("d/dt(depot) = -KA * depot");
    // the one sample row expanded into the route's own vocabulary
    expect(options.events).toEqual([
      { time: 0, amt: 100, cmt: "depot", ii: 12, addl: 2 },
    ]);
    // the stage-4 grid (0..24 step 0.5 = 49 points) rides the request
    expect(options.times).toHaveLength(49);
    expect(options.times[0]).toBe(0);
    expect(options.times[48]).toBe(24);
    expect(options.ncaColumn).toBe("C2");

    // the answer's own states line + the NCA readout render
    await waitFor(() => {
      expect(screen.getByText(/depot · centr/)).toBeInTheDocument();
    });
    expect(screen.getByText(/outputs C2/)).toBeInTheDocument();
    expect(screen.getByText(/NCA over C2/)).toBeInTheDocument();
    expect(screen.getByText(/Cmax/i)).toBeInTheDocument();
  });
});

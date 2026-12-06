import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PKPDPage } from "@/features/pkpd/PKPDPage";

/**
 * PK-5 (the WORKFLOW_ENHANCEMENT_ROADMAP's row 40) — the NLME
 * estimation card of the Fit/Simulate stage, as a component-level
 * user flow over the real page mount:
 *
 *   the card       — the stage carries the estimation card (the
 *                    demo/records source select, the seeded-demo
 *                    knobs, the records paste lane with the labeled
 *                    5-cell parser, the Run estimation button);
 *   the payload    — the demo lane fires `pkpdNlmeApi.nlmeFit` with
 *                    the source + seed + subject count + the Adam
 *                    budget, and the verdict renders: the theta table
 *                    with the truth/recovery columns, the η-shrinkage
 *                    + Omega condition number line, and the
 *                    subjects/observations/PRED bounds;
 *   the pre-flight — a malformed records row (4 cells) is refused
 *                    HERE (the labeled parser error), the request
 *                    never fires; a too-short paste is refused with
 *                    the route's own minimum;
 *   the job relay  — job mode lands the JobRunCard (the REST relay
 *                    carries the same body shape).
 *
 * Services are mocked at the network boundary only (the
 * OdeModelCard convention); the page component, its state machine,
 * the runtime records parser, and the DOM are the real ones.
 */

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  nlmeFit: vi.fn(),
}));

vi.mock("@/services/pkpd/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/pkpd/client")
  >();
  return {
    ...actual,
    pkpdNlmeApi: {
      ...actual.pkpdNlmeApi,
      nlmeFit: pkpdMocks.nlmeFit,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

/** The demo lane's verdict, as the route answers it (seed 42). */
const NLME_ANSWER = {
  mode: "sync",
  fit: {
    theta: { tka: 0.14, tcl: 1.71, tv: 3.98 },
    omega: { ka: 0.08, cl: 0.06, v: 0.03 },
    sigma: { add: 0.001, prop: 0.098 },
    ofv: 512.3,
    n_iterations: 300,
    history: [880.2, 640.5, 512.3],
    n_subjects: 8,
    n_observations: 80,
    n_parameters: 8,
    aic: 528.3,
    bic: 547.9,
  },
  diagnostics: {
    eta_shrinkage_pct: { eta_ka: 12.5, eta_cl: 8.3, eta_v: 19.1 },
    omega_condition_number: 2.41,
    gof: { rmse: 0.11, mean_error: 0.002 },
  },
  truth: { tka: 0.0, tcl: 1.609, tv: 3.912 },
  recovery: { tka: 0.14, tcl: 0.096, tv: 0.072 },
  etas: [
    { ID: 1, eta_ka: 0.12, eta_cl: -0.09, eta_v: 0.03 },
    { ID: 2, eta_ka: -0.05, eta_cl: 0.14, eta_v: -0.02 },
  ],
  predictions: [
    {
      ID: 1,
      TIME: 0.5,
      DV: 4.2,
      PRED: 4.1,
      IPRED: 4.15,
      CWRES: 0.12,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  pkpdMocks.catalog.mockResolvedValue({
    groups: [
      { group: "nca", routes: ["/nca"], backend: "pk" },
      { group: "estimation", routes: ["/nlme/fit", "/nlme/diagnostics"], backend: "nlme" },
    ],
  });
});

describe("the PK-5 NLME estimation card", () => {
  it("fits the demo study and renders the recovery verdict", async () => {
    const user = userEvent.setup();
    pkpdMocks.nlmeFit.mockResolvedValue(NLME_ANSWER);
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "6 · Diagnostics" }),
    );


    const source = await screen.findByLabelText("nlme data source");
    expect(source).toHaveValue("demo");
    // part23 Stage D §6.3 — the demo knobs ride the shared
    // SuggestedValueInput (the accessible names are the display
    // labels; the text input carries the value as its own string)
    expect(screen.getByLabelText("Seed")).toHaveValue("42");
    expect(screen.getByLabelText("Subjects")).toHaveValue("8");
    expect(screen.getByLabelText("Iterations")).toHaveValue("300");

    await user.click(screen.getByRole("button", { name: /Run estimation/ }));
    await waitFor(() => {
      expect(pkpdMocks.nlmeFit).toHaveBeenCalledTimes(1);
    });
    const options = pkpdMocks.nlmeFit.mock.calls[0]![0]!;
    expect(options.source).toBe("demo");
    expect(options.seed).toBe(42);
    expect(options.nSubjects).toBe(8);
    expect(options.iterations).toBe(300);
    expect(options.records).toBeNull();

    // the verdict: the theta table with the truth + recovery columns
    expect(screen.getByText("tcl")).toBeInTheDocument();
    expect(screen.getByText(/η-shrinkage/)).toBeInTheDocument();
    expect(
      screen.getByText(/Omega condition number/),
    ).toBeInTheDocument();
    expect(screen.getByText(/8 subjects · 80 observations/)).toBeInTheDocument();
  });

  it("refuses a malformed records row HERE (never fired)", async () => {
    const user = userEvent.setup();
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "6 · Diagnostics" }),
    );


    await screen.findByLabelText("nlme data source");
    await user.selectOptions(screen.getByLabelText("nlme data source"), "records");
    await user.clear(screen.getByLabelText("nlme records paste"));
    await user.type(
      screen.getByLabelText("nlme records paste"),
      "1,0,0,100",
    );
    await user.click(screen.getByRole("button", { name: /Run estimation/ }));

    await waitFor(() => {
      expect(
        screen.getByText(/a records row needs 5 cells/i),
      ).toBeInTheDocument();
    });
    expect(pkpdMocks.nlmeFit).not.toHaveBeenCalled();
  });

  it("refuses a too-short paste with the route's own minimum", async () => {
    const user = userEvent.setup();
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "6 · Diagnostics" }),
    );


    await screen.findByLabelText("nlme data source");
    await user.selectOptions(screen.getByLabelText("nlme data source"), "records");
    fireEvent.change(screen.getByLabelText("nlme records paste"), {
      target: {
        value:
          "1,0,0,100,70\n2,0,0,100,72\n2,0.5,4.0,100,72\n2,1,6.0,100,72",
      },
    });
    await user.click(screen.getByRole("button", { name: /Run estimation/ }));

    await waitFor(() => {
      expect(
        screen.getByText(/needs at least 6 rows \(3 subjects x 2/i),
      ).toBeInTheDocument();
    });
    expect(pkpdMocks.nlmeFit).not.toHaveBeenCalled();
  });

});

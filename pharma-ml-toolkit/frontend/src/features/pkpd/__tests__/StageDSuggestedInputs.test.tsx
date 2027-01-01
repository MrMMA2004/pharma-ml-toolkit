import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PKPDPage } from "@/features/pkpd/PKPDPage";

/**
 * part23 Stage D §6.3/§6.4 — the PK/PD workspace's own suggested value
 * fields, as a component-level user flow over the real page mount:
 *
 *   the steady-state tau  — the dosing interval rides the shared
 *                           SuggestedValueInput: the suggestions are
 *                           the standard regimens (q8h / q12h / once
 *                           daily), the hint carries the route's own
 *                           closed maximum (pkpd.py SteadyStateRequest
 *                           `tau: float = Field(gt=0.0, le=10000.0)` —
 *                           the OPEN lower bound mirrors no closed
 *                           minimum, never an invented one), and the
 *                           picked value rides the steady-state
 *                           request under the SAME wire key (tau);
 *   the NLME demo knobs   — seed / subjects / iterations render their
 *                           §6.3 qualities (label, explanation, the
 *                           route's own bounds + defaults), and the
 *                           out-of-range verdict is the shared
 *                           component's honest alert — the value is
 *                           never silently discarded.
 *
 * Services are mocked at the network boundary only (the
 * NlmeEstimationCard convention); the page component, its state
 * machine, and the DOM are the real ones.
 */

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  steadyState: vi.fn(),
  nlmeFit: vi.fn(),
}));

vi.mock("@/services/pkpd/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/pkpd/client")
  >();
  return {
    ...actual,
    pkpdApi: {
      ...actual.pkpdApi,
      steadyState: pkpdMocks.steadyState,
    },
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

beforeEach(() => {
  vi.clearAllMocks();
  pkpdMocks.catalog.mockResolvedValue({
    groups: [
      { group: "nca", routes: ["/nca"], backend: "pk" },
      { group: "estimation", routes: ["/nlme/fit"], backend: "nlme" },
    ],
  });
});

describe("part23 Stage D §6.3 — the PK/PD suggested value fields", () => {
  it("rides the picked dosing interval through the steady-state request", async () => {
    const user = userEvent.setup();
    pkpdMocks.steadyState.mockResolvedValue({
      tau: 8,
      metrics: { cavg: 4.2, cmax: 8.1, cmin: 1.9, auc_tau: 33.6, fluctuation: 1.47 },
    });
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "1 · Import Data" }),
    );


    // stage one: the steady-state 0…τ sample series (the button fills
    // the paste lane with the sample profile; the import arms the lane)
    await user.click(screen.getByRole("button", { name: "Load steady-state 0…τ sample" }));
    await user.click(screen.getByRole("button", { name: "Import series" }));
    await user.click(
      screen.getByRole("button", { name: "2 · Non-Compartmental Analysis" }),
    );

    // the dosing interval field: label, the regimen suggestions, the
    // route's own closed maximum in the hint, the default marked
    // (queried by textbox role — the chevron button carries its own
    // aria-label, so a label-text query would match both)
    const tauField = screen.getByRole("textbox", {
      name: /Dosing interval \(tau\)/,
    });
    expect(tauField).toHaveValue("12");
    expect(
      screen.getByText(/maximum 10000 h/),
    ).toBeInTheDocument();
    expect(screen.getByText(/default 12/)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Dosing interval (tau): show suggested values",
      }),
    );
    const list = screen.getByRole("listbox", {
      name: "Dosing interval (tau) suggested values",
    });
    // q8h / q12h / once-daily — the standard regimens
    expect(within(list).getByRole("option", { name: "8" })).toBeInTheDocument();
    expect(within(list).getByRole("option", { name: "12(default)" })).toBeInTheDocument();
    expect(within(list).getByRole("option", { name: "24" })).toBeInTheDocument();
    await user.click(within(list).getByRole("option", { name: "8" }));
    expect(tauField).toHaveValue("8");

    await user.click(screen.getByRole("button", { name: "Run steady-state" }));
    await waitFor(() => {
      expect(pkpdMocks.steadyState).toHaveBeenCalledTimes(1);
    });
    const options = pkpdMocks.steadyState.mock.calls[0]![0] as {
      tau: number;
    };
    expect(options.tau).toBe(8);
  });

  it("renders the NLME demo knobs' §6.3 qualities and the honest out-of-range verdict", async () => {
    const user = userEvent.setup();
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "6 · Diagnostics" }),
    );


    await screen.findByLabelText("nlme data source");

    // the three knobs: label + one-line scientific explanation + the
    // route's own bounds (nlme.py NlmeFitRequest: seed ge=0 le=2^31-1,
    // n_subjects ge=3 le=40, iterations ge=20 le=2000) + the defaults
    expect(screen.getByText(/valid range 3–40 · default 8/)).toBeInTheDocument();
    expect(screen.getByText(/valid range 20–2000 · default 300/)).toBeInTheDocument();
    expect(screen.getByText(/more subjects pin the random effects tighter/)).toBeInTheDocument();

    // the honest out-of-range verdict: 2 subjects is below the route's
    // floor of 3 — the alert names the bound, the value stays visible
    const subjects = screen.getByLabelText("Subjects");
    await user.clear(subjects);
    await user.type(subjects, "2");
    expect(
      await screen.findByText(/below the valid range \(minimum 3\)/),
    ).toBeInTheDocument();
    expect(subjects).toHaveValue("2");
    expect(subjects.getAttribute("aria-invalid")).toBe("true");

    // a suggestion click replaces the invalid entry — the list is a
    // starting point, the input stays freely typeable
    await user.click(
      screen.getByRole("button", { name: "Subjects: show suggested values" }),
    );
    const list = screen.getByRole("listbox", {
      name: "Subjects suggested values",
    });
    await user.click(within(list).getByRole("option", { name: "12" }));
    expect(subjects).toHaveValue("12");
    expect(subjects.getAttribute("aria-invalid")).toBe(null);
  });
});

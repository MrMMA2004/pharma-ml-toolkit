import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/api/client";
import { PKPDPage } from "@/features/pkpd/PKPDPage";

/**
 * PK-3 (the WORKFLOW_ENHANCEMENT_ROADMAP's row 29) — the DDI
 * risk-assessment verdict card of the Diagnostics stage, as a
 * component-level user flow over the real page mount:
 *
 *   the card    — the stage renders the card (the mode select, the
 *                inhibition inputs — Ki/[I]/fm, the Cheng-Prusoff
 *                triple, the observed anchor, the network toggle —
 *                the qualification textareas, the sample loader);
 *   the run     — the request carries the inhibition lane's own
 *                vocabulary (ki/inhibitorConc/fm/observedRatio and
 *                the null Cheng-Prusoff triple) and the verdict
 *                renders from the mocked answer (the FDA
 *                classification, the Guest window, the within
 *                verdicts, the network table);
 *   the 422     — a backend refusal surfaces its own detail
 *                verbatim through the honest banner;
 *   the parse   — a malformed qualification ratio list is refused
 *                HERE, the request never fires.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, the runtime ratio-list parser, and
 * the DOM are the real ones.
 */

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  ddi: vi.fn(),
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
      ddi: pkpdMocks.ddi,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

const DDI_ANSWER = {
  mode: "inhibition",
  ki: 1.0,
  ki_source: "direct",
  inhibitor_conc: 10.0,
  fm: 1.0,
  r_inhibition: 11.0,
  clint_multiplier: 0.0909,
  auc_ratio: 11.0,
  classification: "strong inhibitor",
  observed: {
    ratio: 11.0,
    guest_limits: { lower: 9.0, upper: 13.5 },
    within_guest: true,
    within_twofold: true,
    classification: "strong inhibitor",
    qualification: {
      n: 1,
      gmfe: 1.0,
      fraction_within_twofold: 1.0,
      fraction_within_guest: 1.0,
    },
  },
  network: {
    victim: "Digoxin",
    n_records: 34,
    groups: [
      {
        perpetrator: "Rifampicin",
        route: "PO",
        n: 11,
        median_auc_ratio: 0.844,
        min_auc_ratio: 0.683,
        max_auc_ratio: 1.462,
        median_cmax_ratio: 0.771,
      },
      {
        perpetrator: "Verapamil",
        route: "IV",
        n: 2,
        median_auc_ratio: 1.6133,
        min_auc_ratio: 1.1,
        max_auc_ratio: 2.0,
      },
    ],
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

describe("the PK-3 DDI risk-assessment verdict card", () => {
  it("renders the card in the Diagnostics stage and the sample fills the inputs", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "6 · Diagnostics" }),
    );


    expect(await screen.findByText("DDI risk assessment")).toBeInTheDocument();
    const mode = screen.getByLabelText("the DDI mode");
    expect(mode).toBeInTheDocument();
    expect((mode as HTMLSelectElement).value).toBe("inhibition");
    // the inhibition inputs start blank (the engine's own defaults);
    // the ParamInput labels carry their hints inside the wrapping
    // label, so the matchers ride regexes, and jest-dom's number-input
    // values read as numbers (empty reads null)
    expect(screen.getByLabelText(/Ki \(direct\)/)).toHaveValue(null);
    expect(screen.getByLabelText(/\[I\] inhibitor conc/)).toHaveValue(null);
    expect(
      screen.getByLabelText(/fm \(fraction metabolized\)/),
    ).toHaveValue(1);
    // the sample loader pre-fills the strong-inhibition fixture
    await userEvent.click(
      screen.getByRole("button", { name: /Load the strong-inhibition sample/ }),
    );
    expect(screen.getByLabelText(/Ki \(direct\)/)).toHaveValue(1);
    expect(screen.getByLabelText(/\[I\] inhibitor conc/)).toHaveValue(10);
    expect(
      screen.getByLabelText(/observed AUC ratio \(optional\)/),
    ).toHaveValue(11);
    expect(
      screen.getByRole("button", { name: /Assess DDI/ }),
    ).toBeInTheDocument();
  });

  it("runs the inhibition lane and renders the verdict from the answer", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "6 · Diagnostics" }),
    );


    expect(await screen.findByText("DDI risk assessment"));
    pkpdMocks.ddi.mockResolvedValue(DDI_ANSWER);
    await userEvent.click(
      screen.getByRole("button", { name: /Load the strong-inhibition sample/ }),
    );
    // the network toggle asks the route for the real digoxin P-gp table
    await userEvent.click(
      screen.getByLabelText("the DDI include-network toggle"),
    );
    await userEvent.click(screen.getByRole("button", { name: /Assess DDI/ }));

    await waitFor(() => {
      expect(pkpdMocks.ddi).toHaveBeenCalledTimes(1);
    });
    const options = pkpdMocks.ddi.mock.calls[0]![0] as {
      mode: string;
      ki: number | null;
      ic50: number | null;
      substrateConc: number | null;
      km: number | null;
      inhibitorConc: number | null;
      fm: number | null;
      observedRatio: number | null;
      includeNetwork: boolean;
    };
    // the request carries the inhibition lane's own vocabulary
    expect(options.mode).toBe("inhibition");
    expect(options.ki).toBe(1);
    expect(options.ic50).toBeNull();
    expect(options.substrateConc).toBeNull();
    expect(options.km).toBeNull();
    expect(options.inhibitorConc).toBe(10);
    expect(options.fm).toBe(1);
    expect(options.observedRatio).toBe(11);
    expect(options.includeNetwork).toBe(true);

    // the verdict renders from the mocked answer
    await waitFor(() => {
      expect(
        screen.getByText(/the predicted AUC ratio 11/),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText(/strong inhibitor/).length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText(/Guest et al\. window for the observed/),
    ).toHaveTextContent("9–13.5000");
    expect(
      screen.getByText(/the prediction lands INSIDE the Guest window/),
    ).toBeInTheDocument();
    expect(screen.getByText(/within the 2-fold band/)).toBeInTheDocument();
    // the network table renders the engine's own groups
    expect(screen.getByText(/Rifampicin/)).toBeInTheDocument();
    expect(screen.getByText(/Verapamil/)).toBeInTheDocument();
    expect(screen.getByText(/34-record digoxin P-gp network/)).toBeInTheDocument();
  });

  it("surfaces the backend's own 422 detail verbatim", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "6 · Diagnostics" }),
    );


    expect(await screen.findByText("DDI risk assessment"));
    pkpdMocks.ddi.mockRejectedValue(
      new ApiError(422, {
        detail: "inhibition mode needs inhibitor_conc ([I]) > 0",
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: /Assess DDI/ }));

    await waitFor(() => {
      expect(
        screen.getByText(/inhibition mode needs inhibitor_conc \(\[I\]\) > 0/),
      ).toBeInTheDocument();
    });
  });

  it("refuses a malformed qualification ratio list HERE (never fired)", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "6 · Diagnostics" }),
    );


    expect(await screen.findByText("DDI risk assessment"));
    await userEvent.selectOptions(
      screen.getByLabelText("the DDI mode"),
      "qualification",
    );
    const observed = screen.getByLabelText("the DDI observed ratio list");
    expect(observed).toBeInTheDocument();
    await userEvent.type(observed, "1.34\n1.12\nnot a ratio");
    await userEvent.click(screen.getByRole("button", { name: /Assess DDI/ }));

    await waitFor(() => {
      expect(
        screen.getByText(/"not" is not a finite AUC ratio/),
      ).toBeInTheDocument();
    });
    expect(pkpdMocks.ddi).not.toHaveBeenCalled();
  });

  it("runs the qualification lane over the pasted pairs", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "6 · Diagnostics" }),
    );


    expect(await screen.findByText("DDI risk assessment"));
    await userEvent.selectOptions(
      screen.getByLabelText("the DDI mode"),
      "qualification",
    );
    await userEvent.type(
      screen.getByLabelText("the DDI observed ratio list"),
      "1.34\n1.12\n1.05",
    );
    await userEvent.type(
      screen.getByLabelText("the DDI predicted ratio list"),
      "1.29\n1.40\n0.98",
    );
    pkpdMocks.ddi.mockResolvedValue({
      mode: "qualification",
      n_pairs: 3,
      metrics: {
        n: 3,
        gmfe: 1.0729,
        fraction_within_twofold: 1.0,
        fraction_within_guest: 0.6667,
      },
      network: null,
    });
    await userEvent.click(screen.getByRole("button", { name: /Assess DDI/ }));

    await waitFor(() => {
      expect(pkpdMocks.ddi).toHaveBeenCalledTimes(1);
    });
    const options = pkpdMocks.ddi.mock.calls[0]![0] as {
      mode: string;
      observed: number[];
      predicted: number[];
      includeNetwork: boolean;
    };
    expect(options.mode).toBe("qualification");
    expect(options.observed).toEqual([1.34, 1.12, 1.05]);
    expect(options.predicted).toEqual([1.29, 1.4, 0.98]);
    expect(options.includeNetwork).toBe(false);
    await waitFor(() => {
      expect(
        screen.getByText(/the qualification scorecard \(3 pairs\)/),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/GMFE 1\.0729/)).toBeInTheDocument();
  });
});

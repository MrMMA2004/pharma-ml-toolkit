import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DistributionsLane } from "@/features/ml/DistributionsLane";
import type {
  DistributionCatalogView,
  DistributionDiagnosticsView,
  DistributionEvaluateView,
  DistributionQuantilesView,
  DistributionSampleView,
  DistributionSummaryView,
} from "@/services/ml/distributions";

/**
 * part25 Phase 13 — the statistical distributions lane as complete
 * component-level user flows:
 *
 *   the catalog       — the nine kinds render grouped by family, the
 *                       parameter inputs follow the selected kind,
 *                       the units statement paints;
 *   the density/mass  — a continuous kind paints the DENSITY column
 *                       header (f(x)) + the PDF badge; a discrete kind
 *                       paints the MASS header (P(X = x)) — the item-78
 *                       separation is the lane's own visual language;
 *   the evaluation    — the parsed answer renders the point/value/CDF
 *                       table + the moments line with the honest
 *                       "not defined" for a missing moment;
 *   the quantiles     — the PPF line renders the q(p) = x pairs;
 *   the sample        — the seeded draw renders its preview + the
 *                       moment comparison + the GOF verdict;
 *   the honest 422    — a backend validation error surfaces verbatim
 *                       in the banner, never swallowed.
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, the runtime parsers, and the DOM are the real
 * ones.
 */

const mocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  evaluate: vi.fn(),
  quantiles: vi.fn(),
  sample: vi.fn(),
  summary: vi.fn(),
  diagnostics: vi.fn(),
}));

vi.mock("@/services/ml/distributions", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/distributions")>();
  return {
    ...actual,
    distributionsApi: {
      ...actual.distributionsApi,
      catalog: mocks.catalog,
      evaluate: mocks.evaluate,
      quantiles: mocks.quantiles,
      sample: mocks.sample,
      summary: mocks.summary,
      diagnostics: mocks.diagnostics,
    },
  };
});

const CATALOG: DistributionCatalogView = {
  kinds: [
    "normal", "student_t", "chi_square", "f", "uniform", "exponential",
    "lognormal", "binomial", "poisson",
  ],
  continuous: [
    "normal", "student_t", "chi_square", "f", "uniform", "exponential",
    "lognormal",
  ],
  discrete: ["binomial", "poisson"],
  specs: {
    normal: {
      kind: "normal",
      family: "continuous",
      parameters: { mu: "the mean", sigma: "the standard deviation" },
      units: "plain units: mu carries the unit",
    },
    poisson: {
      kind: "poisson",
      family: "discrete",
      parameters: { mu: "the rate lambda" },
      units: "a COUNT of events per interval",
    },
    student_t: {
      kind: "student_t",
      family: "continuous",
      parameters: { df: "degrees of freedom" },
      units: "plain units; heavy tails",
    },
    chi_square: {
      kind: "chi_square",
      family: "continuous",
      parameters: { df: "degrees of freedom" },
      units: "squared units",
    },
    f: {
      kind: "f",
      family: "continuous",
      parameters: { dfn: "numerator df", dfd: "denominator df" },
      units: "a ratio, unitless",
    },
    uniform: {
      kind: "uniform",
      family: "continuous",
      parameters: { loc: "the lower bound", scale: "the width" },
      units: "plain units over [loc, loc+scale]",
    },
    exponential: {
      kind: "exponential",
      family: "continuous",
      parameters: { scale: "the mean waiting time" },
      units: "time-like units",
    },
    lognormal: {
      kind: "lognormal",
      family: "continuous",
      parameters: { mu: "the log-mean", sigma: "the log-std" },
      units: "multiplicative scale",
    },
    binomial: {
      kind: "binomial",
      family: "discrete",
      parameters: { n: "the trials", p: "the success probability" },
      units: "a COUNT of successes",
    },
  },
};

function evalView(over: Partial<DistributionEvaluateView> = {}): DistributionEvaluateView {
  return {
    kind: "normal",
    family: "continuous",
    measure: "density",
    units: "plain units: mu carries the unit",
    values: [0.242, 0.3989],
    cdf_values: [0.3085, 0.5],
    support: [-Infinity, Infinity],
    ...over,
  };
}

function summaryView(over: Partial<DistributionSummaryView> = {}): DistributionSummaryView {
  return {
    kind: "normal",
    mean: 0,
    variance: 1,
    std: 1,
    skewness: 0,
    excess_kurtosis: 0,
    median: 0,
    support: [-Infinity, Infinity],
    ...over,
  };
}

function sampleView(over: Partial<DistributionSampleView> = {}): DistributionSampleView {
  return {
    kind: "normal",
    values: [0.1, -0.2, 0.35, 0.5, 1.2, -0.9, 0.05, 0.6],
    size: 8,
    seed: 0,
    population_mean: 0,
    population_std: 1,
    ...over,
  };
}

function diagView(over: Partial<DistributionDiagnosticsView> = {}): DistributionDiagnosticsView {
  return {
    kind: "normal",
    n: 8,
    sample_mean: 0.2125,
    sample_std: 0.6683,
    population_mean: 0,
    population_std: 1,
    test: {
      name: "kolmogorov-smirnov",
      statistic: 0.2041,
      p_value: 0.8792,
      verdict: "consistent",
    },
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.catalog.mockResolvedValue(CATALOG);
});

describe("DistributionsLane", () => {
  it("renders the nine-family catalog grouped by family with the units statement", async () => {
    render(<DistributionsLane />);
    const select = await screen.findByLabelText("Distribution kind");
    const options = Array.from(select.querySelectorAll("option")).map(
      (option) => option.textContent,
    );
    // the optgroups order within themselves; the SET is the contract
    expect([...options].sort()).toEqual([...CATALOG.kinds].sort());
    expect(
      select.querySelector("optgroup[label='Continuous (density)']"),
    ).not.toBeNull();
    expect(
      select.querySelector("optgroup[label='Discrete (probability mass)']"),
    ).not.toBeNull();
    // the units statement paints (item 78)
    expect(
      screen.getByText(/plain units: mu carries the unit/),
    ).toBeInTheDocument();
    // the parameter inputs follow the selected kind
    expect(screen.getByLabelText("normal parameter mu")).toHaveValue("0");
    expect(screen.getByLabelText("normal parameter sigma")).toHaveValue("1");
  });

  it("paints the density column for a continuous family and the mass column for a discrete one", async () => {
    const user = userEvent.setup();
    // the continuous table: the density column header rides the
    // evaluation answer's family
    mocks.evaluate.mockResolvedValue(evalView());
    mocks.summary.mockResolvedValue(summaryView());
    render(<DistributionsLane />);
    await screen.findByLabelText("Distribution kind");
    // the static badge paints before any evaluation runs
    expect(screen.getByText("continuous · PDF")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => {
      expect(
        screen.getByText(/f\(x\)\s*\(density\)/),
      ).toBeInTheDocument();
    });
    // switch to the discrete family: the badge + the mass header
    await user.selectOptions(
      screen.getByLabelText("Distribution kind"),
      "poisson",
    );
    expect(screen.getByText("discrete · PMF")).toBeInTheDocument();
    // the parameter inputs reset to the poisson's own
    expect(screen.getByLabelText("poisson parameter mu")).toBeInTheDocument();
    mocks.evaluate.mockResolvedValue(
      evalView({
        kind: "poisson",
        family: "discrete",
        measure: "mass",
        units: "a COUNT of events per interval",
        values: [0.0498, 0.1494],
        cdf_values: [0.0498, 0.1991],
        support: [0, Infinity],
      }),
    );
    await user.click(screen.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => {
      expect(screen.getByText("P(X = x)")).toBeInTheDocument();
    });
  });

  it("renders the evaluation table and the honest not-defined moments", async () => {
    const user = userEvent.setup();
    mocks.evaluate.mockResolvedValue(evalView());
    mocks.summary.mockResolvedValue(
      summaryView({ mean: null, std: null, median: null }),
    );
    render(<DistributionsLane />);
    await screen.findByLabelText("Distribution kind");
    await user.clear(screen.getByLabelText("Evaluation points"));
    await user.type(screen.getByLabelText("Evaluation points"), "-0.5, 0");
    await user.click(screen.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => {
      expect(screen.getByText("0.3989")).toBeInTheDocument();
    });
    expect(mocks.evaluate).toHaveBeenCalledWith(
      "normal",
      { mu: 0, sigma: 1 },
      [-0.5, 0],
    );
    // the honest missing moments render as "not defined", never 0
    expect(
      screen.getByText(/mean not defined, std not defined/),
    ).toBeInTheDocument();
  });

  it("renders the PPF quantile pairs", async () => {
    const user = userEvent.setup();
    mocks.quantiles.mockResolvedValue({
      kind: "normal",
      values: [6.0801, 10.0, 13.9199],
    } satisfies DistributionQuantilesView);
    render(<DistributionsLane />);
    await screen.findByLabelText("Distribution kind");
    await user.click(screen.getByRole("button", { name: "Quantiles" }));
    await waitFor(() => {
      expect(screen.getByText(/q\(0\.5\) = 10\.0000/)).toBeInTheDocument();
    });
    expect(mocks.quantiles).toHaveBeenCalledWith(
      "normal",
      { mu: 0, sigma: 1 },
      [0.025, 0.5, 0.975],
    );
  });

  it("renders the seeded sample with its moment comparison and GOF verdict", async () => {
    const user = userEvent.setup();
    mocks.sample.mockResolvedValue(sampleView());
    mocks.diagnostics.mockResolvedValue(diagView());
    render(<DistributionsLane />);
    await screen.findByLabelText("Distribution kind");
    await user.click(screen.getByRole("button", { name: "Draw sample" }));
    await waitFor(() => {
      expect(
        screen.getByText(/Goodness of fit — kolmogorov-smirnov/),
      ).toBeInTheDocument();
    });
    const calls = mocks.sample.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[calls.length - 1]).toEqual([
      "normal",
      { mu: 0, sigma: 1 },
      200,
      0,
    ]);
    expect(screen.getByText(/Sample mean 0\.2125/)).toBeInTheDocument();
    expect(
      screen.getByText(/verdict consistent/),
    ).toBeInTheDocument();
  });

  it("surfaces the backend 422 verbatim in the banner", async () => {
    const user = userEvent.setup();
    mocks.evaluate.mockRejectedValue(
      new Error("normal.sigma must be positive, got -1"),
    );
    render(<DistributionsLane />);
    await screen.findByLabelText("Distribution kind");
    await user.clear(screen.getByLabelText("normal parameter sigma"));
    await user.type(screen.getByLabelText("normal parameter sigma"), "-1");
    await user.click(screen.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => {
      expect(
        screen.getByRole("alert"),
      ).toHaveTextContent("normal.sigma must be positive, got -1");
    });
  });

  it("refuses a non-numeric evaluation point list locally (no request fired)", async () => {
    const user = userEvent.setup();
    render(<DistributionsLane />);
    await screen.findByLabelText("Distribution kind");
    await user.clear(screen.getByLabelText("Evaluation points"));
    await user.type(screen.getByLabelText("Evaluation points"), "abc, , x");
    await user.click(screen.getByRole("button", { name: "Evaluate" }));
    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Provide at least one finite evaluation point.");
    expect(mocks.evaluate).not.toHaveBeenCalled();
  });
});

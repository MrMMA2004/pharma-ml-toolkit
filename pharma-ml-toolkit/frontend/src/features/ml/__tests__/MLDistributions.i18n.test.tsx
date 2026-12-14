import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DistributionsLane } from "@/features/ml/DistributionsLane";
import {
  type DistributionCatalogView,
  type DistributionDiagnosticsView,
  type DistributionEvaluateView,
  type DistributionQuantilesView,
  type DistributionSampleView,
  type DistributionSummaryView,
} from "@/services/ml/distributions";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r532 — the ML page-body's statistical Distributions
 * lane, the thirty-rounds firing continuing) — the lane rides the live
 * locale through the new ``mlDistributions`` branch (the
 * FeatureChips precedent: the component itself binds the dictionary,
 * so the standalone render IS the page's lane): the card title with
 * its two-slot description, the optgroup labels, the item-78 badge
 * with the units lead, the gating pointers, the busy labels, the
 * sr-only caption with the item-78 measure words, and the moments/
 * sample/goodness-of-fit templates localize. Every VALUE, the math
 * column headers (x, CDF P(X ≤ x), P(X = x), f(x)  (density)), the
 * q(·) quantile line, and the honest-null phrases ("not defined",
 * "n/a", "no statistic") stay machine verbatim; the machine tokens
 * stay Latin inside the Persian prose. Services are mocked at the
 * network/service boundary only; the component and its DOM are the
 * real ones.
 */

const distributionsMocks = vi.hoisted(() => ({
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
      catalog: distributionsMocks.catalog,
      evaluate: distributionsMocks.evaluate,
      quantiles: distributionsMocks.quantiles,
      sample: distributionsMocks.sample,
      summary: distributionsMocks.summary,
      diagnostics: distributionsMocks.diagnostics,
    },
  };
});

// one continuous + one discrete family so both item-78 sides render;
// the spec parameter rules and units are the backend's own machine text
const CATALOG = {
  kinds: ["normal", "binomial"],
  continuous: ["normal"],
  discrete: ["binomial"],
  specs: {
    normal: {
      kind: "normal",
      family: "continuous",
      parameters: { mu: "the location", sigma: "the scale (must be > 0)" },
      units: "probability per unit",
    },
    binomial: {
      kind: "binomial",
      family: "discrete",
      parameters: { n: "the trial count", p: "the success probability" },
      units: "probability per count",
    },
  },
} as unknown as DistributionCatalogView;

const EVALUATE_NORMAL = {
  kind: "normal",
  family: "continuous",
  measure: "density",
  units: "probability per unit",
  values: [0.242, 0.3989, 0.2419],
  cdf_values: [0.1587, 0.5, 0.8413],
  support: [],
} as unknown as DistributionEvaluateView;

const EVALUATE_BINOMIAL = {
  kind: "binomial",
  family: "discrete",
  measure: "mass",
  units: "probability per count",
  values: [0.125, 0.375, 0.125],
  cdf_values: [0.125, 0.5, 0.875],
  support: [],
} as unknown as DistributionEvaluateView;

// skewness null exercises the honest-moment "not defined" render
const SUMMARY = {
  kind: "normal",
  mean: 0,
  variance: 1,
  std: 1,
  skewness: null,
  excess_kurtosis: 0,
  median: 0,
  support: [],
} as unknown as DistributionSummaryView;

const QUANTILES = {
  kind: "normal",
  values: [-1.96, 0, 1.96],
} as unknown as DistributionQuantilesView;

// 14 draws: the first 12 render, the clipped tail keeps its ", …"
const SAMPLE = {
  kind: "normal",
  values: [
    -0.53, 0.21, 1.05, -1.32, 0.44, -0.02, 0.87, -0.65, 0.33, -1.11, 0.58,
    0.09, 0.71, -0.28,
  ],
  size: 200,
  seed: 0,
  population_mean: 0,
  population_std: 1,
} as unknown as DistributionSampleView;

const DIAGNOSTICS = {
  kind: "normal",
  n: 200,
  sample_mean: -0.0136,
  sample_std: 0.9785,
  population_mean: 0,
  population_std: 1,
  test: {
    name: "shapiro",
    statistic: 0.9938,
    p_value: 0.7146,
    verdict: "ok",
    reason: "sample consistent with the family",
  },
} as unknown as DistributionDiagnosticsView;

beforeEach(() => {
  vi.clearAllMocks();
  distributionsMocks.catalog.mockReset();
  distributionsMocks.evaluate.mockReset();
  distributionsMocks.quantiles.mockReset();
  distributionsMocks.sample.mockReset();
  distributionsMocks.summary.mockReset();
  distributionsMocks.diagnostics.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML statistical Distributions lane under the live locale (phase 6 r532)", () => {
  it("renders the lane chrome from the dictionary with the machine rows standing", async () => {
    // the busy label: the pending evaluate keeps the button busy and
    // disabled until unmount
    distributionsMocks.catalog.mockResolvedValue(CATALOG);
    distributionsMocks.evaluate.mockImplementation(
      () => new Promise<DistributionEvaluateView>(() => {}),
    );
    const busy = render(<DistributionsLane />);
    await screen.findByRole("option", { name: "normal" });
    await userEvent.click(
      screen.getByRole("button", { name: en.mlDistributions.evaluateButton }),
    );
    expect(
      screen.getByRole("button", { name: en.mlDistributions.evaluatingLabel }),
    ).toBeDisabled();
    busy.unmount();

    // the resolved drive: the chrome, the evaluation table, the
    // honest-moment summary, the seeded sample and the GoF verdict
    distributionsMocks.evaluate.mockReset().mockResolvedValue(EVALUATE_NORMAL);
    distributionsMocks.summary.mockResolvedValue(SUMMARY);
    distributionsMocks.sample.mockResolvedValue(SAMPLE);
    distributionsMocks.diagnostics.mockResolvedValue(DIAGNOSTICS);
    render(<DistributionsLane />);
    await screen.findByRole("option", { name: "normal" });

    // the header rides the branch (English = verbatim) with the two
    // machine counts riding the slots; the optgroups ride it too
    expect(screen.getByText(en.mlDistributions.title)).toBeInTheDocument();
    expect(
      screen.getByText(
        "The nine scipy-backed families (part25 Phase 13): 1 continuous densities + 1 discrete masses — the PDF/PMF + CDF, the PPF quantiles, seeded sampling and the goodness-of-fit diagnostics, each against the real backend.",
      ),
    ).toBeInTheDocument();
    expect(
      document.querySelector(
        `optgroup[label="${en.mlDistributions.continuousGroupLabel}"]`,
      ),
    ).not.toBeNull();
    expect(
      document.querySelector(
        `optgroup[label="${en.mlDistributions.discreteGroupLabel}"]`,
      ),
    ).not.toBeNull();

    // the item-78 continuous chrome: the badge, the units lead, and
    // the parameter rules (machine)
    expect(
      screen.getByText(en.mlDistributions.familyBadgeContinuous),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/— units\/scale: probability per unit/),
    ).toBeInTheDocument();
    expect(screen.getByText("the location")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: en.mlDistributions.evaluateButton }),
    );
    // the sr-only caption carries the item-78 measure word; the math
    // column headers and the density/CDF cells stay machine
    expect(
      await screen.findByText(
        "The density and the CDF at the evaluation points",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "CDF P(X ≤ x)" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/f\(x\)\s+\(density\)/)).toBeInTheDocument();
    expect(screen.getByText("0.1587")).toBeInTheDocument();
    expect(screen.getByText("0.8413")).toBeInTheDocument();
    expect(
      screen.getByText(
        'Moments — mean 0.0000, std 1.0000, median 0.0000, skew not defined, excess kurtosis 0.0000 (a missing moment is "not defined", never fabricated)',
      ),
    ).toBeInTheDocument();

    // the seeded sample: the report lines ride the templates, every
    // VALUE machine (including the clipped ", …" tail)
    await userEvent.click(
      screen.getByRole("button", { name: en.mlDistributions.sampleButton }),
    );
    expect(
      await screen.findByText(
        "n 200 · seed 0 · first 12: -0.53, 0.21, 1.05, -1.32, 0.44, -0.02, 0.87, -0.65, 0.33, -1.11, 0.58, 0.09, …",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Sample mean -0.0136 (population 0.0000) · sample std 0.9785 (population 1.0000)",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Goodness of fit — shapiro: 0.9938, p 0.7146, verdict ok (sample consistent with the family)",
      ),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens and the machine rows survive", async () => {
    distributionsMocks.catalog.mockResolvedValue(CATALOG);
    distributionsMocks.evaluate.mockResolvedValue(EVALUATE_NORMAL);
    distributionsMocks.summary.mockResolvedValue(SUMMARY);
    render(<DistributionsLane />);
    await screen.findByRole("option", { name: "normal" });
    await userEvent.click(
      screen.getByRole("button", { name: en.mlDistributions.evaluateButton }),
    );
    expect(
      await screen.findByText(/Moments — mean 0\.0000/),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch
    expect(screen.getByText(fa.mlDistributions.title)).toBeInTheDocument();
    expect(screen.queryByText(en.mlDistributions.title)).not.toBeInTheDocument();
    expect(
      screen.getByText(/نه خانوادهٔ پشتیبانی‌شده توسطِ scipy/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mlDistributions.familyBadgeContinuous),
    ).toBeInTheDocument();
    expect(
      document.querySelector(
        `optgroup[label="${fa.mlDistributions.continuousGroupLabel}"]`,
      ),
    ).not.toBeNull();
    expect(
      screen.getByText("چگالی و CDF در نقطه‌های ارزیابی"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("The density and the CDF at the evaluation points"),
    ).not.toBeInTheDocument();

    // the moments line re-renders Persian with the machine null state
    // and the measured cells surviving verbatim
    expect(screen.getByText(/گشتاورها — میانگین 0\.0000/)).toBeInTheDocument();
    expect(
      screen.getByText(/گشتاورِ غایب "not defined" است/),
    ).toBeInTheDocument();
    expect(screen.getByText("0.1587")).toBeInTheDocument();
    // the kind option tokens stay machine (Latin) under Persian
    expect(screen.getByRole("option", { name: "normal" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlDistributions.evaluateButton }),
    ).toBeInTheDocument();
  });

  it("the gating pointers and the request vocabulary ride the branch; the catalog failure surfaces verbatim", async () => {
    // the catalog failure: the machine error rides the template slot
    distributionsMocks.catalog.mockRejectedValue(
      new Error("network unreachable"),
    );
    const failed = render(<DistributionsLane />);
    expect(await failed.findByRole("alert")).toHaveTextContent(
      "The distribution catalog failed to load: network unreachable",
    );
    failed.unmount();

    // the empty points line: the English gating pointer fires, no
    // request leaves
    distributionsMocks.catalog.mockResolvedValue(CATALOG);
    const gated = render(<DistributionsLane />);
    await screen.findByRole("option", { name: "normal" });
    await userEvent.clear(screen.getByLabelText("Evaluation points"));
    await userEvent.click(
      screen.getByRole("button", { name: en.mlDistributions.evaluateButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      en.mlDistributions.needPointsError,
    );
    expect(distributionsMocks.evaluate).not.toHaveBeenCalled();
    gated.unmount();

    // the invalid size gate: the pointer fires, the sample never fires
    const sized = render(<DistributionsLane />);
    await screen.findByRole("option", { name: "normal" });
    await userEvent.clear(screen.getByLabelText("Sample size"));
    await userEvent.type(screen.getByLabelText("Sample size"), "1");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlDistributions.sampleButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      en.mlDistributions.sizeError,
    );
    expect(distributionsMocks.sample).not.toHaveBeenCalled();
    sized.unmount();

    // under Persian: the gating pointer rides the branch on the
    // re-click, and the request the service receives stays machine
    getSettingsStore().update({ language: "fa" });
    const persian = render(<DistributionsLane />);
    await screen.findByRole("option", { name: "normal" });
    await userEvent.clear(screen.getByLabelText(fa.mlDistributions.pointsLabel));
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlDistributions.evaluateButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /حداقل یک نقطهٔ/,
    );
    persian.unmount();

    // the good request: the kind token, the parameter values and the
    // machine points
    distributionsMocks.evaluate.mockResolvedValue(EVALUATE_NORMAL);
    distributionsMocks.summary.mockResolvedValue(SUMMARY);
    render(<DistributionsLane />);
    await screen.findByRole("option", { name: "normal" });
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlDistributions.evaluateButton }),
    );
    await waitFor(() => {
      expect(distributionsMocks.evaluate).toHaveBeenCalledTimes(1);
    });
    expect(distributionsMocks.evaluate.mock.calls[0]).toEqual([
      "normal",
      { mu: 0, sigma: 1 },
      [-1, 0, 1],
    ]);
  });

  it("renders the seeded sample, the diagnostics and the quantiles in Persian from the start with the machine rows standing", async () => {
    getSettingsStore().update({ language: "fa" });
    distributionsMocks.catalog.mockResolvedValue(CATALOG);
    distributionsMocks.sample.mockResolvedValue(SAMPLE);
    distributionsMocks.diagnostics.mockResolvedValue(DIAGNOSTICS);
    distributionsMocks.quantiles.mockResolvedValue(QUANTILES);
    render(<DistributionsLane />);

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(screen.getByText(fa.mlDistributions.title)).toBeInTheDocument();
    expect(screen.queryByText(en.mlDistributions.title)).not.toBeInTheDocument();
    // the kind option tokens stay machine (Latin) under Persian
    expect(
      await screen.findByRole("option", { name: "normal" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "binomial" })).toBeInTheDocument();

    // the seeded sample: the sample line, the sample-vs-population
    // moments and the GoF verdict ride the Persian templates with the
    // machine draws, shapiro tokens, verdict vocabulary and reason
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlDistributions.sampleButton }),
    );
    expect(
      await screen.findByText(/n 200 · بذر 0 · نخستینِ ۱۲: -0\.53/),
    ).toBeInTheDocument();
    expect(screen.getByText(/0\.09, …/)).toBeInTheDocument();
    expect(
      screen.getByText(/میانگینِ نمونه -0\.0136 \(جامعه 0\.0000\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/برازشِ خوبی — shapiro: 0\.9938، p 0\.7146، حکمِ ok/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/\(sample consistent with the family\)/),
    ).toBeInTheDocument();

    // the quantile round trip: the q(·) = … line stays machine (the
    // joined string's own triple-space separators are part of the byte
    // identity, so the raw-text matcher options keep the exact form —
    // the default node-side whitespace collapse would never equal a
    // needle that itself carries the runs of spaces)
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlDistributions.quantilesButton }),
    );
    expect(
      await screen.findByText(
        "q(0.025) = -1.9600   ·   q(0.5) = 0.0000   ·   q(0.975) = 1.9600",
        { trim: false, collapseWhitespace: false },
      ),
    ).toBeInTheDocument();
  });

  it("the item-78 discrete family: the binomial switch repaints the badge, the measure word and the machine parameter rules", async () => {
    distributionsMocks.catalog.mockResolvedValue(CATALOG);
    distributionsMocks.evaluate.mockResolvedValue(EVALUATE_BINOMIAL);
    distributionsMocks.summary.mockResolvedValue(SUMMARY);
    render(<DistributionsLane />);
    await screen.findByRole("option", { name: "normal" });

    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Distribution kind" }),
      "binomial",
    );

    // the discrete repaint: the badge, the units lead, and the
    // parameter keys with their backend rules (machine)
    expect(
      screen.getByText(en.mlDistributions.familyBadgeDiscrete),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/— units\/scale: probability per count/),
    ).toBeInTheDocument();
    expect(screen.getByText("the trial count")).toBeInTheDocument();
    expect(screen.getByText("the success probability")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: en.mlDistributions.evaluateButton }),
    );

    // the sr-only caption carries the item-78 measure word; the value
    // column header stays the machine math notation
    expect(
      await screen.findByText(
        "The probability mass and the CDF at the evaluation points",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/P\(X = x\)/)).toBeInTheDocument();

    // the request the service receives: the kind token, the reset
    // parameter values and the machine points
    await waitFor(() => {
      expect(distributionsMocks.evaluate).toHaveBeenCalledTimes(1);
    });
    expect(distributionsMocks.evaluate.mock.calls[0]).toEqual([
      "binomial",
      { n: 1, p: 0.5 },
      [-1, 0, 1],
    ]);
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlDistributions).sort()).toEqual(
      Object.keys(en.mlDistributions).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlDistributions.title).toBe("Statistical Distributions");
    expect(en.mlDistributions.headerNoteTemplate).toBe(
      "The nine scipy-backed families (part25 Phase 13): {0} continuous densities + {1} discrete masses — the PDF/PMF + CDF, the PPF quantiles, seeded sampling and the goodness-of-fit diagnostics, each against the real backend.",
    );
    expect(en.mlDistributions.momentsTemplate).toBe(
      'Moments — mean {0}, std {1}, median {2}, skew {3}, excess kurtosis {4} (a missing moment is "not defined", never fabricated)',
    );
    expect(en.mlDistributions.goodnessOfFitTemplate).toBe(
      "Goodness of fit — {0}: {1}, p {2}, verdict {3}",
    );
    expect(en.mlDistributions.familyBadgeDiscrete).toBe("discrete · PMF");

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlDistributions.headerNoteTemplate).toContain("PDF/PMF");
    expect(fa.mlDistributions.captionTemplate).toContain("CDF");
    expect(fa.mlDistributions.probabilitiesLabel).toContain("PPF");
    expect(fa.mlDistributions.momentsTemplate).toContain('"not defined"');
    expect(fa.mlDistributions.needProbsError).toContain("[0, 1]");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlDistributions)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});

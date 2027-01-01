import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FeatureSelectionLane } from "@/features/ml/FeatureSelectionLane";
import type { DatasetView } from "@/services/datasets/client";
import type { TopKReportView } from "@/services/ml/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r535 — the ML page's Feature Selection annex lane,
 * the thirty-rounds firing continuing) — the lane rides the live locale
 * through the new ``mlFeatureSelection`` branch (the mlUnsupervised
 * precedent: the component itself binds the dictionary, so the
 * standalone render IS the page's lane): the card title with its policy
 * note, the method options' prose halves, the cv control's prose half,
 * the run button with its busy label, the client-side gating pointers,
 * the report lead's template with its two scope phrases, the frequency
 * table's headers, the never-fallback, and the no-predictive-relevance
 * honesty claim localize. Every VALUE stays machine — the selected
 * column names, the per-fold sets, the 5/5-style counts, the variance
 * scores, the host's own selection note and fewer-than-k reason
 * rendered verbatim; the request vocabulary (f_classif / mutual_info /
 * variance / redundancy, k, cv, the — method · k · cv · engine echo
 * tail) stays machine, Latin inside the Persian prose. The ml service is
 * mocked at the network boundary only; the component and its DOM are
 * the real ones.
 */

const featureSelectionMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      featureSelection: featureSelectionMock,
    },
  };
});

// the Top-K round-trip fixtures carry exactly the fields the rendered
// report reads (the supervised f_classif shape and the unsupervised
// redundancy shape with its honest fewer-than-k reason)
const DATASET: DatasetView = {
  dataset_id: "ds-test", name: "descriptors.csv", shape: [163, 8],
  columns: ["molwt", "logp", "tpsa"], feature_names: ["molwt", "logp", "tpsa"],
} as unknown as DatasetView;

const SUPERVISED_REPORT = {
  method: "f_classif",
  k: 2,
  cv: 5,
  randomState: null,
  featureIds: ["molwt", "logp", "tpsa"],
  engineVersion: "1.2.291",
  datasetId: "ds-test",
  perFold: [
    {
      fold: 0,
      selected: ["molwt", "logp"],
      scores: { molwt: 12.1, logp: 8.2, tpsa: 1.1 },
    },
  ],
  frequency: [
    { feature: "molwt", foldsSelected: 5 },
    { feature: "logp", foldsSelected: 5 },
    { feature: "tpsa", foldsSelected: 0 },
  ],
  selectedColumns: ["molwt", "logp"],
  claimsPredictiveRelevance: true,
  selectionNote:
    "supervised scores are fit inside each CV fold (never on the full dataset); selected_columns lists the features chosen in EVERY fold",
  scores: null,
  fewerThanKReason: null,
} as unknown as TopKReportView;

const REDUNDANCY_REPORT = {
  method: "redundancy",
  k: 3,
  cv: null,
  randomState: null,
  featureIds: ["a", "b", "c"],
  engineVersion: "1.2.291",
  datasetId: "ds-test",
  perFold: [],
  frequency: [
    { feature: "a", foldsSelected: 0 },
    { feature: "b", foldsSelected: 0 },
  ],
  selectedColumns: ["a", "b"],
  claimsPredictiveRelevance: false,
  selectionNote:
    "unsupervised variance-ranked greedy correlation pruning (|r| >= 0.95 counts as a copy) — NO predictive relevance is claimed",
  scores: { a: 3.2, b: 1.1 },
  fewerThanKReason:
    "redundancy pruning returned 2 < k=3: the remaining candidates are correlated copies of selected features (an honest count, not an error)",
} as unknown as TopKReportView;

beforeEach(() => {
  featureSelectionMock.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML Feature Selection lane under the live locale (phase 6, r535)", () => {
  it("renders the lane chrome from the dictionary with the machine rows standing", async () => {
    featureSelectionMock.mockResolvedValue({
      mode: "sync",
      report: SUPERVISED_REPORT,
    });
    render(<FeatureSelectionLane selected={DATASET} />);

    // the header + controls ride the branch (English = verbatim)
    expect(screen.getByText(en.mlFeatureSelection.title)).toBeInTheDocument();
    expect(screen.getByText(en.mlFeatureSelection.headerNote)).toBeInTheDocument();
    expect(screen.getByText(en.mlFeatureSelection.methodLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlFeatureSelection.cvLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlFeatureSelection.runButton }),
    ).toBeInTheDocument();
    // the method option labels ride the branch with the machine family
    // names standing (the request vocabulary verbatim)
    expect(
      screen.getByRole("option", {
        name: en.mlFeatureSelection.methodOptionFClassif,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", {
        name: en.mlFeatureSelection.methodOptionRedundancy,
      }),
    ).toBeInTheDocument();

    // the click drive: the sync report lands with the machine rows
    await userEvent.click(
      screen.getByRole("button", { name: en.mlFeatureSelection.runButton }),
    );
    expect(
      await screen.findByText(/2 column\(s\) selected in every fold/),
    ).toBeInTheDocument();
    // the request-echo tail stays machine (the vocabulary verbatim —
    // the method name rides its own font-mono span, the count the lead's)
    expect(screen.getByText("f_classif")).toBeInTheDocument();
    expect(
      screen.getByText(/— method · k 2 · cv 5 · engine 1\.2\.291/),
    ).toBeInTheDocument();
    // the selected columns render both as chips and in the table; the
    // every-fold counts ride the machine cells
    expect(screen.getAllByText("molwt").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("5/5").length).toBe(2);
    expect(screen.getByText("0/5")).toBeInTheDocument();
    // tpsa never made a fold: the never-fallback rides the branch
    expect(screen.getByText(en.mlFeatureSelection.neverSelected)).toBeInTheDocument();
    // the host's own selection note rides verbatim, never localized
    expect(screen.getByText(/fit inside each CV fold/)).toBeInTheDocument();
  });

  it("paints the busy label while the sync selection runs, then the report lands", async () => {
    let release:
      | ((value: { mode: "sync"; report: TopKReportView }) => void)
      | undefined;
    featureSelectionMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    render(<FeatureSelectionLane selected={DATASET} />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlFeatureSelection.runButton }),
    );
    const busyButton = await screen.findByRole("button", {
      name: en.mlFeatureSelection.selectingLabel,
    });
    expect(busyButton).toBeDisabled();
    expect(featureSelectionMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      release?.({ mode: "sync", report: SUPERVISED_REPORT });
    });
    expect(
      await screen.findByText(/2 column\(s\) selected in every fold/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlFeatureSelection.runButton }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens and the machine rows survive", async () => {
    featureSelectionMock.mockResolvedValue({
      mode: "sync",
      report: SUPERVISED_REPORT,
    });
    render(<FeatureSelectionLane selected={DATASET} />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlFeatureSelection.runButton }),
    );
    expect(
      await screen.findByText(/2 column\(s\) selected in every fold/),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch
    expect(screen.getByText(fa.mlFeatureSelection.title)).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlFeatureSelection.title),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("option", {
        name: fa.mlFeatureSelection.methodOptionFClassif,
      }),
    ).toBeInTheDocument();

    // the report lead rides the Persian template with the machine count
    // standing; the echo tail and the machine rows survive verbatim
    expect(
      screen.getByText(/2 ستون در همهٔ foldها برگزیده شد/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/— method · k 2 · cv 5 · engine 1\.2\.291/),
    ).toBeInTheDocument();
    expect(screen.getAllByText("5/5").length).toBe(2);
    expect(screen.getByText(/fit inside each CV fold/)).toBeInTheDocument();
    // the never-fallback rides the Persian branch
    expect(screen.getByText(fa.mlFeatureSelection.neverSelected)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlFeatureSelection.runButton }),
    ).toBeInTheDocument();
  });

  it("the gating pointers and the request vocabulary ride the branch; the request stays machine", async () => {
    // the client-side k bound: the English pointer fires, no request leaves
    const kGated = render(<FeatureSelectionLane selected={DATASET} />);
    await userEvent.clear(screen.getByLabelText("The top-k bound"));
    await userEvent.type(screen.getByLabelText("The top-k bound"), "0");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlFeatureSelection.runButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      en.mlFeatureSelection.kInvalid,
    );
    expect(featureSelectionMock).not.toHaveBeenCalled();
    kGated.unmount();

    // the cv bound rides the same pointer family
    const cvGated = render(<FeatureSelectionLane selected={DATASET} />);
    await userEvent.clear(
      screen.getByLabelText("The cross-validation fold count"),
    );
    await userEvent.type(
      screen.getByLabelText("The cross-validation fold count"),
      "11",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.mlFeatureSelection.runButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      en.mlFeatureSelection.cvInvalid,
    );
    expect(featureSelectionMock).not.toHaveBeenCalled();
    cvGated.unmount();

    // the successful run's request body stays machine verbatim
    featureSelectionMock.mockResolvedValue({
      mode: "sync",
      report: SUPERVISED_REPORT,
    });
    const succeeded = render(<FeatureSelectionLane selected={DATASET} />);
    await userEvent.selectOptions(screen.getByLabelText("Execution mode"), "sync");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlFeatureSelection.runButton }),
    );
    await waitFor(() => {
      expect(featureSelectionMock).toHaveBeenCalledTimes(1);
    });
    expect(featureSelectionMock.mock.calls[0]?.[0]).toMatchObject({
      datasetId: "ds-test",
      k: 3,
      method: "f_classif",
      cv: 5,
      mode: "sync",
    });
    succeeded.unmount();

    // under Persian: the k pointer rides the branch on the re-click
    getSettingsStore().update({ language: "fa" });
    const persian = render(<FeatureSelectionLane selected={DATASET} />);
    await userEvent.clear(screen.getByLabelText(fa.mlFeatureSelection.topKAria));
    await userEvent.type(screen.getByLabelText(fa.mlFeatureSelection.topKAria), "0");
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlFeatureSelection.runButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/k باید/);
    expect(featureSelectionMock).toHaveBeenCalledTimes(1);
    persian.unmount();
  });

  it("the empty state rides the branch; the run stays gated", () => {
    const gated = render(<FeatureSelectionLane selected={null} />);
    expect(screen.getByText(en.mlFeatureSelection.emptyState)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlFeatureSelection.runButton }),
    ).toBeDisabled();
    expect(featureSelectionMock).not.toHaveBeenCalled();
    gated.unmount();

    getSettingsStore().update({ language: "fa" });
    render(<FeatureSelectionLane selected={null} />);
    expect(screen.getByText(fa.mlFeatureSelection.emptyState)).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlFeatureSelection.emptyState),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlFeatureSelection.runButton }),
    ).toBeDisabled();
  });

  it("renders the unsupervised report in Persian from the start: the honesty paint rides the branch, the host's own words stand", async () => {
    getSettingsStore().update({ language: "fa" });
    featureSelectionMock.mockResolvedValue({
      mode: "sync",
      report: REDUNDANCY_REPORT,
    });
    render(<FeatureSelectionLane selected={DATASET} />);

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(screen.getByText(fa.mlFeatureSelection.title)).toBeInTheDocument();
    expect(screen.queryByText(en.mlFeatureSelection.title)).not.toBeInTheDocument();

    // the redundancy round trip: the method select carries the Persian
    // option label with the machine family name standing
    await userEvent.selectOptions(
      screen.getByLabelText(fa.mlFeatureSelection.selectionMethodAria),
      "redundancy",
    );
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlFeatureSelection.runButton }),
    );
    // the report lead rides the full-frame scope phrase in Persian
    expect(
      await screen.findByText(/2 ستون در گذرِ قابِ کامل برگزیده شد/),
    ).toBeInTheDocument();
    // the lane's own no-predictive-relevance claim rides the branch
    expect(
      screen.getByText(fa.mlFeatureSelection.noPredictiveRelevance),
    ).toBeInTheDocument();
    // the score table's headers ride the Persian branch (no
    // per-fold column for the unsupervised family)
    for (const header of [
      fa.mlFeatureSelection.headerFeature,
      fa.mlFeatureSelection.headerMeanScore,
      fa.mlFeatureSelection.headerScoreSpread,
    ]) {
      expect(
        screen.getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }
    expect(
      screen.queryByRole("columnheader", {
        name: fa.mlFeatureSelection.headerPerFoldSets,
      }),
    ).not.toBeInTheDocument();
    // the host's own report and the honest fewer-than-k reason ride
    // verbatim, never localized; the variance scores stay machine
    expect(
      screen.getByText(/unsupervised variance-ranked greedy correlation pruning/),
    ).toBeInTheDocument();
    expect(screen.getByText(/redundancy pruning returned 2 < k=3/)).toBeInTheDocument();
    expect(screen.getByText("3.2000")).toBeInTheDocument();
    expect(screen.getByText("1.1000")).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlFeatureSelection).sort()).toEqual(
      Object.keys(en.mlFeatureSelection).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &rsquo; renders the apostrophe)
    expect(en.mlFeatureSelection.title).toBe(
      "Feature selection — the leakage-safe Top-K lane",
    );
    expect(en.mlFeatureSelection.methodOptionRedundancy).toBe(
      "redundancy (unsupervised, |r| pruning)",
    );
    expect(en.mlFeatureSelection.selectedCountTemplate).toBe(
      "{0} column(s) selected in {1}",
    );
    expect(en.mlFeatureSelection.kInvalid).toBe(
      "k must be a positive integer (the backend validates, never clamps)",
    );
    expect(en.mlFeatureSelection.cvInvalid).toBe(
      "cv must be an integer in [2, 10] (the route's own bound)",
    );
    expect(en.mlFeatureSelection.emptyState).toBe(
      "Select a dataset first — the selection runs over the registered frame’s numeric feature matrix.",
    );
    expect(en.mlFeatureSelection.noColumnSurvived).toBe(
      "No column survived every fold — the frequency table below shows each column’s own count.",
    );
    expect(en.mlFeatureSelection.noPredictiveRelevance).toBe(
      "No predictive relevance is claimed for this method — a high-variance or non-redundant feature is not an informative one.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlFeatureSelection.methodOptionFClassif).toContain("f_classif");
    expect(fa.mlFeatureSelection.methodOptionMutualInfo).toContain("mutual_info");
    expect(fa.mlFeatureSelection.methodOptionVariance).toContain("variance");
    expect(fa.mlFeatureSelection.methodOptionRedundancy).toContain("|r|");
    expect(fa.mlFeatureSelection.cvLabel).toContain("cv");
    expect(fa.mlFeatureSelection.kInvalid).toContain("k");
    expect(fa.mlFeatureSelection.cvInvalid).toContain("[2, 10]");
    expect(fa.mlFeatureSelection.selectedInEveryFold).toContain("fold");
    expect(fa.mlFeatureSelection.title).toContain("Top-K");
    expect(fa.mlFeatureSelection.headerNote).toContain("بر مجموعه‌دادهٔ ثبت‌شده");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlFeatureSelection)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});

/**
 * The part25 Phase-3 feature-selection lane's own contract (the r426
 * connect-up — POST /api/v1/ml/feature-selection's first SPA
 * consumer).
 *
 * The user flows under test (the ml service mocked at the network
 * boundary only; the lane and the DOM are real):
 *
 *   the sync report — the method/k/cv form rides the real request
 *                     body; the report renders the selected columns,
 *                     the frequency table and the fold-awareness note;
 *   the honesty     — an unsupervised method paints its
 *     paint          NO-predictive-relevance claim; the redundancy
 *                     fewer-than-k reason surfaces when present;
 *   the client-side — a non-numeric or non-positive k never leaves
 *     bounds         the browser; no dataset selected states the
 *                     honest next step;
 *   the 422         — the backend's typed refusal (a supervised
 *                     method without a target) surfaces verbatim.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const featureSelectionMock = vi.hoisted(() => vi.fn());
const projectFeaturesMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/ml/client", () => ({
  mlApi: { featureSelection: featureSelectionMock },
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { projectFeatures: projectFeaturesMock },
}));

import { FeatureSelectionLane } from "@/features/ml/FeatureSelectionLane";
import type { DatasetView } from "@/services/datasets/client";

const DATASET = {
  dataset_id: "ds-20250601-0001",
  name: "Walkthrough classification",
  sha256: "a".repeat(64),
  target: "activity",
  task: "classification",
} as unknown as DatasetView;

const DERIVED_DATASET = {
  dataset_id: "ds-derived-topk",
  name: "Walkthrough classification (Top-2 features)",
  sha256: "b".repeat(64),
  target: "activity",
  task: "classification",
  shape: [40, 3] as [number, number],
  feature_names: ["molwt", "logp"],
} as unknown as DatasetView;

const SUPERVISED_REPORT = {
  method: "f_classif",
  k: 2,
  cv: 5,
  randomState: null,
  featureIds: ["molwt", "logp", "tpsa"],
  engineVersion: "1.2.291",
  datasetId: "ds-20250601-0001",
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
};

const UNSUPERVISED_REPORT = {
  method: "redundancy",
  k: 3,
  cv: null,
  randomState: null,
  featureIds: ["a", "b", "c"],
  engineVersion: "1.2.291",
  datasetId: "ds-20250601-0001",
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
};

beforeEach(() => {
  featureSelectionMock.mockReset();
  projectFeaturesMock.mockReset();
});

describe("the FeatureSelectionLane (the leakage-safe Top-K lane)", () => {
  it("rides the real request body and renders the fold-aware report", async () => {
    featureSelectionMock.mockResolvedValue({
      mode: "sync",
      report: SUPERVISED_REPORT,
    });
    render(<FeatureSelectionLane selected={DATASET} />);

    await userEvent.clear(screen.getByLabelText("The top-k bound"));
    await userEvent.type(screen.getByLabelText("The top-k bound"), "2");
    await userEvent.click(
      screen.getByRole("button", { name: "Run the selection (sync)" }),
    );

    await waitFor(() => {
      expect(featureSelectionMock).toHaveBeenCalledWith({
        datasetId: "ds-20250601-0001",
        k: 2,
        method: "f_classif",
        cv: 5,
        mode: "sync",
      });
    });
    await waitFor(() => {
      expect(screen.getByText(/2 column\(s\) selected in every fold/)).toBeInTheDocument();
    });
    // the selected column renders both as its chip and in the frequency table
    expect(screen.getAllByText("molwt").length).toBeGreaterThanOrEqual(2);
    // both every-fold columns carry the 5/5 frequency
    expect(screen.getAllByText("5/5").length).toBe(2);
    expect(
      screen.getByText(/fit inside each CV fold/),
    ).toBeInTheDocument();
  });

  it("applies the exact every-fold feature set as a fresh provenance-bound dataset", async () => {
    const onDerivedDataset = vi.fn();
    const onResult = vi.fn();
    featureSelectionMock.mockResolvedValue({
      mode: "sync",
      report: SUPERVISED_REPORT,
    });
    projectFeaturesMock.mockResolvedValue({
      source_dataset_id: DATASET.dataset_id,
      source_sha256: DATASET.sha256,
      selected_columns: ["molwt", "logp"],
      dataset: DERIVED_DATASET,
      provenance: {
        kind: "feature-selected",
        source_dataset_sha256: DATASET.sha256,
        row_order_preserved: true,
      },
    });
    render(
      <FeatureSelectionLane
        selected={DATASET}
        onDerivedDataset={onDerivedDataset}
        onResult={onResult}
      />,
    );

    await userEvent.clear(screen.getByLabelText("The top-k bound"));
    await userEvent.type(screen.getByLabelText("The top-k bound"), "2");
    await userEvent.click(
      screen.getByRole("button", { name: "Run the selection (sync)" }),
    );
    await screen.findByText(/2 column\(s\) selected in every fold/);
    await userEvent.click(
      screen.getByRole("button", { name: "Create derived dataset" }),
    );

    await waitFor(() => {
      expect(projectFeaturesMock).toHaveBeenCalledWith({
        datasetId: "ds-20250601-0001",
        sourceSha256: "a".repeat(64),
        selectedColumns: ["molwt", "logp"],
        method: "f_classif",
        k: 2,
        cv: 5,
        randomState: null,
      });
    });
    expect(onDerivedDataset).toHaveBeenCalledWith(DERIVED_DATASET);
    expect(await screen.findByTestId("feature-selection-derived-dataset")).toBeInTheDocument();
    expect(screen.getByText("ds-derived-topk")).toBeInTheDocument();
    await waitFor(() => {
      expect(
        onResult.mock.calls.some((call) =>
          call[0]?.rows?.some(
            (row: Record<string, unknown>) =>
              row.section === "applied feature selection" &&
              row.dataset_id === "ds-derived-topk",
          ),
        ),
      ).toBe(true);
    });
  });

  it("paints the unsupervised honesty: no predictive relevance + the fewer-than-k reason", async () => {
    featureSelectionMock.mockResolvedValue({
      mode: "sync",
      report: UNSUPERVISED_REPORT,
    });
    render(<FeatureSelectionLane selected={DATASET} />);

    await userEvent.selectOptions(
      screen.getByLabelText("The selection method"),
      "redundancy",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Run the selection (sync)" }),
    );

    await waitFor(() => {
      expect(featureSelectionMock).toHaveBeenCalledWith(
        expect.objectContaining({ method: "redundancy", k: 5 }),
      );
    });
    await waitFor(() => {
      expect(screen.getByText(/No predictive relevance is claimed/)).toBeInTheDocument();
    });
    expect(screen.getByText(/redundancy pruning returned 2/)).toBeInTheDocument();
  });

  it("refuses a bad k client-side — the request never leaves the browser", async () => {
    render(<FeatureSelectionLane selected={DATASET} />);

    await userEvent.clear(screen.getByLabelText("The top-k bound"));
    await userEvent.type(screen.getByLabelText("The top-k bound"), "0");
    await userEvent.click(
      screen.getByRole("button", { name: "Run the selection (sync)" }),
    );

    expect(featureSelectionMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /k must be a positive integer/,
    );
  });

  it("states the honest next step when no dataset is selected", () => {
    render(<FeatureSelectionLane selected={null} />);
    expect(
      screen.getByText(/Select a dataset first/, { selector: "p" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Run the selection (sync)" }),
    ).toBeDisabled();
  });

  it("surfaces the backend's typed 422 (a supervised method without a target) verbatim", async () => {
    featureSelectionMock.mockRejectedValue(
      new Error(
        "API 422: method 'f_classif' is supervised and requires a target",
      ),
    );
    render(<FeatureSelectionLane selected={DATASET} />);

    await userEvent.click(
      screen.getByRole("button", { name: "Run the selection (sync)" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /supervised and requires a target/,
      );
    });
  });
});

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
 *                     method without a target) surfaces verbatim;
 *   the job lane     — a job-mode response is tracked, its completed
 *     (the r778     — result is fetched through REST, and cancellation
 *      union)          remains available while the job is active; the
 *                     apply lane keeps the provenance-bound sync base.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseTopKReport } from "@/services/ml/client";

const featureSelectionMock = vi.hoisted(() => vi.fn());
const projectFeaturesMock = vi.hoisted(() => vi.fn());
const { jobsResultMock, cancelJobMock, trackerState } = vi.hoisted(() => ({
  jobsResultMock: vi.fn(),
  cancelJobMock: vi.fn(),
  trackerState: { state: "COMPLETED" as string },
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: { ...actual.mlApi, featureSelection: featureSelectionMock },
  };
});
vi.mock("@/services/datasets/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/datasets/client")>();
  return {
    ...actual,
    datasetsApi: { ...actual.datasetsApi, projectFeatures: projectFeaturesMock },
  };
});
vi.mock("@/services/jobs/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/jobs/client")>();
  return { ...actual, jobsApi: { ...actual.jobsApi, result: jobsResultMock } };
});
vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === "job-top-k" ? {
      job_id: jobId,
      view: {
        job_id: jobId,
        operation: "ml.feature_selection",
        workspace: "ml",
        state: trackerState.state,
        created_at: "2026-12-30T00:00:00Z",
        started_at: "2026-12-30T00:00:01Z",
        completed_at: trackerState.state === "COMPLETED" ? "2026-12-30T00:00:02Z" : null,
        progress: trackerState.state === "COMPLETED" ? 100 : 42,
        stage: trackerState.state === "COMPLETED" ? "completed" : "ranking features",
        configuration: { dataset_id: "ds-20250601-0001" },
        cancellation: "none",
        error: null,
        result_ready: trackerState.state === "COMPLETED",
      },
      lastEvent: null,
      lastError: null,
    } : null,
    cancel: cancelJobMock,
    refresh: vi.fn(),
  }),
}));

import { FeatureSelectionLane } from "@/features/ml/FeatureSelectionLane";
import type { DatasetView } from "@/services/datasets/client";

const DATASET = {
  dataset_id: "ds-20250601-0001",
  name: "Walkthrough classification",
  sha256: "a".repeat(64),
  target: "activity",
  task: "classification",
  feature_names: ["molwt", "logp", "tpsa"],
  shape: [40, 4] as [number, number],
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

const SUPERVISED_REPORT_RAW = {
  method: "f_classif",
  k: 2,
  cv: 5,
  random_state: 42,
  feature_ids: ["molwt", "logp", "tpsa"],
  engine_version: "1.2.291",
  dataset_id: "ds-20250601-0001",
  task: "classification",
  target: "activity",
  n_rows: 40,
  source_dataset_sha256: "a".repeat(64),
  split_strategy: "StratifiedKFold",
  split_fingerprint: "f".repeat(64),
  per_fold: Array.from({ length: 5 }, (_, fold) => ({
    fold,
    train_rows: 32,
    validation_rows: 8,
    train_indices_sha256: "b".repeat(63) + String(fold),
    validation_indices_sha256: "c".repeat(63) + String(fold),
    split_sha256: "d".repeat(63) + String(fold),
    selected: ["molwt", "logp"],
    scores: { molwt: 12.1 + fold / 10, logp: 8.2 + fold / 10, tpsa: 1.1 },
  })),
  frequency: [
    { feature: "molwt", folds_selected: 5 },
    { feature: "logp", folds_selected: 5 },
    { feature: "tpsa", folds_selected: 0 },
  ],
  selected_columns: ["molwt", "logp"],
  claims_predictive_relevance: true,
  selection_note: "supervised scores are fit on each CV training fold only",
  scores: { molwt: 12.3, logp: 8.4, tpsa: 1.1 },
  score_spread: { molwt: 0.14, logp: 0.14, tpsa: 0 },
  fewer_than_k_reason: null,
};
const SUPERVISED_REPORT = parseTopKReport(SUPERVISED_REPORT_RAW, "supervised fixture");

const UNSUPERVISED_REPORT_RAW = {
  method: "redundancy",
  k: 3,
  cv: null,
  random_state: 42,
  feature_ids: ["a", "b", "c"],
  engine_version: "1.2.291",
  dataset_id: "ds-20250601-0001",
  task: "classification",
  target: "activity",
  n_rows: 40,
  source_dataset_sha256: "a".repeat(64),
  split_strategy: null,
  split_fingerprint: null,
  per_fold: [],
  frequency: [
    { feature: "a", folds_selected: 1 },
    { feature: "b", folds_selected: 1 },
    { feature: "c", folds_selected: 0 },
  ],
  selected_columns: ["a", "b"],
  claims_predictive_relevance: false,
  selection_note: "unsupervised variance-ranked greedy correlation pruning — no predictive relevance",
  scores: { a: 3.2, b: 1.1, c: 0.3 },
  score_spread: null,
  fewer_than_k_reason: "redundancy pruning returned 2 < k=3: correlated copies",
};
const UNSUPERVISED_REPORT = parseTopKReport(UNSUPERVISED_REPORT_RAW, "unsupervised fixture");

const JOB = {
  job_id: "job-top-k",
  operation: "ml.feature_selection",
  workspace: "ml",
  state: "QUEUED",
  created_at: "2026-12-30T00:00:00Z",
  started_at: null,
  completed_at: null,
  progress: 0,
  stage: "queued",
  configuration: { dataset_id: "ds-20250601-0001" },
  cancellation: "none",
  error: null,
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
  jobsResultMock.mockReset();
  cancelJobMock.mockReset();
  trackerState.state = "COMPLETED";
  cancelJobMock.mockResolvedValue(undefined);
  jobsResultMock.mockResolvedValue({ job_id: JOB.job_id, result: SUPERVISED_REPORT_RAW });
});

describe("the FeatureSelectionLane (the leakage-safe Top-K lane)", () => {
  it("rides the real request body and renders the fold-aware report", async () => {
    featureSelectionMock.mockResolvedValue({
      mode: "sync",
      report: SUPERVISED_REPORT,
    });
    render(<FeatureSelectionLane selected={DATASET} />);
    await userEvent.selectOptions(screen.getByLabelText("Execution mode"), "sync");

    await userEvent.clear(screen.getByLabelText("The top-k bound"));
    await userEvent.type(screen.getByLabelText("The top-k bound"), "2");
    await userEvent.click(
      screen.getByRole("button", { name: "Run selection" }),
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
    expect(screen.getByText("12.3000")).toBeInTheDocument();
    expect(screen.getByText("0.1400")).toBeInTheDocument();
    expect(SUPERVISED_REPORT.task).toBe("classification");
    expect(SUPERVISED_REPORT.splitStrategy).toBe("StratifiedKFold");
    expect(SUPERVISED_REPORT.perFold[0]?.trainIndicesSha256).toHaveLength(64);
    expect(SUPERVISED_REPORT.wireReport["source_dataset_sha256"]).toBe("a".repeat(64));
    expect(
      screen.getByText(/fit inside each CV fold/),
    ).toBeInTheDocument();
  });

  it("tracks a job-mode response and renders the result from the authoritative REST result", async () => {
    featureSelectionMock.mockResolvedValue({ mode: "job", job: JOB });
    trackerState.state = "COMPLETED";
    render(<FeatureSelectionLane selected={DATASET} />);
    await userEvent.click(screen.getByRole("button", { name: "Run selection" }));
    await waitFor(() => expect(featureSelectionMock).toHaveBeenCalledWith(expect.objectContaining({ mode: "job" })));
    await waitFor(() => expect(jobsResultMock).toHaveBeenCalledWith(JOB.job_id));
    await waitFor(() => expect(screen.getByText(/2 column\(s\) selected in every fold/)).toBeInTheDocument());
    expect(screen.getAllByText("molwt").length).toBeGreaterThanOrEqual(2);
  });

  it("allows cancellation while a feature-selection job is running", async () => {
    featureSelectionMock.mockResolvedValue({ mode: "job", job: JOB });
    trackerState.state = "RUNNING";
    render(<FeatureSelectionLane selected={DATASET} />);
    await userEvent.click(screen.getByRole("button", { name: "Run selection" }));
    expect(await screen.findByRole("progressbar", { name: "Feature-selection progress" })).toHaveAttribute("aria-valuenow", "42");
    await userEvent.click(screen.getByRole("button", { name: "Cancel job" }));
    await waitFor(() => expect(cancelJobMock).toHaveBeenCalledOnce());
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

    await userEvent.selectOptions(screen.getByLabelText("Execution mode"), "sync");
    await userEvent.clear(screen.getByLabelText("The top-k bound"));
    await userEvent.type(screen.getByLabelText("The top-k bound"), "2");
    await userEvent.click(
      screen.getByRole("button", { name: "Run selection" }),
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
        randomState: 42,
        selectionReport: SUPERVISED_REPORT_RAW,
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
    await userEvent.selectOptions(screen.getByLabelText("Execution mode"), "sync");
    await userEvent.click(
      screen.getByRole("button", { name: "Run selection" }),
    );

    await waitFor(() => {
      expect(featureSelectionMock).toHaveBeenCalledWith(
        expect.objectContaining({ method: "redundancy", k: 5, cv: null, mode: "sync" }),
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
      screen.getByRole("button", { name: "Run selection" }),
    );

    expect(featureSelectionMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /k must be a positive integer/,
    );
  });

  it("rejects k above the available feature count without submitting", async () => {
    render(<FeatureSelectionLane selected={DATASET} />);
    await userEvent.clear(screen.getByLabelText("The top-k bound"));
    await userEvent.type(screen.getByLabelText("The top-k bound"), "4");
    await userEvent.click(screen.getByRole("button", { name: "Run selection" }));
    expect(featureSelectionMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /cannot exceed the number of available feature columns/,
    );
  });

  it("states the honest next step when no dataset is selected", () => {
    render(<FeatureSelectionLane selected={null} />);
    expect(
      screen.getByText(/Select a dataset first/, { selector: "p" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Run selection" }),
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
      screen.getByRole("button", { name: "Run selection" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /supervised and requires a target/,
      );
    });
  });
});

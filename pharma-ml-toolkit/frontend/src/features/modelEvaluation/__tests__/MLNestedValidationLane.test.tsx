import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MLNestedValidationLane } from "../MLNestedValidationLane";

const mocks = vi.hoisted(() => ({
  nestedValidate: vi.fn(),
  result: vi.fn(),
  snapshot: null as null | { view: Record<string, unknown> },
}));

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({ snapshot: mocks.snapshot, cancel: vi.fn() }),
}));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: mocks.result },
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: { ...actual.mlApi, nestedValidate: mocks.nestedValidate },
  };
});

const dataset = {
  dataset_id: "dataset-1",
  name: "QSAR sample",
  source_filename: "qsar.csv",
  size_bytes: 1000,
  shape: [72, 4] as const,
  columns: ["x1", "x2", "batch", "pIC50"],
  target: "pIC50",
  task: "regression",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-29T00:00:00Z",
};

describe("MLNestedValidationLane", () => {
  beforeEach(() => {
    mocks.nestedValidate.mockReset();
    mocks.result.mockReset();
    mocks.snapshot = null;
  });

  it("submits nested validation with the selected dataset, features, and group", async () => {
    mocks.nestedValidate.mockResolvedValue({
      mode: "job",
      job: { job_id: "nested-job" },
    });
    render(<MLNestedValidationLane dataset={dataset} />);
    expect(screen.getByLabelText("Nested validation features")).toHaveValue("x1\nx2");
    expect(screen.getByLabelText("Nested validation group column")).toHaveValue("batch");
    fireEvent.click(screen.getByRole("button", { name: "Run nested validation" }));
    await waitFor(() => expect(mocks.nestedValidate).toHaveBeenCalledWith({
      datasetId: "dataset-1",
      features: ["x1", "x2"],
      groupColumn: "batch",
      outerFolds: 3,
      innerFolds: 3,
      seed: 42,
      mode: "job",
    }));
  });

  it("rejects a feature that is not part of the selected dataset", async () => {
    render(<MLNestedValidationLane dataset={dataset} />);
    fireEvent.change(screen.getByLabelText("Nested validation features"), {
      target: { value: "x1\nnot_a_feature" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run nested validation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/unique feature columns/i);
    expect(mocks.nestedValidate).not.toHaveBeenCalled();
  });

  it("does not silently choose the first 200 columns of a high-dimensional dataset", () => {
    const features = Array.from({ length: 201 }, (_, index) => `feature_${index}`);
    render(<MLNestedValidationLane dataset={{
      ...dataset,
      shape: [72, 202],
      n_features: 201,
      feature_names: features,
      columns: [...features, "pIC50"],
    }} />);
    expect(screen.getByLabelText("Nested validation features")).toHaveValue("");
    expect(screen.getByText(/no arbitrary first-N subset is selected/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run nested validation" })).toBeDisabled();
  });

  it("shows a clear unsupported-task state instead of submitting", () => {
    render(<MLNestedValidationLane dataset={{ ...dataset, task: "unsupervised" }} />);
    expect(screen.getByText(/supports regression and classification datasets only/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run nested validation" })).not.toBeInTheDocument();
  });
});

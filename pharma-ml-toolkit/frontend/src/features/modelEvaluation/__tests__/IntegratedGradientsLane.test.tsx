import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IntegratedGradientsLane } from "@/features/modelEvaluation/IntegratedGradientsLane";
import type { DatasetView } from "@/services/datasets/client";
import type {
  IntegratedGradientsResult,
  TrainedModelView,
} from "@/services/ml/client";

const integratedGradients = vi.hoisted(() => vi.fn());
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: { ...actual.mlApi, integratedGradients },
  };
});

const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "qsar.csv",
  source_filename: "qsar.csv",
  size_bytes: 4096,
  shape: [24, 3],
  columns: ["x1", "x2", "y"],
  target: "y",
  task: "classification",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: [0, 1],
  class_counts: { "0": 12, "1": 12 },
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-01T00:00:00Z",
};

const MODEL: TrainedModelView = {
  model_id: "mdl-ig",
  name: "deep_mlp_classifier",
  task: "classification",
  dataset_id: "ds-1",
  target: "y",
  features: ["x1", "x2"],
  n_train_rows: 24,
  best_params: {},
  cv_scores: null,
  cv_mean: null,
  cv_std: null,
  fit_seconds: 1.2,
  created_at: "2026-12-01T00:00:00Z",
};

const RESULT: IntegratedGradientsResult = {
  model_id: "mdl-ig",
  model_name: "deep_mlp_classifier",
  task: "classification",
  dataset_id: "ds-1",
  dataset_name: "qsar.csv",
  row_index: 3,
  n_features: 2,
  steps: 64,
  seed: 42,
  output_index: 1,
  output_label: 1,
  score_kind: "predicted_probability",
  output_value: 0.81,
  baseline_output_value: 0.4,
  baseline_strategy: "dataset_median",
  baseline_rows_sampled: 24,
  baseline_rows_complete: 24,
  baseline_rows_skipped: 0,
  convergence_delta: 0.0002,
  ranking: [
    {
      feature: "x1",
      input_value: 1.5,
      baseline_value: 0.7,
      attribution: 0.31,
      absolute_attribution: 0.31,
    },
    {
      feature: "x2",
      input_value: 0.3,
      baseline_value: 0.6,
      attribution: 0.0998,
      absolute_attribution: 0.0998,
    },
  ],
  method: "integrated_gradients",
  method_note: "torch autograd; 64 midpoint steps; dataset median baseline",
  interpretation_note:
    "Positive attribution pushes the selected output above its baseline value; not a causal effect.",
};

beforeEach(() => {
  vi.clearAllMocks();
  integratedGradients.mockResolvedValue(RESULT);
});

describe("Integrated Gradients DL evaluation lane", () => {
  it("uses the ordered model feature contract and exports the complete attribution result", async () => {
    const onResult = vi.fn();
    render(
      <IntegratedGradientsLane
        model={MODEL}
        datasets={[DATASET]}
        onResult={onResult}
      />,
    );

    expect(await screen.findByText(/Integrated Gradients — Local Feature Attribution/)).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Integrated Gradients dataset" })).toHaveValue("ds-1");
    expect(screen.getByRole("spinbutton", { name: "Integrated Gradients row position" })).toHaveValue(0);
    expect(screen.getByRole("spinbutton", { name: "Integrated Gradients steps" })).toHaveValue(64);
    expect(screen.getByRole("combobox", { name: "Integrated Gradients baseline" })).toHaveValue("dataset_median");
    expect(screen.getByRole("spinbutton", { name: "Integrated Gradients output index" })).toHaveValue(0);

    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Integrated Gradients row position" }),
      { target: { value: "3" } },
    );
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Integrated Gradients output index" }),
      { target: { value: "1" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Run Integrated Gradients" }));

    await waitFor(() => expect(integratedGradients).toHaveBeenCalledTimes(1));
    expect(integratedGradients).toHaveBeenCalledWith({
      modelId: "mdl-ig",
      datasetId: "ds-1",
      rowIndex: 3,
      steps: 64,
      baseline: "dataset_median",
      maxBaselineRows: 256,
      seed: 42,
      outputIndex: 1,
    });
    const table = await screen.findByRole("table", {
      name: "Integrated Gradients feature attributions",
    });
    expect(within(table).getByText("x1")).toBeInTheDocument();
    expect(within(table).getByText("0.310000")).toBeInTheDocument();
    expect(screen.getByText(/Completeness residual:/)).toBeInTheDocument();
    expect(screen.getByText(/0.000200/)).toBeInTheDocument();

    await waitFor(() =>
      expect(onResult).toHaveBeenLastCalledWith(
        expect.objectContaining({
          title: "Integrated Gradients attribution",
          rows: expect.arrayContaining([
            expect.objectContaining({
              kind: "integrated_gradient_feature",
              feature: "x1",
              attribution: 0.31,
            }),
          ]),
        }),
      ),
    );
  });

  it("supports an explicit zero baseline and omits the median sample control", async () => {
    render(
      <IntegratedGradientsLane model={MODEL} datasets={[DATASET]} />,
    );
    fireEvent.change(
      screen.getByRole("combobox", { name: "Integrated Gradients baseline" }),
      { target: { value: "zero" } },
    );
    expect(
      screen.queryByRole("spinbutton", {
        name: "Integrated Gradients baseline sample rows",
      }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Run Integrated Gradients" }));
    await waitFor(() => expect(integratedGradients).toHaveBeenCalledTimes(1));
    expect(integratedGradients.mock.calls[0]![0].baseline).toBe("zero");
    expect(integratedGradients.mock.calls[0]![0].maxBaselineRows).toBe(256);
  });

  it("does not offer tabular gradients for graph and sequence model families", () => {
    const graphModel: TrainedModelView = {
      ...MODEL,
      name: "graph_classifier",
    };
    render(
      <IntegratedGradientsLane model={graphModel} datasets={[DATASET]} />,
    );
    expect(
      screen.getByText(/Graph, sequence-CNN, D-MPNN and autoencoder models require their own explanation methods/),
    ).toBeInTheDocument();
    expect(integratedGradients).not.toHaveBeenCalled();
  });

  it("validates the requested row and step bounds before calling the API", async () => {
    render(
      <IntegratedGradientsLane model={MODEL} datasets={[DATASET]} />,
    );
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Integrated Gradients row position" }),
      { target: { value: "24" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Run Integrated Gradients" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Row position must be an integer/);
    expect(integratedGradients).not.toHaveBeenCalled();

    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Integrated Gradients row position" }),
      { target: { value: "0" } },
    );
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Integrated Gradients steps" }),
      { target: { value: "1" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Run Integrated Gradients" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/steps must be an integer between 2 and 256/);
    expect(integratedGradients).not.toHaveBeenCalled();
  });
});

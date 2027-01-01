import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./dlStageNav";

/**
 * part23 Stage D §6.3/§6.4 — the Configure Training stage's three
 * knobs (epochs / batch size / learning rate) ride the shared
 * SuggestedValueInput, as a component-level user flow over the real
 * page mount:
 *
 *   the six §6.3 qualities — each field renders its label, its
 *                          one-line scientific explanation and the
 *                          backend-mirrored bounds + default;
 *   the suggestions      — the chevron opens the suggestion list and
 *                          clicking a suggestion fires the change into
 *                          the page state (the input is still freely
 *                          typeable — the list never constrains);
 *   the request          — the picked value rides the train request's
 *                          hyperparams under the SAME wire keys
 *                          (epochs / batch_size / learning_rate);
 *   the honest null      — emptying a field never sends a missing
 *                          number: the previous value is retained (the
 *                          form always sends one), and the estimator's
 *                          own bounds (batch_size >= 2 under batchnorm)
 *                          are mirrored as the honest frontend alert.
 *
 * Services are mocked at the network boundary only; the component, its
 * state machine, and the DOM are the real ones.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
  } = { snapshots: {} };
  return state;
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const dlMocks = vi.hoisted(() => ({
  networks: vi.fn(),
  train: vi.fn(),
}));

vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/dl/client")>();
  // the REAL parsers ride the page under test; only the network
  // boundary is faked
  return {
    ...actual,
    dlApi: {
      ...actual.dlApi,
      networks: dlMocks.networks,
      train: dlMocks.train,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

// part23 §5.2 — the PlotlyFigure boundary stub (the folder convention):
// no figure is asserted here, the stub only keeps the plotly bundle out
// of this lane's render
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

const CATALOG = {
  networks: [
    {
      network: "deep_mlp",
      class: "DeepMLPClassifier",
      module: "pharmaml.ml.neural",
      task: "classification",
      engine: "torch",
      defaults: { hidden_layers: [64, 32], lr: 0.01, epochs: 50 },
      train_url: "/api/v1/dl/train",
    },
  ],
  predict_url: "/api/v1/ml/predict",
  note: "predictions for a DL-trained model run through the single session prediction path",
  gnn: {
    convs: [],
    pools: [],
    defaults: {},
    train_url: "/api/v1/dl/gnn-train",
    predict_url: "/api/v1/dl/gnn-predict",
    note: "",
  },
};

const JOB = {
  job_id: "job-stage-d",
  operation: "dl.train",
  category: "deep-learning",
  state: "RUNNING",
  progress: 5,
  stage: "queued",
  error: null,
  created_at: "2026-11-28T00:00:00Z",
  configuration: {},
  result_ready: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  dlMocks.networks.mockResolvedValue(CATALOG);
  datasetsMocks.list.mockResolvedValue({
    datasets: [
      {
        dataset_id: "ds-binary",
        name: "binary.csv",
        shape: [24, 3],
        target: "y",
        task: "classification",
        created_at: "2026-11-28T00:00:00Z",
      },
    ],
  });
  datasetsMocks.view.mockResolvedValue({
    dataset_id: "ds-binary",
    name: "binary.csv",
    source_filename: "binary.csv",
    size_bytes: 256,
    shape: [24, 3],
    columns: ["x1", "x2", "y"],
    target: "y",
    task: "classification",
    n_features: 2,
    feature_names: ["x1", "x2"],
    classes: [0, 1],
    class_counts: { 0: 12, 1: 12 },
    dropped_columns: [],
    categorical_columns: [],
    summary: {},
    created_at: "2026-11-28T00:00:00Z",
  });
  dlMocks.train.mockResolvedValue({ mode: "job", job: JOB });
});

async function driveToConfigureTraining() {
  await renderAtStage("Select Dataset");
  // stage 1: the dataset row selection (always click a freshly queried
  // node — the registry re-renders on selection)
  const rows = await screen.findAllByText("binary.csv");
  await userEvent.click(rows[0]!);
  // stage 2: the architecture row selection arms the Train button
  await gotoStage("Select Architecture");
  await waitFor(() => {
    expect(screen.getAllByText("deep_mlp").length).toBeGreaterThan(0);
  });
  await userEvent.click(screen.getAllByText("deep_mlp")[0]!);
  await gotoStage("Configure Training");
}

describe("DLPage stage 6 — the training knobs ride the shared SuggestedValueInput", () => {
  it("renders the six §6.3 qualities and rides the picked suggestion through the request", async () => {
    await driveToConfigureTraining();

    // the labels + the one-line scientific explanations render
    expect(screen.getByText("Epochs")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Full training passes over the dataset; more epochs fit longer but risk overfitting/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Batch size")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Samples per optimization step; larger batches smooth the gradient estimates/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Learning rate")).toBeInTheDocument();
    expect(
      screen.getByText(
        /The optimizer's step size; too high diverges, too low stalls/,
      ),
    ).toBeInTheDocument();

    // the estimator's own lower bound + the defaults ride the hint line
    // (the train request declares no epochs cap — none is mirrored)
    expect(screen.getByText(/minimum 1 · default 40/)).toBeInTheDocument();
    expect(screen.getByText(/default 0\.001/)).toBeInTheDocument();

    // the chevron opens the suggestion list; the values are starting
    // points, the input stays freely typeable
    await userEvent.click(
      screen.getByRole("button", { name: "Epochs: show suggested values" }),
    );
    const list = screen.getByRole("listbox", {
      name: "Epochs suggested values",
    });
    // the default value is marked inside the list ("40" + "(default)")
    expect(within(list).getByRole("option", { name: /^40/ })).toBeInTheDocument();
    await userEvent.click(within(list).getByRole("option", { name: "100" }));
    expect(screen.getByLabelText("Epochs")).toHaveValue("100");

    // the picked value rides the request under the SAME wire keys, the
    // untouched knobs carry their defaults
    await gotoStage("Train");
    await userEvent.click(screen.getByText("Train the network"));
    await waitFor(() => {
      expect(dlMocks.train).toHaveBeenCalledTimes(1);
    });
    const call = dlMocks.train.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(call["hyperparams"]).toEqual(
      expect.objectContaining({
        epochs: 100,
        batch_size: 32,
        learning_rate: 0.001,
      }),
    );
    // the search lane was never armed — the fixed-configuration lane ran
    expect(call["tune"]).toBeNull();
  });

  it("keeps the previous value when a field is emptied — the request never loses the number", async () => {
    await driveToConfigureTraining();

    // the honest §6.3 emptying semantics: the component fires null, the
    // form (which always sends a number) retains the previous value
    const input = screen.getByLabelText("Epochs") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    // the field snaps back to the retained value once the blur commits
    expect(screen.getByLabelText("Epochs")).toHaveValue("40");

    await gotoStage("Train");

    await userEvent.click(screen.getByText("Train the network"));
    await waitFor(() => {
      expect(dlMocks.train).toHaveBeenCalledTimes(1);
    });
    const call = dlMocks.train.mock.calls[0]?.[0] as Record<string, unknown>;
    expect((call["hyperparams"] as Record<string, unknown>)["epochs"]).toBe(
      40,
    );
  });

  it("mirrors the estimator's own batchnorm bound as an honest alert, never a silent fix", async () => {
    await driveToConfigureTraining();

    // the backend's own rule (neural.py _validate_hyperparameters):
    // batch_size must be >= 2 when batchnorm=True — BatchNorm1d
    // statistics are undefined on single samples. The batchnorm
    // toggle rides the Configure Model stage; the batch-size field
    // rides Configure Training (the shell renders one stage at a
    // time, so the test walks the stages the way a user does).
    await gotoStage("Configure Model");
    await userEvent.click(
      screen.getByRole("checkbox", { name: "batch normalisation" }),
    );
    await gotoStage("Configure Training");
    const input = screen.getByLabelText("Batch size") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "1" } });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    // scope to the field's own root — the page mounts other banners
    const field = input.closest(".suggested-value-input") as HTMLElement;
    expect(within(field).getByRole("alert")).toHaveTextContent(
      /below the valid range \(minimum 2\)/,
    );
    // the out-of-range entry stays in the field — never discarded
    expect(input).toHaveValue("1");
  });

  it("carries the batch-size suggestion set and a custom typed batch size through the request", async () => {
    await driveToConfigureTraining();

    // the suggestion set is the baseline's own 16/32/64/128 ladder
    // with the schema default marked
    await userEvent.click(
      screen.getByRole("button", {
        name: "Batch size: show suggested values",
      }),
    );
    const list = screen.getByRole("listbox", {
      name: "Batch size suggested values",
    });
    for (const value of ["16", "32", "64", "128"]) {
      expect(
        within(list).getByRole("option", { name: new RegExp("^" + value) }),
      ).toBeInTheDocument();
    }
    expect(
      within(list).getByRole("option", { name: /^32/ }),
    ).toHaveTextContent(/default/);
    await userEvent.click(within(list).getByRole("option", { name: "64" }));
    expect(screen.getByLabelText("Batch size")).toHaveValue("64");

    // the learning-rate suggestion set is the log-spaced ladder
    await userEvent.click(
      screen.getByRole("button", {
        name: "Learning rate: show suggested values",
      }),
    );
    const lrList = screen.getByRole("listbox", {
      name: "Learning rate suggested values",
    });
    for (const value of ["0.001", "0.003", "0.01", "0.03", "0.1"]) {
      expect(
        within(lrList).getByRole("option", { name: new RegExp("^" + value) }),
      ).toBeInTheDocument();
    }
    // close the list before driving the input (the chevron toggles)
    await userEvent.click(
      screen.getByRole("button", {
        name: "Learning rate: show suggested values",
      }),
    );

    // the input stays freely typeable: a custom value outside the
    // suggestion set rides the request verbatim (the §6.3 contract —
    // the suggestions never constrain)
    const input = screen.getByLabelText("Batch size") as HTMLInputElement;
    await userEvent.clear(input);
    await userEvent.type(input, "24");
    await gotoStage("Train");
    await userEvent.click(screen.getByText("Train the network"));
    await waitFor(() => {
      expect(dlMocks.train).toHaveBeenCalledTimes(1);
    });
    const call = dlMocks.train.mock.calls[0]?.[0] as Record<string, unknown>;
    expect((call["hyperparams"] as Record<string, unknown>)["batch_size"]).toBe(
      24,
    );
    // the untouched learning rate carries its default
    expect(
      (call["hyperparams"] as Record<string, unknown>)["learning_rate"],
    ).toBe(0.001);
  });
});

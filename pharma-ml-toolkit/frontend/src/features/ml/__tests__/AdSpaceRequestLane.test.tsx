import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ColumnValues, DatasetView } from "@/services/datasets/client";
import { renderAtStage } from "./mlStageNav";

/**
 * part30 Phase 4 — the wide-model AD request lane, red-first:
 *
 *   the wide assembly      — a model trained on 60 features assembles
 *                            its x_test through the bounded column
 *                            bridge with NO local refusal (the old
 *                            "the model trained on 60 features; the AD
 *                            engine's own cap is 50" guard fired
 *                            BEFORE any column fetch — its absence is
 *                            proven by the fetches landing);
 *   the auto request       — the default ad_space rides null (the
 *                            backend's fit-time resolver);
 *   the pca request        — the pca kind + n_components ride the
 *                            request verbatim;
 *   the subset request     — the comma-separated ordered selection
 *                            parses into the ordered feature list;
 *   the subset pre-flight  — an empty or duplicate selection is
 *                            refused HERE (no request fired), the
 *                            honest mirror of the engine's own guards.
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, and the DOM are the real ones.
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
    cancel: jobId === null ? vi.fn() : vi.fn(),
    refresh: jobId === null ? vi.fn() : vi.fn(),
  }),
}));

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    column: datasetsMocks.column,
  },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  trainedView: vi.fn(),
  analyze: vi.fn(),
  assembleXTest: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      catalog: mlMocks.catalog,
      trainedView: mlMocks.trainedView,
      analyze: mlMocks.analyze,
      assembleXTest: mlMocks.assembleXTest,
    },
  };
});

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

vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: vi.fn() },
  parseArtifactView: vi.fn(),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

const samplesMocks = vi.hoisted(() => ({ list: vi.fn(), preview: vi.fn(), load: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

/** The wide training shape the reported defect rode: 60 features —
 * ten past the old paste-lane cap the old guard mirrored. */
const WIDE = 60;
const FEATURE_NAMES = Array.from({ length: WIDE }, (_, i) => `f${i}`);

const DATASET: DatasetView = {
  dataset_id: "ds-wide",
  name: "wide-descriptors.csv",
  source_filename: "wide-descriptors.csv",
  size_bytes: 4096,
  shape: [30, WIDE + 1],
  columns: FEATURE_NAMES,
  target: "y",
  task: "regression",
  n_features: WIDE,
  feature_names: FEATURE_NAMES,
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-20T00:00:00Z",
};

const TRAINED = {
  model_id: "tm-wide",
  name: "ridge",
  task: "regression",
  dataset_id: "ds-wide",
  target: "y",
  features: FEATURE_NAMES,
  n_train_rows: 30,
  best_params: {},
  cv_scores: null,
  cv_mean: null,
  cv_std: null,
  fit_seconds: 0.02,
  created_at: "2026-12-20T00:00:00Z",
};

function columnPayload(column: string, values: (string | number | null)[]): ColumnValues {
  return {
    column,
    dtype: "float64",
    n_rows: values.length,
    returned: values.length,
    truncated: false,
    values,
  };
}

beforeEach(() => {
  jobState.snapshots = {};
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  datasetsMocks.column.mockReset().mockImplementation(
    async (_datasetId: string, column: string) =>
      columnPayload(column, [0.1, 0.2, 0.3, 0.4]),
  );
  mlMocks.trained.mockReset().mockResolvedValue({ models: [TRAINED] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.trainedView.mockReset().mockResolvedValue(TRAINED);
  mlMocks.analyze.mockReset().mockResolvedValue({
    mode: "job",
    job: { job_id: "job-ad-space", state: "RUNNING", label: "ad.analyze" },
  });
  mlMocks.assembleXTest.mockReset().mockResolvedValue({
    model_id: "tm-wide",
    dataset_id: "ds-wide",
    feature_names: FEATURE_NAMES,
    n_features: WIDE,
    dataset_rows: 30,
    assembled_rows: 4,
    skipped_rows: 0,
    skipped_row_index: [],
    skipped_row_index_truncated: false,
    row_index: ["0", "1", "2", "3"],
    dtype: "float64",
    target: "y",
    target_excluded: true,
    missing_policy: "rows with any non-numeric or non-finite feature value are excluded and named in skipped_row_index",
    row_order: "original registered dataset order",
    sampling_method: "none",
    truncated: false,
    preview: [FEATURE_NAMES.map(() => 0.1)],
    matrix_sha256: "a".repeat(64),
  });
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
});

/** Open the Applicability Domain stage with the wide model selected. */
async function openAdWithWideModel(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getAllByText(DATASET.name)[0]!);
  await userEvent.click(screen.getByRole("button", { name: /Compare/ }));
  await waitFor(() => {
    expect(screen.getByText("tm-wide")).toBeInTheDocument();
  });
  await userEvent.click(screen.getByText("tm-wide"));
  await waitFor(() => {
    expect(mlMocks.trainedView).toHaveBeenCalledWith("tm-wide");
  });
  await userEvent.click(
    screen.getByRole("button", { name: /Applicability Domain/ }),
  );
}

/** Assemble the wide x_test through ONE server-side assembly request
 * (part33 Phase 4.1 — no per-feature browser fan-out). */
async function assembleWideXTest(): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: /Assemble x_test/ }));
  await waitFor(() => {
    expect(mlMocks.assembleXTest).toHaveBeenCalledTimes(1);
  });
  expect(mlMocks.assembleXTest).toHaveBeenCalledWith(
    expect.objectContaining({
      modelId: "tm-wide",
      datasetId: "ds-wide",
      features: FEATURE_NAMES,
    }),
  );
  // no per-column browser request storm
  expect(datasetsMocks.column).not.toHaveBeenCalled();
  await waitFor(() => {
    expect(
      screen.getByText(/4 of 30 dataset rows assembled server-side/),
    ).toBeInTheDocument();
  });
}

describe("part30 Phase 4 — the wide-model AD request lane", () => {
  it("a 60-feature model assembles its x_test with no local cap refusal", async () => {
    await openAdWithWideModel();
    // the wide model line renders the honest 60-feature count
    expect(
      screen.getByText(/model ridge · 60 features · dataset ds-wide/),
    ).toBeInTheDocument();
    await assembleWideXTest();
    // the single server-side request landing proves the old guard and
    // the 1,000-request browser fan-out are both gone
    expect(mlMocks.assembleXTest).toHaveBeenCalledTimes(1);
    expect(datasetsMocks.column).not.toHaveBeenCalled();
  });

  it("the default auto request rides adSpace null (the fit-time resolver)", async () => {
    await openAdWithWideModel();
    await assembleWideXTest();
    await userEvent.click(screen.getByRole("button", { name: /Run the AD analysis/ }));
    await waitFor(() => {
      expect(mlMocks.analyze).toHaveBeenCalledTimes(1);
    });
    const options = mlMocks.analyze.mock.calls[0]![0] as Record<string, unknown>;
    expect(options["adSpace"]).toBeNull();
    expect(options["xTest"]).toBeNull();
    expect(options["useDatasetXTest"]).toBe(true);
  });

  it("the pca kind rides the explicit component count", async () => {
    await openAdWithWideModel();
    await assembleWideXTest();
    await userEvent.selectOptions(screen.getByLabelText(/ad_space/), "pca");
    const components = screen.getByLabelText(/n_components/);
    await userEvent.clear(components);
    await userEvent.type(components, "8");
    await userEvent.click(screen.getByRole("button", { name: /Run the AD analysis/ }));
    await waitFor(() => {
      expect(mlMocks.analyze).toHaveBeenCalledTimes(1);
    });
    const options = mlMocks.analyze.mock.calls[0]![0] as Record<string, unknown>;
    expect(options["adSpace"]).toEqual({
      kind: "pca",
      features: null,
      nComponents: 8,
    });
  });

  it("the subset kind rides the ordered comma-separated selection", async () => {
    await openAdWithWideModel();
    await assembleWideXTest();
    await userEvent.selectOptions(screen.getByLabelText(/ad_space/), "subset");
    const features = screen.getByLabelText(/features/);
    await userEvent.clear(features);
    await userEvent.type(features, "f3, f1");
    await userEvent.click(screen.getByRole("button", { name: /Run the AD analysis/ }));
    await waitFor(() => {
      expect(mlMocks.analyze).toHaveBeenCalledTimes(1);
    });
    const options = mlMocks.analyze.mock.calls[0]![0] as Record<string, unknown>;
    expect(options["adSpace"]).toEqual({
      kind: "subset",
      features: ["f3", "f1"],
      nComponents: null,
    });
  });

  it("a duplicate subset selection is refused here — no request fired", async () => {
    await openAdWithWideModel();
    await assembleWideXTest();
    await userEvent.selectOptions(screen.getByLabelText(/ad_space/), "subset");
    const features = screen.getByLabelText(/features/);
    await userEvent.clear(features);
    await userEvent.type(features, "f3, f3");
    await userEvent.click(screen.getByRole("button", { name: /Run the AD analysis/ }));
    await waitFor(() => {
      expect(
        screen.getByText(/duplicate feature name: f3/),
      ).toBeInTheDocument();
    });
    expect(mlMocks.analyze).not.toHaveBeenCalled();
  });

  it("an empty subset selection is refused here — no request fired", async () => {
    await openAdWithWideModel();
    await assembleWideXTest();
    await userEvent.selectOptions(screen.getByLabelText(/ad_space/), "subset");
    await userEvent.click(screen.getByRole("button", { name: /Run the AD analysis/ }));
    await waitFor(() => {
      expect(
        screen.getByText(/non-empty ordered feature selection/),
      ).toBeInTheDocument();
    });
    expect(mlMocks.analyze).not.toHaveBeenCalled();
  });

  it("assembles 1,433 rows × 1,000 features in ONE request and shows the full row count", async () => {
    const thousand = Array.from({ length: 1000 }, (_, i) => `g${i}`);
    const original = TRAINED.features;
    TRAINED.features = thousand;
    mlMocks.assembleXTest.mockResolvedValueOnce({
      model_id: "tm-wide",
      dataset_id: "ds-wide",
      feature_names: thousand,
      n_features: 1000,
      dataset_rows: 1433,
      assembled_rows: 1433,
      skipped_rows: 0,
      skipped_row_index: [],
      skipped_row_index_truncated: false,
      row_index: ["0", "1"],
      dtype: "float64",
      target: "y",
      target_excluded: true,
      missing_policy: "rows with any non-numeric or non-finite feature value are excluded and named in skipped_row_index",
      row_order: "original registered dataset order",
      sampling_method: "none",
      truncated: false,
      preview: [thousand.map(() => 0.1)],
      matrix_sha256: "b".repeat(64),
    });
    try {
      await openAdWithWideModel();
      expect(
        screen.getByText(/model ridge · 1000 features · dataset ds-wide/),
      ).toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: /Assemble x_test/ }),
      );
      await waitFor(() => {
        expect(mlMocks.assembleXTest).toHaveBeenCalledTimes(1);
      });
      const options = mlMocks.assembleXTest.mock.calls[0]![0] as Record<
        string,
        unknown
      >;
      expect(options["features"]).toEqual(thousand);
      expect((options["features"] as string[]).length).toBe(1000);
      expect(datasetsMocks.column).not.toHaveBeenCalled();
      expect(
        await screen.findByText(
          /1433 of 1433 dataset rows assembled server-side/,
        ),
      ).toBeInTheDocument();
    } finally {
      TRAINED.features = original;
    }
  });

  it("disables while assembling, cancels the in-flight request, and retries safely", async () => {
    await openAdWithWideModel();
    let capturedSignal: AbortSignal | undefined;
    mlMocks.assembleXTest.mockImplementationOnce(
      (options: { signal?: AbortSignal }) => {
        capturedSignal = options.signal;
        return new Promise((_resolve, reject) => {
          options.signal?.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        });
      },
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Assemble x_test/ }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Assembling x_test…" }),
      ).toBeDisabled();
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Cancel assembly" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Assemble x_test/ }),
      ).toBeEnabled();
    });
    expect(capturedSignal?.aborted).toBe(true);
    expect(mlMocks.assembleXTest).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();

    // retry after cancel uses one fresh request and lands the result
    await userEvent.click(
      screen.getByRole("button", { name: /Assemble x_test/ }),
    );
    await waitFor(() => {
      expect(mlMocks.assembleXTest).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByText(/4 of 30 dataset rows assembled server-side/),
    ).toBeInTheDocument();
  });
});

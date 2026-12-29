import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderAtStage, gotoStage } from "./vizStageNav";
import type { DatasetColumnsResult, DatasetView } from "@/services/datasets/client";
import { en } from "@/services/i18n";

/**
 * part33 Phase 3.1/3.3 — the Imported dataset StatPlots source lane.
 *
 * All six StatPlots kinds take their request contract from one bounded
 * batch-columns retrieval (never separately truncated 500-row arrays):
 * aligned values for box/histogram/ecdf, paired aligned x/y for
 * regression, and an aligned labelled matrix for pairgrid/clustermap.
 * Invalid selections produce field-specific guidance next to the
 * selector plus expandable diagnostics, and the catalog table exposes
 * owner/prerequisite/endpoint/cost including the SHAP/heatmap family.
 */

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
  columns: vi.fn(),
}));

vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    column: datasetsMocks.column,
    columns: datasetsMocks.columns,
  },
}));

const artifactsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  delete: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      list: artifactsMocks.list,
      view: artifactsMocks.view,
      delete: artifactsMocks.delete,
      download: artifactsMocks.download,
    },
  };
});

const vizMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  stat: vi.fn(),
  concentrationProfile: vi.fn(),
  doseAccumulation: vi.fn(),
  mdSeries: vi.fn(),
  exportTable: vi.fn(),
  report: vi.fn(),
  interactive: vi.fn(),
}));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: {
      ...actual.vizApi,
      catalog: vizMocks.catalog,
      stat: vizMocks.stat,
      concentrationProfile: vizMocks.concentrationProfile,
      doseAccumulation: vizMocks.doseAccumulation,
      mdSeries: vizMocks.mdSeries,
      exportTable: vizMocks.exportTable,
      report: vizMocks.report,
      interactive: vizMocks.interactive,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({
    snapshot: null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return {
    ...actual,
    api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  };
});

const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: ["box", "histogram", "ecdf", "regression", "clustermap", "pairgrid"],
      formats: ["PNG", "SVG"],
      backend: "pharmaml.viz.statplots",
      owner: "Visualization workspace",
      prerequisite: "Registered numeric dataset or pasted values",
      endpoint: "POST /api/v1/visualization/stat",
      cost: "Low",
    },
    {
      family: "model-explainability",
      kinds: ["shap-summary", "feature-importance", "correlation-heatmap"],
      formats: ["PNG"],
      backend: "pharmaml.viz.ml_shap_plots",
      owner: "Machine Learning workspace",
      prerequisite: "A trained compatible model for SHAP",
      endpoint: "POST /api/v1/ml/explain",
      cost: "Medium",
    },
  ],
  palette: ["teal"],
  export_formats: ["png"],
  report_themes: ["auto"],
};

const DATASET: DatasetView = {
  dataset_id: "ds-stat",
  name: "assay.csv",
  source_filename: "assay-source.csv",
  size_bytes: 1024,
  shape: [4, 4],
  columns: ["a", "b", "c", "label"],
  target: "c",
  task: "regression",
  n_features: 3,
  feature_names: ["a", "b"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["label"],
  summary: {},
  created_at: "2026-12-20T00:00:00Z",
};

const VALUES: Record<string, (string | number | null)[]> = {
  a: [1, 2, 3, 4],
  b: [2, 4, 6, 8],
  c: [5, 3, 1, 4],
  label: ["x", "y", "z", "w"],
};

function batchFor(
  columns: string[],
  overrides: Partial<DatasetColumnsResult> = {},
): DatasetColumnsResult {
  const values: Record<string, (string | number | null)[]> = {};
  const nullMasks: Record<string, boolean[]> = {};
  for (const column of columns) {
    const list = VALUES[column] ?? [];
    values[column] = list;
    nullMasks[column] = list.map((value) => value === null);
  }
  return {
    dataset_id: DATASET.dataset_id,
    dataset_name: DATASET.name,
    columns: columns.map((name) => ({
      name,
      dtype: name === "label" ? "object" : "float64",
      numeric: name !== "label",
      unit: null,
      non_null: (VALUES[name] ?? []).filter((v) => v !== null).length,
    })),
    n_rows: 4,
    returned: 4,
    truncated: false,
    sampling_method: "none",
    row_index: [0, 1, 2, 3],
    values,
    null_masks: nullMasks,
    ...overrides,
  };
}

async function chooseDataset(): Promise<void> {
  await waitFor(() => {
    expect(
      screen.getByRole("option", { name: "assay.csv · assay-source.csv (4 rows × 4 columns)" }),
    ).toBeInTheDocument();
  });
  await userEvent.selectOptions(
    screen.getByLabelText("Imported dataset for StatPlots"),
    "ds-stat",
  );
}

async function chooseKind(kind: string): Promise<void> {
  const button = within(
    screen.getByTestId("stat-dataset-lane").parentElement as HTMLElement,
  )
    .queryByRole("button", { name: kind });
  if (button) {
    await userEvent.click(button);
  } else {
    // the kind buttons sit in the config card above the lane card
    await userEvent.click(screen.getByRole("button", { name: kind }));
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vizMocks.catalog.mockReset().mockResolvedValue(CATALOG);
  vizMocks.stat.mockReset().mockImplementation(async (request: { kind: string }) => ({
    kind: request.kind,
    n_points: 4,
    stats: { mean: 2.5 },
    artifact: null,
    data: {
      values: [1, 2, 3, 4],
      x: request.kind === "regression" ? [1, 2, 3, 4] : null,
      y: request.kind === "regression" ? [2, 4, 6, 8] : null,
      matrix: null,
      row_labels: null,
      col_labels: null,
    },
  }));
  artifactsMocks.list.mockReset().mockResolvedValue([]);
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  datasetsMocks.columns.mockReset().mockImplementation(
    async (_datasetId: string, columns: string[]) => batchFor(columns),
  );
});

describe("part33 Phase 3.1 — Imported dataset StatPlots source", () => {
  it.each(["box", "histogram", "ecdf"] as const)(
    "%s fetches one aligned batch column and rides the existing Generate lane",
    async (kind) => {
      await renderAtStage("Variables");
      await chooseKind(kind);
      await chooseDataset();
      await userEvent.selectOptions(
        screen.getByLabelText("StatPlots values column"),
        "a",
      );
      await userEvent.click(
        screen.getByRole("button", { name: "Load aligned columns" }),
      );
      await waitFor(() => {
        expect(datasetsMocks.columns).toHaveBeenCalledWith(
          "ds-stat",
          ["a"],
          { limit: 5000, sampling: "evenly" },
        );
      });
      expect(
        await screen.findByText(new RegExp(`${kind} from dataset "assay\\.csv"`)),
      ).toBeInTheDocument();
      expect(datasetsMocks.column).not.toHaveBeenCalled();
      await gotoStage("Generate");
      await userEvent.click(screen.getByRole("button", { name: "Generate" }));
      await waitFor(() => {
        expect(vizMocks.stat).toHaveBeenCalledTimes(1);
      });
      const request = vizMocks.stat.mock.calls[0]?.[0] as Record<string, unknown>;
      expect(request["kind"]).toBe(kind);
      expect(request["values"]).toEqual([1, 2, 3, 4]);
      expect(request["x"]).toBeNull();
      expect(request["matrix"]).toBeNull();
    },
  );

  it("regression aligns x/y pairs from two columns in one batch request", async () => {
    await renderAtStage("Variables");
    await chooseKind("regression");
    await chooseDataset();
    await userEvent.selectOptions(screen.getByLabelText("StatPlots x column"), "a");
    await userEvent.selectOptions(screen.getByLabelText("StatPlots y column"), "b");
    await userEvent.click(
      screen.getByRole("button", { name: "Load aligned columns" }),
    );
    await waitFor(() => {
      expect(datasetsMocks.columns).toHaveBeenCalledWith(
        "ds-stat",
        ["a", "b"],
        { limit: 5000, sampling: "evenly" },
      );
    });
    expect(
      await screen.findByText(/4 aligned pairs/),
    ).toBeInTheDocument();
    await gotoStage("Generate");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(vizMocks.stat).toHaveBeenCalledTimes(1);
    });
    const request = vizMocks.stat.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(request["kind"]).toBe("regression");
    expect(request["x"]).toEqual([1, 2, 3, 4]);
    expect(request["y"]).toEqual([2, 4, 6, 8]);
    expect(request["values"]).toBeNull();
  });

  it("aligns regression pairs across missing cells and discloses the exclusion count", async () => {
    datasetsMocks.columns.mockResolvedValueOnce(
      batchFor(["a", "b"], {
        n_rows: 5,
        returned: 5,
        row_index: [0, 1, 2, 3, 4],
        values: { a: [1, 2, 3, 4, 5], b: [2, null, 6, 8, 10] },
        null_masks: {
          a: [false, false, false, false, false],
          b: [false, true, false, false, false],
        },
      }),
    );
    await renderAtStage("Variables");
    await chooseKind("regression");
    await chooseDataset();
    await userEvent.selectOptions(screen.getByLabelText("StatPlots x column"), "a");
    await userEvent.selectOptions(screen.getByLabelText("StatPlots y column"), "b");
    await userEvent.click(
      screen.getByRole("button", { name: "Load aligned columns" }),
    );
    expect(
      await screen.findByText(
        /4 aligned pairs · 1 row\(s\) excluded for incomplete\/non-numeric pairs/,
      ),
    ).toBeInTheDocument();
    await gotoStage("Generate");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(vizMocks.stat).toHaveBeenCalledTimes(1);
    });
    const request = vizMocks.stat.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(request["kind"]).toBe("regression");
    expect(request["x"]).toEqual([1, 3, 4, 5]);
    expect(request["y"]).toEqual([2, 6, 8, 10]);
  });

  it.each(["pairgrid", "clustermap"] as const)(
    "%s builds a labelled aligned matrix from 2–9 selected columns",
    async (kind) => {
      await renderAtStage("Variables");
      await chooseKind(kind);
      await chooseDataset();
      for (const column of ["a", "b", "c"]) {
        await userEvent.click(screen.getByRole("checkbox", { name: column }));
      }
      await userEvent.click(
        screen.getByRole("button", { name: "Load aligned columns" }),
      );
      await waitFor(() => {
        expect(datasetsMocks.columns).toHaveBeenCalledWith(
          "ds-stat",
          ["a", "b", "c"],
          { limit: 200, sampling: "evenly" },
        );
      });
      expect(
        await screen.findByText(/aligned matrix 4 rows × 3 columns/),
      ).toBeInTheDocument();
      await gotoStage("Generate");
      await userEvent.click(screen.getByRole("button", { name: "Generate" }));
      await waitFor(() => {
        expect(vizMocks.stat).toHaveBeenCalledTimes(1);
      });
      const request = vizMocks.stat.mock.calls[0]?.[0] as Record<string, unknown>;
      expect(request["kind"]).toBe(kind);
      expect(request["matrix"]).toEqual([
        [1, 2, 5],
        [2, 4, 3],
        [3, 6, 1],
        [4, 8, 4],
      ]);
      expect(request["colLabels"]).toEqual(["a", "b", "c"]);
    },
  );

  it("shows field-specific validation and diagnostics for invalid selections", async () => {
    datasetsMocks.columns.mockResolvedValueOnce(
      batchFor(["label"], {
        columns: [
          { name: "label", dtype: "object", numeric: false, unit: null, non_null: 4 },
        ],
      }),
    );
    await renderAtStage("Variables");
    await chooseKind("histogram");
    await chooseDataset();
    await userEvent.selectOptions(
      screen.getByLabelText("StatPlots values column"),
      "label",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Load aligned columns" }),
    );
    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(/histogram needs at least 4 finite numeric values in "label"/);
    // the raw structured diagnostics stay available in an expandable block
    expect(screen.getByText("Diagnostics")).toBeInTheDocument();
    expect(screen.getByText(/validValues=0/)).toBeInTheDocument();

    // pre-flight: regression with the same x/y column never sends a request
    datasetsMocks.columns.mockClear();
    await chooseKind("regression");
    await userEvent.selectOptions(screen.getByLabelText("StatPlots x column"), "a");
    await userEvent.selectOptions(screen.getByLabelText("StatPlots y column"), "a");
    await userEvent.click(
      screen.getByRole("button", { name: "Load aligned columns" }),
    );
    expect(
      await screen.findByText(/x and y must be two different columns/),
    ).toBeInTheDocument();
    expect(datasetsMocks.columns).not.toHaveBeenCalled();
  });

  it("states total/returned/sampling/exclusions and rejects constant matrix columns", async () => {
    const sampled = batchFor(["a", "b"], {
      n_rows: 8000,
      returned: 4,
      truncated: true,
      sampling_method: "evenly",
    });
    datasetsMocks.columns.mockResolvedValueOnce(sampled);
    await renderAtStage("Variables");
    await chooseKind("histogram");
    await chooseDataset();
    await userEvent.selectOptions(
      screen.getByLabelText("StatPlots values column"),
      "a",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Load aligned columns" }),
    );
    expect(
      await screen.findByText(/evenly sample of 4 of 8000 dataset rows/),
    ).toBeInTheDocument();

    // constant matrix column is caught client-side after the authoritative batch fetch
    datasetsMocks.columns.mockResolvedValueOnce(
      batchFor(["a", "b"], {
        values: { a: [1, 1, 1, 1], b: [2, 4, 6, 8] },
        null_masks: { a: [false, false, false, false], b: [false, false, false, false] },
      }),
    );
    await chooseKind("pairgrid");
    await userEvent.click(screen.getByRole("checkbox", { name: "a" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "b" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Load aligned columns" }),
    );
    expect(
      await screen.findByText(/constant column\(s\): a/),
    ).toBeInTheDocument();
  });

  it("shows a busy state while loading, surfaces an error, and retries cleanly", async () => {
    let rejectFirst: ((reason?: unknown) => void) | null = null;
    datasetsMocks.columns.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectFirst = reject;
        }),
    );
    await renderAtStage("Variables");
    await chooseKind("histogram");
    await chooseDataset();
    await userEvent.selectOptions(
      screen.getByLabelText("StatPlots values column"),
      "a",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Load aligned columns" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Loading aligned columns…" }),
      ).toBeDisabled();
    });
    rejectFirst!(new Error("API 503 unavailable"));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Load aligned columns" }),
      ).toBeEnabled();
    });
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    // retry lands the aligned column and the sampling provenance
    await userEvent.click(
      screen.getByRole("button", { name: "Load aligned columns" }),
    );
    expect(
      await screen.findByText(/4 finite values/),
    ).toBeInTheDocument();
    expect(datasetsMocks.columns).toHaveBeenCalledTimes(2);
  });

  it("caps the Imported-dataset matrix lane at 9 columns and accepts the 9-column boundary", async () => {
    const tenColumns = Array.from({ length: 10 }, (_, index) => `a${index}`);
    const tenDataset: DatasetView = {
      ...DATASET,
      dataset_id: "ds-ten",
      name: "ten.csv",
      source_filename: "ten.csv",
      shape: [4, 10],
      columns: tenColumns,
      target: "a9",
      n_features: 10,
      feature_names: tenColumns,
      categorical_columns: [],
    };
    datasetsMocks.list.mockResolvedValueOnce({ datasets: [tenDataset] });
    datasetsMocks.columns.mockImplementation(
      async (_datasetId: string, columns: string[]) => {
        const values: Record<string, (string | number | null)[]> = {};
        const nullMasks: Record<string, boolean[]> = {};
        const columnsMeta = columns.map((column, index) => {
          values[column] = [index + 1, index + 2, index + 3, index + 4];
          nullMasks[column] = [false, false, false, false];
          return {
            name: column,
            dtype: "float64",
            numeric: true,
            unit: null,
            non_null: 4,
          };
        });
        return batchFor(columns, {
          dataset_id: "ds-ten",
          dataset_name: "ten.csv",
          columns: columnsMeta,
          values,
          null_masks: nullMasks,
        });
      },
    );

    await renderAtStage("Variables");
    await chooseKind("pairgrid");
    await waitFor(() => {
      expect(
        screen.getByRole("option", { name: "ten.csv (4 rows × 10 columns)" }),
      ).toBeInTheDocument();
    });
    await userEvent.selectOptions(
      screen.getByLabelText("Imported dataset for StatPlots"),
      "ds-ten",
    );
    expect(
      screen.getByText(/matrix columns \(2–9 numeric columns for pairgrid\)/),
    ).toBeInTheDocument();
    for (const column of tenColumns.slice(0, 9)) {
      await userEvent.click(screen.getByRole("checkbox", { name: column }));
    }
    expect(screen.getByRole("checkbox", { name: "a9" })).toBeDisabled();
    await userEvent.click(
      screen.getByRole("button", { name: "Load aligned columns" }),
    );
    await waitFor(() => {
      expect(datasetsMocks.columns).toHaveBeenCalledWith(
        "ds-ten",
        tenColumns.slice(0, 9),
        { limit: 200, sampling: "evenly" },
      );
    });
    expect(
      await screen.findByText(/aligned matrix 4 rows × 9 columns/),
    ).toBeInTheDocument();
  });

  it("exposes the SHAP/heatmap family with owner, prerequisite, endpoint and cost", async () => {
    await renderAtStage("Choose Visualization");
    expect(
      screen.getByRole("columnheader", { name: en.vizChoose.headerOwner }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.vizChoose.headerPrerequisite }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.vizChoose.headerEndpoint }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.vizChoose.headerCost }),
    ).toBeInTheDocument();
    expect(screen.getByText("model-explainability")).toBeInTheDocument();
    expect(screen.getByText("POST /api/v1/ml/explain")).toBeInTheDocument();
    expect(
      screen.getByText(/A trained compatible model for SHAP/),
    ).toBeInTheDocument();
    expect(screen.getByText("Machine Learning workspace")).toBeInTheDocument();
  });
});

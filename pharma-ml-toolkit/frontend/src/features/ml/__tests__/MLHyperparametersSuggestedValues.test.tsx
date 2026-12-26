import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import type { ModelCatalogEntry } from "@/services/ml/client";
import { en } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * r762 — the Configure Hyperparameters stage's suggested-values lane
 * over the catalog's own `params` block (the registry's default search
 * grid, r762's additive catalog field).
 *
 * The contract this suite pins:
 *
 * - a catalog entry with a non-empty `params` block renders one row
 *   per parameter: the all-number grids ride the shared
 *   SuggestedValueInput (label = the param name, suggestions = the
 *   catalog values, min/max mirrored from the grid's own data), the
 *   string grids ride the select over the registry's own values;
 * - editing a row writes the complete override object into the
 *   model_params textarea as valid JSON (the submit contract —
 *   validateModelParams reads that same text; empty keeps meaning the
 *   registry defaults);
 * - an entry without the block keeps the stage exactly as before (the
 *   parser defaults to {}).
 *
 * Services are mocked at the network boundary only; the page, its
 * state machine, the shell and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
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

// keeps the plotly bundle out of this lane's render
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

// the overview's demo-data lane rides the samples service — mocked
// at the module boundary so the Overview renders without a network
const samplesMocks = vi.hoisted(() => ({ list: vi.fn(), preview: vi.fn(), load: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "suggested-fixture.csv",
  source_filename: "suggested-fixture.csv",
  size_bytes: 512,
  shape: [12, 4],
  columns: ["smiles", "grp", "x"],
  target: "y",
  task: "classification",
  n_features: 1,
  feature_names: ["x"],
  classes: [0, 1],
  class_counts: { "0": 6, "1": 6 },
  dropped_columns: [],
  categorical_columns: ["smiles", "grp"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

/** One catalog entry whose registry grid carries both numeric and
 * string parameters (the logistic family's own shape). */
const CATALOG_WITH_PARAMS: ModelCatalogEntry[] = [
  {
    name: "logistic_regression",
    task: "classification",
    available: true,
    requires: null,
    notes: "the linear baseline",
    probability: "native",
    params: {
      C: [0.01, 0.1, 1.0, 10.0],
      max_iter: [100, 200, 500],
      penalty: ["l2", "l1"],
    },
  },
];

/** The pre-r762 shape: an entry without the params block at all. */
const CATALOG_WITHOUT_PARAMS: ModelCatalogEntry[] = [
  {
    name: "ridge",
    task: "regression",
    available: true,
    requires: null,
    notes: "",
    probability: "none",
    params: {},
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Select the dataset, pick the catalog row, open Hyperparameters. */
async function openHyperparamsWith(catalog: ModelCatalogEntry[], modelName: string): Promise<void> {
  mlMocks.catalog.mockResolvedValue({ models: catalog });
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getAllByText(DATASET.name)[0]!);
  await gotoStage("Select Algorithm");
  await waitFor(() => {
    expect(screen.getAllByText(modelName).length).toBeGreaterThan(0);
  });
  // the catalog row click selects the model (the availability lane)
  await userEvent.click(screen.getAllByText(modelName)[0]!);
  await gotoStage("Configure Hyperparameters");
}

describe("the suggested-values lane over the catalog params block (r762)", () => {
  it("renders one row per parameter — SuggestedValueInput for the numeric grids, the select for the string vocabulary", async () => {
    await openHyperparamsWith(CATALOG_WITH_PARAMS, "logistic_regression");

    // the section chrome rides the live dictionary
    expect(
      screen.getByText(en.mlHyperparameters.suggestedTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mlHyperparameters.suggestedNote),
    ).toBeInTheDocument();

    // the numeric params render as SuggestedValueInput rows: the
    // label is the param name, the suggestions the catalog values
    const c = screen.getByLabelText("C") as HTMLInputElement;
    expect(c).toBeInTheDocument();
    const maxIter = screen.getByLabelText("max_iter") as HTMLInputElement;
    expect(maxIter).toBeInTheDocument();
    // an untouched row starts empty (nothing pinned — the registry
    // defaults stand); the suggestions chevron arms the grid values
    expect(c.value).toBe("");
    // the string vocabulary rides the select with the unset marker
    const penalty = screen.getByLabelText("penalty") as HTMLSelectElement;
    expect(penalty).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlHyperparameters.suggestedUnsetOption }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "l2" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "l1" })).toBeInTheDocument();
  });

  it("editing a numeric row writes the complete override object into the params text as valid JSON", async () => {
    await openHyperparamsWith(CATALOG_WITH_PARAMS, "logistic_regression");

    const c = screen.getByLabelText("C") as HTMLInputElement;
    // fireEvent.change carries the value the way typing does (the
    // input propagates numeric values as the user types)
    fireEvent.change(c, { target: { value: "10" } });

    const area = await waitFor(() => {
      const textarea = screen.getByRole("textbox", {
        name: en.mlHyperparameters.fieldLabel,
      }) as HTMLTextAreaElement;
      expect(textarea.value).not.toBe("");
      return textarea;
    });
    // the text parses as the JSON object of overrides — the submit
    // contract (validateModelParams) reads exactly this text
    const parsed = JSON.parse(area.value) as Record<string, unknown>;
    expect(parsed).toEqual({ C: 10 });

    // a second row edit MERGES into the same override object
    const maxIter = screen.getByLabelText("max_iter") as HTMLInputElement;
    fireEvent.change(maxIter, { target: { value: "200" } });
    await waitFor(() => {
      expect(JSON.parse((screen.getByRole("textbox", {
        name: en.mlHyperparameters.fieldLabel,
      }) as HTMLTextAreaElement).value)).toEqual({ C: 10, max_iter: 200 });
    });
  });

  it("picking a string-grid value rides the registry's own entry (the type preserved), unpicking restores the empty defaults", async () => {
    await openHyperparamsWith(CATALOG_WITH_PARAMS, "logistic_regression");

    const penalty = screen.getByLabelText("penalty") as HTMLSelectElement;
    await userEvent.selectOptions(penalty, "l1");

    const area = await waitFor(() => {
      const textarea = screen.getByRole("textbox", {
        name: en.mlHyperparameters.fieldLabel,
      }) as HTMLTextAreaElement;
      expect(textarea.value).not.toBe("");
      return textarea;
    });
    // the string value rides verbatim — never coerced to a number
    expect(JSON.parse(area.value)).toEqual({ penalty: "l1" });

    // unpicking (the unset marker) removes the override: the textarea
    // returns to empty — the registry defaults, the placeholder's own
    // contract, never a "{}" that reads as pinned
    await userEvent.selectOptions(
      penalty,
      en.mlHyperparameters.suggestedUnsetOption,
    );
    await waitFor(() => {
      const textarea = screen.getByRole("textbox", {
        name: en.mlHyperparameters.fieldLabel,
      }) as HTMLTextAreaElement;
      expect(textarea.value).toBe("");
    });
  });

  it("an entry without the params block keeps the stage exactly as before", async () => {
    await openHyperparamsWith(CATALOG_WITHOUT_PARAMS, "ridge");

    // no suggested-values section renders (the parser defaults {})
    expect(
      screen.queryByText(en.mlHyperparameters.suggestedTitle),
    ).not.toBeInTheDocument();
    // the raw JSON textarea still stands empty (the escape hatch)
    const area = screen.getByRole("textbox", {
      name: en.mlHyperparameters.fieldLabel,
    }) as HTMLTextAreaElement;
    expect(area.value).toBe("");
  });
});

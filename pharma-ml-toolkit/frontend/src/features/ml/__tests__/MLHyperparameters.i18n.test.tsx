import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 25 — the ML page-body's Configure
 * Hyperparameters lane, the thirty-rounds firing continuing) — the
 * lane rides the live locale through the new ``mlHyperparameters``
 * branch: the model_params field's label (the request key staying
 * Latin inside the Persian prose), the textarea's placeholder (the
 * machine JSON example riding verbatim), and the closing policy note
 * (the tune token staying Latin).
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; the machine VALUE — the textarea's own text (the JSON the
 * user is editing) and the validation alert (a machine error string)
 * — stays machine, never localized.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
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
  name: "hyperparam-fixture.csv",
  source_filename: "hyperparam-fixture.csv",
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

describe("the ML Configure Hyperparameters lane under the live locale (phase 6 flight 25)", () => {
  it("renders the stage's chrome from the dictionary with the machine textarea empty", async () => {
    await renderAtStage("Configure Hyperparameters");

    // the field label + the policy note ride the branch (the English
    // values are the pre-flight literals verbatim)
    expect(screen.getByText(en.mlHyperparameters.fieldLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlHyperparameters.policyNote)).toBeInTheDocument();

    // the placeholder rides the branch with the machine JSON example
    // standing verbatim inside it
    expect(
      screen.getByPlaceholderText(en.mlHyperparameters.placeholderExample),
    ).toBeInTheDocument();

    // the machine VALUE stands at its default (empty — the overrides
    // the route would receive, never localized)
    const area = screen.getByRole("textbox", {
      name: en.mlHyperparameters.fieldLabel,
    });
    expect(area).toHaveValue("");

    // no validation alert stands (the validation fires on submit)
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("switches to Persian at runtime: the chrome follows, the machine value and the JSON example survive", async () => {
    await renderAtStage("Configure Hyperparameters");

    // the user enters the machine JSON first (the VALUE the route
    // will receive — fireEvent.change carries the braces verbatim;
    // userEvent.type would read them as key descriptors)
    const area = screen.getByRole("textbox", {
      name: en.mlHyperparameters.fieldLabel,
    });
    fireEvent.change(area, { target: { value: '{"max_depth": 6}' } });
    expect(area).toHaveValue('{"max_depth": 6}');

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the label + the note re-render from the LIVE dictionary with
    // the model_params token staying Latin inside the Persian prose
    expect(screen.getByText(fa.mlHyperparameters.fieldLabel)).toBeInTheDocument();
    const note = screen.getByText(/بازنویسی‌های ابرپارامتر/);
    expect(note.textContent ?? "").toContain("tune");
    expect(note.textContent ?? "").toContain("JSON");
    expect(
      screen.queryByText(en.mlHyperparameters.policyNote),
    ).not.toBeInTheDocument();

    // the placeholder follows the Persian branch with the machine
    // JSON example surviving verbatim
    expect(
      screen.getByPlaceholderText(fa.mlHyperparameters.placeholderExample),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlHyperparameters.fieldLabel),
    ).not.toBeInTheDocument();

    // the machine VALUE survives the switch untouched
    const persianArea = screen.getByRole("textbox", {
      name: fa.mlHyperparameters.fieldLabel,
    });
    expect(persianArea).toHaveValue('{"max_depth": 6}');
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /پیکربندیِ ابرپارامترها/ }),
    );

    // the Persian chrome renders from the LIVE dictionary from the
    // start, with the machine textarea standing empty
    await waitFor(() => {
      expect(
        screen.getByText(fa.mlHyperparameters.fieldLabel),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(fa.mlHyperparameters.policyNote)).toBeInTheDocument();
    const area = screen.getByRole("textbox", {
      name: fa.mlHyperparameters.fieldLabel,
    });
    expect(area).toHaveValue("");
    expect(
      screen.queryByText(en.mlHyperparameters.fieldLabel),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlHyperparameters).sort()).toEqual(
      Object.keys(en.mlHyperparameters).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlHyperparameters.fieldLabel).toBe(
      "model_params (JSON object of estimator parameter overrides)",
    );
    expect(en.mlHyperparameters.placeholderExample).toBe(
      '{"max_depth": 6} or empty for the registry defaults',
    );
    expect(en.mlHyperparameters.policyNote).toBe(
      "Hyperparameter overrides pin the estimator's own capacity knobs — tree depth, regularisation strength, iteration counts — before the fit; empty leaves the registry's defaults in force. Validated on submit: the text must parse as a JSON object of parameter overrides, or stay empty — invalid JSON never leaves the page. With tune on, the registry's own hyperparameter search runs over its default grid; these overrides pin the estimator's fixed parameters either way.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlHyperparameters.fieldLabel).toContain("model_params");
    expect(fa.mlHyperparameters.placeholderExample).toContain(
      '{"max_depth": 6}',
    );
    expect(fa.mlHyperparameters.policyNote).toContain("tune");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlHyperparameters)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});

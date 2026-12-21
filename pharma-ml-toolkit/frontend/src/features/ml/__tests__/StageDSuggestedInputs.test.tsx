import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { gotoStage, renderAtStage } from "./mlStageNav";

/**
 * part23 Stage D §6.3/§6.4 — the Configure Split/CV stage's numeric
 * knobs (cv folds / random seed / the strategy-aware held-out size)
 * ride the shared SuggestedValueInput, as a component-level user flow
 * over the real page mount:
 *
 *   the six §6.3 qualities — each field renders its label, its one-line
 *                          scientific explanation and the backend-mirrored
 *                          bounds + default;
 *   the suggestions      — the chevron opens the suggestion list and
 *                          clicking a suggestion fires the change into
 *                          the page state (the input is still freely
 *                          typeable — the list never constrains);
 *   the request          — the picked values ride the TrainRequest body
 *                          under the SAME wire keys (cv / randomState /
 *                          split.testSize at the service boundary);
 *   the honest null      — emptying a field never sends a missing
 *                          number: the previous value is retained (the
 *                          form always sends one).
 *
 * Bounds are mirrored only where the backend declares them: cv is
 * `Field(default=5, ge=2, le=10)`; random_state is `int = 42` with NO
 * declared bound (none mirrored); test_size is `gt=0.0, lt=1.0` — an
 * open interval, so no closed min/max is mirrored either.
 *
 * Services are mocked at the network boundary only; the component, its
 * state machine, the runtime parsers (parseTrainResult — the REAL one,
 * spread from the actual module), and the DOM are the real ones.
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

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  train: vi.fn(),
  admetEndpoints: vi.fn(),
  dtaRegistry: vi.fn(),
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
      train: mlMocks.train,
      admetEndpoints: mlMocks.admetEndpoints,
      dtaRegistry: mlMocks.dtaRegistry,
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

const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "scaffold-fixture.csv",
  source_filename: "scaffold-fixture.csv",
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

const CATALOG = {
  models: [
    {
      name: "random_forest",
      task: "classification",
      available: true,
      requires: null,
      notes: "",
    },
  ],
};

const JOB = {
  job_id: "job-1",
  operation: "ml.train",
  workspace: "ml",
  state: "RUNNING",
  created_at: "2026-11-28T00:00:00Z",
  started_at: "2026-11-28T00:00:00Z",
  completed_at: null,
  progress: 5,
  stage: "queued",
  configuration: {},
  cancellation: "not_requested",
  error: null,
};

beforeEach(() => {
  jobState.snapshots = {};
  datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockResolvedValue(DATASET);
  mlMocks.trained.mockResolvedValue({ models: [] });
  mlMocks.catalog.mockResolvedValue(CATALOG);
  mlMocks.train.mockReset();
  jobsMocks.result.mockReset();
  mlMocks.admetEndpoints.mockResolvedValue({
    endpoints: [],
    categories: [],
    radial_axes: [],
    low_confidence_endpoints: [],
    provenance: {
      backend: "pharmaml.ml.admet",
      source: "",
      n_endpoints: 0,
      n_learned_endpoints: 0,
      shipped_ensembles: 0,
      shipped_ensembles_note: "",
      low_performance_threshold: 0.6,
      disclaimer: "",
    },
    score_url: "",
    note: "",
  });
  mlMocks.dtaRegistry.mockResolvedValue({
    alphabets: {
      protein: {
        n_symbols: 25,
        padding_code: 0,
        symbols: { A: 1 },
        encoding: "",
        source: "",
      },
      smiles_isomeric: {
        n_symbols: 64,
        padding_code: 0,
        symbols: { C: 42 },
        encoding: "",
        source: "",
      },
      smiles_canonical: {
        n_symbols: 62,
        padding_code: 0,
        symbols: { "#": 1 },
        encoding: "",
        source: "",
      },
    },
    amino_acids: Array.from("ACDEFGHIKLMNPQRSTVWY"),
    protein_features: {
      n_base: 23,
      base_columns: ["prot_length"],
      n_dipeptide_extras: 401,
      n_with_dipeptides: 424,
      note: "",
    },
    ligand_features: {
      family: "ecfp",
      n_bits: 2048,
      source: "",
    },
    paired_width: { base: 2071, with_dipeptides: 2472 },
    metrics: [{ name: "deepdta_rm2", description: "" }],
    demo_frame: { rows: 12, note: "" },
    provenance: {
      backend: "pharmaml.ml.dta",
      source: "",
      n_alphabets: 3,
      shipped_checkpoints: 0,
      shipped_checkpoints_note: "",
      disclaimer: "",
    },
    features_url: "/api/v1/dta/features",
    note: "",
  });
});

async function driveToTrainReady() {
  await renderAtStage("Select Dataset");
  // stage 1: the dataset row selection loads the view + the catalog
  // (the name renders in the registry row and the selection summary —
  // always click a freshly queried node: the registry re-renders)
  const rows = await screen.findAllByText("scaffold-fixture.csv");
  await userEvent.click(rows[0]!);
  // stage 5: the model row selection — open the Select Algorithm stage
  // (the shell renders one stage at a time; page state rides along),
  // wait for the catalog row to mount (the fetch follows the
  // selection), then click the CURRENT node
  await gotoStage("Select Algorithm");
  await waitFor(() => {
    expect(screen.getAllByText("random_forest").length).toBeGreaterThan(0);
  });
  await userEvent.click(screen.getAllByText("random_forest")[0]!);
  // stage 7: gate on the Train button actually arming (the drive's
  // real contract)
  await gotoStage("Train");
  await waitFor(() => {
    expect(
      screen.getByRole("button", { name: /Train the model/ }),
    ).toBeEnabled();
  });
}

// The page mounts the satellite lanes' own SuggestedValueInput fields
// too (their specs carry the same visible strings — e.g. a "CV folds"
// fold field over the synthetic screen), so every stage-4 query is
// scoped to the Configure Split/CV section: the assertions stay pinned
// to THIS lane's fields, never to a same-named satellite field.
async function splitCvStage(): Promise<HTMLElement> {
  // the heading renders only on the Configure Split / CV stage — open
  // it the way a user does (the shell's stage heading IS the h2; its
  // section wraps the lane content)
  await gotoStage("Configure Split / CV");
  return screen
    .getByText("Configure Split / CV")
    .closest("section") as HTMLElement;
}

async function trainPayload(): Promise<Record<string, unknown>> {
  mlMocks.train.mockResolvedValue({ mode: "job", job: JOB });
  // the drive may stand on the Configure Split / CV stage — the Train
  // button lives on the Train stage
  await gotoStage("Train");
  await userEvent.click(screen.getByRole("button", { name: /Train the model/ }));
  await waitFor(() => {
    expect(mlMocks.train).toHaveBeenCalledTimes(1);
  });
  return (mlMocks.train.mock.calls[0] as unknown[])[0] as Record<
    string,
    unknown
  >;
}

describe("MLPage stage 4 — the split/CV knobs ride the shared SuggestedValueInput", () => {
  it("renders the §6.3 qualities and rides the picked fold count through the request", async () => {
    await driveToTrainReady();
    const stage = await splitCvStage();

    // the label + the one-line scientific explanation render, and the
    // schema's own bound rides the hint line (TrainRequest cv: ge=2,
    // le=10, default=5)
    expect(within(stage).getByText("CV folds")).toBeInTheDocument();
    expect(
      within(stage).getByText(
        /K-fold cross-validation refits the estimator k times and averages the held-out fold scores/,
      ),
    ).toBeInTheDocument();
    expect(within(stage).getByText(/valid range 2–10/)).toBeInTheDocument();
    expect(within(stage).getByText(/default 5/)).toBeInTheDocument();

    // the chevron opens the suggestion list; clicking one fires the
    // change into the page state
    await userEvent.click(
      within(stage).getByRole("button", {
        name: "CV folds: show suggested values",
      }),
    );
    const list = within(stage).getByRole("listbox", {
      name: "CV folds suggested values",
    });
    expect(
      within(list).getByRole("option", { name: /^5/ }),
    ).toBeInTheDocument();
    await userEvent.click(within(list).getByRole("option", { name: "10" }));
    expect(within(stage).getByLabelText("CV folds")).toHaveValue("10");

    // the picked value rides the request under the SAME wire key
    const options = await trainPayload();
    expect(options["cv"]).toBe(10);
    expect(options["randomState"]).toBe(42);
  });

  it("rides the picked seed through the request and states the reproducibility contract", async () => {
    await driveToTrainReady();
    const stage = await splitCvStage();

    expect(within(stage).getByText("Random seed")).toBeInTheDocument();
    expect(
      within(stage).getByText(
        /The RNG seed for the split and the estimator; fixing it makes the run reproducible/,
      ),
    ).toBeInTheDocument();
    // the schema declares NO bound for random_state — no range hint is
    // fabricated, only the default rides the line
    expect(within(stage).getByText(/default 42/)).toBeInTheDocument();

    await userEvent.click(
      within(stage).getByRole("button", {
        name: "Random seed: show suggested values",
      }),
    );
    const list = within(stage).getByRole("listbox", {
      name: "Random seed suggested values",
    });
    await userEvent.click(within(list).getByRole("option", { name: "2024" }));
    expect(within(stage).getByLabelText("Random seed")).toHaveValue("2024");

    const options = await trainPayload();
    expect(options["randomState"]).toBe(2024);
    // the untouched knob carries its default
    expect(options["cv"]).toBe(5);
  });

  it("rides the picked held-out fraction through the split section and retains the value when the field is emptied", async () => {
    await driveToTrainReady();
    const stage = await splitCvStage();

    // the held-out size appears only on a strategy-aware lane
    await userEvent.selectOptions(
      within(stage).getByLabelText("split strategy"),
      "scaffold",
    );
    const input = within(stage).getByLabelText(
      "Held-out size",
    ) as HTMLInputElement;
    expect(input).toHaveValue("0.2");
    expect(
      within(stage).getByText(
        /The held-out fraction used once for the final unbiased estimate/,
      ),
    ).toBeInTheDocument();

    await userEvent.click(
      within(stage).getByRole("button", {
        name: "Held-out size: show suggested values",
      }),
    );
    const list = within(stage).getByRole("listbox", {
      name: "Held-out size suggested values",
    });
    await userEvent.click(within(list).getByRole("option", { name: "0.3" }));
    expect(within(stage).getByLabelText("Held-out size")).toHaveValue("0.3");

    // the honest emptying semantics: the component fires null, the form
    // (which always sends a number) retains the previous value and the
    // field snaps back once the blur commits
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    expect(within(stage).getByLabelText("Held-out size")).toHaveValue("0.3");

    const options = await trainPayload();
    expect(options["split"]).toEqual({
      strategy: "scaffold",
      smilesColumn: null,
      groupColumn: null,
      testSize: 0.3,
    });
  });
});

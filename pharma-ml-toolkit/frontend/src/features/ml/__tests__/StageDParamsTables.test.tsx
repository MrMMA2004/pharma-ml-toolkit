import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MLPage } from "@/features/ml/MLPage";
import { gotoStage } from "./mlStageNav";

/**
 * part23 Stage D §6.3/§6.4 — the satellite lanes' parameter tables
 * (the params tables the baseline inventory names: the repurposing
 * screen, and the multiobjective study's dials) ride the shared
 * SuggestedValueInput, as component-level user flows over the real
 * page mount:
 *
 *   the six §6.3 qualities — each field renders its sentence-case
 *                          label, its one-line scientific explanation
 *                          and the route's own pydantic bounds mirrored
 *                          as the range hint + the schema's default;
 *   the suggestions      — the chevron opens the list (the discrete
 *                          knobs anchor on the schema's endpoints, the
 *                          continuous lr on a log-spaced set around the
 *                          route's own default) and clicking one arms
 *                          the field and rides the request under the
 *                          SAME wire keys;
 *   the honest range     — an out-of-range typed value shows the
 *                          component's own alert AND trips the lane's
 *                          client-side gate, so the payload never
 *                          fires with it;
 *   no invented bounds   — the multiobjective dimension rows mirror NO
 *                          numeric range (SpaceDimension declares only
 *                          integral low < high — nothing exists to
 *                          mirror, so nothing is fabricated).
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, the runtime parsers, and the DOM are the real
 * ones. The queries are scoped to each lane's section — the page
 * mounts sibling lanes whose fields carry the same label nouns.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  admetEndpoints: vi.fn(),
  dtaRegistry: vi.fn(),
  repurposingRegistry: vi.fn(),
  repurposingScreen: vi.fn(),
  multiobjectiveRegistry: vi.fn(),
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
      admetEndpoints: mlMocks.admetEndpoints,
      dtaRegistry: mlMocks.dtaRegistry,
      repurposingRegistry: mlMocks.repurposingRegistry,
      repurposingScreen: mlMocks.repurposingScreen,
      multiobjectiveRegistry: mlMocks.multiobjectiveRegistry,
    },
  };
});

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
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

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

const RP_PROVENANCE = {
  backend: "pharmaml.ml.response_model",
  source: "CSB5/CaDRReS + burakcan-izmirli/DeepResponse",
  n_repositories: 3,
  shipped_checkpoints: 0,
  shipped_checkpoints_note: "the hybrid is NOT shipped",
  screen: "SYNTHETIC — the stand-in for a GDSC-sized table",
  disclaimer:
    "predicted IC50 values are model estimates over the synthetic screen",
};

const RP_REGISTRY = {
  split_strategies: { within_table: ["random"], cross_domain: "", source: "" },
  model: { family: "", formulation: "", direction: "", telemetry_fields: [], history_note: "" },
  hyperparameters: {
    n_factors: { default: 3, max: 10 },
    lr: { default: 0.05, min: 0.001, max: 0.5 },
    max_epochs: { default: 200, max: 1000 },
    seed: { default: 42, max: 2147483647 },
    note: "",
  },
  screen: {
    defaults: {},
    bounds: {},
    label: "SYNTHETIC — a seeded IC50 screen",
  },
  repurposing: {
    schema: ["cell_line", "drug", "predicted_ic50", "rank"],
    ordering: "most-sensitive first",
    source: "",
    response_limits: { profiles: "1..8", top_k_per_profile: "1..10" },
  },
  metrics: { keys: ["rmse"], threshold: 6.0, note: "" },
  provenance: RP_PROVENANCE,
  screen_url: "/api/v1/repurposing/screen",
  note: "",
};

function screenResponse() {
  return {
    request: {
      n_cells: 12,
      n_drugs: 8,
      n_features: 6,
      n_factors: 3,
      lr: 0.05,
      max_epochs: 200,
      noise: 0.3,
      observed: 0.8,
      seed: 42,
      top_k: 5,
      profiles: 3,
    },
    screen: {
      cells: ["C01", "C02", "C03"],
      drugs: ["D01", "D02", "D03", "D04"],
      features: ["F1", "F2", "F3"],
      n_cells: 12,
      n_drugs: 8,
      n_features: 6,
      n_observed: 77,
      n_entries: 96,
      observed_fraction: 0.802,
      label: "SYNTHETIC seeded screen — not real pharmacology",
    },
    training: {
      epochs_run: 143,
      max_epochs: 200,
      stopped_early: false,
      observed_rmse: 0.512,
      first_epoch_rmse: 1.918,
      first_epoch: 1,
      first_epoch_ndcg: 0.61,
      n_factors: 3,
      note: "",
    },
    metrics: {
      rmse: 0.512,
      mae: 0.401,
      r2: 0.79,
      pcc: 0.89,
      scc: 0.88,
      accuracy: 0.9,
      precision: 0.8,
      recall: 0.75,
      f1: 0.77,
      mcc: 0.7,
    },
    candidates: {
      n_profiles: 1,
      n_ranked_rows_total: 4,
      top_k: 5,
      per_profile: {
        C01: [
          { drug: "D03", predicted_ic50: 2.11, rank: 1 },
          { drug: "D07", predicted_ic50: 2.84, rank: 2 },
        ],
      },
      ordering: "lowest predicted IC50 = rank 1",
    },
    provenance: RP_PROVENANCE,
    note: "",
  };
}

beforeEach(() => {
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  mlMocks.trained.mockResolvedValue({ models: [] });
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
  // structurally complete DTA registry stub — the DTA stage renders
  // off these fields the moment the registry parses, so the page under
  // test never crashes its neighbour while this suite drives the
  // params tables (the same lesson the RepurposingLane suite records)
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
    ligand_features: { family: "ecfp", n_bits: 2048, source: "" },
    paired_width: { base: 2071, with_dipeptides: 2472 },
    metrics: [],
    demo_frame: { rows: 12, note: "" },
    provenance: {
      backend: "pharmaml.ml.dta",
      source: "",
      n_alphabets: 3,
      shipped_checkpoints: 0,
      shipped_checkpoints_note: "",
      disclaimer: "",
    },
    features_url: "",
    note: "",
  });
  mlMocks.repurposingRegistry.mockResolvedValue(RP_REGISTRY);
  mlMocks.multiobjectiveRegistry.mockResolvedValue({
    tunable_objectives: { ledger: {} },
    provenance: { shipped_checkpoints: 0 },
  });
  mlMocks.repurposingScreen.mockReset();
});

async function repurposingLane(): Promise<HTMLElement> {
  // the lane renders only on its own stage — open it first (the
  // heading is the shell's stage h2; its section wraps the lane)
  await gotoStage("Drug Repurposing");
  const heading = await screen.findByRole("heading", {
    name: "Drug Repurposing",
  });
  return heading.closest("section") as HTMLElement;
}

async function multiobjectiveLane(): Promise<HTMLElement> {
  // the lane renders only on its own stage — open it first (the
  // heading is the shell's stage h2; its section wraps the lane)
  await gotoStage("Multi-objective Optimization");
  const heading = await screen.findByRole("heading", {
    name: "Multi-objective Optimization",
  });
  return heading.closest("section") as HTMLElement;
}

describe("the satellite lanes' params tables ride the shared SuggestedValueInput", () => {
  it("renders the repurposing table's §6.3 qualities and rides the picked suggestions through the request", async () => {
    mlMocks.repurposingScreen.mockResolvedValue(screenResponse());
    render(<MLPage />);
    const lane = await repurposingLane();

    // the sentence-case label, the one-line scientific explanation,
    // and the route's own bound ride the hint line
    // (RepurposingScreenRequest n_cells: ge=4, le=40, default=12)
    expect(within(lane).getByText("Cell lines")).toBeInTheDocument();
    expect(
      within(lane).getByText(
        /Rows of the synthetic screen — each cell line contributes one genomic profile/,
      ),
    ).toBeInTheDocument();
    expect(within(lane).getByText(/valid range 4–40/)).toBeInTheDocument();
    expect(within(lane).getByText(/default 12/)).toBeInTheDocument();

    // the discrete knob's suggestions anchor on the schema's own
    // endpoints; clicking one arms the field
    await userEvent.click(
      within(lane).getByRole("button", {
        name: "Cell lines: show suggested values",
      }),
    );
    const list = within(lane).getByRole("listbox", {
      name: "Cell lines suggested values",
    });
    expect(
      within(list).getByRole("option", { name: /^12/ }),
    ).toBeInTheDocument();
    await userEvent.click(within(list).getByRole("option", { name: "24" }));
    expect(within(lane).getByLabelText("Cell lines")).toHaveValue("24");

    // the continuous knob's suggestion set is log-spaced inside the
    // schema's own 0.001–0.5 range (0.01 = the CaDRReS paper's runs)
    await userEvent.click(
      within(lane).getByRole("button", {
        name: "Learning rate: show suggested values",
      }),
    );
    const lrList = within(lane).getByRole("listbox", {
      name: "Learning rate suggested values",
    });
    for (const value of ["0.001", "0.01", "0.05", "0.1"]) {
      expect(
        within(lrList).getByRole("option", { name: new RegExp("^" + value) }),
      ).toBeInTheDocument();
    }
    await userEvent.click(
      within(lrList).getByRole("option", { name: "0.01" }),
    );
    expect(within(lane).getByLabelText("Learning rate")).toHaveValue("0.01");

    // the picked values ride the request under the SAME wire keys; the
    // untouched knobs carry the schema's own defaults
    await userEvent.click(
      within(lane).getByRole("button", { name: "Run the screen" }),
    );
    await waitFor(() => {
      expect(mlMocks.repurposingScreen).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.repurposingScreen).toHaveBeenCalledWith({
      n_cells: 24,
      n_drugs: 8,
      n_features: 6,
      n_factors: 3,
      lr: 0.01,
      max_epochs: 200,
      noise: 0.3,
      observed: 0.8,
      seed: 42,
      top_k: 5,
      profiles: 3,
    });
  });

  it("shows the honest out-of-range alert and never fires the payload with it", async () => {
    render(<MLPage />);
    const lane = await repurposingLane();

    const cells = within(lane).getByLabelText("Cell lines");
    fireEvent.change(cells, { target: { value: "3" } });
    // the component's own honest alert (never a silent discard)…
    expect(cells.getAttribute("aria-invalid")).toBe("true");
    const field = cells.closest(".suggested-value-input") as HTMLElement;
    expect(within(field).getByRole("alert")).toHaveTextContent(
      /below the valid range \(minimum 4\)/,
    );
    expect(cells).toHaveValue("3");

    // …and the lane's own gate blocks the request — the payload never
    // changes (no call fires at all)
    await userEvent.click(
      within(lane).getByRole("button", { name: "Run the screen" }),
    );
    expect(
      await screen.findByText(/needs at least 4 cell lines/),
    ).toBeInTheDocument();
    expect(mlMocks.repurposingScreen).not.toHaveBeenCalled();
  });

  it("mirrors no fabricated range on the multiobjective dimension rows and arms a picked trial count", async () => {
    render(<MLPage />);
    const lane = await multiobjectiveLane();

    // the dimension rows: SpaceDimension declares only integral
    // low < high — NO numeric bound exists, so no range hint is
    // invented (only the schema's own default rides the line)
    const lowField = within(lane)
      .getByText("n_estimators low")
      .closest(".suggested-value-input") as HTMLElement;
    expect(lowField).not.toBeNull();
    expect(within(lowField).getByText(/default 10/)).toBeInTheDocument();
    expect(within(lowField).queryByText(/valid range/)).toBeNull();

    // the study dial's suggestions anchor on the route's 1..60 budget
    await userEvent.click(
      within(lane).getByRole("button", {
        name: "Trials: show suggested values",
      }),
    );
    const list = within(lane).getByRole("listbox", {
      name: "Trials suggested values",
    });
    expect(
      within(list).getByRole("option", { name: /^20/ }),
    ).toBeInTheDocument();
    await userEvent.click(within(list).getByRole("option", { name: "40" }));
    expect(within(lane).getByLabelText("Trials")).toHaveValue("40");
  });
});

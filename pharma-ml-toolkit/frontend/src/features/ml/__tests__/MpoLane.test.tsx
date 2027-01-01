import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/api/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";
import { renderAtStage } from "./mlStageNav";

/**
 * part34 Phase 5 — the molecule-level MPO card of the ADMET Profile
 * stage as a complete component-level user flow:
 *
 *   the registry line    — the card renders the backend's own
 *                          vocabulary summary (goals, physchem
 *                          properties, schema) off the mocked
 *                          registry answer;
 *   the score submission — the SMILES lines + the constraint rows
 *                          become the honest request, and the ranked
 *                          table renders the REAL parsed payload;
 *   invalid rows         — an unparsable SMILES reports itself
 *                          verbatim, never dropped silently;
 *   typed errors         — the backend's own 422 surfaces verbatim
 *                          through the error banner;
 *   client-side gating   — an empty batch and malformed bounds never
 *                          leave the page;
 *   bilingual chrome     — the card rides the live locale through the
 *                          `mlMpo` branch with equal key inventories.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  admetEndpoints: vi.fn(),
  admetScore: vi.fn(),
  mpoRegistry: vi.fn(),
  mpoScore: vi.fn(),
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
      admetScore: mlMocks.admetScore,
      mpoRegistry: mlMocks.mpoRegistry,
      mpoScore: mlMocks.mpoScore,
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

const MPO_REGISTRY = {
  schema: "pharmaml-mpo/1",
  goals: ["maximize", "minimize", "target", "range"],
  physchem_properties: [
    "molecular_weight",
    "logP",
    "hydrogen_bond_acceptors",
    "hydrogen_bond_donors",
    "Lipinski",
    "QED",
    "stereo_centers",
    "tpsa",
    "PAINS_alert",
    "BRENK_alert",
    "NIH_alert",
  ],
  limits: { max_smiles: 200, max_constraints: 32 },
  provenance: {
    backend: "pharmaml.ml.mpo",
    schema: "pharmaml-mpo/1",
    source: "Derringer-Suich",
    shipped_models: 0,
    shipped_models_note: "no learned endpoint model ships",
    disclaimer:
      "MPO scores are model estimates over the supplied properties or SMILES — never experimental facts",
  },
  score_url: "/api/v1/mpo/score",
  notes: [],
};

function scoreResponse() {
  return {
    schema: "pharmaml-mpo/1",
    backend: "pharmaml.ml.mpo.score_mpo",
    smiles_column: "smiles",
    constraints: [
      {
        property: "QED",
        goal: "maximize",
        low: 0,
        high: 1,
        target: null,
        weight: 1,
        exponent: 1,
        required: false,
        source: "physchem_panel",
      },
    ],
    n_rows: 3,
    n_valid: 2,
    n_invalid: 1,
    n_feasible: 2,
    invalid_rows: [
      { row: 2, smiles: "not-a-smiles", reason: "unparsable SMILES" },
    ],
    rows: [
      {
        row: 0,
        smiles: "CC(=O)Oc1ccccc1C(=O)O",
        properties: { QED: 0.855 },
        desirability: { QED: 0.855 },
        score: 0.855,
        feasible: true,
        violations: [],
      },
      {
        row: 1,
        smiles: "CN1C=NC2=C1C(=O)N(C)C(=O)N2C",
        properties: { QED: 0.773 },
        desirability: { QED: 0.773 },
        score: 0.773,
        feasible: true,
        violations: [],
      },
    ],
    rows_truncated: false,
    best: {
      row: 0,
      smiles: "CC(=O)Oc1ccccc1C(=O)O",
      properties: { QED: 0.855 },
      desirability: { QED: 0.855 },
      score: 0.855,
      feasible: true,
      violations: [],
    },
    notes: [],
    provenance: MPO_REGISTRY.provenance,
  };
}

beforeEach(() => {
  getSettingsStore().update({ language: "en" });
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  mlMocks.trained.mockResolvedValue({ models: [] });
  mlMocks.admetEndpoints.mockResolvedValue({
    endpoints: [],
    categories: [],
    radial_axes: [],
    low_confidence_endpoints: [],
    provenance: {
      backend: "pharmaml.ml.admet",
      source: "admet_ai",
      n_endpoints: 52,
      n_learned_endpoints: 41,
      shipped_ensembles: 0,
      shipped_ensembles_note: "not shipped",
      low_performance_threshold: 0.6,
      disclaimer: "model estimates",
    },
    score_url: "/api/v1/admet/score",
    note: "",
  });
  mlMocks.mpoRegistry.mockResolvedValue(MPO_REGISTRY);
  mlMocks.mpoScore.mockReset();
});

describe("the molecule MPO lane in the ADMET Profile stage", () => {
  it("renders the registry vocabulary line and the default constraints", async () => {
    await renderAtStage("ADMET Profile");
    await waitFor(() => {
      expect(screen.getByText(en.mlMpo.cardTitle)).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(
        screen.getByText(/Registry: 4 goals · 11 physchem properties · schema pharmaml-mpo\/1/),
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText(en.mlMpo.smilesAria)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlMpo.addConstraintButton }),
    ).toBeInTheDocument();
  });

  it("posts the SMILES batch + constraints and renders the ranked table", async () => {
    const user = userEvent.setup();
    mlMocks.mpoScore.mockResolvedValue(scoreResponse());
    await renderAtStage("ADMET Profile");
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: en.mlMpo.scoreButton }),
      ).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: en.mlMpo.scoreButton }));
    await waitFor(() => expect(mlMocks.mpoScore).toHaveBeenCalledTimes(1));
    const request = mlMocks.mpoScore.mock.calls[0]![0] as {
      smiles: string[];
      constraints: { property: string; goal: string; low: number; high: number }[];
    };
    expect(request.smiles).toEqual([
      "CC(=O)Oc1ccccc1C(=O)O",
      "CN1C=NC2=C1C(=O)N(C)C(=O)N2C",
      "not-a-smiles",
    ]);
    expect(request.constraints[0]).toMatchObject({
      property: "QED",
      goal: "maximize",
      low: 0,
      high: 1,
    });
    expect(request.constraints[1]).toMatchObject({
      property: "molecular_weight",
      goal: "range",
      low: 100,
      high: 500,
    });
    await waitFor(() => {
      expect(
        screen.getByText(/3 rows · 2 valid · 1 invalid \(invalid rows report themselves\) · 2 feasible/),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/row 2 \(not-a-smiles\): unparsable SMILES/)).toBeInTheDocument();
    expect(screen.getByText(/Best feasible: CC\(=O\)Oc1ccccc1C\(=O\)O \(score 0.855\)/)).toBeInTheDocument();
    expect(screen.getByText(/Ranked molecules — top 2 of 2 valid/)).toBeInTheDocument();
    expect(screen.getByText("0.855")).toBeInTheDocument();
  });

  it("gates an empty SMILES batch before any request", async () => {
    const user = userEvent.setup();
    await renderAtStage("ADMET Profile");
    const textarea = await screen.findByLabelText(en.mlMpo.smilesAria);
    fireEvent.change(textarea, { target: { value: "  \n " } });
    await user.click(screen.getByRole("button", { name: en.mlMpo.scoreButton }));
    expect(mlMocks.mpoScore).not.toHaveBeenCalled();
    expect(screen.getByText(en.mlMpo.emptySmilesError)).toBeInTheDocument();
  });

  it("surfaces the backend's typed 422 verbatim", async () => {
    const user = userEvent.setup();
    mlMocks.mpoScore.mockRejectedValue(
      new ApiError(422, "score_mpo: unknown property 'bogus'"),
    );
    await renderAtStage("ADMET Profile");
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: en.mlMpo.scoreButton }),
      ).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: en.mlMpo.scoreButton }));
    await waitFor(() => {
      expect(screen.getByText(/unknown property 'bogus'/)).toBeInTheDocument();
    });
  });

  it("adds a constraint row and removes it by its aria label", async () => {
    const user = userEvent.setup();
    await renderAtStage("ADMET Profile");
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: en.mlMpo.addConstraintButton }),
      ).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: en.mlMpo.addConstraintButton }));
    expect(
      screen.getByLabelText("MPO constraint 3 property"),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "remove MPO constraint 3" }),
    );
    expect(
      screen.queryByLabelText("MPO constraint 3 property"),
    ).not.toBeInTheDocument();
  });

  it("renders the Persian chrome from the mlMpo branch", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /پروفایلِ ADMET/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.mlMpo.cardTitle)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: fa.mlMpo.scoreButton }),
    ).toBeInTheDocument();
    expect(Object.keys(fa.mlMpo).sort()).toEqual(Object.keys(en.mlMpo).sort());
  });
});

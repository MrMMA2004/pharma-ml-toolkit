import { screen, waitFor } from "@testing-library/react";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r563 — the ML page's ADMET + DTA ARIA lane, the
 * thirty-rounds aria-label firing) — the two dataset-free specialist
 * stages' batch textareas carry their accessible names from the live
 * dictionaries: the ADMET scorecard's SMILES batch textarea through the
 * ``mlAdmet`` branch (``smilesBatchAria``) and the drug–target
 * interaction lane's pairs batch textarea through the ``mlDta`` branch
 * (``pairsBatchAria``).
 *
 * The English values are byte-identical to the page's pre-flight aria
 * literals; every VALUE stays machine — the seeded SMILES and
 * SMILES,PROTEIN[,AFFINITY] textarea payloads, the registry counts and
 * category names, and the backend's own notes. The machine tokens
 * (ADMET, SMILES, DTA) stay Latin inside the Persian prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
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
  dtaRegistry: vi.fn(),
  dtaFeatures: vi.fn(),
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
      dtaRegistry: mlMocks.dtaRegistry,
      dtaFeatures: mlMocks.dtaFeatures,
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
  name: "admet-fixture.csv",
  source_filename: "admet-fixture.csv",
  size_bytes: 512,
  shape: [12, 4],
  columns: ["smiles", "grp", "x"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["x"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["smiles", "grp"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const ADMET_REGISTRY = {
  endpoints: Array.from({ length: 52 }, (_, i) => ({
    id: `endpoint_${i}`,
    category: ["Physicochemical", "Absorption", "Distribution", "Excretion", "Metabolism", "Toxicity"][i % 6],
    task_type: "classification",
    units: "-",
    minimum: 0.0,
    maximum: 1.0,
    species: "human",
    size: 1000 + i,
    quality: i % 7 === 0 ? 0.5 : 0.9,
    low_confidence: i % 7 === 0,
  })),
  categories: ["Physicochemical", "Absorption", "Distribution", "Excretion", "Metabolism", "Toxicity"],
  radial_axes: [
    { endpoint: "BBB_Martins", label: "Blood-Brain Barrier Safe", invert: true },
    { endpoint: "ClinTox", label: "Non-Toxic", invert: true },
    { endpoint: "Solubility_AqSolDB", label: "Soluble", invert: false },
    { endpoint: "Bioavailability_Ma", label: "Bioavailable", invert: false },
    { endpoint: "hERG", label: "hERG Safe", invert: true },
  ],
  low_confidence_endpoints: ["endpoint_0", "endpoint_7", "endpoint_14"],
  provenance: {
    backend: "pharmaml.ml.admet",
    source: "swansonk14/admet_ai v2.0.1",
    n_endpoints: 52,
    n_learned_endpoints: 41,
    shipped_ensembles: 0,
    shipped_ensembles_note: "the 41 TDC-trained chemprop ensembles are NOT shipped (torch checkpoints)",
    low_performance_threshold: 0.6,
    disclaimer: "predicted ADMET properties are model estimates, not experimentally established facts",
  },
  score_url: "/api/v1/admet/score",
  note: "sync-only light compute",
};

const DTA_REGISTRY = {
  alphabets: {
    protein: { n_symbols: 25, padding_code: 0, symbols: { A: 1, Z: 25 }, encoding: "1-based labels, zero reserved for padding", source: "DeepDTA CHARPROTSET verbatim" },
    smiles_isomeric: { n_symbols: 64, padding_code: 0, symbols: { C: 42 }, encoding: "the supplied string is encoded as-is", source: "DeepDTA CHARISOSMISET verbatim" },
    smiles_canonical: { n_symbols: 62, padding_code: 0, symbols: { "#": 1 }, encoding: "same contract, the 62-symbol canonical set", source: "DeepDTA CHARCANSMISET verbatim" },
  },
  amino_acids: Array.from("ACDEFGHIKLMNPQRSTVWY"),
  protein_features: {
    n_base: 23,
    base_columns: ["prot_length", "prot_standard_fraction", "prot_nonstandard_fraction"],
    n_dipeptide_extras: 401,
    n_with_dipeptides: 424,
    note: "non-standard residues are counted explicitly",
  },
  ligand_features: { family: "ecfp", n_bits: 2048, source: "the toolkit's own compute_feature_frame" },
  paired_width: { base: 2071, with_dipeptides: 2472 },
  metrics: [{ name: "deepdta_rm2", description: "DeepDTA's get_rm2 external-prediction metric" }],
  demo_frame: { rows: 12, note: "twelve synthetic, clearly non-benchmark pairs" },
  provenance: {
    backend: "pharmaml.ml.dta",
    source: "hkmztrk/DeepDTA — the alphabets and rm2 ported verbatim",
    n_alphabets: 3,
    shipped_checkpoints: 0,
    shipped_checkpoints_note:
      "the DeepDTA CNN, DeepPurpose, DGL-LifeSci and TorchDrug checkpoints are NOT shipped — the feature/metric boundary",
    disclaimer:
      "paired DTA features are deterministic encodings, not learned affinity predictions — no Kd/Ki/pIC50 value is produced here",
  },
  features_url: "/api/v1/dta/features",
  note: "sync-only light compute; up to 100 pairs per call",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.admetEndpoints.mockReset().mockResolvedValue(ADMET_REGISTRY);
  mlMocks.admetScore.mockReset();
  mlMocks.mpoRegistry.mockReset().mockResolvedValue({
    schema: "pharmaml-mpo/1",
    goals: ["maximize", "minimize", "target", "range"],
    physchem_properties: ["QED"],
    limits: { max_smiles: 200, max_constraints: 32 },
    provenance: { backend: "pharmaml.ml.mpo", schema: "pharmaml-mpo/1", source: "x", shipped_models: 0, shipped_models_note: "", disclaimer: "disclaimer" },
    score_url: "/api/v1/mpo/score",
    notes: [],
  });
  mlMocks.mpoScore.mockReset();
  mlMocks.dtaRegistry.mockReset().mockResolvedValue(DTA_REGISTRY);
  mlMocks.dtaFeatures.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML ADMET + DTA ARIA lane under the live locale (r563)", () => {
  it("renders the ADMET stage's batch aria from the dictionary with the machine payload standing", async () => {
    await renderAtStage("ADMET Profile");

    // the ADMET textarea's accessible name rides the branch (the
    // pre-flight aria literal, byte-identical)
    const smilesArea = screen.getByLabelText(
      en.mlAdmet.smilesBatchAria,
    ) as HTMLTextAreaElement;
    expect(smilesArea).toBeInTheDocument();

    // the seeded machine SMILES payload survives (never localized)
    expect(smilesArea.value).toContain("CC(=O)Oc1ccccc1C(=O)O");
    expect(smilesArea.value).toContain("CN1C=NC2=C1C(=O)N(C)C(=O)N2C");

    // the registry line's machine counts ride the branch templates
    await waitFor(() => {
      expect(
        screen.getByText(/Registry: 52 endpoints across 6 categories/),
      ).toBeInTheDocument();
    });
  });

  it("renders the DTA stage's batch aria from the dictionary with the machine payload standing", async () => {
    await renderAtStage("Drug–Target Interaction");

    // the DTA textarea's accessible name rides its own branch
    const pairsArea = screen.getByLabelText(
      en.mlDta.pairsBatchAria,
    ) as HTMLTextAreaElement;
    expect(pairsArea).toBeInTheDocument();

    // the seeded machine pairs payload survives (SMILES,PROTEIN,AFFINITY
    // rows, verbatim)
    expect(pairsArea.value).toContain("CCO,MKTAYIAKQRQISFVKSHFSRQ,5.0");
    expect(pairsArea.value).toContain("CCC,ACDEFGHIKLMNPQRSTVWY,6.0");

    // the registry line's machine alphabet counts ride the templates
    await waitFor(() => {
      expect(
        screen.getByText(/Alphabets: 25 protein symbols/),
      ).toBeInTheDocument();
    });
  });

  it("switches to Persian at runtime: both stages' aria names follow, the machine payloads survive", async () => {
    await renderAtStage("ADMET Profile");

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the Persian aria name follows with the machine tokens Latin
    expect(fa.mlAdmet.smilesBatchAria).toContain("ADMET");
    expect(fa.mlAdmet.smilesBatchAria).toContain("SMILES");
    const smilesArea = screen.getByLabelText(
      fa.mlAdmet.smilesBatchAria,
    ) as HTMLTextAreaElement;
    expect(smilesArea.value).toContain("CC(=O)Oc1ccccc1C(=O)O");
    expect(
      screen.queryByLabelText(en.mlAdmet.smilesBatchAria),
    ).not.toBeInTheDocument();
  });

  it("the DTA lane's Persian aria name follows its own branch with the machine payload surviving", async () => {
    await renderAtStage("Drug–Target Interaction");

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the Persian aria name follows with the DTA token Latin
    expect(fa.mlDta.pairsBatchAria).toContain("DTA");
    const pairsArea = screen.getByLabelText(
      fa.mlDta.pairsBatchAria,
    ) as HTMLTextAreaElement;
    expect(pairsArea.value).toContain("CCO,MKTAYIAKQRQISFVKSHFSRQ,5.0");
    expect(
      screen.queryByLabelText(en.mlDta.pairsBatchAria),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventories, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventories (a missing or extra key is a red test)
    expect(Object.keys(fa.mlAdmet).sort()).toEqual(
      Object.keys(en.mlAdmet).sort(),
    );
    expect(Object.keys(fa.mlDta).sort()).toEqual(
      Object.keys(en.mlDta).sort(),
    );

    // the English frozen anchors (the pre-flight aria literals verbatim)
    expect(en.mlAdmet.smilesBatchAria).toBe("ADMET SMILES batch");
    expect(en.mlDta.pairsBatchAria).toBe("DTA pairs batch");

    // the machine tokens stay Latin inside the Persian aria prose
    expect(fa.mlAdmet.smilesBatchAria).toContain("ADMET");
    expect(fa.mlAdmet.smilesBatchAria).toContain("SMILES");
    expect(fa.mlDta.pairsBatchAria).toContain("DTA");

    // the Persian aria values are real Persian (Arabic-script characters)
    expect(/[\u0600-\u06FF]/.test(fa.mlAdmet.smilesBatchAria)).toBe(true);
    expect(/[\u0600-\u06FF]/.test(fa.mlDta.pairsBatchAria)).toBe(true);
  });
});

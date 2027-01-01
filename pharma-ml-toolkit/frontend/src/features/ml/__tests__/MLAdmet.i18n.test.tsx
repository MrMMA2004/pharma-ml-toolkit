import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r512 — the ML page-body's ADMET scorecard lane, the
 * thirty-rounds firing continuing) — the stage rides the live locale
 * through the new ``mlAdmet`` branch: the intro note with its
 * vendored-registry prose, the registry line over the backend's own
 * counts, the SMILES label with its {0} batch cap, the Score button
 * with its busy label, and the valid/invalid verdict line with the
 * provenance machine tokens riding the {2}/{3} slots.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the SMILES payload, the
 * registry's own endpoint/category counts and names, the
 * provenance's backend id and shipped-ensemble count, and the
 * backend's own disclaimer rendered verbatim. The machine tokens
 * (ml/admet.py, swansonk14/admet_ai, DrugBank, provenance) stay Latin
 * inside the Persian prose; the textarea's aria-label stays
 * page-local.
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

/** The scored answer: one valid molecule + one honest invalid row —
 * the verdict line's two sides at once. */
const ASPIRIN_CARD = {
  smiles: "CC(=O)Oc1ccccc1C(=O)O",
  valid: true,
  physchem: {
    molecular_weight: 180.157,
    logP: 1.31,
    hydrogen_bond_acceptors: 3.0,
    hydrogen_bond_donors: 1.0,
    Lipinski: 4.0,
    QED: 0.855,
    stereo_centers: 0.0,
    tpsa: 63.6,
    PAINS_alert: 0.0,
    BRENK_alert: 0.0,
    NIH_alert: 0.0,
  },
  radial: { "Blood-Brain Barrier Safe": 88.9, "hERG Safe": 84.1 },
  low_confidence_endpoints: ["endpoint_0"],
};

const INVALID_CARD = {
  smiles: "not-a-molecule",
  valid: false,
  error: "invalid SMILES: 'not-a-molecule'",
};

function scoreResponse(molecules: unknown[]) {
  const nValid = molecules.filter(
    (m) => (m as { valid: boolean }).valid === true,
  ).length;
  return {
    n_smiles: molecules.length,
    n_valid: nValid,
    n_invalid: molecules.length - nValid,
    molecules,
    provenance: ADMET_REGISTRY.provenance,
    note: "the radial axes use the offline physchem stand-ins",
  };
}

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
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML ADMET lane under the live locale (r512)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("ADMET Profile");

    // the intro note rides the branch (with the machine registry
    // counts composed through the template's slots)
    await waitFor(() => {
      expect(screen.getByText(/The ADMET lane/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The ADMET lane/);
    expect(intro.textContent ?? "").toContain("swansonk14/admet_ai");
    expect(
      screen.getByText(/Registry: 52 endpoints across 6 categories/),
    ).toBeInTheDocument();
    expect(intro.textContent ?? "").toContain(
      "(Physicochemical · Absorption · Distribution · Excretion · Metabolism · Toxicity)",
    );
    expect(intro.textContent ?? "").toContain(
      "3 endpoints below the vendor's 0.6 quality threshold.",
    );

    // the SMILES label rides the template with the machine cap
    const area = screen.getByLabelText("ADMET SMILES batch") as HTMLTextAreaElement;
    expect(area.value).toContain("CC(=O)Oc1ccccc1C(=O)O");
    expect(
      screen.getByText(en.mlAdmet.smilesLabelTemplate.replace("{0}", "100")),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlAdmet.scoreButton }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine knobs survive", async () => {
    await renderAtStage("ADMET Profile");
    await waitFor(() => {
      expect(screen.getByText(/Registry: 52 endpoints/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the intro + registry line follow with the tokens Latin
    const intro = screen.getByText(/مسیرِ ADMET/);
    expect(intro.textContent ?? "").toContain("ml/admet.py");
    expect(intro.textContent ?? "").toContain("swansonk14/admet_ai");
    expect(intro.textContent ?? "").toContain("52 نقطه‌پایان");
    expect(intro.textContent ?? "").toContain("Physicochemical · Absorption");
    expect(
      screen.queryByText(/The part13 §11\.1 lane/),
    ).not.toBeInTheDocument();

    // the label template follows with the machine cap; the aria chrome
    // follows the locale too (the r562-591 aria long-tail class)
    expect(
      screen.getByText(fa.mlAdmet.smilesLabelTemplate.replace("{0}", "100")),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlAdmet.smilesBatchAria),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlAdmet.scoreButton }),
    ).toBeInTheDocument();
  });

  it("the score drive: the verdict line rides the template with the machine payload standing", async () => {
    mlMocks.admetScore.mockResolvedValueOnce(
      scoreResponse([ASPIRIN_CARD, INVALID_CARD]),
    );
    await renderAtStage("ADMET Profile");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlAdmet.scoreButton }),
    );
    await waitFor(() => {
      expect(mlMocks.admetScore).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.admetScore).toHaveBeenCalledWith([
      "CC(=O)Oc1ccccc1C(=O)O",
      "CN1C=NC2=C1C(=O)N(C)C(=O)N2C",
    ]);

    // the verdict line rides the template with the machine slots
    await waitFor(() => {
      expect(screen.getByText(/1 valid · 1 invalid/)).toBeInTheDocument();
    });
    const verdict = screen.getByText(/1 valid · 1 invalid/);
    expect(verdict.textContent ?? "").toContain(
      "provenance pharmaml.ml.admet — 0 shipped ensembles (the honest absence, stated)",
    );
    // the backend's own disclaimer renders verbatim (machine)
    expect(
      screen.getByText(
        /predicted ADMET properties are model estimates, not experimentally established facts/,
      ),
    ).toBeInTheDocument();
    // the per-row machine card chrome stands (the child component's
    // own verdict badge)
    expect(
      screen.getByText("invalid SMILES — reported per-row"),
    ).toBeInTheDocument();

    // the runtime switch — the Persian verdict line follows with the
    // machine counts surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianVerdict = screen.getByText(/1 معتبر · 1 نامعتبر/);
    expect(persianVerdict.textContent ?? "").toContain("provenance pharmaml.ml.admet");
    expect(persianVerdict.textContent ?? "").toContain(
      "غیابِ صادقانه، بیان‌شده",
    );
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /پروفایلِ ADMET/ }),
    );

    await waitFor(() => {
      expect(screen.getByText(/مسیرِ ADMET/)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: fa.mlAdmet.scoreButton }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(fa.mlAdmet.smilesBatchAria)).toBeInTheDocument();
    expect(
      screen.queryByText(/The part13 §11\.1 lane/),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlAdmet).sort()).toEqual(
      Object.keys(en.mlAdmet).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    for (const [key, literal] of Object.entries({
      "registryLineTemplate": "Registry: {0} endpoints across {1} categories ({2}); {3} endpoints below the vendor's 0.6 quality threshold.",
      "smilesLabelTemplate": "SMILES (one per line, up to {0})",
      "scoreButton": "Score ADMET",
      "scoringLabel": "Scoring…",
      "resultLineTemplate": "{0} valid · {1} invalid (invalid rows report themselves) · provenance {2} — {3} shipped ensembles (the honest absence, stated)",
    })) {
      expect((en.mlAdmet as Record<string, string>)[key]).toBe(literal);
    }
    expect(en.mlAdmet.introNote).toBe(
      "The ADMET lane over the REAL vendored backend (ml/admet.py — swansonk14/admet_ai's own registry): the 11-property physicochemical panel with the three structural-alert counters, the five-axis radial summary on the DrugBank percentile grid, and the low-confidence warnings. Predicted values are model estimates, never experimental facts; the 41 learned ensembles are not shipped — the radial axes use the honest offline stand-ins.",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const [key, token] of Object.entries({
      "introNote": "ml/admet.py",
      "registryLineTemplate": "0.6",
      "smilesLabelTemplate": "SMILES",
      "resultLineTemplate": "provenance",
    })) {
      expect((fa.mlAdmet as Record<string, string>)[key]).toContain(token);
    }

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlAdmet.registryLineTemplate).toContain("{3}");
    expect(fa.mlAdmet.registryLineTemplate).toContain("{3}");
    expect(en.mlAdmet.resultLineTemplate).toContain("{2}");
    expect(fa.mlAdmet.resultLineTemplate).toContain("{3}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlAdmet)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r514 — the ML page-body's drug–target interaction
 * lane, the thirty-rounds firing continuing) — the stage rides the
 * live locale through the new ``mlDta`` branch: the intro note with
 * the DeepDTA alphabet prose, the registry line over the backend's
 * own alphabet/width counts, the pairs label with its {0} pair cap,
 * the dipeptide toggle, the Featurize button with its busy label, the
 * matrix line with its affinity/no-affinity suffixes, the dropped-row
 * line, and the provenance line.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the textarea's pair payload,
 * the dipeptide flag, the alphabet/ECFP/AAC/width counts, the kept/
 * dropped accounting, the affinity statistics, and the backend's own
 * disclaimer rendered verbatim. The machine tokens (ml/dta.py,
 * DeepDTA, DeepPurpose/DGL-LifeSci/TorchDrug, SMILES,PROTEIN[,AFFINITY],
 * ECFP, AAC, provenance) stay Latin inside the Persian prose; the
 * textarea's aria-label stays page-local.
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
  name: "dta-fixture.csv",
  source_filename: "dta-fixture.csv",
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

const DTA_PROVENANCE = {
  backend: "pharmaml.ml.dta",
  source: "hkmztrk/DeepDTA — the alphabets and rm2 ported verbatim",
  n_alphabets: 3,
  shipped_checkpoints: 0,
  shipped_checkpoints_note:
    "the DeepDTA CNN, DeepPurpose, DGL-LifeSci and TorchDrug checkpoints are NOT shipped — the feature/metric boundary",
  disclaimer:
    "paired DTA features are deterministic encodings, not learned affinity predictions — no Kd/Ki/pIC50 value is produced here",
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
  provenance: DTA_PROVENANCE,
  features_url: "/api/v1/dta/features",
  note: "sync-only light compute; up to 100 pairs per call",
};

function proteinRow(overrides: Record<string, unknown> = {}) {
  const aac: Record<string, number> = {};
  for (const symbol of "ACDEFGHIKLMNPQRSTVWY") {
    aac[symbol] = 0.05;
  }
  return {
    prot_length: 22,
    prot_standard_fraction: 1.0,
    prot_nonstandard_fraction: 0.0,
    aac,
    ...overrides,
  };
}

function pairCard(index: number, smiles: string, protein: string, affinity: number) {
  return { index, smiles, protein, valid: true, protein_row: proteinRow(), affinity };
}

/** The featurized answer: two kept pairs with affinity + one honest
 * dropped row — the matrix line's both sides at once. */
function featuresResponse(rows: unknown[], dropped: unknown[]) {
  const keptIndices = rows
    .map((row, i) => ((row as { valid: boolean }).valid ? i : -1))
    .filter((i) => i >= 0);
  const affinityValues = keptIndices.map(
    (i) => (rows[i] as { affinity: number }).affinity ?? 0,
  );
  return {
    n_pairs: rows.length + dropped.length,
    n_kept: keptIndices.length,
    n_dropped: dropped.length,
    kept_indices: keptIndices,
    dropped,
    n_ligand_features: 2048,
    n_protein_features: 23,
    n_features: 2071,
    dipeptides: false,
    rows,
    affinity: {
      present: true,
      n: affinityValues.length,
      min: Math.min(...affinityValues),
      max: Math.max(...affinityValues),
      mean: affinityValues.reduce((a, b) => a + b, 0) / affinityValues.length,
    },
    provenance: DTA_PROVENANCE,
    note: "the feature matrix is the product",
  };
}

const FEATURES_ANSWER = featuresResponse(
  [pairCard(0, "CCO", "MKTAYIAKQRQISFVKSHFSRQ", 5.0), pairCard(1, "CCN", "GAVLILKKGGSSHHTRPFSL", 6.0)],
  [
    {
      index: 2,
      smiles: "not-a-molecule",
      reason:
        "invalid SMILES — dropped together with its protein and affinity value by the ECFP featurization (never silently)",
    },
  ],
);

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.dtaRegistry.mockReset().mockResolvedValue(DTA_REGISTRY);
  mlMocks.dtaFeatures.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML drug–target interaction lane under the live locale (r514)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Drug–Target Interaction");

    // the intro note + registry line ride the branch (the machine
    // alphabet/width counts composed through the template's slots)
    await waitFor(() => {
      expect(screen.getByText(/The drug-target-affinity lane/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The drug-target-affinity lane/);
    expect(intro.textContent ?? "").toContain("DeepDTA's own alphabets and rm2 metric");
    expect(
      screen.getByText(/Alphabets: 25 protein symbols · 64 isomeric \/ 62 canonical/),
    ).toBeInTheDocument();
    expect(intro.textContent ?? "").toContain(
      "2048-bit ECFP + 23 AAC columns → 2071 features (with the dipeptide lane: 2472).",
    );

    // the pairs label rides the template with the machine cap; the
    // textarea keeps its machine payload; the toggle + button ride
    const area = screen.getByLabelText(en.mlDta.pairsBatchAria) as HTMLTextAreaElement;
    expect(area.value).toContain("CCO,MKTAYIAKQRQISFVKSHFSRQ");
    expect(
      screen.getByText(en.mlDta.pairsLabelTemplate.replace("{0}", "100")),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlDta.dipeptideToggleLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlDta.featurizeButton }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine knobs survive", async () => {
    await renderAtStage("Drug–Target Interaction");
    await waitFor(() => {
      expect(screen.getByText(/Alphabets: 25 protein symbols/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the intro + registry line follow with the tokens Latin
    const intro = screen.getByText(/مسیرِ میلِ دارو–هدف/);
    expect(intro.textContent ?? "").toContain("ml/dta.py");
    expect(intro.textContent ?? "").toContain("DeepDTA");
    expect(intro.textContent ?? "").toContain("الفباها: 25 نمادِ پروتئینی");
    expect(intro.textContent ?? "").toContain("→ 2071 ویژگی");
    expect(screen.queryByText(/The part13 Phase-5 lane/)).not.toBeInTheDocument();

    // the pairs label follows with the machine cap; the aria chrome
    // follows the locale too (the r562-591 aria long-tail class)
    expect(
      screen.getByText(fa.mlDta.pairsLabelTemplate.replace("{0}", "100")),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(fa.mlDta.pairsBatchAria)).toBeInTheDocument();
    expect(screen.getByText(fa.mlDta.dipeptideToggleLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlDta.featurizeButton }),
    ).toBeInTheDocument();
  });

  it("the featurization drive: the matrix line + the dropped row ride the templates with the machine payloads standing", async () => {
    mlMocks.dtaFeatures.mockResolvedValueOnce(FEATURES_ANSWER);
    await renderAtStage("Drug–Target Interaction");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlDta.featurizeButton }),
    );
    await waitFor(() => {
      expect(mlMocks.dtaFeatures).toHaveBeenCalledTimes(1);
    });
    // the default textarea (three pairs, one per line, with affinity)
    expect(mlMocks.dtaFeatures).toHaveBeenCalledWith(
      [
        { smiles: "CCO", protein: "MKTAYIAKQRQISFVKSHFSRQ", affinity: 5.0 },
        { smiles: "CCN", protein: "GAVLILKKGGSSHHTRPFSL", affinity: 5.5 },
        { smiles: "CCC", protein: "ACDEFGHIKLMNPQRSTVWY", affinity: 6.0 },
      ],
      false,
    );

    // the matrix line rides the templates with the machine slots
    await waitFor(() => {
      expect(screen.getByText(/3 pairs → 2 kept · 1 dropped/)).toBeInTheDocument();
    });
    const matrixLine = screen.getByText(/3 pairs → 2 kept · 1 dropped/);
    expect(matrixLine.textContent ?? "").toContain(
      "the matrix: 2071 features = 2048 ECFP + 23 protein columns",
    );
    expect(matrixLine.textContent ?? "").toContain(
      " · affinity 2 kept values, 5–6 (mean 5.50)",
    );
    // the dropped row reports itself through the template with the
    // backend's own reason verbatim
    expect(
      screen.getByText(/row 3 \(not-a-molecule\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/invalid SMILES — dropped together with its protein/),
    ).toBeInTheDocument();

    // the provenance line rides the template with the machine
    // disclaimer slot
    const provenance = screen.getByText(/^provenance pharmaml\.ml\.dta/);
    expect(provenance.textContent ?? "").toContain(
      "0 shipped checkpoints (the honest absence, stated)",
    );
    expect(provenance.textContent ?? "").toContain(
      "deterministic encodings, not learned affinity predictions",
    );

    // the runtime switch — the Persian matrix line + the dropped row
    // follow with the machine counts surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianMatrix = screen.getByText(/3 جفت → 2 نگه‌داشته · 1 انداخته/);
    expect(persianMatrix.textContent ?? "").toContain("ماتریس: 2071 ویژگی = 2048 ECFP + 23 ستونِ پروتئینی");
    expect(persianMatrix.textContent ?? "").toContain("میلاشوندگی 2 مقدارِ نگه‌داشته، 5–6 (میانگین 5.50)");
    expect(
      screen.getByText(/ردیفِ 3 \(not-a-molecule\)/),
    ).toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /برهم‌کنشِ دارو–هدف/ }),
    );

    await waitFor(() => {
      expect(screen.getByText(/مسیرِ میلِ دارو–هدف/)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: fa.mlDta.featurizeButton }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(fa.mlDta.pairsBatchAria)).toBeInTheDocument();
    expect(screen.queryByText(/The part13 Phase-5 lane/)).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlDta).sort()).toEqual(
      Object.keys(en.mlDta).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    for (const [key, literal] of Object.entries({
      "pairsLabelTemplate": "Pairs — SMILES,PROTEIN[,AFFINITY] (one per line, up to {0})",
      "dipeptideToggleLabel": "dipeptide panel (+401 columns)",
      "featurizeButton": "Featurize pairs",
      "featurizingLabel": "Featurizing…",
      "resultLineTemplate": "{0} pairs → {1} kept · {2} dropped (invalid rows report themselves) · the matrix: {3} features = {4} ECFP + {5} protein columns",
      "affinitySuffixTemplate": " · affinity {0} kept values, {1}–{2} (mean {3})",
      "noAffinitySuffix": " · no affinity column supplied",
      "droppedRowTemplate": "row {0} ({1}): {2}",
      "provenanceLineTemplate": "provenance {0} — {1} shipped checkpoints (the honest absence, stated) · {2}",
      "registryLineTemplate": "Alphabets: {0} protein symbols · {1} isomeric / {2} canonical SMILES symbols; the {3}-bit ECFP + {4} AAC columns → {5} features (with the dipeptide lane: {6}).",
    })) {
      expect((en.mlDta as Record<string, string>)[key]).toBe(literal);
    }
    expect(en.mlDta.introNote).toBe(
      "The drug-target-affinity lane over the REAL in-tree backend (ml/dta.py — DeepDTA's own alphabets and rm2 metric, the toolkit's 2048-bit ECFP pairing): the per-pair protein composition cards, the kept/dropped row accounting, and the ordinary feature matrix any in-tree regressor can train on. The DeepDTA CNN and the DeepPurpose/DGL-LifeSci/ TorchDrug checkpoints are NOT shipped — this route never invents affinity predictions.",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const [key, token] of Object.entries({
      "introNote": "DeepDTA",
      "pairsLabelTemplate": "SMILES,PROTEIN[,AFFINITY]",
      "dipeptideToggleLabel": "+401",
      "resultLineTemplate": "ECFP",
      "provenanceLineTemplate": "provenance",
      "registryLineTemplate": "AAC",
    })) {
      expect((fa.mlDta as Record<string, string>)[key]).toContain(token);
    }

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlDta.resultLineTemplate).toContain("{5}");
    expect(fa.mlDta.resultLineTemplate).toContain("{5}");
    expect(en.mlDta.affinitySuffixTemplate).toContain("{3}");
    expect(fa.mlDta.affinitySuffixTemplate).toContain("{3}");
    expect(en.mlDta.droppedRowTemplate).toContain("{2}");
    expect(fa.mlDta.droppedRowTemplate).toContain("{2}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlDta)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});

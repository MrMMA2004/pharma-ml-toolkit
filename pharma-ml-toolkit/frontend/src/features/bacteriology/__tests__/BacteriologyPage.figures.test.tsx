/**
 * The Bacteriology part26 R20 figure lane — the seven AMR figure
 * families over POST /api/v1/amr/figures/{family}:
 *
 *   the AST round trip   — the four interpretation-derived families
 *                          offered in the AST stage; a render answers
 *                          with the artifact line + the stats
 *                          companion's headline (the same known
 *                          answers the engine tests pin) and the
 *                          download is digest-verified;
 *   the demo seed        — the explicit seed button runs the honest
 *                          prep and states the append semantics;
 *   the honest 422       — an empty session surfaces the backend's
 *                          refusal verbatim (no fallback figure);
 *   the trend gate       — surveillance-trend without imported
 *                          records refuses client-side with the
 *                          honest reason (the records are not
 *                          session-stored; they are passed back);
 *   the ML seed chain    — the ROC card's seed generates the
 *                          synthetic cohort, trains, then the figure
 *                          renders with the per-split AUROC headline.
 *
 * services mocked at the network boundary only; the page, its stage
 * machine, the figure card and the DOM are real.
 */

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BacteriologyPage } from "@/features/bacteriology/BacteriologyPage";
import { amrApi } from "@/services/amr/client";
import { artifactsApi } from "@/services/artifacts/client";

vi.mock("@/services/amr/client", () => ({
  amrApi: {
    status: vi.fn(),
    isolates: vi.fn(),
    loadDemoCohort: vi.fn(),
    interpret: vi.fn(),
    mlTasks: vi.fn(),
    generateMlCohort: vi.fn(),
    trainMl: vi.fn(),
    importSurveillance: vi.fn(),
    amrFigure: vi.fn(),
    genomicsImport: vi.fn(),
  },
}));

vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: vi.fn(), list: vi.fn(async () => []) },
}));

// r684: the figures' download rides the REAL save lane — the module
// mock answers the SavedArtifact shape directly
const saveMocks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("@/services/artifacts/download", () => ({
  saveArtifact: saveMocks.save,
}));

const statusMock = vi.mocked(amrApi.status);
const isolatesMock = vi.mocked(amrApi.isolates);
const demoMock = vi.mocked(amrApi.loadDemoCohort);
const mlTasksMock = vi.mocked(amrApi.mlTasks);
const cohortMock = vi.mocked(amrApi.generateMlCohort);
const trainMock = vi.mocked(amrApi.trainMl);
const figureMock = vi.mocked(amrApi.amrFigure);
const genomicsImportMock = vi.mocked(amrApi.genomicsImport);
const downloadMock = vi.mocked(artifactsApi.download);

const AST_ARTIFACT = {
  artifact_id: "ART-000001",
  kind: "figure",
  filename: "amr-ast-heatmap.png",
  content_type: "image/png",
  size_bytes: 20480,
  sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
  created_at: "2026-12-06T12:00:00+00:00",
  meta: {
    family: "ast-heatmap",
    n_cells_observed: 16,
    n_cells_absent: 48,
    n_s: 6,
    n_i: 0,
    n_r: 6,
    n_no_breakpoint: 4,
    table_versions: ["16.1"],
  },
  provenance: { workflow: "bacteriology-amr" },
  download_url: "/api/v1/artifacts/ART-000001/download",
};

const ROC_ARTIFACT = {
  artifact_id: "ART-000002",
  kind: "figure",
  filename: "amr-amr-ml-roc.png",
  content_type: "image/png",
  size_bytes: 31744,
  sha256: "cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34",
  created_at: "2026-12-06T12:05:00+00:00",
  meta: {
    family: "amr-ml-roc",
    splits: [
      { split: "holdout", n: 8, n_positive: 4, n_negative: 4, auroc: 0.875, average_precision: 0.9, brier: 0.12 },
      {
        split: "external-site-B",
        n: 8,
        n_positive: 4,
        n_negative: 4,
        auroc: 0.75,
        average_precision: 0.82,
        brier: 0.19,
      },
    ],
  },
  provenance: { workflow: "bacteriology-amr" },
  download_url: "/api/v1/artifacts/ART-000002/download",
};

const CONCORDANCE_ARTIFACT = {
  artifact_id: "ART-000003",
  kind: "figure",
  filename: "amr-gene-phenotype-concordance.png",
  content_type: "image/png",
  size_bytes: 26112,
  sha256: "ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56",
  created_at: "2026-12-07T12:00:00+00:00",
  meta: {
    family: "gene-phenotype-concordance",
    n_pairs: 2,
    n_concordant: 1,
    concordance_percent: 50.0,
    ci_low: 9.4,
    ci_high: 90.6,
    n_isolates_joined: 1,
    n_genotype_only: 0,
    n_phenotype_only: 7,
    phenotype_only_isolates: [
      "ISO-000002", "ISO-000003", "ISO-000004", "ISO-000005",
      "ISO-000008", "ISO-000010", "ISO-000012",
    ],
    n_honest_excluded_cells: 0,
    call_sets_without_class: [],
    rows: [
      {
        isolate_id: "ISO-000001",
        n_pairs: 2,
        n_concordant_resistant: 0,
        n_phenotype_r_no_gene: 0,
        n_gene_present_susceptible: 1,
        n_concordant_susceptible: 1,
      },
    ],
  },
  provenance: { workflow: "bacteriology-amr" },
  download_url: "/api/v1/artifacts/ART-000003/download",
};

async function gotoStage(name: RegExp) {
  const user = userEvent.setup();
  render(<BacteriologyPage />);
  await user.click(await screen.findByRole("button", { name }));
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:amr-figure");
  URL.revokeObjectURL = vi.fn();
  statusMock.mockResolvedValue({
    engine_version: "1.1.0-part25-phase16",
    modules: {},
    boundary: "research boundary",
  });
  isolatesMock.mockResolvedValue([]);
  mlTasksMock.mockResolvedValue([
    {
      tax_id: 562,
      organism: "Escherichia coli",
      antimicrobial: "ceftriaxone",
      feature_genes: ["blaTEM-1"],
      label_rule: "EUCAST RPS ceftriaxone (synthetic demo)",
    },
  ]);
  demoMock.mockResolvedValue({ loaded: 6, ast_panel_loaded: 16, synthetic: true });
  figureMock.mockReset();
  downloadMock.mockReset();
  saveMocks.save.mockReset();
});

describe("the part26 R20 AMR figure lane", () => {
  it("round-trips the AST heatmap: the artifact line + the known-answer headline + the digest-verified download", async () => {
    figureMock.mockResolvedValue(AST_ARTIFACT);
    saveMocks.save.mockResolvedValue({
      saved: true,
      channel: "browser-anchor",
      filename: "amr-ast-heatmap.png",
      path: null,
      size_bytes: 9,
      sha256: AST_ARTIFACT.sha256,
      actual_sha256: AST_ARTIFACT.sha256,
      digest_verified: true,
      read_back_verified: null,
      cancelled: false,
    });
    const user = await gotoStage(/ast & breakpoints/i);

    await user.click(screen.getByRole("button", { name: /render figure/i }));

    expect(figureMock).toHaveBeenCalledWith(
      "ast-heatmap",
      expect.objectContaining({ format: "PNG" }),
    );
    expect(
      await screen.findByText(/amr-ast-heatmap\.png · 20,480 B/),
    ).toBeInTheDocument();
    // the stats companion's headline — the hand-checkable demo-panel
    // known answers, visible without opening the figure
    expect(
      // r675: the headline now carries the provider-table provenance
      // suffix (the mock meta's own table_versions compose into it)
      screen.getByText(
        "16 cells · 6 S / 0 I / 6 R / 4 NO_BREAKPOINT · breakpoint tables: 16.1",
      ),
    ).toBeInTheDocument();

    // the figure card's own Download button (exact name — the shared
    // stage section adds its own "Download …" chrome alongside it)
    await user.click(screen.getByRole("button", { name: "Download" }));
    await waitFor(() => {
      expect(saveMocks.save).toHaveBeenCalledWith({
        artifact_id: "ART-000001",
        filename: "amr-ast-heatmap.png",
        sha256: AST_ARTIFACT.sha256,
      });
    });
    expect(
      await screen.findByText(
        "downloaded amr-ast-heatmap.png (digest verified ab12cd34ef56ab12…)",
      ),
    ).toBeInTheDocument();
  });

  it("runs the honest demo seed and states the append semantics", async () => {
    const user = await gotoStage(/ast & breakpoints/i);

    await user.click(
      screen.getByRole("button", {
        name: /load the demo ast panel \(16 interpreted cells\)/i,
      }),
    );

    await waitFor(() => {
      expect(demoMock).toHaveBeenCalled();
    });
    expect(
      await screen.findByText(/seeded into this session/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/appends its records again/i),
    ).toBeInTheDocument();
  });

  it("surfaces the empty-session 422 verbatim — no fallback figure", async () => {
    figureMock.mockRejectedValue(
      new Error(
        "no AST interpretations in this session — interpret observations " +
          "first (the AST card's demo panel seeds 16 interpreted cells)",
      ),
    );
    const user = await gotoStage(/ast & breakpoints/i);

    await user.click(screen.getByRole("button", { name: /render figure/i }));

    expect(
      await screen.findByText(/no AST interpretations in this session/i),
    ).toBeInTheDocument();
  });

  it("refuses surveillance-trend client-side when no records were imported", async () => {
    const user = await gotoStage(/epidemiology/i);

    await user.click(screen.getByRole("button", { name: /render figure/i }));

    expect(
      await screen.findByText(/needs the imported surveillance records/i),
    ).toBeInTheDocument();
    expect(figureMock).not.toHaveBeenCalled();
  });

  it("seeds the genomics import then renders the concordance figure with the known-answer headline", async () => {
    // a complete IsolateView (the typed client contract — the seed
    // only reads isolate_id, but the mock must not lie about the shape)
    isolatesMock.mockResolvedValue([
      {
        isolate_id: "ISO-000001",
        tax_id: 562,
        specimen: {
          kind: "urine",
          source_site: "catheter",
          collected_at: "2026-03-02",
          geography: "",
        },
        subject_label: "SUBJ-A01",
        lab_id: "LAB-synthetic-demo-001",
        accession: "",
        genome_assembly: "",
        registered_at: "2026-03-02T08:00:00+00:00",
      },
    ]);
    genomicsImportMock.mockResolvedValue({
      gene_calls: [{ gene_symbol: "blaTEM-1", class_of_resistance: "BETA-LACTAM" }],
      not_assessed_reason: "",
      tool: "AMRFinderPlus 4.0.3",
      discordance: [],
    });
    figureMock.mockResolvedValue(CONCORDANCE_ARTIFACT);
    saveMocks.save.mockResolvedValue({
      saved: true,
      channel: "browser-anchor",
      filename: "amr-gene-phenotype-concordance.png",
      path: null,
      size_bytes: 9,
      sha256: CONCORDANCE_ARTIFACT.sha256,
      actual_sha256: CONCORDANCE_ARTIFACT.sha256,
      digest_verified: true,
      read_back_verified: null,
      cancelled: false,
    });
    const user = await gotoStage(/genomics/i);

    await user.click(
      screen.getByRole("button", {
        name: /import the demo amrfinder panel \(first demo isolate\)/i,
      }),
    );
    await waitFor(() => {
      expect(genomicsImportMock).toHaveBeenCalledWith(
        expect.objectContaining({
          isolate_id: "ISO-000001",
          format: "amrfinder_tsv",
        }),
      );
    });

    // the concordance card only — the genomics stage carries two
    // figure cards now (genome-qc + concordance)
    const card = (await screen.findByText(/Gene–phenotype concordance figure/))
      .closest("div.rounded-lg") as HTMLElement;
    await user.click(
      within(card).getByRole("button", { name: /render figure/i }),
    );

    expect(figureMock).toHaveBeenCalledWith(
      "gene-phenotype-concordance",
      expect.objectContaining({ format: "PNG" }),
    );
    expect(
      await screen.findByText(/amr-gene-phenotype-concordance\.png · 26,112 B/),
    ).toBeInTheDocument();
    // the stats companion's headline — the hand-checkable known
    // answers, visible without opening the figure
    expect(
      screen.getByText("2 pairs · 1 concordant · 50.0%"),
    ).toBeInTheDocument();
    // the honesty caption names the coarse matching + the exclusions
    expect(
      screen.getByText(/single-sided isolates stated, never dropped/),
    ).toBeInTheDocument();

    // exact name — see the AST heatmap test above for the rationale
    await user.click(screen.getByRole("button", { name: "Download" }));
    await waitFor(() => {
      expect(saveMocks.save).toHaveBeenCalledWith({
        artifact_id: "ART-000003",
        filename: "amr-gene-phenotype-concordance.png",
        sha256: CONCORDANCE_ARTIFACT.sha256,
      });
    });
    expect(
      await screen.findByText(
        "downloaded amr-gene-phenotype-concordance.png (digest verified ef56ab12cd34ef56…)",
      ),
    ).toBeInTheDocument();
  });

  it("surfaces the concordance honest 422 verbatim — no fabricated panel", async () => {
    figureMock.mockRejectedValue(
      new Error(
        "no isolate in this session carries BOTH an imported gene-call set " +
          "AND a called AST interpretation — import genomics via " +
          "/api/v1/amr/genomics/import and interpret AST cells first; " +
          "the concordance figure has no fabricated fallback",
      ),
    );
    const user = await gotoStage(/genomics/i);

    // the concordance card only — the genomics stage carries two
    // figure cards now (genome-qc + concordance)
    const card = (await screen.findByText(/Gene–phenotype concordance figure/))
      .closest("div.rounded-lg") as HTMLElement;
    await user.click(
      within(card).getByRole("button", { name: /render figure/i }),
    );

    expect(
      await screen.findByText(/no isolate in this session carries BOTH/),
    ).toBeInTheDocument();
  });

  it("seeds the ML demo chain then renders the ROC figure with the per-split AUROC headline", async () => {
    cohortMock.mockResolvedValue({
      task: "Escherichia coli + ceftriaxone",
      tax_id: 562,
      antimicrobial: "ceftriaxone",
      feature_genes: ["blaTEM-1"],
      seed: 20261206,
      n_rows: 40,
      n_subjects: 40,
      n_internal_subjects: 32,
      n_external_subjects: 8,
      n_discordant: 0,
      synthetic: true,
      note: "synthetic",
    });
    trainMock.mockResolvedValue({
      run_index: 1,
      decision_threshold: 0.5,
      metrics: [],
      leakage_report: {
        n_train_subjects: 22,
        n_holdout_subjects: 10,
        n_external_subjects: 8,
        subject_overlap_empty: true,
        external_in_train: false,
        repeat_isolates_grouped: true,
        n_discordant_rows: 0,
        split_policy: "grouped holdout + external site B",
        label_source: "interpreted AST rows",
        feature_set: "AMR gene feature set",
      },
      hyperparameters: { n_estimators: 300, learning_rate: 0.1 },
      caveat: "synthetic",
      boundary: "research boundary",
    });
    figureMock.mockResolvedValue(ROC_ARTIFACT);
    const user = await gotoStage(/amr ml/i);

    await user.click(
      screen.getByRole("button", {
        name: /train the demo model \(escherichia coli \+ ceftriaxone, synthetic\)/i,
      }),
    );

    await waitFor(() => {
      expect(cohortMock).toHaveBeenCalledWith({
        tax_id: 562,
        antimicrobial: "ceftriaxone",
        n_subjects: 40,
      });
      expect(trainMock).toHaveBeenCalledWith({
        organism: "Escherichia coli",
        antimicrobial: "ceftriaxone",
      });
    });
    expect(await screen.findByText(/seeded into this session/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /render figure/i }));

    expect(figureMock).toHaveBeenCalledWith(
      "amr-ml-roc",
      expect.objectContaining({ format: "PNG" }),
    );
    expect(
      await screen.findByText(/holdout: n=8, AUROC=0\.875/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/external-site-B: n=8, AUROC=0\.75/),
    ).toBeInTheDocument();
  });
});

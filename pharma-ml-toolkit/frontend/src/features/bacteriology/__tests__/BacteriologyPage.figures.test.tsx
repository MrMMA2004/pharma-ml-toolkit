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

import { render, screen, waitFor } from "@testing-library/react";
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
  },
}));

vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: vi.fn() },
}));

const statusMock = vi.mocked(amrApi.status);
const isolatesMock = vi.mocked(amrApi.isolates);
const demoMock = vi.mocked(amrApi.loadDemoCohort);
const mlTasksMock = vi.mocked(amrApi.mlTasks);
const cohortMock = vi.mocked(amrApi.generateMlCohort);
const trainMock = vi.mocked(amrApi.trainMl);
const figureMock = vi.mocked(amrApi.amrFigure);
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
});

describe("the part26 R20 AMR figure lane", () => {
  it("round-trips the AST heatmap: the artifact line + the known-answer headline + the digest-verified download", async () => {
    figureMock.mockResolvedValue(AST_ARTIFACT);
    downloadMock.mockResolvedValue({
      blob: new Blob(["png-bytes"]),
      filename: "amr-ast-heatmap.png",
      sha256: AST_ARTIFACT.sha256,
      actual_sha256: AST_ARTIFACT.sha256,
      digest_verified: true,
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
      screen.getByText("16 cells · 6 S / 0 I / 6 R / 4 NO_BREAKPOINT"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /download/i }));
    await waitFor(() => {
      expect(downloadMock).toHaveBeenCalledWith("ART-000001");
    });
    expect(
      await screen.findByText(/digest verified: ab12cd34ef56ab12…/),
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

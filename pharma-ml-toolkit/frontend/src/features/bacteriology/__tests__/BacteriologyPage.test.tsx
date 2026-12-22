/**
 * The Bacteriology & AMR workspace page tests — part24 Stage 13
 * (frontend layer).
 *
 * part27 Phase 5 (r444) — the workspace rides the shared
 * WorkflowShell: the G-8 keyboard invariants carry forward onto the
 * shell's own nav (aria-current, focus rings, keyboard switching),
 * and the global-search stage-request plumbing gains its page-level
 * pin here (the exact-section pair honored once, unknown ids
 * degrading to the Overview).
 *
 * The user flows under test (services mocked at the network boundary
 * only; the page component, its state machine and the DOM are real):
 *
 *   the registry   — the tenth workspace is registered AFTER
 *                    Visualization with the nine §10.1 IDs untouched
 *                    (the part24 Stage 3 stability rule);
 *   the boundary   — the research-not-clinical banner renders on the
 *                    page (part24 §2.4);
 *   the overview   — the module board loads from the status lane and
 *                    states the AMR-ML lane's implemented (synthetic)
 *                    state; the ML stage runs the real
 *                    cohort→train flow with the leakage report.
 *   the organisms  — search renders the provenance-carrying catalog
 *                    rows and the BPPL public-health note;
 *   the AST lane   — the demo interpretation batch renders categories
 *                    with the EUCAST labels and the demo-table honesty
 *                    note (never fabricated as licensed data);
 *   the resistance — the honest INSUFFICIENT_COVERAGE status renders
 *                    verbatim (PDR never fires on incomplete coverage).
 */

import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { WORKSPACES, WORKSPACE_ORDER } from "@/app/workspaces";
import { BacteriologyPage } from "@/features/bacteriology/BacteriologyPage";
import { amrApi } from "@/services/amr/client";
import { saveArtifact } from "@/services/artifacts/download";
import { fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

vi.mock("@/services/artifacts/download", () => ({ saveArtifact: vi.fn() }));

const samplesMocks = vi.hoisted(() => ({
  list: vi.fn(),
  preview: vi.fn(),
  load: vi.fn(),
}));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

vi.mock("@/services/amr/client", () => ({
  amrApi: {
    status: vi.fn(),
    organisms: vi.fn(),
    antibiotics: vi.fn(),
    isolates: vi.fn(),
    registerIsolate: vi.fn(),
    loadDemoCohort: vi.fn(),
    interpret: vi.fn(),
    classify: vi.fn(),
    genomicsImport: vi.fn(),
    antibiogram: vi.fn(),
    exportReport: vi.fn(),
    mlTasks: vi.fn(),
    generateMlCohort: vi.fn(),
    trainMl: vi.fn(),
  },
}));

const statusMock = vi.mocked(amrApi.status);
const organismsMock = vi.mocked(amrApi.organisms);
const isolatesMock = vi.mocked(amrApi.isolates);
const demoMock = vi.mocked(amrApi.loadDemoCohort);
const interpretMock = vi.mocked(amrApi.interpret);
const classifyMock = vi.mocked(amrApi.classify);
const mlTasksMock = vi.mocked(amrApi.mlTasks);
const mlCohortMock = vi.mocked(amrApi.generateMlCohort);
const mlTrainMock = vi.mocked(amrApi.trainMl);

const STATUS = {
  engine_version: "1.0.0-part24",
  modules: {
    organism_taxonomy: { state: "implemented", scope: "seed catalog + search" },
    amr_machine_learning: {
      state: "implemented (synthetic cohorts)",
      scope: "the leakage-controlled genotype→phenotype training lane",
    },
  },
  boundary:
    "Bacteriology & AMR is a research and laboratory data-analysis workspace. It is NOT a clinical diagnosis, treatment-selection or dosing system.",
};

const ORGANISMS = [
  {
    tax_id: 562,
    scientific_name: "Escherichia coli",
    genus: "Escherichia",
    species: "coli",
    family: "Enterobacteriaceae",
    gram_stain: "negative",
    oxygen_requirement: "facultative_anaerobe",
    morphology: "rod",
    synonyms: ["E. coli"],
    organism_group: "Enterobacterales",
    bppl_tier: "critical",
    bppl_context: "carbapenem-resistant E. coli",
    taxonomy_source: "NCBI Taxonomy (seed summary; verify on sync)",
    provenance: {
      provider: "pharmaml-seed",
      release: "part24-seed",
      version: "1",
      retrieved_at: "2026-12-02",
      license: "internal seed",
      attribution: "PharmaML seed catalog",
      source_url: "https://www.ncbi.nlm.nih.gov/datasets/taxonomy/",
      schema_version: "1",
      checksum: "",
      synthetic_demo: true,
    },
  },
];

const ISOLATES = [
  "ISO-000001",
  "ISO-000002",
  "ISO-000003",
  "ISO-000004",
].map((id, i) => ({
  isolate_id: id,
  tax_id: 562,
  specimen: {
    kind: "urine",
    source_site: "catheter",
    collected_at: "2026-03-02",
    geography: "demo region",
  },
  subject_label: `SUBJ-A0${i + 1}`,
  lab_id: "synthetic-demo",
  accession: "",
  genome_assembly: "",
  registered_at: "2026-12-02T00:00:00+00:00",
}));

function interp(overrides: Record<string, unknown> = {}) {
  return {
    observation: {
      isolate_id: "ISO-000001",
      antimicrobial: "ciprofloxacin",
      method: "broth_microdilution",
      value: 0.5,
      unit: "mg/L",
      operator: "",
    },
    category: "I",
    category_system: "EUCAST",
    category_label: "Susceptible, increased exposure",
    table_version: "16.1",
    breakpoint_row_id: "demo-eucast-001",
    footnote: "demo: S ≤0.25, I 0.5, R >0.5 (mg/L) [SYNTHETIC DEMO ROW]",
    explanation: "reported 0.5 mg/L against EUCAST v16.1 row demo-eucast-001 → I",
    audit: { standard: "EUCAST", standard_version: "16.1" },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  statusMock.mockResolvedValue(STATUS);
  organismsMock.mockResolvedValue(ORGANISMS);
  isolatesMock.mockResolvedValue(ISOLATES);
  demoMock.mockResolvedValue({
    loaded: 12,
    ast_panel_loaded: 16,
    synthetic: true,
  });
  samplesMocks.list.mockResolvedValue({
    count: 1,
    workflow: "bacteriology-amr",
    samples: [
      {
        sample_id: "amr-demo-cohort",
        title: "Bacteriology & AMR demo cohort (synthetic)",
        filename: "amr_demo_cohort.csv",
        kind: "tabular",
        file_type: "csv",
        series_columns: null,
        library_columns: null,
        description:
          "SYNTHETIC donor/isolate + AST panel, every row marked SYNTHETIC_DEMO.",
        scientific_context: "Synthetic microbiology demo data.",
        workflows: ["bacteriology-amr"],
        target: "interpretation",
        task: "classification",
        size_bytes: 4096,
        sha256: "a".repeat(64),
        available: true,
        cleanup: "removable via the Datasets workspace",
      },
    ],
  });
});

describe("the workspace registry (part24 Stage 3 + part26 R03)", () => {
  it("registers bacteriology-amr immediately before Visualization with the ten IDs stable", () => {
    expect(WORKSPACES).toHaveLength(10);
    expect(WORKSPACES[8]?.id).toBe("bacteriology-amr");
    expect(WORKSPACES[8]?.label).toBe("Bacteriology & AMR");
    expect(WORKSPACES[8]?.state).toBe("workflow");
    // the first eight §10.1 entries keep their exact order and IDs;
    // part26 R03 moves Visualization last (after bacteriology-amr)
    expect(WORKSPACES.slice(0, 8).map((w) => w.id)).toEqual([
      "introduction",
      "datasets",
      "machine-learning",
      "deep-learning",
      "generative-ai",
      "molecular-docking",
      "pkpd",
      "molecular-dynamics",
    ]);
    expect(WORKSPACES[9]?.id).toBe("visualization");
    expect(WORKSPACE_ORDER[8]).toBe("Bacteriology & AMR");
    expect(WORKSPACE_ORDER[9]).toBe("Visualization");
  });
});

describe("the BacteriologyPage", () => {
  it("renders the research boundary banner and the shell stage nav (r444)", async () => {
    render(<BacteriologyPage />);
    expect(
      screen.getByText(/Research & laboratory data analysis only/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not a clinical diagnosis/i),
    ).toBeInTheDocument();
    // the shell nav: Overview + the ten number-prefixed stage lanes
    for (const label of [
      "Overview",
      "Organisms",
      "Isolates",
      "Antibiotics",
      "AST & Breakpoints",
      "Resistance",
      "Genomics",
      "Epidemiology",
      "AMR ML",
      "Reports",
      "Workspace Audit",
    ]) {
      expect(screen.getByRole("button", { name: new RegExp(label) })).toBeInTheDocument();
    }
    // the overview module board loads from the status lane (the
    // shell's overviewExtra slot — the domain board survives the
    // migration, under the registry cards)
    await waitFor(() => expect(statusMock).toHaveBeenCalled());
    expect(
      await screen.findAllByText(/organism taxonomy/i).then((els) => els.length),
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/seed catalog \+ search/i)).toBeInTheDocument();
    expect(
      screen.getByText(/implemented \(synthetic cohorts\)/i),
    ).toBeInTheDocument();
  });

  it("renders the shared Demo Data section for the bacteriology-amr workflow on the overview", async () => {
    render(<BacteriologyPage />);
    await waitFor(() =>
      expect(samplesMocks.list).toHaveBeenCalledWith("bacteriology-amr"),
    );
    expect(
      await screen.findByText("Bacteriology & AMR demo cohort (synthetic)"),
    ).toBeInTheDocument();
  });

  it("renders the organisms catalog with the BPPL public-health note", async () => {
    render(<BacteriologyPage />);
    await userEvent.click(screen.getByRole("button", { name: /Organisms/ }));
    await waitFor(() => expect(organismsMock).toHaveBeenCalledWith(""));
    expect(await screen.findByText("Escherichia coli")).toBeInTheDocument();
    expect(screen.getByText(/Enterobacterales/)).toBeInTheDocument();
    expect(screen.getByText("critical")).toBeInTheDocument();
    expect(
      screen.getByText(/public-health priority/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Not an exhaustive taxonomy/i),
    ).toBeInTheDocument();
  });

  it("renders the interpretation table with EUCAST labels and the demo honesty note", async () => {
    interpretMock.mockResolvedValue([
      interp(),
      interp({
        observation: {
          isolate_id: "ISO-000002",
          antimicrobial: "ceftriaxone",
          method: "broth_microdilution",
          value: 64,
          unit: "mg/L",
          operator: ">",
        },
        category: "R",
        category_label: "Resistant",
      }),
    ]);
    render(<BacteriologyPage />);
    await userEvent.click(screen.getByRole("button", { name: /AST & Breakpoints/ }));
    await userEvent.click(
      screen.getByRole("button", { name: /Run the demo panel/i }),
    );
    await waitFor(() => expect(interpretMock).toHaveBeenCalled());
    // the phrase rides BOTH the stage description and the category chip's
    // screen-reader label — count the pair
    expect(
      (await screen.findAllByText(/Susceptible, increased exposure/)).length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Resistant/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("EUCAST 16.1").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/synthetic demo structure references/i),
    ).toBeInTheDocument();
  });

  it("renders the honest INSUFFICIENT_COVERAGE resistance status verbatim", async () => {
    classifyMock.mockResolvedValue([
      {
        phenotype: "CRE",
        status: "yes",
        evidence: [
          {
            origin: "phenotype_ast",
            statement: "meropenem 16 mg/L → R (EUCAST 16.1, row demo-eucast-003)",
            source_ref: "demo-eucast-003",
          },
        ],
        categories_tested: 3,
        categories_total: 9,
        ruleset_version: "amr-ruleset/1",
        citations: [],
        explanation: "carbapenem-resistant Enterobacterales",
      },
      {
        phenotype: "PDR",
        status: "insufficient_coverage",
        evidence: [],
        categories_tested: 3,
        categories_total: 9,
        ruleset_version: "amr-ruleset/1",
        citations: ["Magiorakos"],
        explanation:
          "PDR is FORBIDDEN on incomplete coverage (part24 §2.4)",
      },
    ]);
    render(<BacteriologyPage />);
    await userEvent.click(screen.getByRole("button", { name: /Resistance/ }));
    await userEvent.click(
      screen.getByRole("button", { name: /Classify the demo E\. coli/i }),
    );
    await waitFor(() => expect(classifyMock).toHaveBeenCalled());
    expect(await screen.findByText("insufficient_coverage")).toBeInTheDocument();
    // BOTH coverage cells print the same tested/total line — count them
    expect(screen.getAllByText(/3\/9 categories/i)).toHaveLength(2);
  });

  it("runs the ML stage cohort→train flow with the leakage report", async () => {
    mlTasksMock.mockResolvedValue([
      {
        tax_id: 1280,
        organism: "Staphylococcus aureus",
        antimicrobial: "oxacillin",
        feature_genes: ["mecA", "mecC"],
        label_rule: "any feature gene present -> non-susceptible",
      },
    ]);
    mlCohortMock.mockResolvedValue({
      task: "Staphylococcus aureus + oxacillin",
      tax_id: 1280,
      antimicrobial: "oxacillin",
      feature_genes: ["mecA", "mecC"],
      n_rows: 70,
      n_subjects: 40,
      n_internal_subjects: 30,
      n_external_subjects: 10,
      n_discordant: 5,
      seed: 20261202,
      synthetic: true,
      note: "SYNTHETIC ML cohort — deterministic, clearly labelled.",
    });
    mlTrainMock.mockResolvedValue({
      run_index: 1,
      decision_threshold: 0.5,
      metrics: [
        { split: "train", n_isolates: 43, n_subjects: 24, n_positive: 30, accuracy: 0.911, balanced_accuracy: 0.91, sensitivity: 0.9, specificity: 0.92, ppv: 0.9, npv: 0.92, auroc: 0.889 },
        { split: "holdout", n_isolates: 8, n_subjects: 6, n_positive: 4, accuracy: 0.875, balanced_accuracy: 0.875, sensitivity: 0.75, specificity: 1.0, ppv: 1.0, npv: 0.8, auroc: 0.938 },
        { split: "external-site-B", n_isolates: 19, n_subjects: 10, n_positive: 9, accuracy: 1.0, balanced_accuracy: 1.0, sensitivity: 1.0, specificity: 1.0, ppv: 1.0, npv: 1.0, auroc: 1.0 },
      ],
      leakage_report: {
        n_train_subjects: 24,
        n_holdout_subjects: 6,
        n_external_subjects: 10,
        subject_overlap_empty: true,
        external_in_train: false,
        repeat_isolates_grouped: true,
        n_discordant_rows: 5,
        split_policy: "subject-grouped; site-B external, never trained",
        label_source: "deterministic synthetic rule (demo)",
        feature_set: "resistance gene presence",
      },
      hyperparameters: { learning_rate: 0.5, iterations: 3000, l2: 0.5 },
      caveat: "SYNTHETIC cohort metrics — demo mode only; no clinical claim.",
      boundary: "research, not clinical",
    });
    render(<BacteriologyPage />);
    await userEvent.click(screen.getByRole("button", { name: /AMR ML/ }));
    await waitFor(() => expect(mlTasksMock).toHaveBeenCalled());
    expect(await screen.findByText(/features: mecA, mecC/i)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: /Generate the synthetic cohort/i }),
    );
    await waitFor(() => expect(mlCohortMock).toHaveBeenCalled());
    expect(
      await screen.findByText(/SYNTHETIC cohort loaded/i),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Train the model/i }));
    await waitFor(() => expect(mlTrainMock).toHaveBeenCalled());
    // the three split rows render with their metrics
    expect(await screen.findByText("external-site-B")).toBeInTheDocument();
    expect(screen.getAllByText(/0\.875/).length).toBeGreaterThanOrEqual(2);
    // the leakage report renders its verified lines
    expect(screen.getByText(/repeat isolates grouped/i)).toBeInTheDocument();
    // "no clinical claim" rides BOTH the stage description and the run
    // caveat — assert the pair so the caveat's presence is pinned
    expect(screen.getAllByText(/no clinical claim/i).length).toBeGreaterThanOrEqual(2);
  });

  it("surfaces the service error verbatim with a retry", async () => {
    statusMock.mockRejectedValue(new Error("API 401"));
    render(<BacteriologyPage />);
    expect(await screen.findByText("API 401")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
  });
});

describe("the G-8 keyboard accessibility guard (part24 Batch-6 follow-up, r410)", () => {
  // The r410 keyboard-only browser audit's automated counterpart (part24
  // §G-8: "Add automated accessibility checks plus manual evidence" —
  // the manual evidence is download/r410-a11y-0*.png; these tests pin
  // the structural invariants the audit walked so they cannot drift).

  it("exposes the stage nav by name with exactly one aria-current step", () => {
    render(<BacteriologyPage />);
    // r444: the shared shell's nav — "Bacteriology & AMR stages"
    const nav = screen.getByRole("navigation", {
      name: "Bacteriology & AMR stages",
    });
    const stages = within(nav).getAllByRole("button");
    // 11 buttons since part25 Phase 16 (Overview + the ten stages,
    // the Workspace Audit lane included)
    expect(stages).toHaveLength(11);
    const current = stages.filter(
      (b) => b.getAttribute("aria-current") === "step",
    );
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toMatch(/Overview/);
    // every stage button carries the visible keyboard focus ring class
    // (the audit verified the painted 2px --color-ring at :focus-visible;
    // since r444 the ring classes live on the shared shell's chrome)
    for (const b of stages) {
      expect(b.className).toMatch(/focus-visible:ring/);
    }
  });

  it("switches stages by keyboard: Enter on the Organisms stage button", async () => {
    const user = userEvent.setup();
    render(<BacteriologyPage />);
    // the shell numbers the stage lanes from 1 (Overview is unnumbered)
    const organisms = screen.getByRole("button", { name: /1 · Organisms/ });
    organisms.focus();
    await user.keyboard("{Enter}");
    expect(
      await screen.findByLabelText(/Search organisms/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /1 · Organisms/ }),
    ).toHaveAttribute("aria-current", "step");
  });

  it("labels the organism search input and tabs it before its submit", async () => {
    const user = userEvent.setup();
    render(<BacteriologyPage />);
    await user.click(screen.getByRole("button", { name: /1 · Organisms/ }));
    const input = await screen.findByLabelText(/Search organisms/i);
    input.focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Search" })).toHaveFocus();
    // the tab order is natural: no positive tabindex anywhere on the page
    const positive = document.querySelectorAll(
      '[tabindex]:not([tabindex="0"]):not([tabindex="-1"])',
    );
    expect(positive).toHaveLength(0);
  });

  it("gives every rendered table an sr-only caption and column-scoped headers", async () => {
    render(<BacteriologyPage />);
    await waitFor(() => expect(statusMock).toHaveBeenCalled());
    const tables = screen.getAllByRole("table");
    expect(tables.length).toBeGreaterThan(0);
    for (const t of tables) {
      const caption = t.querySelector("caption");
      expect(caption).not.toBeNull();
      expect(caption?.className).toContain("sr-only");
      expect((caption?.textContent ?? "").length).toBeGreaterThan(0);
      const ths = t.querySelectorAll("th");
      expect(ths.length).toBeGreaterThan(0);
      for (const th of ths) {
        expect(th.getAttribute("scope")).toBe("col");
      }
    }
  });
});

describe("the global-search stage-request plumbing (part27 Phase 5, r444)", () => {
  it("routes a known stage id to that exact stage and consumes the request once", async () => {
    const onConsumed = vi.fn();
    render(
      <BacteriologyPage
        stageRequest={{ stageId: "ast", nonce: 1 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the AST stage is active: the nav button carries aria-current
    expect(
      screen.getByRole("button", { name: /4 · AST & Breakpoints/ }),
    ).toHaveAttribute("aria-current", "step");
    // the stage's own content renders (the demo panel entry point)
    expect(
      await screen.findByRole("button", { name: /Run the demo panel/i }),
    ).toBeInTheDocument();
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("degrades an unknown stage id to the Overview — never a wrong-section jump", async () => {
    const onConsumed = vi.fn();
    render(
      <BacteriologyPage
        stageRequest={{ stageId: "ast-mic", nonce: 2 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the r442 draft id no longer routes anywhere (the r444 registry
    // truing merged it into "ast") — the Overview stands
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    await waitFor(() => expect(statusMock).toHaveBeenCalled());
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("a null request is a no-op (no consumption, overview stands)", () => {
    const onConsumed = vi.fn();
    render(
      <BacteriologyPage stageRequest={null} onStageRequestConsumed={onConsumed} />,
    );
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).not.toHaveBeenCalled();
  });

  it("repeated requests to the same stage re-fire through the nonce", async () => {
    const onConsumed = vi.fn();
    const view = render(
      <BacteriologyPage
        stageRequest={{ stageId: "resistance", nonce: 3 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: /5 · Resistance/ }),
    ).toHaveAttribute("aria-current", "step");
    // a second request with the same stage id but a new nonce re-routes
    // (the user navigated away in between; the pair re-consumes)
    view.rerender(
      <BacteriologyPage
        stageRequest={{ stageId: "resistance", nonce: 4 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: /5 · Resistance/ }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).toHaveBeenCalledTimes(2);
  });
});

describe("the Reports stage PDF lane (part24 module 10)", () => {
  it("shows the download action for the registered PDF artifact and saves it through the real save lane", async () => {
    const sha = "a".repeat(64);
    vi.mocked(amrApi.exportReport).mockResolvedValue({
      payload: {
        report_type: "bacteriology-amr-session-export",
        generated_at: "2026-12-19T00:00:00+00:00",
        manifest: {
          n_isolates: 12,
          n_interpretations: 16,
          n_gene_call_sets: 0,
        },
        boundary: "NOT a clinical diagnosis",
      },
      sha256: sha,
      note: "the digest is over the canonical JSON",
      artifact: {
        artifact_id: "art-amr-report-0001",
        kind: "report",
        filename: "amr-session-report.pdf",
        content_type: "application/pdf",
        size_bytes: 12345,
        sha256: sha,
        created_at: "2026-12-19T00:00:01+00:00",
        meta: { format: "pdf" },
        provenance: { workflow: "bacteriology-amr" },
        download_url: "/api/v1/artifacts/art-amr-report-0001/download",
      },
    });
    vi.mocked(saveArtifact).mockResolvedValue({
      saved: true,
      channel: "browser-anchor",
      filename: "amr-session-report.pdf",
      path: null,
      size_bytes: 12345,
      sha256: sha,
      actual_sha256: sha,
      digest_verified: true,
      read_back_verified: null,
      cancelled: false,
    });
    render(<BacteriologyPage />);
    await userEvent.click(screen.getByRole("button", { name: /Reports/ }));
    await userEvent.click(
      screen.getByRole("button", { name: /Generate the session report/i }),
    );
    const download = await screen.findByRole("button", {
      name: /Download PDF report/i,
    });
    await userEvent.click(download);
    await waitFor(() =>
      expect(saveArtifact).toHaveBeenCalledWith({
        artifact_id: "art-amr-report-0001",
        filename: "amr-session-report.pdf",
        sha256: sha,
      }),
    );
    expect(
      await screen.findByText(/Saved the PDF report/i),
    ).toBeInTheDocument();
  });

  it("the export request carries the active locale — fa maps to the fa-IR backend token (part30 phase 8)", async () => {
    const sha = "c".repeat(64);
    vi.mocked(amrApi.exportReport).mockResolvedValue({
      payload: {
        report_type: "bacteriology-amr-session-export",
        generated_at: "2026-12-20T00:00:00+00:00",
        manifest: {
          n_isolates: 1,
          n_interpretations: 1,
          n_gene_call_sets: 0,
        },
        boundary: "NOT a clinical diagnosis",
      },
      sha256: sha,
      note: "the digest is over the canonical JSON",
      locale: "fa-IR",
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    try {
      render(
        <BacteriologyPage
          stageRequest={{ stageId: "reports", nonce: 1 }}
          onStageRequestConsumed={vi.fn()}
        />,
      );
      // the reports-stage chrome renders in Persian — the card title
      // and the generate button read the amrReports dictionary
      expect(screen.getByText(fa.amrReports.title)).toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: fa.amrReports.generateButton }),
      );
      await waitFor(() => expect(amrApi.exportReport).toHaveBeenCalled());
      // the request carries the backend's fa-IR token (the Persian
      // PDF + localized note lanes; the digest stays locale-free)
      expect(amrApi.exportReport).toHaveBeenCalledWith("fa-IR");
      // a locale switch to en re-requests with the en lane
      act(() => {
        getSettingsStore().update({ language: "en" });
      });
      await userEvent.click(
        screen.getByRole("button", { name: /Generate the session report/i }),
      );
      await waitFor(() =>
        expect(amrApi.exportReport).toHaveBeenLastCalledWith("en"),
      );
    } finally {
      act(() => {
        getSettingsStore().reset();
      });
    }
  });
});

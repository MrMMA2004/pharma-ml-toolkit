/**
 * The Bacteriology & AMR workspace page tests — part24 Stage 13
 * (frontend layer).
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
 *                    states the AMR-ML lane's honest queued state;
 *   the organisms  — search renders the provenance-carrying catalog
 *                    rows and the BPPL public-health note;
 *   the AST lane   — the demo interpretation batch renders categories
 *                    with the EUCAST labels and the demo-table honesty
 *                    note (never fabricated as licensed data);
 *   the resistance — the honest INSUFFICIENT_COVERAGE status renders
 *                    verbatim (PDR never fires on incomplete coverage).
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { WORKSPACES, WORKSPACE_ORDER } from "@/app/workspaces";
import { BacteriologyPage } from "@/features/bacteriology/BacteriologyPage";
import { amrApi } from "@/services/amr/client";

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
  },
}));

const statusMock = vi.mocked(amrApi.status);
const organismsMock = vi.mocked(amrApi.organisms);
const isolatesMock = vi.mocked(amrApi.isolates);
const demoMock = vi.mocked(amrApi.loadDemoCohort);
const interpretMock = vi.mocked(amrApi.interpret);
const classifyMock = vi.mocked(amrApi.classify);

const STATUS = {
  engine_version: "1.0.0-part24",
  modules: {
    organism_taxonomy: { state: "implemented", scope: "seed catalog + search" },
    amr_machine_learning: {
      state: "queued (next batch)",
      scope: "the AMRModelRunSpec declaration is fixed",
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
});

describe("the workspace registry (part24 Stage 3)", () => {
  it("registers the tenth workspace after Visualization with the nine IDs stable", () => {
    expect(WORKSPACES).toHaveLength(10);
    expect(WORKSPACES[9]?.id).toBe("bacteriology-amr");
    expect(WORKSPACES[9]?.label).toBe("Bacteriology & AMR");
    expect(WORKSPACES[9]?.state).toBe("workflow");
    // the nine §10.1 entries keep their exact order and IDs
    expect(WORKSPACES.slice(0, 9).map((w) => w.id)).toEqual([
      "introduction",
      "datasets",
      "machine-learning",
      "deep-learning",
      "generative-ai",
      "molecular-docking",
      "pkpd",
      "molecular-dynamics",
      "visualization",
    ]);
    expect(WORKSPACE_ORDER[9]).toBe("Bacteriology & AMR");
  });
});

describe("the BacteriologyPage", () => {
  it("renders the research boundary banner and the stage stepper", async () => {
    render(<BacteriologyPage />);
    expect(
      screen.getByText(/Research & laboratory data analysis only/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not a clinical diagnosis/i),
    ).toBeInTheDocument();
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
    ]) {
      expect(screen.getByRole("button", { name: new RegExp(label) })).toBeInTheDocument();
    }
    // the overview module board loads from the status lane
    await waitFor(() => expect(statusMock).toHaveBeenCalled());
    expect(
      await screen.findAllByText(/organism taxonomy/i).then((els) => els.length),
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/seed catalog \+ search/i)).toBeInTheDocument();
    expect(screen.getByText(/queued \(next batch\)/i)).toBeInTheDocument();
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
    // the AMR ML stage stays the honest queued state — no fabricated results
    await userEvent.click(screen.getByRole("button", { name: /AMR ML/ }));
    expect(
      screen.getByText(/queued \(next batch\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/never render fabricated model results/i)).toBeInTheDocument();
  });

  it("surfaces the service error verbatim with a retry", async () => {
    statusMock.mockRejectedValue(new Error("API 401"));
    render(<BacteriologyPage />);
    expect(await screen.findByText("API 401")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
  });
});

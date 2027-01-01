/**
 * The Bacteriology r426 connect-up lanes — the four BACKEND-ONLY AMR
 * operations' first SPA consumers (the part24 honest-queue items the
 * R424 audit classified):
 *
 *   the organism detail — the drill-down over GET
 *                         /api/v1/amr/organisms/{tax_id}: the full
 *                         record (lineage, morphology, BPPL tier with
 *                         context, provenance) rendered from the
 *                         DETAIL lane's own answer;
 *   the providers card  — the versioned provider registry over GET
 *                         /api/v1/amr/breakpoints/providers: every
 *                         table's version, row counts with the
 *                         synthetic-demo share named, the effective
 *                         window and the license note;
 *   the surveillance    — the GLASS/EARS-Net-shaped aggregate CSV
 *     import card        import over POST /api/v1/amr/surveillance/
 *                         import: the records table + the honest
 *                         summary (the aggregation level preserved,
 *                         no incidence derived);
 *   the imports history — the session history over GET
 *                         /api/v1/amr/taxonomy/imports: the import
 *                         rows plus the source licensing map.
 *
 * services mocked at the network boundary only; the page, its stage
 * machine and the DOM are real.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BacteriologyPage } from "@/features/bacteriology/BacteriologyPage";
import { amrApi } from "@/services/amr/client";

vi.mock("@/services/amr/client", () => ({
  amrApi: {
    status: vi.fn(),
    organisms: vi.fn(),
    organismDetail: vi.fn(),
    antibiotics: vi.fn(),
    isolates: vi.fn(),
    registerIsolate: vi.fn(),
    loadDemoCohort: vi.fn(),
    breakpointProviders: vi.fn(),
    interpret: vi.fn(),
    classify: vi.fn(),
    genomicsImport: vi.fn(),
    antibiogram: vi.fn(),
    importSurveillance: vi.fn(),
    exportReport: vi.fn(),
    mlTasks: vi.fn(),
    generateMlCohort: vi.fn(),
    trainMl: vi.fn(),
    workspaceAudit: vi.fn(),
    importTaxonomy: vi.fn(),
    taxonomyImports: vi.fn(),
  },
}));

const organismsMock = vi.mocked(amrApi.organisms);
const organismDetailMock = vi.mocked(amrApi.organismDetail);
const providersMock = vi.mocked(amrApi.breakpointProviders);
const surveillanceMock = vi.mocked(amrApi.importSurveillance);
const historyMock = vi.mocked(amrApi.taxonomyImports);

const PROVENANCE = {
  provider: "seed",
  release: "part24",
  version: "1",
  retrieved_at: "2026-12-01",
  license: "engine-curated summary",
  attribution: "",
  source_url: "",
  schema_version: "1",
  checksum: "",
  synthetic_demo: true,
};

const ORGANISM = {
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
  provenance: PROVENANCE,
};

const PROVIDERS = {
  tables: [
    {
      provider: "EUCAST",
      version: "16.1",
      rows: 12,
      synthetic_demo_rows: 12,
      effective_from: "2026-06-24",
      effective_to: null,
      provenance: PROVENANCE,
    },
  ],
  license_note:
    "the shipped tables are SYNTHETIC DEMO structure references — licensed verified EUCAST/CLSI/FDA data imports through the owner-managed load_table lane",
};

const SURVEILLANCE = {
  records: [
    {
      source: "GLASS-demo",
      region: "EMR-North",
      period: "2023",
      organism: "Escherichia coli",
      antimicrobial: "ciprofloxacin",
      n_isolates_tested: 120,
      n_nonsusceptible: 66,
      proportion_nonsusceptible: null,
      denominator_note: "laboratory sentinel only",
      aggregation_level: "country-year",
      reported_metric: "proportion_nonsusceptible",
    },
  ],
  summary: {
    records: 1,
    sources: ["GLASS-demo"],
    regions: ["EMR-North"],
    periods: ["2023"],
    aggregation_levels: ["country-year"],
    notes: [
      "the ORIGINAL aggregation level is preserved; rows from incompatible sampling/reporting definitions must NOT be combined without harmonization documentation (part24 Stage 8)",
    ],
  },
};

const TAXONOMY_IMPORT = {
  source: "bacdive_json",
  rows_imported: 2,
  rows_rejected: 0,
  rejects: [],
  conflicts: [],
  merged_catalog_size: 14,
  license: {
    license: "CC BY 4.0",
    redistribution: "permitted with attribution",
    attribution: "BacDive (https://bacdive.dsmz.de)",
    source_url: "https://bacdive.dsmz.de",
  },
  notes: [],
  import_index: 1,
  caps: {
    max_bytes: 262144,
    max_records: 1000,
    note: "offline owner-supplied extracts only — never a live fetch",
  },
  boundary: "research boundary",
};

const HISTORY = {
  n_imports: 1,
  imports: [TAXONOMY_IMPORT],
  sources: {
    bacdive_json: {
      license: "CC BY 4.0",
      attribution: "BacDive (https://bacdive.dsmz.de)",
      source_url: "https://bacdive.dsmz.de",
    },
    ncbi_taxdump: {
      license: "public domain",
      attribution: "NCBI Taxonomy",
      source_url: "https://www.ncbi.nlm.nih.gov/taxonomy",
    },
  },
};

beforeEach(() => {
  vi.mocked(amrApi.status).mockResolvedValue({
    engine_version: "1.0.0-part24",
    modules: {},
    boundary: "research boundary",
  });
  organismsMock.mockResolvedValue([ORGANISM]);
  // the stages' own mount fetches (the AST + epidemiology stages read
  // the isolate registry on render)
  vi.mocked(amrApi.isolates).mockResolvedValue([]);
  vi.mocked(amrApi.loadDemoCohort).mockResolvedValue({
    loaded: 12,
    ast_panel_loaded: 16,
    synthetic: true,
  });
  organismDetailMock.mockReset();
  providersMock.mockReset();
  surveillanceMock.mockReset();
  historyMock.mockReset();
});

async function gotoStage(label: string) {
  const user = userEvent.setup();
  render(<BacteriologyPage />);
  await user.click(await screen.findByRole("button", { name: new RegExp(label, "i") }));
}

describe("the organism detail drill-down (GET /amr/organisms/{tax_id})", () => {
  it("fetches the single-organism record and renders the full lineage + provenance", async () => {
    organismDetailMock.mockResolvedValue(ORGANISM);
    await gotoStage("Organisms");

    expect(await screen.findByText("Escherichia coli")).toBeInTheDocument();

    const input = screen.getByLabelText("The NCBI TaxID to read");
    await userEvent.type(input, "562");
    await userEvent.click(
      screen.getByRole("button", { name: "Read the detail lane" }),
    );

    await waitFor(() => {
      expect(organismDetailMock).toHaveBeenCalledWith(562);
    });
    // the full record renders: the lineage triple, the BPPL tier with
    // its context, the taxonomy source, and the provenance block
    await waitFor(() => {
      expect(screen.getByText("Enterobacteriaceae / Escherichia / coli")).toBeInTheDocument();
    });
    expect(screen.getAllByText("critical").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("NCBI Taxonomy (seed summary; verify on sync)")).toBeInTheDocument();
    expect(screen.getByText(/engine-curated summary/)).toBeInTheDocument();
  });

  it("surfaces the honest 404 for an unknown tax_id verbatim", async () => {
    organismDetailMock.mockRejectedValue(
      new Error("API 404: tax_id 99999999 is not in the catalog"),
    );
    await gotoStage("Organisms");
    await screen.findByText("Escherichia coli");

    await userEvent.type(screen.getByLabelText("The NCBI TaxID to read"), "99999999");
    await userEvent.click(
      screen.getByRole("button", { name: "Read the detail lane" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/not in the catalog/);
    });
  });

  it("refuses a non-numeric tax_id before any request leaves the browser", async () => {
    await gotoStage("Organisms");
    await screen.findByText("Escherichia coli");

    await userEvent.type(screen.getByLabelText("The NCBI TaxID to read"), "aureus");
    await userEvent.click(
      screen.getByRole("button", { name: "Read the detail lane" }),
    );

    expect(organismDetailMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/numeric NCBI TaxID/);
  });
});

describe("the breakpoint provider registry card (GET /amr/breakpoints/providers)", () => {
  it("renders every loaded table with its version, counts and license note", async () => {
    providersMock.mockResolvedValue(PROVIDERS);
    await gotoStage("AST & Breakpoints");

    await userEvent.click(
      screen.getByRole("button", { name: "Read the provider registry" }),
    );

    await waitFor(() => {
      expect(screen.getByText("EUCAST")).toBeInTheDocument();
    });
    expect(screen.getByText("16.1")).toBeInTheDocument();
    expect(screen.getByText("12 (12 demo)")).toBeInTheDocument();
    expect(screen.getByText("2026-06-24 → open")).toBeInTheDocument();
    expect(
      screen.getByText(/SYNTHETIC DEMO structure references/),
    ).toBeInTheDocument();
  });

  it("surfaces a failed registry read through the error surface, never a fabricated table", async () => {
    providersMock.mockRejectedValue(new Error("API 503: store unavailable"));
    await gotoStage("AST & Breakpoints");

    await userEvent.click(
      screen.getByRole("button", { name: "Read the provider registry" }),
    );

    await waitFor(() => {
      expect(screen.getByText(/store unavailable/)).toBeInTheDocument();
    });
  });
});

describe("the surveillance import card (POST /amr/surveillance/import)", () => {
  it("imports the documented CSV and renders the records + the honest summary", async () => {
    surveillanceMock.mockResolvedValue(SURVEILLANCE);
    await gotoStage("Epidemiology");

    const textarea = screen.getByLabelText("The aggregate surveillance CSV");
    await userEvent.type(
      textarea,
      "source,region,period,organism,antimicrobial,n_isolates_tested",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Import the surveillance CSV" }),
    );

    await waitFor(() => {
      expect(surveillanceMock).toHaveBeenCalledTimes(1);
    });
    const csvArg = surveillanceMock.mock.calls[0]?.[0] ?? "";
    expect(csvArg).toContain("n_isolates_tested");
    // the record row + the summary chips render
    await waitFor(() => {
      expect(screen.getByText(/1 record\(s\) imported/)).toBeInTheDocument();
    });
    // the summary sentence + the records-table cell both carry the source
    expect(screen.getAllByText("GLASS-demo").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("country-year").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/must NOT be combined without harmonization/),
    ).toBeInTheDocument();
  });

  it("refuses an empty paste before any request leaves the browser", async () => {
    await gotoStage("Epidemiology");

    await userEvent.click(
      screen.getByRole("button", { name: "Import the surveillance CSV" }),
    );

    expect(surveillanceMock).not.toHaveBeenCalled();
    expect(screen.getByText(/paste the aggregate surveillance CSV first/)).toBeInTheDocument();
  });

  it("surfaces the engine's honest 422 (a missing required column) verbatim", async () => {
    surveillanceMock.mockRejectedValue(
      new Error("API 422: surveillance CSV missing required column(s): ['region']"),
    );
    await gotoStage("Epidemiology");

    await userEvent.type(
      screen.getByLabelText("The aggregate surveillance CSV"),
      "source,period",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Import the surveillance CSV" }),
    );

    await waitFor(() => {
      expect(screen.getByText(/missing required column/)).toBeInTheDocument();
    });
  });
});

describe("the taxonomy import history card (GET /amr/taxonomy/imports)", () => {
  it("renders the session's imports plus the source licensing map", async () => {
    historyMock.mockResolvedValue(HISTORY);
    await gotoStage("Organisms");
    await screen.findByText("Escherichia coli");

    await userEvent.click(screen.getByRole("button", { name: "Read the history" }));

    await waitFor(() => {
      expect(screen.getByText(/1 import this session/)).toBeInTheDocument();
    });
    // the import row (index, source, counts, license) + the source
    // map key both carry the source name
    expect(screen.getAllByText("bacdive_json").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("CC BY 4.0").length).toBeGreaterThanOrEqual(1);
    // the source licensing map renders both known sources (the
    // licensing entry, not the page's seed-catalog note)
    expect(screen.getByText(/public domain — NCBI Taxonomy/)).toBeInTheDocument();
    expect(screen.getByText(/never a live fetch/)).toBeInTheDocument();
  });

  it("states the honest empty history instead of a fabricated row", async () => {
    historyMock.mockResolvedValue({
      n_imports: 0,
      imports: [],
      sources: HISTORY.sources,
    });
    await gotoStage("Organisms");
    await screen.findByText("Escherichia coli");

    await userEvent.click(screen.getByRole("button", { name: "Read the history" }));

    await waitFor(() => {
      expect(screen.getByText(/No taxonomy imports yet/)).toBeInTheDocument();
    });
  });
});

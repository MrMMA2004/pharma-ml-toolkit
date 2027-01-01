/**
 * The Bacteriology workspace-audit + taxonomy-import page tests —
 * part25 Phase 16 (frontend layer).
 *
 * The user flows under test (services mocked at the network boundary
 * only; the page, its stage machine and the DOM are real):
 *
 *   the audit stage  — the part25 items-93–102 board renders from the
 *                      /amr/workspace-audit lane: the verdict chips,
 *                      the honest-gaps panel (CARD/RGI, FASTQ never
 *                      laundered), the per-item table and the research
 *                      boundary;
 *   the taxonomy     — the data-driven import card rides the
 *                      Organisms stage: a BacDive JSON import renders
 *                      the license record (CC BY 4.0 + attribution)
 *                      and the BPPL-free note; a conflict is reported,
 *                      never hidden; a 422 surfaces verbatim.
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
    workspaceAudit: vi.fn(),
    importTaxonomy: vi.fn(),
  },
}));

const statusMock = vi.mocked(amrApi.status);
const organismsMock = vi.mocked(amrApi.organisms);
const auditMock = vi.mocked(amrApi.workspaceAudit);
const importMock = vi.mocked(amrApi.importTaxonomy);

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
    },
  },
];

const AUDIT = {
  engine_version: "1.0.0-part25-phase16",
  phase: "part25 Phase 16 (items 93-102)",
  findings: [
    {
      item: "93",
      title: "The four audited assets exist and stay single-sourced",
      verdict: "pass",
      evidence: ["pharmaml.api.routes.amr: router importable"],
      notes: [],
      skipped: [],
    },
    {
      item: "100",
      title: "AMRFinderPlus/ResFinder/CARD-RGI adapters",
      verdict: "pass_with_notes",
      evidence: ["AMRFinderPlus TSV adapter: parse_amrfinder_tsv"],
      notes: ["CARD/RGI stays LICENSE-GATED and unbundled"],
      skipped: [],
    },
  ],
  summary: {
    items_total: 10,
    verdicts: { pass: 9, pass_with_notes: 1, gap: 0 },
    skipped_checks: [],
    honest_gaps: [
      "CARD/RGI stays LICENSE-GATED and unbundled",
      "FASTQ inputs are NOT supported",
    ],
  },
  boundary:
    "Bacteriology & AMR is a research and laboratory data-analysis workspace. It is NOT a clinical diagnosis, treatment-selection or dosing system.",
};

const STATUS = {
  engine_version: "1.1.0-part25-phase16",
  modules: {
    organism_taxonomy: { state: "implemented", scope: "seed + import lane" },
    amr_machine_learning: {
      state: "implemented (synthetic cohorts)",
      scope: "the leakage-controlled training lane",
    },
  },
  catalog: { seed_organisms: 18 },
  boundary: "research boundary",
};

beforeEach(() => {
  vi.clearAllMocks();
  statusMock.mockResolvedValue(STATUS);
  organismsMock.mockResolvedValue(ORGANISMS);
  auditMock.mockResolvedValue(AUDIT);
});

describe("the workspace audit stage (part25 Phase 16)", () => {
  it("renders the verdict chips, the honest gaps and the item rows", async () => {
    render(<BacteriologyPage />);
    const auditButton = await screen.findByRole("button", {
      name: /workspace audit/i,
    });
    await userEvent.click(auditButton);

    await waitFor(() => {
      expect(screen.getByText("pass: 9")).toBeInTheDocument();
    });
    expect(screen.getByText("pass with notes: 1")).toBeInTheDocument();
    expect(screen.getByText("gaps: 0")).toBeInTheDocument();
    // the honest gaps panel — never laundered
    expect(
      screen.getByText(/CARD\/RGI stays LICENSE-GATED/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/FASTQ inputs are NOT supported/i)).toBeInTheDocument();
    // the item rows render with their evidence
    expect(
      screen.getByText(/four audited assets exist/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/router importable/i)).toBeInTheDocument();
    // the research boundary rides the stage (page banner + audit lane)
    expect(
      screen.getAllByText(/NOT a clinical diagnosis, treatment-selection/i)
        .length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("surfaces a lane error verbatim with a retry", async () => {
    auditMock.mockRejectedValueOnce(new Error("audit lane down (503)"));
    render(<BacteriologyPage />);
    await userEvent.click(
      await screen.findByRole("button", { name: /workspace audit/i }),
    );
    expect(await screen.findByText(/audit lane down/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});

describe("the data-driven taxonomy import card (item 95)", () => {
  it("renders inside the Organisms stage with the license discipline", async () => {
    render(<BacteriologyPage />);
    await userEvent.click(
      await screen.findByRole("button", { name: /1 · Organisms/ }),
    );
    await screen.findByText(/Escherichia coli/i);
    expect(
      screen.getByText(/Data-driven taxonomy import/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/CC BY 4.0/i)).toBeInTheDocument();
    expect(
      screen.getByText(/never fetches live/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/priority tier never rides a taxonomy import/i),
    ).toBeInTheDocument();
  });

  it("runs a BacDive import and renders the report", async () => {
    importMock.mockResolvedValueOnce({
      source: "bacdive_json",
      rows_imported: 2,
      rows_rejected: 1,
      rejects: [{ record: 2, reason: "gram_stain 'sparkly' not recognized" }],
      conflicts: [
        {
          tax_id: 562,
          seed_name: "Escherichia coli",
          imported_name: "Conflictius maximus",
          resolution: "seed retained; the operator resolves the conflict",
        },
      ],
      merged_catalog_size: 19,
      license: {
        license: "CC BY 4.0",
        redistribution: "permitted with attribution",
        attribution: "BacDive (https://bacdive.dsmz.de) — CC BY 4.0",
        source_url: "https://bacdive.dsmz.de/api",
      },
      notes: ["imported rows arrive WHO-BPPL-free (not_listed)"],
      import_index: 1,
      caps: {
        max_bytes: 2000000,
        max_records: 5000,
        note: "offline owner-supplied extracts only — never a live fetch",
      },
      boundary: "research boundary",
    });
    render(<BacteriologyPage />);
    await userEvent.click(
      await screen.findByRole("button", { name: /1 · Organisms/ }),
    );
    await screen.findByText(/Escherichia coli/i);

    await userEvent.click(screen.getByRole("button", { name: /run import/i }));
    await waitFor(() => {
      expect(importMock).toHaveBeenCalledWith({
        source: "bacdive_json",
        content: "",
      });
    });
    const stats = await screen.findAllByText(/^\d+$/);
    const numbers = stats.map((el) => el.textContent);
    expect(numbers).toContain("2"); // rows imported
    expect(numbers).toContain("1"); // rejected + conflicts
    expect(
      screen.getByText(/BacDive \(https:\/\/bacdive\.dsmz\.de\)/),
    ).toBeInTheDocument();
  });

  it("surfaces a 422 verbatim on a malformed payload", async () => {
    importMock.mockRejectedValueOnce(
      new Error("payload is not valid JSON: expecting value"),
    );
    render(<BacteriologyPage />);
    await userEvent.click(
      await screen.findByRole("button", { name: /1 · Organisms/ }),
    );
    await screen.findByText(/Escherichia coli/i);
    await userEvent.click(screen.getByRole("button", { name: /run import/i }));
    expect(
      await screen.findByText(/payload is not valid JSON/i),
    ).toBeInTheDocument();
  });
});

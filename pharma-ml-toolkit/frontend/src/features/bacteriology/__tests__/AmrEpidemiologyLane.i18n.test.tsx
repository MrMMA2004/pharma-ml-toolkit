import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BacteriologyPage } from "@/features/bacteriology/BacteriologyPage";
import { amrApi } from "@/services/amr/client";
import type { Dictionary } from "@/services/i18n";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r590 — the thirty-rounds firing continuing) — the
 * Bacteriology & AMR page-body's second-half stage-table lane, the
 * ``amrEpidemiology`` branch (40 keys): the antibiogram rows table
 * (the caption, the Organism/Agent/n tested/S (n)/S %/Wilson 95% CI
 * headers, the empty state), the workspace audit board (the loading
 * label, the caption, the Item/Verdict/Finding headers, the empty
 * state), the breakpoint provider tables (the caption, the Provider/
 * Version/Rows (demo)/Effective window/License headers, the empty
 * state), the surveillance-import lane (the sr-only aggregate-CSV
 * label, the caption, the Source/Region/Period/Organism/Agent/
 * n tested/n NS/Aggregation headers, the empty state), and the
 * taxonomy import history (the caption, the #/Source/Rows/Rejected/
 * Conflicts/License headers, the empty state) — every chrome surface
 * rides the live locale, asserted from the LIVE dictionaries with the
 * English values byte-identical to the stage regions' pre-flight
 * literals (the frozen anchors below); the stat-column tokens
 * ("n tested", "n NS", "S (n)", "S %", "#") stay verbatim Latin in
 * BOTH locales (honest exemptions — they are the GLASS-shaped column
 * vocabulary itself). Every VALUE stays machine: the source/region/
 * period/organism/agent data cells, the tested/non-susceptible
 * counts, the aggregation levels, the provider names/versions/row
 * counts/effective windows/licenses, the audit items/verdicts/
 * findings, and all backend payloads — so only the chrome localizes.
 * Services are mocked at the network boundary only; the page, its
 * stage machine, the lane components and the DOM are the real ones.
 */

const amrMocks = vi.hoisted(() => ({
  status: vi.fn(),
  organisms: vi.fn(),
  isolates: vi.fn(),
  loadDemoCohort: vi.fn(),
  antibiogram: vi.fn(),
  workspaceAudit: vi.fn(),
  breakpointProviders: vi.fn(),
  importSurveillance: vi.fn(),
  taxonomyImports: vi.fn(),
}));
vi.mock("@/services/amr/client", () => ({
  amrApi: {
    status: amrMocks.status,
    organisms: amrMocks.organisms,
    isolates: amrMocks.isolates,
    loadDemoCohort: amrMocks.loadDemoCohort,
    antibiogram: amrMocks.antibiogram,
    workspaceAudit: amrMocks.workspaceAudit,
    breakpointProviders: amrMocks.breakpointProviders,
    importSurveillance: amrMocks.importSurveillance,
    taxonomyImports: amrMocks.taxonomyImports,
  },
}));

const statusMock = vi.mocked(amrApi.status);
const organismsMock = vi.mocked(amrApi.organisms);
const isolatesMock = vi.mocked(amrApi.isolates);
const demoCohortMock = vi.mocked(amrApi.loadDemoCohort);
const antibiogramMock = vi.mocked(amrApi.antibiogram);
const auditMock = vi.mocked(amrApi.workspaceAudit);
const providersMock = vi.mocked(amrApi.breakpointProviders);
const importSurveillanceMock = vi.mocked(amrApi.importSurveillance);
const importsHistoryMock = vi.mocked(amrApi.taxonomyImports);

const STATUS = {
  engine_version: "1.1.0-part26-phase12",
  modules: {},
  boundary: "research boundary",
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
    synonyms: [],
    organism_group: "",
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

/** The backend's own antibiogram answer (the machine payload): one
 *  tested organism × agent cell with its Wilson 95% CI. */
const ANTIBIOGRAM = {
  rows: [
    {
      organism: "Escherichia coli",
      antimicrobial: "ciprofloxacin",
      n_tested: 12,
      n_susceptible: 3,
      proportion_susceptible: 0.25,
      ci_low: 0.09,
      ci_high: 0.53,
      suppressed: false,
      first_isolate_policy: "first isolate per subject (machine)",
      time_window: "session",
    },
  ],
  methodology: {
    first_isolate_policy: "first isolate per subject (the demo cohort's single period)",
  },
  n_isolates_total: 12,
  n_isolates_first_policy: 11,
};

/** The backend's own workspace-audit answer (the machine payload):
 *  one passed item and one honest gap, with the summary pills' own
 *  counts. */
const AUDIT = {
  engine_version: "1.1.0-part26-phase12",
  phase: "part25-phase16",
  findings: [
    {
      item: "93",
      title: "The organisms catalog lane",
      verdict: "pass",
      evidence: ["GET /api/v1/amr/organisms answered with the seed catalog"],
      notes: [],
      skipped: [],
    },
    {
      item: "102",
      title: "The licensed breakpoint tables",
      verdict: "gap",
      evidence: [],
      notes: [],
      skipped: [],
    },
  ],
  summary: {
    items_total: 10,
    verdicts: { pass: 1, pass_with_notes: 0, gap: 1 },
    skipped_checks: [],
    honest_gaps: [
      "the licensed EUCAST/CLSI/FDA tables arrive through the owner-managed load_table lane",
    ],
  },
  boundary: "research boundary",
};

/** The backend's own provider-registry answer (the machine payload):
 *  the synthetic-demo EUCAST table with its open effective window. */
const PROVIDERS = {
  tables: [
    {
      provider: "EUCAST",
      version: "16.1",
      rows: 42,
      synthetic_demo_rows: 42,
      effective_from: "2026-01-01",
      effective_to: null,
      provenance: {
        provider: "eucast-demo",
        release: "16.1",
        version: "1",
        retrieved_at: "2026-12-01",
        license: "synthetic demo rows (not licensed data)",
        attribution: "EUCAST demo structure reference",
        source_url: "https://www.eucast.org",
        schema_version: "1",
        checksum: "",
        synthetic_demo: true,
      },
    },
  ],
  license_note:
    "Demo tables only — licensed data arrives through the owner-managed load_table lane (machine note).",
};

/** The backend's own surveillance-import answer (the machine payload):
 *  two GLASS-shaped rows — one with the non-susceptible count, one
 *  without (the honest dash). */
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
      proportion_nonsusceptible: 0.55,
      denominator_note: "laboratory sentinel only (not population-based)",
      aggregation_level: "country-year",
      reported_metric: "proportion_nonsusceptible",
    },
    {
      source: "GLASS-demo",
      region: "EMR-South",
      period: "2023",
      organism: "Klebsiella pneumoniae",
      antimicrobial: "meropenem",
      n_isolates_tested: 80,
      n_nonsusceptible: null,
      proportion_nonsusceptible: null,
      denominator_note: "convenience sample (not population-based)",
      aggregation_level: "country-year",
      reported_metric: "n_nonsusceptible",
    },
  ],
  summary: {
    records: 2,
    sources: ["GLASS-demo"],
    regions: ["EMR-North", "EMR-South"],
    periods: ["2023"],
    aggregation_levels: ["country-year"],
    notes: ["the ORIGINAL aggregation level is preserved (machine note)"],
  },
};

/** The backend's own taxonomy-import history answer (the machine
 *  payload): one BacDive import with its license block. */
const TAXONOMY_IMPORTS = {
  n_imports: 1,
  imports: [
    {
      source: "bacdive_json",
      rows_imported: 2,
      rows_rejected: 0,
      rejects: [],
      conflicts: [],
      merged_catalog_size: 10,
      license: {
        license: "CC BY 4.0",
        redistribution: "share-alike with attribution",
        attribution: "BacDive",
        source_url: "https://bacdive.dsmz.de",
      },
      notes: [],
      import_index: 1,
      caps: { max_bytes: 5242880, max_records: 2000, note: "caps enforced (machine)" },
      boundary: "research boundary",
    },
  ],
  sources: {
    bacdive_json: {
      license: "CC BY 4.0",
      attribution: "BacDive",
      source_url: "https://bacdive.dsmz.de",
    },
  },
};

/** The stage's nav label from the LIVE stage vocabulary (the shell
 *  rides the live locale — the drive follows it in both locales). */
function stageLabel(
  dictionary: Dictionary,
  stage: "epidemiology" | "audit" | "ast" | "organisms",
): string {
  return dictionary.stageVocabulary["bacteriology-amr"][stage].label;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("7 · Epidemiology"). */
async function gotoStage(label: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\d+ · ${escapeRegex(label)}$`),
    }),
  );
}

/** Render the page and open one of this lane's stages. */
async function renderAtStage(label: string): Promise<void> {
  render(<BacteriologyPage />);
  await gotoStage(label);
}

beforeEach(() => {
  statusMock.mockReset().mockResolvedValue(STATUS);
  organismsMock.mockReset().mockResolvedValue(ORGANISMS);
  isolatesMock.mockReset().mockResolvedValue([]);
  demoCohortMock
    .mockReset()
    .mockResolvedValue({ loaded: 12, ast_panel_loaded: 16, synthetic: true });
  antibiogramMock.mockReset().mockResolvedValue(ANTIBIOGRAM);
  auditMock.mockReset().mockResolvedValue(AUDIT);
  providersMock.mockReset().mockResolvedValue(PROVIDERS);
  importSurveillanceMock.mockReset().mockResolvedValue(SURVEILLANCE);
  importsHistoryMock.mockReset().mockResolvedValue(TAXONOMY_IMPORTS);
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the second-half stage-table lane under the live locale (phase 6 r590)", () => {
  it("drives the antibiogram build: the rows table rides the dictionary, the cells stay machine", async () => {
    await renderAtStage(stageLabel(en, "epidemiology"));

    await userEvent.click(
      screen.getByRole("button", {
        name: "Build the antibiogram (demo cohort, min denominator 1)",
      }),
    );
    await waitFor(() => {
      expect(antibiogramMock).toHaveBeenCalledWith({ min_denominator: 1 });
    });
    // the answered table rides the dictionary: the caption, the six
    // headers (the stat-column tokens stay Latin verbatim)
    expect(
      await screen.findByText(en.amrEpidemiology.antibiogramCaption),
    ).toBeInTheDocument();
    for (const header of [
      en.amrEpidemiology.antibiogramOrganismHeader,
      en.amrEpidemiology.antibiogramAgentHeader,
      en.amrEpidemiology.antibiogramTestedHeader,
      en.amrEpidemiology.antibiogramSusceptibleCountHeader,
      en.amrEpidemiology.antibiogramSusceptiblePercentHeader,
      en.amrEpidemiology.antibiogramCiHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the organism/agent pair, the tested
    // and susceptible counts, the susceptible percent, the Wilson CI
    expect(screen.getByText("Escherichia coli")).toBeInTheDocument();
    expect(screen.getByText("ciprofloxacin")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("25.0%")).toBeInTheDocument();
    expect(screen.getByText("9.0–53.0%")).toBeInTheDocument();
  });

  it("renders the workspace audit board from the dictionary with the machine findings", async () => {
    await renderAtStage(stageLabel(en, "audit"));
    await waitFor(() => {
      expect(auditMock).toHaveBeenCalled();
    });

    // the audit board rides the dictionary: the caption, the three
    // headers, with the machine verdict pills above
    expect(
      await screen.findByText(en.amrEpidemiology.auditBoardCaption),
    ).toBeInTheDocument();
    for (const header of [
      en.amrEpidemiology.auditItemHeader,
      en.amrEpidemiology.auditVerdictHeader,
      en.amrEpidemiology.auditFindingHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the item numbers, the verdicts, the
    // finding titles and their first evidence lines
    expect(screen.getByText("93")).toBeInTheDocument();
    expect(screen.getByText("102")).toBeInTheDocument();
    expect(screen.getByText("pass")).toBeInTheDocument();
    expect(screen.getByText("gap")).toBeInTheDocument();
    expect(screen.getByText("The organisms catalog lane")).toBeInTheDocument();
    expect(
      screen.getByText("GET /api/v1/amr/organisms answered with the seed catalog"),
    ).toBeInTheDocument();
    expect(screen.getByText("The licensed breakpoint tables")).toBeInTheDocument();
  });

  it("rides the audit board's loading label from the dictionary while the lane runs", async () => {
    auditMock.mockImplementation(() => new Promise(() => undefined));
    await renderAtStage(stageLabel(en, "audit"));

    expect(
      screen.getByText(en.amrEpidemiology.auditLoadingLabel),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.amrEpidemiology.auditBoardCaption),
    ).not.toBeInTheDocument();
  });

  it("drives the provider registry read: the tables ride the dictionary, the registry rows stay machine", async () => {
    await renderAtStage(stageLabel(en, "ast"));
    await waitFor(() => {
      expect(isolatesMock).toHaveBeenCalled();
    });

    await userEvent.click(
      screen.getByRole("button", { name: "Read the provider registry" }),
    );
    await waitFor(() => {
      expect(providersMock).toHaveBeenCalled();
    });
    // the answered table rides the dictionary: the caption, the five
    // headers
    expect(
      await screen.findByText(en.amrEpidemiology.providerTablesCaption),
    ).toBeInTheDocument();
    for (const header of [
      en.amrEpidemiology.providerHeader,
      en.amrEpidemiology.providerVersionHeader,
      en.amrEpidemiology.providerRowsHeader,
      en.amrEpidemiology.providerWindowHeader,
      en.amrEpidemiology.providerLicenseHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the provider name, the version, the
    // row counts with the demo share, the open effective window, the
    // license + attribution block
    expect(screen.getByText("EUCAST")).toBeInTheDocument();
    expect(screen.getByText("16.1")).toBeInTheDocument();
    expect(screen.getByText("42 (42 demo)")).toBeInTheDocument();
    expect(screen.getByText("2026-01-01 → open")).toBeInTheDocument();
    expect(
      screen.getByText("synthetic demo rows (not licensed data)"),
    ).toBeInTheDocument();
    expect(screen.getByText("EUCAST demo structure reference")).toBeInTheDocument();
  });

  it("drives the surveillance import: the sr-only label and the records table ride the dictionary, the rows stay machine", async () => {
    await renderAtStage(stageLabel(en, "epidemiology"));

    // the sr-only CSV label rides the dictionary
    const csvInput = screen.getByLabelText(
      en.amrEpidemiology.surveillanceCsvLabel,
    );
    const CSV =
      "source,region,period,organism,antimicrobial,n_isolates_tested,n_nonsusceptible\n" +
      "GLASS-demo,EMR-North,2023,Escherichia coli,ciprofloxacin,120,66";
    await userEvent.type(csvInput, CSV);
    await userEvent.click(
      screen.getByRole("button", { name: "Import the surveillance CSV" }),
    );
    // the typed CSV rides the request verbatim (machine)
    await waitFor(() => {
      expect(importSurveillanceMock).toHaveBeenCalledWith(CSV);
    });
    // the answered table rides the dictionary: the caption, the eight
    // headers (the stat-column tokens stay Latin verbatim)
    expect(
      await screen.findByText(en.amrEpidemiology.surveillanceRecordsCaption),
    ).toBeInTheDocument();
    for (const header of [
      en.amrEpidemiology.surveillanceSourceHeader,
      en.amrEpidemiology.surveillanceRegionHeader,
      en.amrEpidemiology.surveillancePeriodHeader,
      en.amrEpidemiology.surveillanceOrganismHeader,
      en.amrEpidemiology.surveillanceAgentHeader,
      en.amrEpidemiology.surveillanceTestedHeader,
      en.amrEpidemiology.surveillanceNsHeader,
      en.amrEpidemiology.surveillanceAggregationHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the source/region/period/organism/
    // agent cells, the tested counts, the non-susceptible counts (the
    // null renders the honest dash), the aggregation levels
    expect(screen.getAllByText("GLASS-demo")).toHaveLength(2);
    expect(screen.getByText("EMR-North")).toBeInTheDocument();
    expect(screen.getByText("EMR-South")).toBeInTheDocument();
    expect(screen.getAllByText("2023")).toHaveLength(2);
    expect(screen.getByText("Klebsiella pneumoniae")).toBeInTheDocument();
    expect(screen.getByText("meropenem")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("80")).toBeInTheDocument();
    expect(screen.getByText("66")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getAllByText("country-year")).toHaveLength(2);
  });

  it("drives the import history read: the table rides the dictionary, the imports stay machine", async () => {
    await renderAtStage(stageLabel(en, "organisms"));
    await waitFor(() => {
      expect(organismsMock).toHaveBeenCalledWith("");
    });

    await userEvent.click(
      screen.getByRole("button", { name: "Read the history" }),
    );
    await waitFor(() => {
      expect(importsHistoryMock).toHaveBeenCalled();
    });
    // the answered table rides the dictionary: the caption, the six
    // headers (the "#" index token stays verbatim)
    expect(
      await screen.findByText(en.amrEpidemiology.importHistoryCaption),
    ).toBeInTheDocument();
    for (const header of [
      en.amrEpidemiology.importIndexHeader,
      en.amrEpidemiology.importSourceHeader,
      en.amrEpidemiology.importRowsHeader,
      en.amrEpidemiology.importRejectedHeader,
      en.amrEpidemiology.importConflictsHeader,
      en.amrEpidemiology.importLicenseHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the import index, the source, the
    // row counts with the merged catalog size, the rejected/conflict
    // counts, the license (the index "1" also appears in the stage
    // stepper — scope the query to the history table's region)
    const historyTable = screen.getByText(
      en.amrEpidemiology.importHistoryCaption,
    ).closest("table") as HTMLElement;
    expect(within(historyTable).getByText("1")).toBeInTheDocument();
    expect(within(historyTable).getByText("bacdive_json")).toBeInTheDocument();
    expect(within(historyTable).getByText("2 (catalog 10)")).toBeInTheDocument();
    expect(within(historyTable).getAllByText("0")).toHaveLength(2);
    expect(within(historyTable).getByText("CC BY 4.0")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payloads stay", async () => {
    await renderAtStage(stageLabel(en, "epidemiology"));
    await userEvent.click(
      screen.getByRole("button", {
        name: "Build the antibiogram (demo cohort, min denominator 1)",
      }),
    );
    expect(await screen.findByText("Escherichia coli")).toBeInTheDocument();
    expect(await screen.findByText("25.0%")).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the chrome follows the live locale: the caption, the six
    // headers (the stat-column tokens stay verbatim Latin in BOTH
    // locales; the Wilson token stays Latin inside the Persian CI
    // header), and the sr-only CSV label
    expect(
      screen.getByText(fa.amrEpidemiology.antibiogramCaption),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.amrEpidemiology.antibiogramCiHeader),
    ).toBeInTheDocument();
    expect(fa.amrEpidemiology.antibiogramTestedHeader).toBe("n tested");
    expect(
      screen.getByLabelText(fa.amrEpidemiology.surveillanceCsvLabel),
    ).toBeInTheDocument();
    // every VALUE stays machine under the Persian chrome
    expect(screen.getByText("Escherichia coli")).toBeInTheDocument();
    expect(screen.getByText("ciprofloxacin")).toBeInTheDocument();
    expect(screen.getByText("25.0%")).toBeInTheDocument();
    expect(screen.getByText("9.0–53.0%")).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByText(en.amrEpidemiology.antibiogramCaption),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.amrEpidemiology.surveillanceCsvLabel),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("renders the whole lane in Persian from the start: the audit board and the antibiogram ride", async () => {
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    render(<BacteriologyPage />);
    await waitFor(() => {
      expect(statusMock).toHaveBeenCalled();
    });

    // the workspace audit board under the Persian chrome: the loading
    // label resolves into the Persian caption + headers with the
    // machine findings
    await gotoStage(stageLabel(fa, "audit"));
    expect(
      await screen.findByText(fa.amrEpidemiology.auditBoardCaption),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.amrEpidemiology.auditItemHeader)).toBeInTheDocument();
    expect(screen.getByText(fa.amrEpidemiology.auditVerdictHeader)).toBeInTheDocument();
    expect(screen.getByText("93")).toBeInTheDocument();
    expect(screen.getByText("pass")).toBeInTheDocument();
    expect(screen.getByText("The organisms catalog lane")).toBeInTheDocument();
    // the antibiogram under the Persian chrome (the build button is a
    // page-local neighboring-lane literal — it stays English)
    await gotoStage(stageLabel(fa, "epidemiology"));
    await userEvent.click(
      screen.getByRole("button", {
        name: "Build the antibiogram (demo cohort, min denominator 1)",
      }),
    );
    expect(
      await screen.findByText(fa.amrEpidemiology.antibiogramCaption),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.amrEpidemiology.antibiogramAgentHeader),
    ).toBeInTheDocument();
    expect(screen.getByText("Escherichia coli")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.amrEpidemiology.antibiogramCaption),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.amrEpidemiology.auditBoardCaption),
    ).not.toBeInTheDocument();
  });
});

describe("the r590 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.amrEpidemiology).sort()).toEqual(
      Object.keys(en.amrEpidemiology).sort(),
    );
    expect(Object.keys(en.amrEpidemiology)).toHaveLength(40);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim)
    expect(en.amrEpidemiology.antibiogramCaption).toBe("Antibiogram rows");
    expect(en.amrEpidemiology.antibiogramCiHeader).toBe("Wilson 95% CI");
    expect(en.amrEpidemiology.antibiogramEmpty).toBe(
      "No tested organism × agent cells in the current session.",
    );
    expect(en.amrEpidemiology.auditLoadingLabel).toBe(
      "Running the workspace audit…",
    );
    expect(en.amrEpidemiology.auditBoardCaption).toBe(
      "The items 93–102 audit board",
    );
    expect(en.amrEpidemiology.auditBoardEmpty).toBe(
      "No findings — the audit lane returned nothing.",
    );
    expect(en.amrEpidemiology.providerTablesCaption).toBe("Provider tables");
    expect(en.amrEpidemiology.providerTablesEmpty).toBe(
      "No provider tables loaded.",
    );
    expect(en.amrEpidemiology.surveillanceCsvLabel).toBe(
      "The aggregate surveillance CSV",
    );
    expect(en.amrEpidemiology.surveillanceRecordsCaption).toBe(
      "Imported surveillance records",
    );
    expect(en.amrEpidemiology.surveillanceRecordsEmpty).toBe("No rows parsed.");
    expect(en.amrEpidemiology.importHistoryCaption).toBe("Import history");
    expect(en.amrEpidemiology.importHistoryEmpty).toBe("No imports yet.");

    // the stat-column tokens stay verbatim Latin in BOTH locales
    // (honest exemptions — they are the GLASS-shaped column
    // vocabulary itself)
    for (const key of [
      "antibiogramTestedHeader",
      "antibiogramSusceptibleCountHeader",
      "antibiogramSusceptiblePercentHeader",
      "surveillanceTestedHeader",
      "surveillanceNsHeader",
      "importIndexHeader",
    ] as const) {
      expect(fa.amrEpidemiology[key]).toBe(en.amrEpidemiology[key]);
    }
    expect(en.amrEpidemiology.antibiogramTestedHeader).toBe("n tested");
    expect(en.amrEpidemiology.surveillanceNsHeader).toBe("n NS");
    expect(en.amrEpidemiology.importIndexHeader).toBe("#");

    // the Latin machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.amrEpidemiology.antibiogramCiHeader).toContain("Wilson");
    expect(fa.amrEpidemiology.surveillanceCsvLabel).toContain("CSV");
    expect(fa.amrEpidemiology.auditBoardCaption).toContain("93–102");

    // the Persian branch is real Persian (every OTHER value carries
    // Arabic-script characters — the six stat-token exemptions above
    // are the honest Latin verbatim ones)
    for (const key of Object.keys(fa.amrEpidemiology)) {
      if (
        key === "antibiogramTestedHeader" ||
        key === "antibiogramSusceptibleCountHeader" ||
        key === "antibiogramSusceptiblePercentHeader" ||
        key === "surveillanceTestedHeader" ||
        key === "surveillanceNsHeader" ||
        key === "importIndexHeader"
      ) {
        continue;
      }
      expect(
        fa.amrEpidemiology[key as keyof typeof fa.amrEpidemiology],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.amrEpidemiology.auditLoadingLabel).toBe(
      "در حالِ اجرایِ ممیزیِ فضایِ کار…",
    );
  });
});

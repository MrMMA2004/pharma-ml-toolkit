import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BacteriologyPage } from "@/features/bacteriology/BacteriologyPage";
import { amrApi } from "@/services/amr/client";
import type { Dictionary } from "@/services/i18n";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r589 — the thirty-rounds firing continuing) — the
 * Bacteriology & AMR page-body's first-half stage-table lane, the
 * ``amrIsolates`` branch (40 keys): the module status board (the
 * loading label, the board caption, the Module/State/Scope headers,
 * the empty state), the isolate registry (the loading label, the
 * count-carrying caption template, the Isolate ID/TaxID/Specimen/
 * Subject/Collected headers, the empty state), the antibiotic catalog
 * (the loading label, the count-carrying caption template, the Agent/
 * Class/Mechanism/AWaRe/Rule-categories headers, the empty state), the
 * AST interpretation stage (the Interpreting…/Run-the-demo-panel
 * button pair, the caption, the Isolate/Agent/Reported/Category/
 * Standard/Row/Explanation headers, and the two empty states), and the
 * phenotype calls (the caption, the Phenotype/Status/Coverage/
 * Evidence headers, the empty state) — every chrome surface rides the
 * live locale, asserted from the LIVE dictionaries with the English
 * values byte-identical to the stage's pre-flight literals (the
 * frozen anchors below). Every VALUE stays machine: the module
 * ids/states/scopes, the isolate ids/TaxID tokens/specimen kind + site
 * compositions/subject labels/collection dates, the agent names with
 * their aliases/classes/mechanisms/AWaRe groups/rule categories, the
 * observation rows' own data (the reported operator+value+unit
 * compositions, the S/I/R categories with their labels, the standard +
 * table-version pairs, the breakpoint row ids, the explanations), the
 * phenotype names/statuses/coverage fractions/evidence statements,
 * and all backend payloads — so only the chrome localizes. Services
 * are mocked at the network boundary only; the page, its stage
 * machine, the lane components and the DOM are the real ones.
 */

const amrMocks = vi.hoisted(() => ({
  status: vi.fn(),
  isolates: vi.fn(),
  antibiotics: vi.fn(),
  loadDemoCohort: vi.fn(),
  interpret: vi.fn(),
  classify: vi.fn(),
}));
vi.mock("@/services/amr/client", () => ({
  amrApi: {
    status: amrMocks.status,
    isolates: amrMocks.isolates,
    antibiotics: amrMocks.antibiotics,
    loadDemoCohort: amrMocks.loadDemoCohort,
    interpret: amrMocks.interpret,
    classify: amrMocks.classify,
  },
}));

const statusMock = vi.mocked(amrApi.status);
const isolatesMock = vi.mocked(amrApi.isolates);
const antibioticsMock = vi.mocked(amrApi.antibiotics);
const demoCohortMock = vi.mocked(amrApi.loadDemoCohort);
const interpretMock = vi.mocked(amrApi.interpret);
const classifyMock = vi.mocked(amrApi.classify);

/** The backend's own module-board answer (the machine payload): two
 *  modules with their honest states and scopes. */
const STATUS = {
  engine_version: "1.1.0-part26-phase12",
  modules: {
    organisms: { state: "ready", scope: "seed catalog" },
    ast: { state: "ready", scope: "demo panel (EUCAST 16.1)" },
  },
  boundary: "research boundary",
};

/** The backend's own isolate-registry answer (the machine payload):
 *  one fully-populated row and one sparse row (the empty subject and
 *  the missing collection date render the honest dashes). */
const ISOLATES = [
  {
    isolate_id: "ISO-000001",
    tax_id: 562,
    specimen: {
      kind: "blood culture",
      source_site: "arm",
      collected_at: "2026-11-30T09:15:00Z",
      geography: "",
    },
    subject_label: "SUBJ-01",
    lab_id: "LAB-01",
    accession: "",
    genome_assembly: "",
    registered_at: "2026-11-30",
  },
  {
    isolate_id: "ISO-000002",
    tax_id: 1280,
    specimen: { kind: "sputum", source_site: "", collected_at: null, geography: "" },
    subject_label: "",
    lab_id: "LAB-02",
    accession: "",
    genome_assembly: "",
    registered_at: "2026-12-01",
  },
];

/** The backend's own antibiotic-catalog answer (the machine payload):
 *  one Watch agent with aliases and rule categories, one
 *  NotClassified sparse agent. */
const ANTIBIOTICS = [
  {
    generic_name: "ciprofloxacin",
    drug_class: "fluoroquinolone",
    mechanism: "DNA gyrase / topoisomerase IV inhibition",
    aware_group: "Watch",
    aliases: ["Cipro"],
    rule_categories: ["intrinsic resistance", "EUCAST note"],
    aware_provenance: "AWaRe provenance note (machine)",
  },
  {
    generic_name: "ceftriaxone",
    drug_class: "third-generation cephalosporin",
    mechanism: "cell-wall synthesis inhibition",
    aware_group: "NotClassified",
    aliases: [],
    rule_categories: [],
    aware_provenance: "AWaRe provenance note (machine)",
  },
];

/** The backend's own interpretation answer (the machine payload): the
 *  demo panel's two rows — an uncensored S report and a censored R
 *  report, each with its audit trail. */
const INTERPRETATIONS = [
  {
    observation: {
      isolate_id: "ISO-000001",
      antimicrobial: "ciprofloxacin",
      method: "broth_microdilution",
      value: 0.06,
      unit: "mg/L",
      operator: "",
    },
    category: "S",
    category_system: "EUCAST",
    category_label: "Susceptible",
    table_version: "16.1",
    breakpoint_row_id: "ECO-CIP-01",
    footnote: "",
    explanation: "0.06 mg/L is at or below the S breakpoint",
    audit: {},
  },
  {
    observation: {
      isolate_id: "ISO-000001",
      antimicrobial: "ceftriaxone",
      method: "broth_microdilution",
      value: 64,
      unit: "mg/L",
      operator: ">",
    },
    category: "R",
    category_system: "EUCAST",
    category_label: "Resistant",
    table_version: "16.1",
    breakpoint_row_id: "ECO-CRO-02",
    footnote: "",
    explanation: ">64 mg/L exceeds the R breakpoint",
    audit: {},
  },
];

/** The backend's own resistance-classify answer (the machine payload):
 *  an evidenced ESBL call and an explained MDR call. */
const CALLS = [
  {
    phenotype: "ESBL",
    status: "yes",
    evidence: [
      {
        origin: "ast",
        statement: "ceftriaxone non-susceptible with a cephalosporin cluster",
        source_ref: "EUCAST 2023",
      },
    ],
    categories_tested: 3,
    categories_total: 3,
    ruleset_version: "magiorakos-2012",
    citations: [],
    explanation: "covered by three agent categories",
  },
  {
    phenotype: "MDR",
    status: "indeterminate",
    evidence: [],
    categories_tested: 2,
    categories_total: 5,
    ruleset_version: "magiorakos-2012",
    citations: [],
    explanation: "insufficient category coverage — MDR not called",
  },
];

/** The stage's nav label from the LIVE stage vocabulary (the shell
 *  rides the live locale — the drive follows it in both locales). */
function stageLabel(
  dictionary: Dictionary,
  stage: "isolates" | "antibiotics" | "ast" | "resistance",
): string {
  return dictionary.stageVocabulary["bacteriology-amr"][stage].label;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("2 · Isolates"). */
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
  isolatesMock.mockReset().mockResolvedValue(ISOLATES);
  antibioticsMock.mockReset().mockResolvedValue(ANTIBIOTICS);
  demoCohortMock
    .mockReset()
    .mockResolvedValue({ loaded: 12, ast_panel_loaded: 16, synthetic: true });
  interpretMock.mockReset().mockResolvedValue(INTERPRETATIONS);
  classifyMock.mockReset().mockResolvedValue(CALLS);
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the first-half stage-table lane under the live locale (phase 6 r589)", () => {
  it("renders the module status board chrome from the dictionary with the machine module rows", async () => {
    render(<BacteriologyPage />);
    await waitFor(() => {
      expect(statusMock).toHaveBeenCalled();
    });

    // the module board rides the dictionary (caption + three headers)
    expect(
      screen.getByText(en.amrIsolates.moduleBoardCaption),
    ).toBeInTheDocument();
    for (const header of [
      en.amrIsolates.moduleHeader,
      en.amrIsolates.stateHeader,
      en.amrIsolates.scopeHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the module ids (underscored keys,
    // rendered spaced), the states, the scopes
    expect(screen.getByText("organisms")).toBeInTheDocument();
    expect(screen.getByText("ast")).toBeInTheDocument();
    expect(screen.getAllByText("ready")).toHaveLength(2);
    expect(screen.getByText("seed catalog")).toBeInTheDocument();
    expect(screen.getByText("demo panel (EUCAST 16.1)")).toBeInTheDocument();
  });

  it("rides the module board's loading label from the dictionary while the lane runs", async () => {
    statusMock.mockImplementation(() => new Promise(() => undefined));
    render(<BacteriologyPage />);

    expect(
      screen.getByText(en.amrIsolates.moduleBoardLoadingLabel),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.amrIsolates.moduleBoardCaption),
    ).not.toBeInTheDocument();
  });

  it("renders the isolate registry from the dictionary with the machine rows", async () => {
    await renderAtStage(stageLabel(en, "isolates"));
    await waitFor(() => {
      expect(isolatesMock).toHaveBeenCalled();
    });

    // the registry table rides the dictionary: the count-carrying
    // caption template with the machine count, the five headers
    expect(
      screen.getByText(fmt(en.amrIsolates.isolatesCaptionTemplate, "2")),
    ).toBeInTheDocument();
    for (const header of [
      en.amrIsolates.isolateIdHeader,
      en.amrIsolates.taxIdHeader,
      en.amrIsolates.specimenHeader,
      en.amrIsolates.subjectHeader,
      en.amrIsolates.collectedHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the isolate ids, the TaxID tokens,
    // the specimen kind + site composition, the subject labels, the
    // collection dates (the sparse row renders the honest dashes)
    expect(screen.getByText("ISO-000001")).toBeInTheDocument();
    expect(screen.getByText("ISO-000002")).toBeInTheDocument();
    expect(screen.getByText("562")).toBeInTheDocument();
    expect(screen.getByText("1280")).toBeInTheDocument();
    expect(screen.getByText("blood culture (arm)")).toBeInTheDocument();
    expect(screen.getByText("sputum")).toBeInTheDocument();
    expect(screen.getByText("SUBJ-01")).toBeInTheDocument();
    expect(screen.getByText("2026-11-30T09:15:00Z")).toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(2);
  });

  it("rides the isolate registry's loading label from the dictionary while the lane runs", async () => {
    isolatesMock.mockImplementation(() => new Promise(() => undefined));
    await renderAtStage(stageLabel(en, "isolates"));

    expect(
      screen.getByText(en.amrIsolates.isolatesLoadingLabel),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(fmt(en.amrIsolates.isolatesCaptionTemplate, "2")),
    ).not.toBeInTheDocument();
  });

  it("renders the antibiotic catalog from the dictionary with the machine rows", async () => {
    await renderAtStage(stageLabel(en, "antibiotics"));
    await waitFor(() => {
      expect(antibioticsMock).toHaveBeenCalledWith("");
    });

    // the catalog table rides the dictionary: the count-carrying
    // caption template with the machine count, the five headers
    // (AWaRe and TaxID stay Latin inside the prose — en verbatim here)
    expect(
      screen.getByText(fmt(en.amrIsolates.antibioticsCaptionTemplate, "2")),
    ).toBeInTheDocument();
    for (const header of [
      en.amrIsolates.agentHeader,
      en.amrIsolates.classHeader,
      en.amrIsolates.mechanismHeader,
      en.amrIsolates.awareHeader,
      en.amrIsolates.ruleCategoriesHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the agent names with their aliases,
    // the classes, the mechanisms, the AWaRe groups, the rule
    // categories (the NotClassified/empty cells render the dashes)
    expect(screen.getByText("ciprofloxacin")).toBeInTheDocument();
    expect(screen.getByText("Cipro")).toBeInTheDocument();
    expect(screen.getByText("fluoroquinolone")).toBeInTheDocument();
    expect(screen.getByText("DNA gyrase / topoisomerase IV inhibition")).toBeInTheDocument();
    expect(screen.getByText("Watch")).toBeInTheDocument();
    expect(screen.getByText("intrinsic resistance, EUCAST note")).toBeInTheDocument();
    expect(screen.getByText("ceftriaxone")).toBeInTheDocument();
    expect(screen.getByText("third-generation cephalosporin")).toBeInTheDocument();
  });

  it("drives the AST demo panel: the interpreted table rides the dictionary, the observations stay machine", async () => {
    await renderAtStage(stageLabel(en, "ast"));
    await waitFor(() => {
      expect(isolatesMock).toHaveBeenCalled();
    });

    // the button pair rides the dictionary; the idle empty state too
    // (the table itself renders only after the panel answers)
    expect(
      screen.getByRole("button", { name: en.amrIsolates.runDemoPanelButton }),
    ).toBeEnabled();
    expect(screen.getByText(en.amrIsolates.interpretedEmpty)).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: en.amrIsolates.runDemoPanelButton }),
    );
    await waitFor(() => {
      expect(demoCohortMock).toHaveBeenCalled();
    });
    // the request rides the backend's own shapes — the demo cohort
    // seed, the isolate re-read, the EUCAST interpretation over the
    // registry's first four rows (the two-row registry answers two)
    await waitFor(() => {
      expect(interpretMock).toHaveBeenCalledWith({
        observations: [
          { isolate_id: "ISO-000001", antimicrobial: "ciprofloxacin", method: "broth_microdilution", value: 0.06, unit: "mg/L", operator: "" },
          { isolate_id: "ISO-000002", antimicrobial: "ceftriaxone", method: "broth_microdilution", value: 64, unit: "mg/L", operator: ">" },
        ],
        provider: "EUCAST",
      });
    });
    // the answered table rides the dictionary: the caption and the
    // seven headers render with the rows
    expect(
      await screen.findByText(en.amrIsolates.interpretedCaption),
    ).toBeInTheDocument();
    for (const header of [
      en.amrIsolates.astIsolateHeader,
      en.amrIsolates.astAgentHeader,
      en.amrIsolates.reportedHeader,
      en.amrIsolates.categoryHeader,
      en.amrIsolates.standardHeader,
      en.amrIsolates.rowHeader,
      en.amrIsolates.explanationHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the isolate ids, the agent names, the
    // reported operator+value+unit compositions, the standard +
    // table-version pair, the breakpoint row ids, the explanations
    expect(screen.getByText("0.06 mg/L")).toBeInTheDocument();
    expect(screen.getByText(">64 mg/L")).toBeInTheDocument();
    expect(screen.getAllByText("EUCAST 16.1")).toHaveLength(2);
    expect(screen.getByText("ECO-CIP-01")).toBeInTheDocument();
    expect(screen.getByText("ECO-CRO-02")).toBeInTheDocument();
    expect(screen.getByText("0.06 mg/L is at or below the S breakpoint")).toBeInTheDocument();
    expect(screen.getByText(">64 mg/L exceeds the R breakpoint")).toBeInTheDocument();
  });

  it("drives the resistance classifier: the phenotype calls ride the dictionary, the calls stay machine", async () => {
    await renderAtStage(stageLabel(en, "resistance"));

    // the idle empty state rides the dictionary (the table renders
    // only after the classifier answers)
    expect(screen.getByText(en.amrIsolates.phenotypeCallsEmpty)).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", {
        name: "Classify the demo E. coli isolate (ISO-000003)",
      }),
    );
    // the request rides the backend's own machine isolate id (the
    // two-row registry has no third row)
    await waitFor(() => {
      expect(classifyMock).toHaveBeenCalledWith("ISO-000003");
    });
    // the answered table rides the dictionary: the caption and the
    // four headers render with the calls
    expect(
      await screen.findByText(en.amrIsolates.phenotypeCallsCaption),
    ).toBeInTheDocument();
    for (const header of [
      en.amrIsolates.phenotypeHeader,
      en.amrIsolates.statusHeader,
      en.amrIsolates.coverageHeader,
      en.amrIsolates.evidenceHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the phenotypes, the statuses, the
    // coverage fractions with their categories wording, the evidence
    expect(screen.getByText("ESBL")).toBeInTheDocument();
    expect(screen.getByText("yes")).toBeInTheDocument();
    expect(screen.getByText("3/3 categories")).toBeInTheDocument();
    expect(
      screen.getByText("ceftriaxone non-susceptible with a cephalosporin cluster"),
    ).toBeInTheDocument();
    expect(screen.getByText("MDR")).toBeInTheDocument();
    expect(screen.getByText("indeterminate")).toBeInTheDocument();
    expect(screen.getByText("2/5 categories")).toBeInTheDocument();
    expect(
      screen.getByText("insufficient category coverage — MDR not called"),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payloads stay", async () => {
    await renderAtStage(stageLabel(en, "ast"));
    await waitFor(() => {
      expect(isolatesMock).toHaveBeenCalled();
    });
    await userEvent.click(
      screen.getByRole("button", { name: en.amrIsolates.runDemoPanelButton }),
    );
    expect(await screen.findByText("0.06 mg/L")).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the chrome follows the live locale: the button, the caption, the
    // seven headers (TaxID-style tokens stay Latin inside Persian)
    expect(
      screen.getByRole("button", { name: fa.amrIsolates.runDemoPanelButton }),
    ).toBeEnabled();
    expect(screen.getByText(fa.amrIsolates.interpretedCaption)).toBeInTheDocument();
    for (const header of [
      fa.amrIsolates.astIsolateHeader,
      fa.amrIsolates.astAgentHeader,
      fa.amrIsolates.reportedHeader,
      fa.amrIsolates.categoryHeader,
      fa.amrIsolates.standardHeader,
      fa.amrIsolates.rowHeader,
      fa.amrIsolates.explanationHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine under the Persian chrome
    expect(screen.getByText("0.06 mg/L")).toBeInTheDocument();
    expect(screen.getByText(">64 mg/L")).toBeInTheDocument();
    expect(screen.getAllByText("EUCAST 16.1")).toHaveLength(2);
    expect(screen.getByText("ECO-CIP-01")).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByRole("button", { name: en.amrIsolates.runDemoPanelButton }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.amrIsolates.interpretedCaption),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("renders the whole lane in Persian from the start: the boards and the empty states ride", async () => {
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    render(<BacteriologyPage />);
    await waitFor(() => {
      expect(statusMock).toHaveBeenCalled();
    });
    // the module board rides the Persian (the AMR token Latin inside)
    expect(screen.getByText(fa.amrIsolates.moduleBoardCaption)).toBeInTheDocument();
    expect(screen.getByText(fa.amrIsolates.moduleHeader)).toBeInTheDocument();
    expect(screen.getByText("organisms")).toBeInTheDocument();

    // the isolate registry under the Persian chrome: the caption
    // template with the machine count, the TaxID header Latin inside
    await gotoStage(stageLabel(fa, "isolates"));
    await waitFor(() => {
      expect(isolatesMock).toHaveBeenCalled();
    });
    expect(
      screen.getByText(fmt(fa.amrIsolates.isolatesCaptionTemplate, "2")),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.amrIsolates.taxIdHeader)).toBeInTheDocument();
    expect(screen.getByText("ISO-000001")).toBeInTheDocument();
    expect(screen.getByText("blood culture (arm)")).toBeInTheDocument();
    // the antibiotic catalog under the Persian chrome (AWaRe Latin
    // inside the Persian header)
    await gotoStage(stageLabel(fa, "antibiotics"));
    await waitFor(() => {
      expect(antibioticsMock).toHaveBeenCalledWith("");
    });
    expect(
      screen.getByText(fmt(fa.amrIsolates.antibioticsCaptionTemplate, "2")),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.amrIsolates.awareHeader)).toBeInTheDocument();
    expect(screen.getByText("ciprofloxacin")).toBeInTheDocument();
    expect(screen.getByText("Watch")).toBeInTheDocument();
    // the resistance stage's empty state rides the Persian wording
    await gotoStage(stageLabel(fa, "resistance"));
    expect(screen.getByText(fa.amrIsolates.phenotypeCallsEmpty)).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(fmt(en.amrIsolates.isolatesCaptionTemplate, "2")),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(en.amrIsolates.isolatesEmpty)).not.toBeInTheDocument();
  });
});

describe("the r589 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.amrIsolates).sort()).toEqual(
      Object.keys(en.amrIsolates).sort(),
    );
    expect(Object.keys(en.amrIsolates)).toHaveLength(40);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim)
    expect(en.amrIsolates.moduleBoardLoadingLabel).toBe(
      "Loading the module status board…",
    );
    expect(en.amrIsolates.moduleBoardCaption).toBe("The AMR module status board");
    expect(en.amrIsolates.isolatesCaptionTemplate).toBe(
      "Isolate registry — {0} isolate(s)",
    );
    expect(en.amrIsolates.isolatesEmpty).toBe(
      "No isolates registered yet — load the demo cohort or register isolates through the API.",
    );
    expect(en.amrIsolates.antibioticsCaptionTemplate).toBe(
      "Antibiotic catalog — {0} agent(s)",
    );
    expect(en.amrIsolates.awareHeader).toBe("AWaRe");
    expect(en.amrIsolates.taxIdHeader).toBe("TaxID");
    expect(en.amrIsolates.runDemoPanelButton).toBe(
      "Run the demo panel (EUCAST 16.1)",
    );
    expect(en.amrIsolates.interpretedEmptyNoIsolates).toBe(
      "No isolates yet — load the demo cohort first (Isolates stage).",
    );
    expect(en.amrIsolates.phenotypeCallsEmpty).toBe(
      "Run the classifier to see the honest calls with their evidence.",
    );

    // the Latin machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.amrIsolates.moduleBoardCaption).toContain("AMR");
    expect(fa.amrIsolates.taxIdHeader).toContain("TaxID");
    expect(fa.amrIsolates.awareHeader).toContain("AWaRe");
    expect(fa.amrIsolates.runDemoPanelButton).toContain("EUCAST 16.1");
    expect(fa.amrIsolates.isolatesEmpty).toContain("API");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters — the Latin tokens ride inside)
    for (const key of Object.keys(fa.amrIsolates)) {
      expect(
        fa.amrIsolates[key as keyof typeof fa.amrIsolates],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.amrIsolates.interpretingLabel).toBe("در حالِ تفسیر…");
  });
});

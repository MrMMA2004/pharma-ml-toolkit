import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BacteriologyPage } from "@/features/bacteriology/BacteriologyPage";
import { amrApi } from "@/services/amr/client";
import type { Dictionary } from "@/services/i18n";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r558 — the thirty-rounds firing continuing) — the
 * Bacteriology & AMR page-body's Organisms stage lane, the
 * ``amrOrganisms`` branch: the catalog card (its title and its
 * description), the search lane (the sr-only search label, the
 * placeholder with its Latin species examples, the search button, the
 * busy loading label, the result-count caption template, the six
 * column headers, and the empty state), the seed-catalog note, and
 * the r426 detail drill-down (its title, the GET
 * /api/v1/amr/organisms/{tax_id} route note, the TaxID label and
 * placeholder, the read pair with its busy label, the numeric-TaxID
 * guard wording, the detail record's eight field labels, and the two
 * provenance tails) — every chrome surface rides the live locale,
 * asserted from the LIVE dictionaries with the English values
 * byte-identical to the stage's pre-flight literals (the frozen
 * anchors below). Every VALUE stays machine: the organism/species
 * vocabulary (the scientific names, the synonyms, the lineage and
 * morphology metadata, the gram/oxygen/group values, the WHO BPPL
 * tier with its context), the tax_id tokens (the TaxID column, the
 * numeric detail request), the provenance block values (provider,
 * version, license, attribution, synthetic_demo), the backend's own
 * honest refusal strings (verbatim), and the backend's own route
 * paths (GET /api/v1/amr/organisms and GET
 * /api/v1/amr/organisms/{tax_id}) — so only the chrome localizes.
 * Services are mocked at the network boundary only; the page, its
 * stage machine, the lane components and the DOM are the real ones.
 */

const amrMocks = vi.hoisted(() => ({
  status: vi.fn(),
  organisms: vi.fn(),
  organismDetail: vi.fn(),
}));
vi.mock("@/services/amr/client", () => ({
  amrApi: {
    status: amrMocks.status,
    organisms: amrMocks.organisms,
    organismDetail: amrMocks.organismDetail,
  },
}));

const statusMock = vi.mocked(amrApi.status);
const organismsMock = vi.mocked(amrApi.organisms);
const detailMock = vi.mocked(amrApi.organismDetail);

const STATUS = {
  engine_version: "1.1.0-part26-phase12",
  modules: {},
  boundary: "research boundary",
};

/** The backend's own seed-catalog answer (the machine payload): two
 *  rows — one fully-populated (the synonyms, the group, the BPPL
 *  pair) and one sparse (no synonyms, an empty group rendering the
 *  honest dash, a different BPPL tier). */
const PROVENANCE = {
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
    provenance: PROVENANCE,
  },
  {
    tax_id: 1280,
    scientific_name: "Staphylococcus aureus",
    genus: "Staphylococcus",
    species: "aureus",
    family: "Staphylococcaceae",
    gram_stain: "positive",
    oxygen_requirement: "facultative_anaerobe",
    morphology: "coccus",
    synonyms: [],
    organism_group: "",
    bppl_tier: "high",
    bppl_context: "methicillin-resistant S. aureus",
    taxonomy_source: "NCBI Taxonomy (seed summary; verify on sync)",
    provenance: PROVENANCE,
  },
];

/** The backend's own single-organism answer (the machine payload):
 *  the full record with the demo provenance tail. */
const AUREUS = ORGANISMS[1]!;
const ORGANISM_DETAIL = {
  ...AUREUS,
  synonyms: ["S. aureus"],
} as typeof AUREUS;

/** The licensed-import answer — the detail lane's second drive: a
 *  licensed row whose provenance tail renders the licensed wording. */
const ORGANISM_DETAIL_LICENSED = {
  tax_id: 485,
  scientific_name: "Neisseria gonorrhoeae",
  genus: "Neisseria",
  species: "gonorrhoeae",
  family: "Neisseriaceae",
  gram_stain: "negative",
  oxygen_requirement: "obligate_aerobe",
  morphology: "coccus",
  synonyms: [],
  organism_group: "",
  bppl_tier: "high",
  bppl_context: "ceftriaxone-resistant N. gonorrhoeae",
  taxonomy_source: "NCBI Taxonomy (licensed import)",
  provenance: {
    ...PROVENANCE,
    provider: "ncbi-taxonomy",
    release: "taxdump-2026-11",
    version: "2",
    retrieved_at: "2026-12-01",
    license: "public domain",
    attribution: "NCBI Taxonomy",
    synthetic_demo: false,
  },
};

/** The stage's nav label from the LIVE stage vocabulary (the shell
 *  rides the live locale — the drive follows it in both locales). */
function stageLabel(dictionary: Dictionary): string {
  return dictionary.stageVocabulary["bacteriology-amr"].organisms.label;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("2 · Organisms"). */
async function gotoStage(label: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\d+ · ${escapeRegex(label)}$`),
    }),
  );
}

/** Render the page and open the Organisms stage. */
async function renderAtStage(label?: string): Promise<void> {
  render(<BacteriologyPage />);
  if (label !== undefined) {
    await gotoStage(label);
  }
}

beforeEach(() => {
  statusMock.mockReset().mockResolvedValue(STATUS);
  organismsMock.mockReset().mockResolvedValue(ORGANISMS);
  detailMock.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the Organisms stage lane under the live locale (phase 6 r558)", () => {
  it("renders the organisms chrome from the dictionary with the idle states", async () => {
    await renderAtStage(stageLabel(en));
    await waitFor(() => {
      expect(organismsMock).toHaveBeenCalledWith("");
    });

    // the catalog card's chrome rides the dictionary (the English
    // values are the pre-flight literals verbatim)
    expect(screen.getByText(en.amrOrganisms.title)).toBeInTheDocument();
    expect(screen.getByText(en.amrOrganisms.description)).toBeInTheDocument();
    // the search lane: the sr-only label, the placeholder with its
    // Latin species examples, the armed button
    const searchInput = screen.getByLabelText(en.amrOrganisms.searchLabel);
    expect(searchInput).toHaveValue("");
    expect(
      screen.getByPlaceholderText(en.amrOrganisms.searchPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.amrOrganisms.searchButton }),
    ).toBeEnabled();
    // the catalog table: the dictionary caption template with the
    // machine count, the six dictionary headers
    expect(
      screen.getByText(fmt(en.amrOrganisms.catalogCaptionTemplate, "2")),
    ).toBeInTheDocument();
    for (const header of [
      en.amrOrganisms.scientificNameHeader,
      en.amrOrganisms.taxIdHeader,
      en.amrOrganisms.gramHeader,
      en.amrOrganisms.oxygenHeader,
      en.amrOrganisms.groupHeader,
      en.amrOrganisms.bpplHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // every VALUE stays machine: the scientific names, the synonyms,
    // the tax ids, the metadata, the group, the BPPL pair
    expect(screen.getByText("Escherichia coli")).toBeInTheDocument();
    expect(screen.getByText("E. coli")).toBeInTheDocument();
    expect(screen.getByText("562")).toBeInTheDocument();
    expect(screen.getByText("negative")).toBeInTheDocument();
    expect(
      screen.getAllByText("facultative_anaerobe"),
    ).toHaveLength(2);
    expect(screen.getByText("Enterobacterales")).toBeInTheDocument();
    expect(screen.getByText("critical")).toBeInTheDocument();
    expect(
      screen.getByText("carbapenem-resistant E. coli"),
    ).toBeInTheDocument();
    // the sparse row: the empty group renders the honest dash, the
    // BPPL tier renders with its context, no synonyms span exists
    expect(screen.getByText("Staphylococcus aureus")).toBeInTheDocument();
    expect(screen.getByText("1280")).toBeInTheDocument();
    expect(screen.getByText("high")).toBeInTheDocument();
    expect(
      screen.getByText("methicillin-resistant S. aureus"),
    ).toBeInTheDocument();
    // the seed note rides the dictionary
    expect(screen.getByText(en.amrOrganisms.seedNote)).toBeInTheDocument();

    // the detail lane's chrome rides the dictionary; the pair is armed
    expect(screen.getByText(en.amrOrganisms.detailTitle)).toBeInTheDocument();
    expect(
      screen.getByText(en.amrOrganisms.detailRouteNote),
    ).toBeInTheDocument();
    const detailInput = screen.getByLabelText(
      en.amrOrganisms.detailTaxIdLabel,
    );
    expect(detailInput).toHaveValue("");
    expect(
      screen.getByPlaceholderText(en.amrOrganisms.detailTaxIdPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.amrOrganisms.detailButton }),
    ).toBeEnabled();

    // no detail request yet — the lane never fires un-armed
    expect(detailMock).not.toHaveBeenCalled();
  });

  it("rides the catalog's loading label from the dictionary while the lane runs", async () => {
    organismsMock.mockImplementation(() => new Promise(() => undefined));
    await renderAtStage(stageLabel(en));

    // the busy loading label rides the dictionary; the table waits
    expect(
      screen.getByText(en.amrOrganisms.loadingLabel),
    ).toBeInTheDocument();
    expect(screen.queryByText("Escherichia coli")).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        fmt(en.amrOrganisms.catalogCaptionTemplate, "2"),
      ),
    ).not.toBeInTheDocument();
  });

  it("drives the catalog search: the machine query rides the backend's own route", async () => {
    await renderAtStage(stageLabel(en));
    await waitFor(() => {
      expect(organismsMock).toHaveBeenCalledWith("");
    });

    // the search lane: the typed query rides the request verbatim
    organismsMock.mockResolvedValueOnce([AUREUS]);
    await userEvent.type(
      screen.getByLabelText(en.amrOrganisms.searchLabel),
      "aureus",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.amrOrganisms.searchButton }),
    );
    await waitFor(() => {
      expect(organismsMock).toHaveBeenCalledWith("aureus");
    });
    // the caption re-renders with the machine count of the answer
    expect(
      await screen.findByText(
        fmt(en.amrOrganisms.catalogCaptionTemplate, "1"),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Staphylococcus aureus")).toBeInTheDocument();
    expect(screen.queryByText("Escherichia coli")).not.toBeInTheDocument();
  });

  it("renders the empty state from the dictionary when nothing matches", async () => {
    organismsMock.mockResolvedValue([]);
    await renderAtStage(stageLabel(en));

    // the honest empty state rides the dictionary; the caption
    // branch never rendered
    expect(
      await screen.findByText(en.amrOrganisms.catalogEmpty),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(fmt(en.amrOrganisms.catalogCaptionTemplate, "0")),
    ).not.toBeInTheDocument();
  });

  it("drives the detail lane: the machine request and the full record under the dictionary labels", async () => {
    detailMock.mockResolvedValueOnce(ORGANISM_DETAIL);
    await renderAtStage(stageLabel(en));
    await waitFor(() => {
      expect(organismsMock).toHaveBeenCalled();
    });

    await userEvent.type(
      screen.getByLabelText(en.amrOrganisms.detailTaxIdLabel),
      "1280",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.amrOrganisms.detailButton }),
    );
    // the request rides the backend's own shape — the numeric TaxID
    await waitFor(() => {
      expect(detailMock).toHaveBeenCalledWith(1280);
    });

    // the detail record's eight dictionary labels + the machine values
    for (const label of [
      en.amrOrganisms.detailScientificNameLabel,
      en.amrOrganisms.detailTaxIdField,
      en.amrOrganisms.detailLineageLabel,
      en.amrOrganisms.detailMorphologyLabel,
      en.amrOrganisms.detailBpplLabel,
      en.amrOrganisms.detailSynonymsLabel,
      en.amrOrganisms.detailSourceLabel,
      en.amrOrganisms.detailProvenanceLabel,
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(
      screen.getByText("Staphylococcaceae / Staphylococcus / aureus"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("positive · facultative_anaerobe · coccus"),
    ).toBeInTheDocument();
    // the tax id renders twice — the table cell + the detail record
    expect(screen.getAllByText("1280")).toHaveLength(2);
    expect(screen.getByText("S. aureus")).toBeInTheDocument();
    expect(
      screen.getByText("NCBI Taxonomy (seed summary; verify on sync)"),
    ).toBeInTheDocument();
    // the provenance block composes the machine values with the
    // dictionary's demo tail
    expect(
      screen.getByText(
        "pharmaml-seed 1 (internal seed) — PharmaML seed catalog · synthetic demo row",
      ),
    ).toBeInTheDocument();
  });

  it("rides the detail busy label from the dictionary while the lane runs", async () => {
    detailMock.mockImplementation(() => new Promise(() => undefined));
    await renderAtStage(stageLabel(en));

    await userEvent.type(
      screen.getByLabelText(en.amrOrganisms.detailTaxIdLabel),
      "1280",
    );
    const button = screen.getByRole("button", {
      name: en.amrOrganisms.detailButton,
    });
    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(
      screen.getByText(en.amrOrganisms.detailBusyLabel),
    ).toBeInTheDocument();
    expect(button).toBeDisabled();
    expect(detailMock).toHaveBeenCalledWith(1280);
  });

  it("renders the numeric-TaxID guard from the dictionary without firing the request", async () => {
    await renderAtStage(stageLabel(en));
    await waitFor(() => {
      expect(organismsMock).toHaveBeenCalled();
    });

    await userEvent.type(
      screen.getByLabelText(en.amrOrganisms.detailTaxIdLabel),
      "aureus",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.amrOrganisms.detailButton }),
    );
    // the guard wording rides the dictionary; no request fired
    expect(
      screen.getByText(en.amrOrganisms.numericTaxIdFirst),
    ).toBeInTheDocument();
    expect(detailMock).not.toHaveBeenCalled();
  });

  it("renders the route's honest refusal verbatim through the detail alert", async () => {
    detailMock.mockRejectedValue(
      new Error("tax_id 9999 is not in the catalog"),
    );
    await renderAtStage(stageLabel(en));
    await waitFor(() => {
      expect(organismsMock).toHaveBeenCalled();
    });

    await userEvent.type(
      screen.getByLabelText(en.amrOrganisms.detailTaxIdLabel),
      "9999",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.amrOrganisms.detailButton }),
    );
    // the backend's own error string stays machine, verbatim
    expect(
      await screen.findByText("tax_id 9999 is not in the catalog"),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    detailMock.mockResolvedValueOnce(ORGANISM_DETAIL);
    await renderAtStage(stageLabel(en));
    await waitFor(() => {
      expect(organismsMock).toHaveBeenCalled();
    });

    // run the detail lane first (the machine record stays rendered)
    await userEvent.type(
      screen.getByLabelText(en.amrOrganisms.detailTaxIdLabel),
      "1280",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.amrOrganisms.detailButton }),
    );
    expect(
      await screen.findByText("Staphylococcaceae / Staphylococcus / aureus"),
    ).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the chrome follows the live locale
    expect(screen.getByText(fa.amrOrganisms.title)).toBeInTheDocument();
    expect(screen.getByText(fa.amrOrganisms.description)).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.amrOrganisms.searchLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.amrOrganisms.searchButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.amrOrganisms.detailButton }),
    ).toBeInTheDocument();
    // the caption rides the Persian template with the machine count
    expect(
      screen.getByText(fmt(fa.amrOrganisms.catalogCaptionTemplate, "2")),
    ).toBeInTheDocument();
    // the headers ride the Persian (the TaxID token Latin inside)
    expect(screen.getByText(fa.amrOrganisms.taxIdHeader)).toBeInTheDocument();
    // the detail record's labels ride the Persian (the scientific-
    // name label rides BOTH the table header and the detail record —
    // the English pair's case distinction has no Persian counterpart)
    expect(
      screen.getAllByText(fa.amrOrganisms.detailScientificNameLabel),
    ).toHaveLength(2);
    expect(
      screen.getByText(fa.amrOrganisms.detailTaxIdField),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.amrOrganisms.detailProvenanceLabel),
    ).toBeInTheDocument();
    // the Persian demo tail composes with the machine provenance block
    expect(
      screen.getByText(
        "pharmaml-seed 1 (internal seed) — PharmaML seed catalog · ردیفِ نمایشیِ مصنوعی",
      ),
    ).toBeInTheDocument();
    // every VALUE stays machine: the scientific names, the tax ids,
    // the metadata, the BPPL pair, the synonyms
    expect(screen.getByText("Escherichia coli")).toBeInTheDocument();
    expect(screen.getAllByText("1280")).toHaveLength(2);
    expect(screen.getByText("Enterobacterales")).toBeInTheDocument();
    expect(screen.getByText("critical")).toBeInTheDocument();
    expect(
      screen.getByText("carbapenem-resistant E. coli"),
    ).toBeInTheDocument();
    expect(screen.getByText("S. aureus")).toBeInTheDocument();
    // the English chrome is gone
    expect(screen.queryByText(en.amrOrganisms.title)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.amrOrganisms.searchButton }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(fmt(en.amrOrganisms.catalogCaptionTemplate, "2")),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the empty state, the search, the licensed detail", async () => {
    organismsMock.mockResolvedValueOnce([]);
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await renderAtStage(stageLabel(fa));

    // the Persian chrome renders from the start; the honest empty
    // state carries its Persian wording
    expect(screen.getByText(fa.amrOrganisms.title)).toBeInTheDocument();
    expect(screen.getByText(fa.amrOrganisms.catalogEmpty)).toBeInTheDocument();
    expect(screen.getByText(fa.amrOrganisms.seedNote)).toBeInTheDocument();
    // the fa route note keeps the Latin route inside the Persian prose
    expect(fa.amrOrganisms.detailRouteNote).toContain(
      "GET /api/v1/amr/organisms/{tax_id}",
    );
    expect(
      screen.getByText(fa.amrOrganisms.detailRouteNote),
    ).toBeInTheDocument();
    // the fa placeholder keeps the Latin species examples
    expect(fa.amrOrganisms.searchPlaceholder).toContain("aureus");
    expect(
      screen.getByPlaceholderText(fa.amrOrganisms.searchPlaceholder),
    ).toBeInTheDocument();

    // the search drive under the Persian chrome: the query rides the
    // request verbatim (machine), the answer re-renders the catalog
    organismsMock.mockResolvedValueOnce(ORGANISMS);
    await userEvent.type(
      screen.getByLabelText(fa.amrOrganisms.searchLabel),
      "aureus",
    );
    await userEvent.click(
      screen.getByRole("button", { name: fa.amrOrganisms.searchButton }),
    );
    await waitFor(() => {
      expect(organismsMock).toHaveBeenCalledWith("aureus");
    });
    expect(
      await screen.findByText(
        fmt(fa.amrOrganisms.catalogCaptionTemplate, "2"),
      ),
    ).toBeInTheDocument();

    // the detail drive under the Persian chrome: the licensed tail
    detailMock.mockResolvedValueOnce(ORGANISM_DETAIL_LICENSED);
    await userEvent.type(
      screen.getByLabelText(fa.amrOrganisms.detailTaxIdLabel),
      "485",
    );
    await userEvent.click(
      screen.getByRole("button", { name: fa.amrOrganisms.detailButton }),
    );
    await waitFor(() => {
      expect(detailMock).toHaveBeenCalledWith(485);
    });
    // the licensed provenance tail rides the Persian wording with
    // the machine block verbatim
    expect(
      await screen.findByText(
        "ncbi-taxonomy 2 (public domain) — NCBI Taxonomy · درون‌ریزیِ دارایِ مجوز",
      ),
    ).toBeInTheDocument();
    // the machine record values stay machine under the Persian chrome
    expect(screen.getByText("Neisseria gonorrhoeae")).toBeInTheDocument();
    expect(
      screen.getByText("Neisseriaceae / Neisseria / gonorrhoeae"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("negative · obligate_aerobe · coccus"),
    ).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.amrOrganisms.title),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.amrOrganisms.searchButton }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.amrOrganisms.catalogEmpty),
    ).not.toBeInTheDocument();
  });
});

describe("the r558 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.amrOrganisms).sort()).toEqual(
      Object.keys(en.amrOrganisms).sort(),
    );
    expect(Object.keys(en.amrOrganisms)).toHaveLength(32);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim)
    expect(en.amrOrganisms.title).toBe("Organism & taxonomy catalog");
    expect(en.amrOrganisms.description).toBe(
      "Searchable seed catalog (part24 §2.2 families) — every row carries NCBI TaxID, lineage, gram/morphology metadata and provenance. The WHO BPPL tier is a public-health priority label, never an isolate susceptibility result.",
    );
    expect(en.amrOrganisms.searchPlaceholder).toBe(
      "e.g. aureus, Enterobacterales, gonorrhoeae",
    );
    expect(en.amrOrganisms.catalogCaptionTemplate).toBe(
      "Organism catalog — {0} result(s)",
    );
    expect(en.amrOrganisms.catalogEmpty).toBe(
      "No organisms matched — try a shorter query.",
    );
    expect(en.amrOrganisms.seedNote).toBe(
      "Seed summary catalog — every row is provenance-tagged; the data-driven import lane below re-verifies against NCBI Taxonomy / BacDive extracts. Not an exhaustive taxonomy.",
    );
    expect(en.amrOrganisms.detailTitle).toBe(
      "Read one organism’s record (the detail lane)",
    );
    expect(en.amrOrganisms.detailRouteNote).toBe(
      "GET /api/v1/amr/organisms/{tax_id} — the authoritative single-organism read: the full lineage (family / genus / species), the morphology and oxygen metadata, the synonyms, the WHO BPPL tier with its context, and the provenance block (provider, license, attribution, checksum).",
    );
    expect(en.amrOrganisms.detailTaxIdPlaceholder).toBe(
      "e.g. 1280 (Staphylococcus aureus)",
    );
    expect(en.amrOrganisms.numericTaxIdFirst).toBe(
      "name a numeric NCBI TaxID first (the rows above carry them)",
    );
    expect(en.amrOrganisms.detailDemoTail).toBe("· synthetic demo row");
    expect(en.amrOrganisms.detailLicensedTail).toBe("· licensed import");

    // the Latin machine tokens stay Latin inside the LIVE Persian prose
    for (const token of ["NCBI", "TaxID", "WHO BPPL", "part24 §2.2"]) {
      expect(fa.amrOrganisms.description).toContain(token);
    }
    for (const token of ["NCBI Taxonomy", "BacDive"]) {
      expect(fa.amrOrganisms.seedNote).toContain(token);
    }
    for (const token of ["aureus", "Enterobacterales", "gonorrhoeae"]) {
      expect(fa.amrOrganisms.searchPlaceholder).toContain(token);
    }
    expect(fa.amrOrganisms.detailRouteNote).toContain(
      "GET /api/v1/amr/organisms/{tax_id}",
    );
    for (const token of ["1280", "Staphylococcus aureus"]) {
      expect(fa.amrOrganisms.detailTaxIdPlaceholder).toContain(token);
    }
    expect(fa.amrOrganisms.detailTaxIdField).toContain("tax_id");
    expect(fa.amrOrganisms.numericTaxIdFirst).toContain("TaxID");
    expect(fa.amrOrganisms.numericTaxIdFirst).toContain("NCBI");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters — no exemptions in this branch)
    for (const key of Object.keys(fa.amrOrganisms)) {
      expect(
        fa.amrOrganisms[key as keyof typeof fa.amrOrganisms],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.amrOrganisms.detailBusyLabel).toBe("در حالِ خواندن…");
  });
});

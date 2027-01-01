import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BacteriologyPage } from "@/features/bacteriology/BacteriologyPage";
import { amrApi } from "@/services/amr/client";
import { artifactsApi } from "@/services/artifacts/client";
import type { Dictionary } from "@/services/i18n";
import { en, fa, fmt, fmt2, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r556 — the thirty-rounds firing continuing) — the
 * Bacteriology & AMR page-body's Genomics stage lane, the
 * ``amrGenomics`` branch: the AMR genomics import card (its title,
 * description, format label with the two tool option labels, the
 * tool-output label, the import pair with its busy label and the
 * isolate-carrying template, the not-assessed lead, and the
 * gene-calls / discordance tables), the genome assembly upload lane
 * (the title/description, the no-isolates note, the demo loader
 * pair, the isolate/file labels, the upload pair, the duplicate
 * banner, and the provenance / summary / records tables), and the
 * two figure cards the stage carries (the call-site titles,
 * descriptions and seed labels plus the shared figure card's own
 * chrome — the family/format/title labels, the render/seed/download
 * pairs, the seeded note, the artifact line, the route note, and
 * the per-family labels + honesty captions) — every chrome surface
 * rides the live locale, asserted from the LIVE dictionaries with
 * the English values byte-identical to the stage's pre-flight
 * literals (the frozen anchors below). Every VALUE stays machine:
 * the AMRFinderPlus/ResFinder format tokens and the demo isolate
 * id, the gene symbols and resistance classes, the tool version and
 * the not-assessed reason, the discordance rows, the isolate ids +
 * tax ids, the sha256/parser/uploaded-at values, the counts and
 * record details, the stats-companion headline, the artifact
 * metadata, the digest statuses, and the POST
 * /api/v1/amr/figures/{family} route family tokens — so only the
 * chrome localizes. Services are mocked at the network boundary
 * only; the page, its stage machine, the lane components and the
 * DOM are the real ones.
 */

const amrMocks = vi.hoisted(() => ({
  status: vi.fn(),
  isolates: vi.fn(),
  loadDemoCohort: vi.fn(),
  genomicsImport: vi.fn(),
  uploadGenome: vi.fn(),
  amrFigure: vi.fn(),
}));
vi.mock("@/services/amr/client", () => ({
  amrApi: {
    status: amrMocks.status,
    isolates: amrMocks.isolates,
    loadDemoCohort: amrMocks.loadDemoCohort,
    genomicsImport: amrMocks.genomicsImport,
    uploadGenome: amrMocks.uploadGenome,
    amrFigure: amrMocks.amrFigure,
  },
}));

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

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: artifactsMocks.download, list: vi.fn(async () => []) },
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
const importMock = vi.mocked(amrApi.genomicsImport);
const uploadMock = vi.mocked(amrApi.uploadGenome);
const figureMock = vi.mocked(amrApi.amrFigure);
const downloadMock = vi.mocked(artifactsApi.download);

const STATUS = {
  engine_version: "1.1.0-part26-phase12",
  modules: {},
  boundary: "research boundary",
};

const ISOLATES = [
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
];

/** The backend's own genomics-import answer (the machine payload):
 *  the gene calls with their resistance classes, the honest
 *  not-assessed reason, the tool version, and one hand-checkable
 *  discordance row. */
const GENOMICS_RESULT = {
  gene_calls: [
    { gene_symbol: "blaTEM-1", class_of_resistance: "BETA-LACTAM" },
    { gene_symbol: "tetA", class_of_resistance: "TETRACYCLINE" },
  ],
  not_assessed_reason: "no called AST interpretation for ISO-000002 in this session",
  tool: "AMRFinderPlus 4.0.3",
  discordance: [
    {
      antimicrobial: "ciprofloxacin",
      phenotype: "S",
      genotype: "gene present",
      discordance: "gene-present/susceptible",
    },
  ],
};

const UPLOAD_VIEW = {
  upload_id: "GU-000001",
  isolate_id: "ISO-000001",
  tax_id: 562,
  organism_name: "Escherichia coli",
  filename: "assembly.fna",
  format: "fasta",
  size_bytes: 626,
  sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
  uploaded_at: "2026-12-06T12:00:00+00:00",
  parser_version: "pharmaml-genome-upload/1",
  summary: {
    records: 2,
    total_bp: 600,
    n50_bp: 500,
    gc_percent: 58.3333,
    ambiguous_fraction: 0,
    record_details: [
      {
        record_id: "contig1",
        description: "length=500",
        accession: "",
        version: "",
        length_bp: 500,
        gc_percent: 50,
        ambiguous_bases: 0,
      },
      {
        record_id: "contig2",
        description: "length=100",
        accession: "",
        version: "",
        length_bp: 100,
        gc_percent: 100,
        ambiguous_bases: 0,
      },
    ],
    record_details_truncated: false,
  },
  duplicate_flagged: false,
  duplicate_of: null,
  raw_retained: true,
};

const DUPLICATE_UPLOAD = {
  ...UPLOAD_VIEW,
  upload_id: "GU-000002",
  duplicate_flagged: true,
  duplicate_of: "GU-000001",
};

const QC_ARTIFACT = {
  artifact_id: "ART-000004",
  kind: "figure",
  filename: "amr-genome-qc.png",
  content_type: "image/png",
  size_bytes: 20480,
  sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
  created_at: "2026-12-08T12:00:00+00:00",
  meta: { family: "genome-qc", n_uploads: 2 },
  provenance: { workflow: "bacteriology-amr" },
  download_url: "/api/v1/artifacts/ART-000004/download",
};

/** The stage's nav label from the LIVE stage vocabulary (the shell
 *  rides the live locale — the drive follows it in both locales). */
function stageLabel(dictionary: Dictionary): string {
  return dictionary.stageVocabulary["bacteriology-amr"].genomics.label;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("6 · Genomics"). */
async function gotoStage(label: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\d+ · ${escapeRegex(label)}$`),
    }),
  );
}

/** Render the page and open the Genomics stage. */
async function renderAtStage(label?: string): Promise<void> {
  render(<BacteriologyPage />);
  if (label !== undefined) {
    await gotoStage(label);
  }
}

beforeEach(() => {
  statusMock.mockReset().mockResolvedValue(STATUS);
  isolatesMock.mockReset().mockResolvedValue([]);
  demoMock.mockReset().mockResolvedValue({
    loaded: 6,
    ast_panel_loaded: 16,
    synthetic: true,
  });
  importMock.mockReset();
  uploadMock.mockReset();
  figureMock.mockReset();
  downloadMock.mockReset();
  saveMocks.save.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({
    count: 0,
    workflow: null,
    samples: [],
  });
  samplesMocks.preview.mockReset();
  samplesMocks.load.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:amr-figure");
  URL.revokeObjectURL = vi.fn();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the Genomics stage lane under the live locale (phase 6 r556)", () => {
  it("renders the genomics chrome from the dictionary with the idle states", async () => {
    await renderAtStage(stageLabel(en));
    await waitFor(() => {
      expect(isolatesMock).toHaveBeenCalled();
    });

    // the import card's chrome rides the dictionary (the English
    // values are the pre-flight literals verbatim)
    const importCard = (
      screen.getByText(en.amrGenomics.importTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    expect(
      within(importCard).getByText(en.amrGenomics.importDescription),
    ).toBeInTheDocument();
    const formatSelect = within(importCard).getByLabelText(
      en.amrGenomics.formatLabel,
    );
    expect(formatSelect).toHaveValue("amrfinder_tsv");
    // the option VALUES stay machine (the backend's own import
    // vocabulary, never localized); the visible option labels ride
    // the dictionary
    const optionValues = within(formatSelect)
      .getAllByRole("option")
      .map((option) => (option as HTMLOptionElement).value);
    expect(optionValues).toEqual(["amrfinder_tsv", "resfinder_json"]);
    expect(
      within(formatSelect).getByText(en.amrGenomics.formatAmrfinderOption),
    ).toBeInTheDocument();
    expect(
      within(formatSelect).getByText(en.amrGenomics.formatResfinderOption),
    ).toBeInTheDocument();
    // the tool-output textarea carries the machine demo panel
    const toolOutput = within(importCard).getByLabelText(
      en.amrGenomics.toolOutputLabel,
    ) as HTMLTextAreaElement;
    expect(toolOutput.value).toContain("AMRFinderPlus version 4.0.3");
    expect(toolOutput.value).toContain("blaTEM-1");
    // the import pair rides the dictionary with the machine id slot
    expect(
      within(importCard).getByRole("button", {
        name: fmt(en.amrGenomics.importButtonTemplate, "ISO-000002"),
      }),
    ).toBeEnabled();

    // the upload lane's chrome rides the dictionary (the honest
    // no-isolates empty state included)
    const uploadCard = (
      screen.getByText(en.amrGenomics.uploadTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    expect(
      within(uploadCard).getByText(en.amrGenomics.uploadDescription),
    ).toBeInTheDocument();
    expect(
      within(uploadCard).getByText(en.amrGenomics.noIsolatesNote),
    ).toBeInTheDocument();
    expect(
      within(uploadCard).getByRole("button", {
        name: en.amrGenomics.loadDemoButton,
      }),
    ).toBeEnabled();

    // the two figure cards' call-site chrome + the shared card's own
    const qcCard = (
      screen.getByText(en.amrGenomics.qcTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    expect(
      within(qcCard).getByText(en.amrGenomics.qcDescription),
    ).toBeInTheDocument();
    expect(
      within(qcCard).getByRole("button", { name: en.amrGenomics.qcSeedLabel }),
    ).toBeInTheDocument();
    const familySelect = within(qcCard).getByLabelText(
      en.amrGenomics.figureFamilyLabel,
    );
    expect(familySelect).toHaveValue("genome-qc"); // the machine family token
    expect(
      within(familySelect).getByText(en.amrGenomics.familyLabelGenomeQc),
    ).toBeInTheDocument();
    const figureFormatSelect = within(qcCard).getByLabelText(
      en.amrGenomics.formatLabel,
    );
    expect(figureFormatSelect).toHaveValue("PNG");
    // the four-format tokens stay machine
    for (const token of ["SVG", "TIFF", "JPEG"]) {
      expect(within(figureFormatSelect).getByText(token)).toBeInTheDocument();
    }
    expect(
      within(qcCard).getByLabelText(en.amrGenomics.titleLabel),
    ).toBeInTheDocument();
    expect(
      within(qcCard).getByPlaceholderText(en.amrGenomics.titlePlaceholder),
    ).toBeInTheDocument();
    expect(
      within(qcCard).getByRole("button", { name: en.amrGenomics.renderButton }),
    ).toBeEnabled();
    // the route note rides the dictionary with the machine family
    // token and the localized caption
    expect(
      within(qcCard).getByText(
        fmt2(
          en.amrGenomics.routeNoteTemplate,
          "genome-qc",
          en.amrGenomics.familyCaptionGenomeQc,
        ),
      ),
    ).toBeInTheDocument();

    const concordanceCard = (
      screen.getByText(en.amrGenomics.concordanceTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    expect(
      within(concordanceCard).getByText(en.amrGenomics.concordanceDescription),
    ).toBeInTheDocument();
    expect(
      within(concordanceCard).getByRole("button", {
        name: en.amrGenomics.concordanceSeedLabel,
      }),
    ).toBeInTheDocument();

    // no request yet — the lane never fires un-armed
    expect(importMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
    expect(figureMock).not.toHaveBeenCalled();
  });

  it("loads the shipped demo AMRFinder fixture into the import lane", async () => {
    samplesMocks.load.mockResolvedValueOnce({
      mode: "sync",
      kind: "text_file",
      sample_id: "amr-demo-amrfinder",
      filename: "amr_demo_amrfinder.txt",
      file_type: "txt",
      size_bytes: 512,
      sha256: "b".repeat(64),
      n_lines: 5,
      content:
        "## AMRFinderPlus version 4.0.3, database 2024-01-31.1 -- SYNTHETIC DEMO\n" +
        "Protein identifier\tGene symbol\n" +
        "WP_3\tblaKPC-2\n",
      truncated: false,
    });
    await renderAtStage(stageLabel(en));
    const importCard = (
      screen.getByText(en.amrGenomics.importTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    await userEvent.click(
      within(importCard).getByRole("button", {
        name: en.amrGenomics.demoFixtureButton,
      }),
    );
    await waitFor(() => {
      expect(samplesMocks.load).toHaveBeenCalledWith("amr-demo-amrfinder");
    });
    const toolOutput = within(importCard).getByLabelText(
      en.amrGenomics.toolOutputLabel,
    ) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(toolOutput.value).toContain("blaKPC-2");
    });
    expect(toolOutput.value).toContain("SYNTHETIC DEMO");
    expect(within(importCard).getByLabelText(en.amrGenomics.formatLabel)).toHaveValue(
      "amrfinder_tsv",
    );
    // loading the fixture never fires the import lane by itself
    expect(importMock).not.toHaveBeenCalled();
  });

  it("drives the AMR genomics import: the machine report renders under the dictionary templates", async () => {
    importMock.mockResolvedValueOnce(GENOMICS_RESULT);
    await renderAtStage(stageLabel(en));
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.amrGenomics.importButtonTemplate, "ISO-000002"),
      }),
    );

    // the request rides the backend's own shape — the demo panel is
    // loaded first, then the import targets the machine isolate id
    await waitFor(() => {
      expect(demoMock).toHaveBeenCalled();
      expect(importMock).toHaveBeenCalledWith({
        format: "amrfinder_tsv",
        text: expect.stringContaining("AMRFinderPlus version 4.0.3"),
        isolate_id: "ISO-000002",
      });
    });

    // the not-assessed lead rides the dictionary with the machine
    // reason (the status token itself stays machine in both locales)
    expect(
      await screen.findByText(
        fmt(en.amrGenomics.notAssessedTemplate, GENOMICS_RESULT.not_assessed_reason),
      ),
    ).toBeInTheDocument();
    // the gene-calls table renders the machine gene symbols and
    // resistance classes under the dictionary headers
    expect(screen.getByText("blaTEM-1")).toBeInTheDocument();
    expect(screen.getByText("BETA-LACTAM")).toBeInTheDocument();
    expect(screen.getByText("tetA")).toBeInTheDocument();
    expect(screen.getByText("TETRACYCLINE")).toBeInTheDocument();
    // the discordance table renders the machine row
    expect(
      screen.getByText(en.amrGenomics.discordanceCaption),
    ).toBeInTheDocument();
    expect(screen.getByText("ciprofloxacin")).toBeInTheDocument();
    expect(screen.getByText("gene-present/susceptible")).toBeInTheDocument();
    // the gene-calls table's dictionary caption + empty state exist
    // only when empty — this drive carries rows, so the empty state
    // never rendered
    expect(
      screen.queryByText(en.amrGenomics.geneCallsEmpty),
    ).not.toBeInTheDocument();
  });

  it("rides the import busy label from the dictionary while the lane runs", async () => {
    demoMock.mockImplementation(() => new Promise(() => undefined));
    await renderAtStage(stageLabel(en));
    const button = screen.getByRole("button", {
      name: fmt(en.amrGenomics.importButtonTemplate, "ISO-000002"),
    });

    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(screen.getByText(en.amrGenomics.importingLabel)).toBeInTheDocument();
    expect(button).toBeDisabled();
    // the demo-cohort gate never resolved — no import request fired
    expect(importMock).not.toHaveBeenCalled();
  });

  it("round-trips the assembly upload: the provenance and summary tables render the machine values under the dictionary labels", async () => {
    isolatesMock.mockResolvedValue(ISOLATES);
    uploadMock.mockResolvedValueOnce(UPLOAD_VIEW);
    await renderAtStage(stageLabel(en));

    const uploadCard = (
      screen.getByText(en.amrGenomics.uploadTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    // the isolate select rides the dictionary; its options render
    // the machine isolate ids + tax ids
    const isolateSelect = within(uploadCard).getByLabelText(
      en.amrGenomics.isolateLabel,
    );
    expect(
      within(isolateSelect).getByText(en.amrGenomics.selectIsolateOption),
    ).toBeInTheDocument();
    expect(within(isolateSelect).getByText("ISO-000001 (tax 562)")).toBeInTheDocument();
    await userEvent.selectOptions(isolateSelect, "ISO-000001");

    const file = new File(
      [">contig1\n" + "ACGT".repeat(125) + "\n"],
      "assembly.fna",
      { type: "text/plain" },
    );
    await userEvent.upload(
      within(uploadCard).getByLabelText(en.amrGenomics.assemblyFileLabel),
      file,
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.amrGenomics.uploadButton }),
    );
    expect(uploadMock).toHaveBeenCalledWith("ISO-000001", file);

    // the provenance table: dictionary caption + row labels, machine
    // values verbatim
    expect(
      await screen.findByText(en.amrGenomics.provenanceCaption),
    ).toBeInTheDocument();
    expect(screen.getByText("GU-000001")).toBeInTheDocument();
    expect(
      screen.getByText("ISO-000001 — Escherichia coli (tax 562)"),
    ).toBeInTheDocument();
    expect(screen.getByText("assembly.fna (fasta)")).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.amrGenomics.bytesTemplate, "626")),
    ).toBeInTheDocument();
    expect(screen.getByText("ab12cd34ef56ab12…")).toBeInTheDocument();
    expect(screen.getByText("pharmaml-genome-upload/1")).toBeInTheDocument();
    expect(screen.getByText("2026-12-06T12:00:00+00:00")).toBeInTheDocument();
    expect(screen.getByText(en.amrGenomics.retainedYes)).toBeInTheDocument();
    // the "Isolate" key rides BOTH the select label and the row label
    expect(
      screen.getAllByText(en.amrGenomics.isolateLabel),
    ).toHaveLength(2);
    expect(screen.getAllByText(en.amrGenomics.valueHeader)).toHaveLength(2);

    // the parsed summary: the dictionary row labels with the
    // machine counts carried through the positional templates
    expect(
      screen.getByText(en.amrGenomics.summaryCaption),
    ).toBeInTheDocument();
    expect(screen.getByText(fmt(en.amrGenomics.bpTemplate, "600"))).toBeInTheDocument();
    expect(screen.getByText(fmt(en.amrGenomics.bpTemplate, "500"))).toBeInTheDocument();
    expect(screen.getByText("58.33%")).toBeInTheDocument();
    expect(screen.getByText("0.000%")).toBeInTheDocument();
    // the per-record table: the untruncated caption rides the shared
    // records key (the summary row label rides it too)
    expect(screen.getAllByText(en.amrGenomics.recordsLabel)).toHaveLength(2);
    expect(screen.getByText("contig1")).toBeInTheDocument();
    expect(screen.getByText("contig2")).toBeInTheDocument();
  });

  it("renders the duplicate banner from the dictionary with the machine earlier-upload id", async () => {
    isolatesMock.mockResolvedValue(ISOLATES);
    uploadMock.mockResolvedValueOnce(DUPLICATE_UPLOAD);
    await renderAtStage(stageLabel(en));

    const uploadCard = (
      screen.getByText(en.amrGenomics.uploadTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    await userEvent.selectOptions(
      within(uploadCard).getByLabelText(en.amrGenomics.isolateLabel),
      "ISO-000001",
    );
    const file = new File([">contig1\nACGT\n"], "assembly.fna", {
      type: "text/plain",
    });
    await userEvent.upload(
      within(uploadCard).getByLabelText(en.amrGenomics.assemblyFileLabel),
      file,
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.amrGenomics.uploadButton }),
    );

    // the duplicate banner rides the dictionary template with the
    // machine earlier-upload id in its slot
    expect(
      await screen.findByText(
        fmt(en.amrGenomics.duplicateFlaggedTemplate, "GU-000001"),
      ),
    ).toBeInTheDocument();
    // the new upload's own machine id renders in the provenance row
    expect(screen.getByText("GU-000002")).toBeInTheDocument();
  });

  it("renders the backend's honest FASTQ refusal verbatim through the shared error surface", async () => {
    isolatesMock.mockResolvedValue(ISOLATES);
    uploadMock.mockRejectedValue(
      new Error(
        "FASTQ is NOT accepted: no validated read-processing (assembly) " +
          "workflow ships in this product — assemble offline first, then " +
          "upload the FASTA/FA/FNA or GenBank/GBK assembly",
      ),
    );
    await renderAtStage(stageLabel(en));

    const uploadCard = (
      screen.getByText(en.amrGenomics.uploadTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    await userEvent.selectOptions(
      within(uploadCard).getByLabelText(en.amrGenomics.isolateLabel),
      "ISO-000001",
    );
    const file = new File(["@read1\nACGT\n+\nIIII\n"], "reads.fa", {
      type: "text/plain",
    });
    await userEvent.upload(
      within(uploadCard).getByLabelText(en.amrGenomics.assemblyFileLabel),
      file,
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.amrGenomics.uploadButton }),
    );

    // the backend's own error string stays machine, verbatim
    expect(
      await screen.findByText(/FASTQ is NOT accepted/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/assemble offline first/i)).toBeInTheDocument();
  });

  it("round-trips the genome-qc figure: the request, the artifact line, the machine headline, the digest-verified download", async () => {
    figureMock.mockResolvedValueOnce(QC_ARTIFACT);
    saveMocks.save.mockResolvedValue({
      saved: true,
      channel: "browser-anchor",
      filename: "amr-genome-qc.png",
      path: null,
      size_bytes: 9,
      sha256: QC_ARTIFACT.sha256,
      actual_sha256: QC_ARTIFACT.sha256,
      digest_verified: true,
      read_back_verified: null,
      cancelled: false,
    });
    await renderAtStage(stageLabel(en));

    const qcCard = (
      screen.getByText(en.amrGenomics.qcTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    await userEvent.click(
      within(qcCard).getByRole("button", { name: en.amrGenomics.renderButton }),
    );

    // the request rides the backend's own figure route shape
    await waitFor(() => {
      expect(figureMock).toHaveBeenCalledWith(
        "genome-qc",
        expect.objectContaining({ format: "PNG" }),
      );
    });
    // the artifact line rides the four-slot dictionary template with
    // the machine values carried through verbatim
    expect(
      await screen.findByText(
        fmtN(en.amrGenomics.artifactLineTemplate, [
          "amr-genome-qc.png",
          "20,480",
          "ab12cd34ef56ab12",
          "ART-000004",
        ]),
      ),
    ).toBeInTheDocument();
    // the stats companion's headline stays machine (the MEASURED
    // report rule — the known answers the engine tests pin)
    expect(screen.getByText("2 uploads")).toBeInTheDocument();
    // the route note rides the dictionary with the machine family
    // token and the localized caption
    expect(
      within(qcCard).getByText(
        fmt2(
          en.amrGenomics.routeNoteTemplate,
          "genome-qc",
          en.amrGenomics.familyCaptionGenomeQc,
        ),
      ),
    ).toBeInTheDocument();

    // r684: the download rides the REAL save lane (the mocked
    // saveArtifact) — the composed browser-lane status carries the
    // saved name + the digest verdict
    await userEvent.click(
      within(qcCard).getByRole("button", { name: en.amrGenomics.downloadButton }),
    );
    await waitFor(() => {
      expect(saveMocks.save).toHaveBeenCalledWith({
        artifact_id: "ART-000004",
        filename: "amr-genome-qc.png",
        sha256: QC_ARTIFACT.sha256,
      });
    });
    expect(
      await screen.findByText(
        "downloaded amr-genome-qc.png (digest verified ab12cd34ef56ab12…)",
      ),
    ).toBeInTheDocument();
  });

  it("drives the concordance seed: the real import lane fires, then the seeded note renders", async () => {
    isolatesMock.mockResolvedValue(ISOLATES);
    importMock.mockResolvedValueOnce({
      gene_calls: [],
      not_assessed_reason: "",
      tool: "AMRFinderPlus 4.0.3",
      discordance: [],
    });
    await renderAtStage(stageLabel(en));

    const concordanceCard = (
      screen.getByText(en.amrGenomics.concordanceTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    await userEvent.click(
      within(concordanceCard).getByRole("button", {
        name: en.amrGenomics.concordanceSeedLabel,
      }),
    );

    // the seed runs the honest prep: the demo cohort, then the
    // import against the FIRST demo isolate
    await waitFor(() => {
      expect(demoMock).toHaveBeenCalled();
      expect(importMock).toHaveBeenCalledWith(
        expect.objectContaining({
          format: "amrfinder_tsv",
          isolate_id: "ISO-000001",
        }),
      );
    });
    // the seeded note rides the dictionary (the append semantics)
    expect(
      await screen.findByText(en.amrGenomics.seededNote),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    importMock.mockResolvedValueOnce(GENOMICS_RESULT);
    isolatesMock.mockResolvedValue(ISOLATES);
    uploadMock.mockResolvedValueOnce(UPLOAD_VIEW);
    await renderAtStage(stageLabel(en));

    // run the import lane
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.amrGenomics.importButtonTemplate, "ISO-000002"),
      }),
    );
    expect(await screen.findByText("blaTEM-1")).toBeInTheDocument();
    // run the upload lane
    const uploadCard = (
      screen.getByText(en.amrGenomics.uploadTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    await userEvent.selectOptions(
      within(uploadCard).getByLabelText(en.amrGenomics.isolateLabel),
      "ISO-000001",
    );
    const file = new File([">contig1\nACGT\n"], "assembly.fna", {
      type: "text/plain",
    });
    await userEvent.upload(
      within(uploadCard).getByLabelText(en.amrGenomics.assemblyFileLabel),
      file,
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.amrGenomics.uploadButton }),
    );
    expect(await screen.findByText("GU-000001")).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the chrome follows the live locale
    expect(screen.getByText(fa.amrGenomics.importTitle)).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.amrGenomics.isolateLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.amrGenomics.uploadButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(fa.amrGenomics.importButtonTemplate, "ISO-000002"),
      }),
    ).toBeInTheDocument();
    // the format select's option labels ride the Persian with the
    // machine VALUES unchanged
    const faFormatSelect = screen.getAllByLabelText(fa.amrGenomics.formatLabel);
    expect(faFormatSelect[0] ?? null).toHaveValue("amrfinder_tsv");
    // the positional templates ride the Persian with the machine counts
    expect(
      screen.getByText(fmt(fa.amrGenomics.bytesTemplate, "626")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.amrGenomics.bpTemplate, "600")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.amrGenomics.bpTemplate, "500")),
    ).toBeInTheDocument();
    // the not-assessed lead is the machine status token — identical
    // under the Persian chrome
    expect(
      screen.getByText(
        fmt(fa.amrGenomics.notAssessedTemplate, GENOMICS_RESULT.not_assessed_reason),
      ),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByText(en.amrGenomics.importTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.amrGenomics.uploadButton }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(fmt(en.amrGenomics.bytesTemplate, "626")),
    ).not.toBeInTheDocument();
    // every VALUE stays machine: the gene symbols, the resistance
    // classes, the upload id, the isolate row, the sha256 prefix
    expect(screen.getByText("blaTEM-1")).toBeInTheDocument();
    expect(screen.getByText("BETA-LACTAM")).toBeInTheDocument();
    expect(screen.getByText("GU-000001")).toBeInTheDocument();
    expect(
      screen.getByText("ISO-000001 — Escherichia coli (tax 562)"),
    ).toBeInTheDocument();
    expect(screen.getByText("ab12cd34ef56ab12…")).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the empty state, the figure render, the import", async () => {
    importMock.mockResolvedValueOnce(GENOMICS_RESULT);
    figureMock.mockResolvedValueOnce(QC_ARTIFACT);
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await renderAtStage(stageLabel(fa));

    // the Persian chrome renders from the start; the empty state
    // carries its machine tokens Latin inside the Persian prose
    expect(screen.getByText(fa.amrGenomics.importTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.amrGenomics.noIsolatesNote)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.amrGenomics.loadDemoButton }),
    ).toBeInTheDocument();
    const faDescription = screen.getByText(fa.amrGenomics.importDescription);
    for (const token of ["AMRFinderPlus", "ResFinder", "AST", "OPEN"]) {
      expect(faDescription).toHaveTextContent(token);
    }
    // the QC card's description keeps its machine tokens Latin
    const faQcDescription = screen.getByText(fa.amrGenomics.qcDescription);
    for (const token of ["genome-qc", "N50", "GC", "422"]) {
      expect(faQcDescription).toHaveTextContent(token);
    }

    // the Persian figure drive: the request shape stays machine
    const qcCard = (
      screen.getByText(fa.amrGenomics.qcTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    await userEvent.click(
      within(qcCard).getByRole("button", { name: fa.amrGenomics.renderButton }),
    );
    await waitFor(() => {
      expect(figureMock).toHaveBeenCalledWith(
        "genome-qc",
        expect.objectContaining({ format: "PNG" }),
      );
    });
    expect(
      await screen.findByText(
        fmtN(fa.amrGenomics.artifactLineTemplate, [
          "amr-genome-qc.png",
          "20,480",
          "ab12cd34ef56ab12",
          "ART-000004",
        ]),
      ),
    ).toBeInTheDocument();
    // the machine headline + the route note with the Latin route
    // path inside the Persian prose
    expect(screen.getByText("2 uploads")).toBeInTheDocument();
    expect(
      within(qcCard).getByText(
        fmt2(
          fa.amrGenomics.routeNoteTemplate,
          "genome-qc",
          fa.amrGenomics.familyCaptionGenomeQc,
        ),
      ),
    ).toBeInTheDocument();

    // the import under the Persian chrome: the request payload is
    // byte-for-byte the machine shape
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(fa.amrGenomics.importButtonTemplate, "ISO-000002"),
      }),
    );
    await waitFor(() => {
      expect(importMock).toHaveBeenCalledWith(
        expect.objectContaining({
          format: "amrfinder_tsv",
          isolate_id: "ISO-000002",
        }),
      );
    });
    // the machine report renders under the Persian chrome
    expect(await screen.findByText("blaTEM-1")).toBeInTheDocument();
    expect(screen.getByText("TETRACYCLINE")).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.amrGenomics.importTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.amrGenomics.renderButton }),
    ).not.toBeInTheDocument();
  });
});

describe("the r556 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.amrGenomics).sort()).toEqual(
      Object.keys(en.amrGenomics).sort(),
    );
    expect(Object.keys(en.amrGenomics)).toHaveLength(98);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim)
    expect(en.amrGenomics.importTitle).toBe("AMR genomics import");
    expect(en.amrGenomics.importButtonTemplate).toBe(
      "Import against {0} (demo cohort)",
    );
    expect(en.amrGenomics.importingLabel).toBe("Importing…");
    expect(en.amrGenomics.uploadTitle).toBe(
      "Genome assembly upload (FASTA / GenBank)",
    );
    expect(en.amrGenomics.noIsolatesNote).toBe(
      "No isolates registered in this session yet — the upload lane links every file to a selected isolate.",
    );
    expect(en.amrGenomics.duplicateFlaggedTemplate).toBe(
      "Duplicate flagged — identical to upload {0} for the same isolate. Both records are retained, nothing was merged.",
    );
    expect(en.amrGenomics.bpTemplate).toBe("{0} bp");
    expect(en.amrGenomics.artifactLineTemplate).toBe(
      "{0} · {1} B · sha256 {2}… · artifact {3}",
    );
    expect(en.amrGenomics.routeNoteTemplate).toBe(
      "POST /api/v1/amr/figures/{0} — the REAL viz/amr_plots.py engine, the shared four-format export stack; the artifact download is digest-verified. {1}.",
    );
    expect(en.amrGenomics.concordanceDescription).toBe(
      "The gene-phenotype-concordance family joins this session's imported gene-call sets (their resistance classes) to the called AST interpretations through the import lane's coarse class matching — concordant and discordant pairs per isolate, the session concordance with its Wilson 95% CI, and every single-sided isolate stated, never dropped. Available only when at least one isolate carries BOTH an imported gene-call set and a called interpretation; anything else answers with the honest 422 — no fabricated panel.",
    );

    // the machine tokens stay Latin inside the LIVE Persian prose
    for (const token of ["AMRFinderPlus", "ResFinder", "AST", "OPEN"]) {
      expect(fa.amrGenomics.importDescription).toContain(token);
    }
    for (const token of ["FASTA/FA/FNA", "GenBank/GBK/GBFF", "sha256", "FASTQ"]) {
      expect(fa.amrGenomics.uploadDescription).toContain(token);
    }
    expect(fa.amrGenomics.qcDescription).toContain("genome-qc");
    expect(fa.amrGenomics.qcDescription).toContain("N50");
    expect(fa.amrGenomics.qcDescription).toContain("422");
    expect(fa.amrGenomics.concordanceDescription).toContain("gene-phenotype-concordance");
    expect(fa.amrGenomics.concordanceDescription).toContain("Wilson 95% CI");
    expect(fa.amrGenomics.routeNoteTemplate).toContain("POST /api/v1/amr/figures/");
    expect(fa.amrGenomics.routeNoteTemplate).toContain("viz/amr_plots.py");
    expect(fa.amrGenomics.n50Label).toContain("N50");
    expect(fa.amrGenomics.gcLabel).toContain("GC");
    expect(fa.amrGenomics.shaRowLabel).toContain("sha256");

    // the Persian is real Persian (every value except the machine
    // status lead carries Arabic-script characters)
    for (const key of Object.keys(fa.amrGenomics)) {
      if (key === "notAssessedTemplate") {
        // the status lead is the machine token itself, kept
        // verbatim Latin in the Persian branch
        expect(fa.amrGenomics.notAssessedTemplate).toBe("NOT ASSESSED — {0}");
        continue;
      }
      expect(
        fa.amrGenomics[key as keyof typeof fa.amrGenomics],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.amrGenomics.importingLabel).toBe("در حالِ درون‌ریزی…");
  });
});

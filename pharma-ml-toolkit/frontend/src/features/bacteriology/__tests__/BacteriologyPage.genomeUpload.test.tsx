/**
 * The Bacteriology part26 Phase-12 genome-upload lane (R12) — the
 * REAL file-upload control over POST
 * /api/v1/amr/isolates/{id}/genomes/upload:
 *
 *   the empty state  — no isolates registered: the demo-cohort
 *                      loader + the honest explanation (the lane
 *                      links every file to a selected isolate);
 *   the round trip   — a FASTA upload answers with the provenance
 *                      table (upload id, isolate + organism, sha256,
 *                      parser version) + the parsed normalized
 *                      summary (records / total bp / N50 / GC% /
 *                      ambiguous fraction) + the per-record table;
 *   the refusal      — FASTQ surfaces the backend's honest 415
 *                      verbatim (no validated read-processing
 *                      workflow);
 *   the duplicate    — the flag banner names the earlier upload id,
 *                      nothing merged;
 *   the disabled     — the button stays disabled until BOTH an
 *                      isolate and a file are chosen.
 *
 * services mocked at the network boundary only; the page, its stage
 * machine, the lane component and the DOM are real.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BacteriologyPage } from "@/features/bacteriology/BacteriologyPage";
import { amrApi } from "@/services/amr/client";

vi.mock("@/services/amr/client", () => ({
  amrApi: {
    status: vi.fn(),
    isolates: vi.fn(),
    loadDemoCohort: vi.fn(),
    uploadGenome: vi.fn(),
    genomeUploads: vi.fn(),
  },
}));

const statusMock = vi.mocked(amrApi.status);
const isolatesMock = vi.mocked(amrApi.isolates);
const demoMock = vi.mocked(amrApi.loadDemoCohort);
const uploadMock = vi.mocked(amrApi.uploadGenome);

const ISOLATES = [
  {
    isolate_id: "ISO-000001",
    tax_id: 562,
    specimen: {
      kind: "blood culture",
      source_site: "ward A",
      collected_at: null,
      geography: "",
    },
    subject_label: "",
    lab_id: "",
    accession: "",
    genome_assembly: "",
    registered_at: "2026-12-06T00:00:00Z",
  },
];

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

async function gotoGenomicsStage() {
  const user = userEvent.setup();
  render(<BacteriologyPage />);
  await user.click(await screen.findByRole("button", { name: /genomics/i }));
}

beforeEach(() => {
  vi.clearAllMocks();
  statusMock.mockResolvedValue({
    engine_version: "1.1.0-part25-phase16",
    modules: {},
    boundary: "research boundary",
  });
});

describe("the genome assembly upload lane (part26 Phase 12)", () => {
  it("shows the empty state with the demo-cohort loader when no isolates are registered", async () => {
    isolatesMock.mockResolvedValue([]);
    demoMock.mockResolvedValue({
      loaded: 6,
      ast_panel_loaded: 42,
      synthetic: true,
    });
    await gotoGenomicsStage();

    expect(
      await screen.findByText(/no isolates registered in this session yet/i),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: /load the demo cohort/i }),
    );
    await waitFor(() => {
      expect(demoMock).toHaveBeenCalled();
    });
  });

  it("round-trips a FASTA upload: provenance + normalized summary + records", async () => {
    isolatesMock.mockResolvedValue(ISOLATES);
    uploadMock.mockResolvedValue(UPLOAD_VIEW);
    const user = await gotoGenomicsStageAndPick(userEvent.setup());

    const file = new File([">contig1\n" + "ACGT".repeat(125) + "\n"], "assembly.fna", {
      type: "text/plain",
    });
    await user.upload(screen.getByLabelText(/assembly file/i), file);
    await user.click(screen.getByRole("button", { name: /upload genome assembly/i }));

    expect(await screen.findByText("Upload provenance")).toBeInTheDocument();
    expect(screen.getByText("GU-000001")).toBeInTheDocument();
    expect(screen.getByText(/Escherichia coli \(tax 562\)/)).toBeInTheDocument();
    expect(screen.getByText("pharmaml-genome-upload/1")).toBeInTheDocument();
    expect(
      screen.getByText("Parsed assembly summary (normalized representation)"),
    ).toBeInTheDocument();
    expect(screen.getByText("500 bp")).toBeInTheDocument();
    expect(screen.getByText("58.33%")).toBeInTheDocument();
    expect(screen.getByText("contig2")).toBeInTheDocument();
    expect(uploadMock).toHaveBeenCalledWith("ISO-000001", file);
  });

  it("surfaces the honest FASTQ refusal verbatim", async () => {
    isolatesMock.mockResolvedValue(ISOLATES);
    uploadMock.mockRejectedValue(
      new Error(
        "FASTQ is NOT accepted: no validated read-processing (assembly) " +
          "workflow ships in this product — assemble offline first, then " +
          "upload the FASTA/FA/FNA or GenBank/GBK assembly",
      ),
    );
    const user = await gotoGenomicsStageAndPick(userEvent.setup());

    // a mislabelled .fa whose CONTENT is FASTQ — the backend sniffs
    // content, never trusting the extension (the picker's accept list
    // is advisory only)
    const file = new File(["@read1\nACGT\n+\nIIII\n"], "reads.fa", {
      type: "text/plain",
    });
    await user.upload(screen.getByLabelText(/assembly file/i), file);
    await user.click(screen.getByRole("button", { name: /upload genome assembly/i }));

    expect(await screen.findByText(/FASTQ is NOT accepted/i)).toBeInTheDocument();
    expect(
      screen.getByText(/assemble offline first/i),
    ).toBeInTheDocument();
  });

  it("renders the duplicate flag naming the earlier upload (never merged)", async () => {
    isolatesMock.mockResolvedValue(ISOLATES);
    uploadMock.mockResolvedValue({
      ...UPLOAD_VIEW,
      upload_id: "GU-000002",
      duplicate_flagged: true,
      duplicate_of: "GU-000001",
    });
    const user = await gotoGenomicsStageAndPick(userEvent.setup());

    const file = new File([">contig1\nACGT\n"], "assembly.fna", {
      type: "text/plain",
    });
    await user.upload(screen.getByLabelText(/assembly file/i), file);
    await user.click(screen.getByRole("button", { name: /upload genome assembly/i }));

    expect(
      await screen.findByText(/duplicate flagged — identical to upload GU-000001/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/nothing was merged/i)).toBeInTheDocument();
  });

  it("keeps the upload button disabled until BOTH isolate and file are chosen", async () => {
    isolatesMock.mockResolvedValue(ISOLATES);
    await gotoGenomicsStage();

    const button = await screen.findByRole("button", {
      name: /upload genome assembly/i,
    });
    expect(button).toBeDisabled();

    const user = userEvent.setup();
    await user.selectOptions(
      screen.getByRole("combobox", { name: /isolate/i }),
      "ISO-000001",
    );
    expect(button).toBeDisabled();

    const file = new File([">c1\nACGT\n"], "a.fna", { type: "text/plain" });
    await user.upload(screen.getByLabelText(/assembly file/i), file);
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
  });
});

/** Navigate to the Genomics stage and pick the first isolate. */
async function gotoGenomicsStageAndPick(
  user: ReturnType<typeof userEvent.setup>,
) {
  await gotoGenomicsStage();
  await screen.findByRole("button", { name: /upload genome assembly/i });
  await user.selectOptions(screen.getByRole("combobox", { name: /isolate/i }), "ISO-000001");
  return user;
}

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TableToolsPanel } from "@/features/datasets/TableToolsPanel";
import { DOCX_MIME } from "@/lib/docx";
import { saveLocalBlob } from "@/services/artifacts/download";
import { en } from "@/services/i18n";

vi.mock("@/services/artifacts/download", () => ({
  saveLocalBlob: vi.fn(),
}));

const s = en.datasetsTableTools;

function pickTool(value: string): void {
  fireEvent.change(screen.getByLabelText(s.toolLabel), {
    target: { value },
  });
}

function run(): void {
  fireEvent.click(screen.getByRole("button", { name: s.runButton }));
}

describe("TableToolsPanel (desktop Table tools)", () => {
  beforeEach(() => {
    vi.mocked(saveLocalBlob).mockReset();
  });

  it("does not show unused Table B controls for single-table operations", () => {
    render(<TableToolsPanel />);
    expect(screen.queryByLabelText(s.tableBLabel)).not.toBeInTheDocument();
  });

  it("runs the default CSV data audit over the sample table", () => {
    render(<TableToolsPanel />);
    run();
    expect(screen.getByRole("status").textContent).toBe(
      "3 rows × 4 columns · 1 numeric · 3 categorical · 2 missing cells · 1 duplicate rows",
    );
    expect(screen.getByText(s.auditColumnsTitle)).toBeInTheDocument();
  });

  it("merges Table A and Table B", () => {
    render(<TableToolsPanel />);
    pickTool("merge");
    run();
    expect(screen.getByRole("status").textContent).toBe(
      "2 table(s) merged · 5 rows · 4 columns · added columns: none",
    );
  });

  it("loads nested CSV files from a folder in deterministic relative-path order", async () => {
    render(<TableToolsPanel />);
    pickTool("merge");

    const folderInput = screen.getByLabelText(
      "Choose a folder of CSV/TSV/TXT files",
    ) as HTMLInputElement;
    expect(folderInput).toHaveAttribute("webkitdirectory", "");

    const nestedB = new File(["id,value\n2,20"], "b.csv", {
      type: "text/csv",
    });
    Object.defineProperty(nestedB, "webkitRelativePath", {
      value: "batch/nested/b.csv",
    });
    const rootA = new File(["id,value\n1,10"], "a.csv", {
      type: "text/csv",
    });
    Object.defineProperty(rootA, "webkitRelativePath", {
      value: "batch/a.csv",
    });

    fireEvent.change(folderInput, {
      target: { files: [nestedB, rootA] },
    });

    await waitFor(() => {
      expect(screen.getByLabelText(s.tableALabel)).toHaveValue("id,value\n1,10");
      expect(screen.getByLabelText(s.tableBLabel)).toHaveValue("id,value\n2,20");
    });

    run();
    expect(screen.getByRole("status").textContent).toBe(
      "2 table(s) merged · 2 rows · 2 columns · added columns: none",
    );
  });

  it("skips unsupported and oversized files in folder selections", async () => {
    render(<TableToolsPanel />);
    pickTool("merge");

    const folderInput = screen.getByLabelText(
      "Choose a folder of CSV/TSV/TXT files",
    ) as HTMLInputElement;
    const makeFolderFile = (name: string, contents: string, path: string) => {
      const file = new File([contents], name, { type: "text/plain" });
      Object.defineProperty(file, "webkitRelativePath", { value: path });
      return file;
    };
    const files = [
      makeFolderFile("b.tsv", "id\tvalue\n2\t20", "batch/b.tsv"),
      makeFolderFile("a.csv", "id,value\n1,10", "batch/a.csv"),
      makeFolderFile("notes.pdf", "not a table", "batch/notes.pdf"),
      makeFolderFile(
        "large.csv",
        "id,value\n3," + "x".repeat(1024 * 1024),
        "batch/large.csv",
      ),
    ];

    fireEvent.change(folderInput, { target: { files } });

    await waitFor(() => {
      expect(screen.getByLabelText(s.tableALabel)).toHaveValue("id,value\n1,10");
      expect(screen.getByLabelText(s.tableBLabel)).toHaveValue("id\tvalue\n2\t20");
      expect(screen.getByRole("alert")).toHaveTextContent(
        "1 non-CSV/TSV/TXT file(s) skipped.",
      );
      expect(screen.getByRole("alert")).toHaveTextContent(
        "1 file(s) larger than 1 MiB skipped.",
      );
    });

    run();
    expect(screen.getByRole("status").textContent).toBe(
      "2 table(s) merged · 2 rows · 2 columns · added columns: none",
    );
  });

  it("reindexes sparse docking rows and preserves gap keys in the output", () => {
    render(<TableToolsPanel />);
    pickTool("reindex");
    fireEvent.change(screen.getByLabelText(s.tableALabel), {
      target: {
        value:
          "ligand,score\n3_result.dlg,-7.3\n5_result.dlg,-8.1\nno_number.dlg,-5.0\n",
      },
    });
    fireEvent.change(screen.getByLabelText("Number column"), {
      target: { value: "ligand" },
    });
    fireEvent.change(screen.getByLabelText("Start (inclusive)"), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText("Stop (inclusive)"), {
      target: { value: "5" },
    });

    run();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Dense range 3–5 · 2 mapped row(s) · 1 gap row(s)",
    );
    expect(screen.getByText("reindexed_number")).toBeInTheDocument();
    expect(screen.getByText("1 row(s) with no number match were excluded.")).toBeInTheDocument();
  });

  it("merges additional tables beyond A and B", () => {
    render(<TableToolsPanel />);
    pickTool("merge");
    fireEvent.click(screen.getByRole("button", { name: s.addTableButton }));
    const labelC = s.tableExtraLabelTemplate.replace("{0}", "C");
    fireEvent.change(screen.getByLabelText(labelC), {
      target: { value: "compound,extra\nzinc,9" },
    });
    run();
    expect(screen.getByRole("status").textContent).toBe(
      "3 table(s) merged · 6 rows · 5 columns · added columns: extra",
    );
  });

  it("splits Table A into row chunks", () => {
    render(<TableToolsPanel />);
    pickTool("split");
    fireEvent.change(screen.getByLabelText(s.splitRowsLabel), {
      target: { value: "2" },
    });
    run();
    expect(screen.getByRole("status").textContent).toBe(
      "2 part(s) · at most 2 data rows each",
    );
    expect(screen.getByText("Part 1 — 2 row(s)")).toBeInTheDocument();
    expect(screen.getByText("Part 2 — 1 row(s)")).toBeInTheDocument();
  });

  it("cleans columns and rows and reports the removed columns", () => {
    render(<TableToolsPanel />);
    pickTool("clean");
    run();
    expect(screen.getByRole("status").textContent).toBe(
      "Dropped 1 row(s) and 3 column(s) · 2 rows × 1 columns remain",
    );
    expect(screen.getByText("Removed columns: compound, smiles, note")).toBeInTheDocument();
  });

  it("appends a pIC50 column from the selected activity column", () => {
    render(<TableToolsPanel />);
    pickTool("activity");
    fireEvent.change(screen.getByLabelText(s.sourceColumnLabel), {
      target: { value: "IC50_nM" },
    });
    run();
    expect(screen.getByRole("status").textContent).toBe(
      "3 value(s) converted · 0 invalid · output column: pIC50",
    );
    expect(screen.getByRole("columnheader", { name: "pIC50" })).toBeInTheDocument();
  });

  it("runs the exact split-overlap audit and downloads the shared keys", () => {
    render(<TableToolsPanel />);
    pickTool("overlap");
    fireEvent.change(screen.getByLabelText(s.keyColumnALabel), {
      target: { value: "compound" },
    });
    fireEvent.change(screen.getByLabelText(s.keyColumnBLabel), {
      target: { value: "compound" },
    });
    run();
    expect(screen.getByRole("status").textContent).toBe(
      "1 shared key(s) · 1 overlapping row(s) from Table A · 1 from Table B",
    );
    expect(screen.getByText(s.overlapNote)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: s.downloadCsvButton }));
    expect(vi.mocked(saveLocalBlob)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(saveLocalBlob).mock.calls[0]?.[0]).toBe("shared-keys.csv");
  });

  it("builds a dry-run campaign plan and downloads CSV and JSON", async () => {
    render(<TableToolsPanel />);
    pickTool("campaign");
    fireEvent.click(
      screen.getByRole("button", { name: s.campaignRunButton }),
    );
    expect(screen.getByRole("status").textContent).toBe(
      "2 matched · 2 planned step(s) · 5 input file(s)",
    );
    expect(
      screen.getByRole("columnheader", { name: s.campaignActionColumn }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: s.downloadCsvButton }));
    expect(vi.mocked(saveLocalBlob).mock.calls[0]?.[0]).toBe(
      "campaign-file-plan.csv",
    );
    fireEvent.click(
      screen.getByRole("button", { name: s.campaignDownloadJsonButton }),
    );
    const jsonCall = vi.mocked(saveLocalBlob).mock.calls[1];
    expect(jsonCall?.[0]).toBe("campaign-file-plan.json");
    const jsonText = await (jsonCall?.[1] as Blob).text();
    expect(JSON.parse(jsonText)).toMatchObject({
      operation: "collect",
      dryRun: true,
      totalInput: 5,
    });
  });

  it("downloads a result table as a Word .docx", async () => {
    render(<TableToolsPanel />);
    run();
    fireEvent.click(
      screen.getAllByRole("button", { name: s.downloadDocxButton })[0]!,
    );
    expect(vi.mocked(saveLocalBlob)).toHaveBeenCalledTimes(1);
    const call = vi.mocked(saveLocalBlob).mock.calls[0];
    expect(call?.[0]).toBe("table-audit-columns.docx");
    const blob = call?.[1] as Blob;
    expect(blob.type).toBe(DOCX_MIME);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });

  it("shows a readable error when Table A is empty", () => {
    render(<TableToolsPanel />);
    fireEvent.change(screen.getByLabelText(s.tableALabel), {
      target: { value: "" },
    });
    run();
    expect(screen.getByRole("alert").textContent).toBe(
      `${s.errorPrefix}${s.needTable}`,
    );
  });
});

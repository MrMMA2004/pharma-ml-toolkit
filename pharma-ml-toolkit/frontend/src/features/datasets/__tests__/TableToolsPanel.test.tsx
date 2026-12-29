import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TableToolsPanel } from "@/features/datasets/TableToolsPanel";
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

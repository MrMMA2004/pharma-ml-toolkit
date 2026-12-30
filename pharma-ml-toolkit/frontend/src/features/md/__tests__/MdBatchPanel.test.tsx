import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MdBatchPanel } from "@/features/md/MdBatchPanel";
import { saveLocalBlob } from "@/services/artifacts/download";
import { en } from "@/services/i18n";

vi.mock("@/services/artifacts/download", () => ({
  saveLocalBlob: vi.fn(),
}));

const s = en.mdBatch;

describe("MdBatchPanel (multi-ligand global figures)", () => {
  beforeEach(() => {
    vi.mocked(saveLocalBlob).mockReset();
  });

  it("renders the sample batch summary, overlays and figures", () => {
    render(<MdBatchPanel />);
    expect(screen.getByRole("status").textContent).toBe(
      "2 ligand folder(s) · 20 metric series · 0 skipped file(s)",
    );
    expect(screen.getByText(s.summaryTitle)).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: s.summaryFolderColumn }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: s.summaryCvColumn }),
    ).toBeInTheDocument();
    expect(
      screen.getByAltText(
        `${s.multiPanelTitle}: Figure_1_protein_rmsd_rmsf.svg`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByAltText(s.heatmapTitle)).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${s.downloadFigureButton}: global_ligand_rmsd.svg`,
      }),
    ).toBeInTheDocument();
  });

  it("downloads the summary CSV and SVG figures", async () => {
    render(<MdBatchPanel />);
    fireEvent.click(
      screen.getByRole("button", { name: s.downloadSummaryButton }),
    );
    const summaryCall = vi.mocked(saveLocalBlob).mock.calls[0];
    expect(summaryCall?.[0]).toBe("global_summary_stats.csv");
    const csv = await (summaryCall?.[1] as Blob).text();
    expect(csv.split("\n")[0]).toBe(
      "Folder,File,Mean,Stdev,Coefficient_of_Variation",
    );
    expect(csv).toContain("ligand_A,ligand_rmsd.xvg,");

    fireEvent.click(
      screen.getByRole("button", {
        name: `${s.downloadFigureButton}: Figure_1_protein_rmsd_rmsf.svg`,
      }),
    );
    const figureCall = vi.mocked(saveLocalBlob).mock.calls[1];
    expect(figureCall?.[0]).toBe("Figure_1_protein_rmsd_rmsf.svg");
    const svg = await (figureCall?.[1] as Blob).text();
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("Protein Backbone RMSD");

    fireEvent.click(
      screen.getByRole("button", {
        name: `${s.downloadFigureButton}: global_ligand_rmsd.svg`,
      }),
    );
    expect(vi.mocked(saveLocalBlob).mock.calls[2]?.[0]).toBe(
      "global_ligand_rmsd.svg",
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: `${s.downloadFigureButton}: Global_correlation_heatmaps.svg`,
      }),
    );
    expect(vi.mocked(saveLocalBlob).mock.calls[3]?.[0]).toBe(
      "Global_correlation_heatmaps.svg",
    );
  });

  it("clears to the empty state and reloads the sample", () => {
    render(<MdBatchPanel />);
    fireEvent.click(screen.getByRole("button", { name: s.clearButton }));
    expect(screen.getByRole("status").textContent).toBe(
      "0 ligand folder(s) · 0 metric series · 0 skipped file(s)",
    );
    expect(screen.getByText(s.emptyState)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: s.sampleButton }));
    expect(screen.getByRole("status").textContent).toBe(
      "2 ligand folder(s) · 20 metric series · 0 skipped file(s)",
    );
    expect(screen.getByText(s.summaryTitle)).toBeInTheDocument();
  });
});

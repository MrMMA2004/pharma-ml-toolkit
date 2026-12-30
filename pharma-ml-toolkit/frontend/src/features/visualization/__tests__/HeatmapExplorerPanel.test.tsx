import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HeatmapExplorerPanel } from "@/features/visualization/HeatmapExplorerPanel";
import { saveLocalBlob } from "@/services/artifacts/download";
import { en } from "@/services/i18n";

vi.mock("@/services/artifacts/download", () => ({
  saveLocalBlob: vi.fn(),
}));

const s = en.vizHeatmap;

function statValue(label: string): string | null | undefined {
  return screen.getByText(label).nextElementSibling?.textContent;
}

describe("HeatmapExplorerPanel (legacy Image Lab rebuild)", () => {
  beforeEach(() => {
    vi.mocked(saveLocalBlob).mockReset();
  });

  it("renders the sample matrix summary and the default ROI statistics", () => {
    render(<HeatmapExplorerPanel />);
    expect(screen.getByRole("status").textContent).toBe(
      "6 rows × 6 columns · range 0.17 to 0.92",
    );
    expect(statValue(s.roiCountLabel)).toBe("9");
    expect(statValue(s.roiMeanLabel)).toBe("0.655556");
    expect(statValue(s.roiMinLabel)).toBe("0.34");
    expect(statValue(s.roiMedianLabel)).toBe("0.79");
    expect(statValue(s.roiMaxLabel)).toBe("0.92");
  });

  it("recomputes the ROI statistics from the numeric bounds", () => {
    render(<HeatmapExplorerPanel />);
    fireEvent.change(screen.getByLabelText(s.roiRowEndLabel), {
      target: { value: "0" },
    });
    fireEvent.change(screen.getByLabelText(s.roiColEndLabel), {
      target: { value: "0" },
    });
    expect(statValue(s.roiCountLabel)).toBe("1");
    expect(statValue(s.roiMeanLabel)).toBe("0.91");
  });

  it("shows the hover readout and refuses an invalid matrix", () => {
    render(<HeatmapExplorerPanel />);
    fireEvent.mouseEnter(screen.getByLabelText("aspirin · A1 = 0.91"));
    expect(screen.getByText("aspirin · A1 = 0.91")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(s.matrixLabel), {
      target: { value: "a,b\nx,y" },
    });
    expect(screen.getByRole("alert").textContent).toContain(
      s.invalidMatrixPrefix,
    );
  });

  it("downloads the ROI region as CSV", async () => {
    render(<HeatmapExplorerPanel />);
    fireEvent.click(screen.getByRole("button", { name: s.downloadRoiButton }));
    expect(vi.mocked(saveLocalBlob)).toHaveBeenCalledTimes(1);
    const call = vi.mocked(saveLocalBlob).mock.calls[0];
    expect(call?.[0]).toBe("pharmaml-roi.csv");
    const blob = call?.[1];
    expect(blob).toBeInstanceOf(Blob);
    const text = await (blob as Blob).text();
    expect(text.split("\n")[0]).toBe("row,A1,A2,A3");
    expect(text.split("\n")[1]).toBe("aspirin,0.91,0.82,0.41");
  });

  it("uses the legacy Image Lab design: colormap selector and histogram", () => {
    render(<HeatmapExplorerPanel />);
    fireEvent.change(screen.getByLabelText(s.colormapLabel), {
      target: { value: "plasma" },
    });
    expect(
      (screen.getByLabelText(s.colormapLabel) as HTMLSelectElement).value,
    ).toBe("plasma");
    expect(
      screen.getByRole("img", { name: s.histogramTitle }),
    ).toBeInTheDocument();
  });
});

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { HeatmapMatrixExplorer } from "@/features/visualization/HeatmapMatrixExplorer";

describe("HeatmapMatrixExplorer", () => {
  it("renders the sample matrix, supports hover, and exports figures plus ROI rows", async () => {
    const onResult = vi.fn();
    render(<HeatmapMatrixExplorer onResult={onResult} />);

    expect(await screen.findByRole("grid")).toHaveAttribute(
      "aria-label",
      "Numeric heatmap, 6 rows by 6 columns",
    );
    expect(screen.getByRole("gridcell", { name: "aspirin · A1: 0.91" })).toBeInTheDocument();
    expect(
      screen.getByText(/preloaded example is demonstration data only/i),
    ).toBeInTheDocument();

    fireEvent.mouseEnter(
      screen.getByRole("gridcell", { name: "ibuprofen · A2: 0.79" }),
    );
    expect(screen.getByText(/ibuprofen · A2 =/)).toBeInTheDocument();

    await waitFor(() => {
      expect(
        onResult.mock.calls.some((call) => {
          const payload = call[0];
          return (
            payload?.title === "Free-form heatmap and ROI analysis" &&
            payload.figures?.length === 2 &&
            payload.rows?.some(
              (row: Record<string, unknown>) =>
                row.row_label === "aspirin" &&
                row.column_label === "A1" &&
                row.value === 0.91,
            )
          );
        }),
      ).toBe(true);
    });
  });

  it("updates ROI statistics from the manual row and column boundaries", async () => {
    render(<HeatmapMatrixExplorer />);
    fireEvent.change(screen.getByLabelText("ROI row start"), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText("ROI row end"), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText("ROI column start"), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText("ROI column end"), {
      target: { value: "2" },
    });

    expect(await screen.findByText("ROI 2–2 × 2–2")).toBeInTheDocument();
    expect(screen.getAllByText("0.79").length).toBeGreaterThanOrEqual(3);
  });

  it("supports rectangular drag selection and commits the exact ROI", async () => {
    render(<HeatmapMatrixExplorer />);
    const grid = screen.getByRole("grid");
    fireEvent.mouseDown(
      screen.getByRole("gridcell", { name: "aspirin · A1: 0.91" }),
    );
    fireEvent.mouseEnter(
      screen.getByRole("gridcell", { name: "ibuprofen · A2: 0.79" }),
    );
    fireEvent.mouseUp(grid);

    expect(await screen.findByText("ROI 1–2 × 1–2")).toBeInTheDocument();
    expect(screen.getAllByText("0.85").length).toBeGreaterThan(0);
  });

  it("refuses malformed cells instead of coercing them to zero", async () => {
    const onResult = vi.fn();
    render(<HeatmapMatrixExplorer onResult={onResult} />);
    fireEvent.change(screen.getByLabelText("Heatmap matrix input"), {
      target: { value: "A,B\n1,2\n3,not-a-number" },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /not a finite number/i,
    );
    await waitFor(() => {
      expect(onResult).toHaveBeenLastCalledWith(null);
    });
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  it("accepts a tab-separated matrix and supports changing the colormap", async () => {
    render(<HeatmapMatrixExplorer />);
    fireEvent.change(screen.getByLabelText("Heatmap matrix input"), {
      target: { value: "feature\tA\tB\nMolWt\t300\t400\nLogP\t1.2\t2.4" },
    });
    fireEvent.change(screen.getByLabelText("Heatmap colormap"), {
      target: { value: "magma" },
    });
    expect(await screen.findByRole("grid")).toHaveAttribute(
      "aria-label",
      "Numeric heatmap, 2 rows by 2 columns",
    );
    expect(screen.getByRole("gridcell", { name: "MolWt · A: 300" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Heatmap colormap scale" })).toBeInTheDocument();
  });

  it("loads CSV files locally and reports median in ROI statistics", async () => {
    render(<HeatmapMatrixExplorer />);
    const file = new File([], "matrix.csv", { type: "text/csv" });
    // jsdom's File.text() support varies by version; make the local file
    // read deterministic while still exercising the input/change handler.
    Object.defineProperty(file, "text", {
      configurable: true,
      value: vi.fn().mockResolvedValue(
        "feature,A,B\nMolWt,300,400\nLogP,1.2,2.4",
      ),
    });
    fireEvent.change(screen.getByLabelText("Load matrix file (CSV, TSV, TXT; max 1 MB)"), {
      target: { files: [file] },
    });

    expect(await screen.findByRole("grid")).toHaveAttribute(
      "aria-label",
      "Numeric heatmap, 2 rows by 2 columns",
    );
    expect(screen.getByRole("gridcell", { name: "MolWt · A: 300" })).toBeInTheDocument();
    expect(screen.getByText("Median")).toBeInTheDocument();
  });

  it("rejects matrix files larger than 1 MB without replacing the current matrix", async () => {
    render(<HeatmapMatrixExplorer />);
    const oversized = new File(["x".repeat(1_000_001)], "oversized.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Load matrix file (CSV, TSV, TXT; max 1 MB)"), {
      target: { files: [oversized] },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(/exceeds the 1 MB limit/i);
    expect(screen.getByRole("grid")).toHaveAttribute(
      "aria-label",
      "Numeric heatmap, 6 rows by 6 columns",
    );
  });
});

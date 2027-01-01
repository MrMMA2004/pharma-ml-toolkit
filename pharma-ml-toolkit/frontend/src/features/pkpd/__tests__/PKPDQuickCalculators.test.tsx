import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PKPDQuickCalculators } from "@/features/pkpd/PKPDQuickCalculators";

describe("PKPDQuickCalculators", () => {
  it("calculates renal-adjusted dose with a 25% clearance floor", async () => {
    const onResultsChange = vi.fn();
    render(<PKPDQuickCalculators onResultsChange={onResultsChange} />);

    expect(await screen.findByText("Renal-adjusted dose")).toBeInTheDocument();
    expect(screen.getByText("200")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Current CrCl (mL/min)"), {
      target: { value: "10" },
    });
    expect(screen.getByText("25% minimum CrCl floor applied.")).toBeInTheDocument();
    expect(screen.getByText("125")).toBeInTheDocument();

    await waitFor(() => {
      expect(
        onResultsChange.mock.calls.some((call) =>
          call[0].some(
            (row: { tool: string; value: number }) =>
              row.tool === "Renal dose adjustment" && row.value === 125,
          ),
        ),
      ).toBe(true);
    });
  });

  it("calculates infusion, steady-state concentration, distribution volume and absolute bioavailability", () => {
    render(<PKPDQuickCalculators />);
    expect(screen.getByText("16")).toBeInTheDocument();
    expect(screen.getAllByText("5")[0]).toBeInTheDocument();
    expect(screen.getByText("45.714286")).toBeInTheDocument();
    expect(screen.getByText("40")).toBeInTheDocument();
  });

  it("refuses a trough adjustment outside the factor-5 linear-kinetics band", () => {
    render(<PKPDQuickCalculators />);
    expect(screen.getByText("666.666667")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Measured trough (mg/L)"), {
      target: { value: "1" },
    });
    fireEvent.change(screen.getByLabelText("Target trough (mg/L)"), {
      target: { value: "10" },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/outside 0.2–5/i);
    expect(screen.queryByText("666.666667")).not.toBeInTheDocument();
  });

  it("converts units within a dimension and never exposes a cross-dimension pair", () => {
    render(<PKPDQuickCalculators />);
    expect(screen.getByText("0.5")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("PK/PD unit dimension"), {
      target: { value: "time" },
    });
    fireEvent.change(screen.getByLabelText("Value (d)"), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "h" },
    });
    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "min" },
    });
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "mg" })).not.toBeInTheDocument();
  });
});

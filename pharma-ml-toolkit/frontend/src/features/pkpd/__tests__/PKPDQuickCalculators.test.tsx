import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PKPDQuickCalculators } from "@/features/pkpd/PKPDQuickCalculators";

describe("PKPDQuickCalculators", () => {
  it("calculates adult Cockcroft–Gault clearance and refuses paediatric ages", () => {
    render(<PKPDQuickCalculators />);
    fireEvent.change(screen.getByLabelText("Age (years (adult))"), {
      target: { value: "60" },
    });
    fireEvent.change(screen.getByLabelText("Calculation weight (kg)"), {
      target: { value: "70" },
    });
    fireEvent.change(screen.getByLabelText("Serum creatinine (mg/dL)"), {
      target: { value: "1" },
    });
    expect(screen.getByText("77.777778")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Cockcroft–Gault correction"), {
      target: { value: "female" },
    });
    expect(screen.getByText("66.111111")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Age (years (adult))"), {
      target: { value: "17" },
    });
    expect(within(screen.getByTestId("pkpd-crcl-calculator")).getByRole("alert")).toHaveTextContent(/18–120/);
    expect(screen.queryByText("66.111111")).not.toBeInTheDocument();
  });

  it("calculates body surface area with the Mosteller equation", () => {
    render(<PKPDQuickCalculators />);
    fireEvent.change(screen.getByLabelText("Weight (kg)"), {
      target: { value: "70" },
    });
    fireEvent.change(screen.getByLabelText("Height (cm)"), {
      target: { value: "175" },
    });
    expect(screen.getByText("1.844662")).toBeInTheDocument();
  });

  it("calculates loading and maintenance doses with explicit IV and F assumptions", () => {
    render(<PKPDQuickCalculators />);
    const card = within(screen.getByTestId("pkpd-loading-maintenance-calculator"));
    fireEvent.change(card.getByLabelText("Target concentration (mg/L)"), {
      target: { value: "12" },
    });
    fireEvent.change(card.getByLabelText("Volume of distribution (L)"), {
      target: { value: "45" },
    });
    fireEvent.change(card.getByLabelText("Clearance CL (L/h)"), {
      target: { value: "3.2" },
    });
    fireEvent.change(card.getByLabelText("Target Css (mg/L)"), {
      target: { value: "6" },
    });
    fireEvent.change(card.getByLabelText("Dosing interval tau (h)"), {
      target: { value: "8" },
    });
    fireEvent.change(card.getByLabelText("Bioavailability F (0–1)"), {
      target: { value: "0.8" },
    });
    expect(screen.getByText("540")).toBeInTheDocument();
    expect(screen.getByText("192")).toBeInTheDocument();
    expect(screen.getByText(/loading-dose output assumes IV administration/i)).toBeInTheDocument();
  });

  it("converts half-life and elimination rate in either direction", () => {
    render(<PKPDQuickCalculators />);
    fireEvent.change(screen.getByLabelText("Half-life t½ (h)"), {
      target: { value: "6" },
    });
    fireEvent.change(screen.getByLabelText("Elimination rate ke (h⁻¹)"), {
      target: { value: "0.1" },
    });
    expect(screen.getByText("0.115525")).toBeInTheDocument();
    expect(screen.getByText("6.931472")).toBeInTheDocument();
  });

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
    // trued r785: the Cockcroft-Gault validation alert renders
    // alongside -- pick THIS calculator's own band refusal
    const alerts = screen.getAllByRole("alert");
    const bandRefusal = alerts.find((element) =>
      element.textContent?.includes("outside 0.2"),
    );
    expect(bandRefusal).toBeDefined();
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

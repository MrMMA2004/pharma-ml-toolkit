import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DesignDirectionsCard } from "@/features/introduction/DesignDirectionsCard";

/**
 * part26 R07 — the design-directions card's evidence contract:
 *
 *   * the three canvas-documented directions render with their exact
 *     card numbers/names and state lines;
 *   * exactly one is marked selected (01 / MINERAL) — the app's theme;
 *   * the two alternatives render as documentation with the explicit
 *     not-a-theme notice (they carry no full token set — offering them
 *     as themes would invent tokens the canvas never documented);
 *   * the extracted data palettes (light + dark, seven each) and the
 *     four status roles render as evidence, and the plot contract's
 *     headline rule is visible.
 */

describe("DesignDirectionsCard (the R07 evidence card)", () => {
  it("renders all three documented direction cards with exact names", () => {
    render(<DesignDirectionsCard />);
    expect(screen.getByText("01 / MINERAL")).toBeInTheDocument();
    expect(screen.getByText("02 / SPECTRAL")).toBeInTheDocument();
    expect(screen.getByText("03 / CATALYST")).toBeInTheDocument();
  });

  it("marks exactly one direction selected — Mineral", () => {
    render(<DesignDirectionsCard />);
    const mineral = screen.getByTestId("design-direction-mineral");
    const spectral = screen.getByTestId("design-direction-spectral");
    const catalyst = screen.getByTestId("design-direction-catalyst");
    expect(mineral).toHaveAttribute("data-selected", "true");
    expect(spectral).toHaveAttribute("data-selected", "false");
    expect(catalyst).toHaveAttribute("data-selected", "false");
    expect(screen.getByLabelText("selected direction")).toBeInTheDocument();
  });

  it("documents the alternatives as not-themes (no invented token sets)", () => {
    render(<DesignDirectionsCard />);
    const notices = screen.getAllByText(/Documentation only/i);
    expect(notices).toHaveLength(2);
    for (const notice of notices) {
      expect(notice.textContent).toMatch(
        /not offered as an app theme/i,
      );
    }
  });

  it("renders the canvas's rationale and its three principles", () => {
    render(<DesignDirectionsCard />);
    expect(screen.getByText("Why Mineral wins")).toBeInTheDocument();
    expect(screen.getByText("Scientific clarity")).toBeInTheDocument();
    expect(screen.getByText("Predictable depth")).toBeInTheDocument();
    expect(screen.getByText("Reusable by design")).toBeInTheDocument();
  });

  it("renders the extracted data palettes (light + dark) and status roles", () => {
    render(<DesignDirectionsCard />);
    expect(screen.getByText("Light", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Dark", { selector: "p" })).toBeInTheDocument();
    for (const role of ["error", "warning", "success", "info"]) {
      expect(screen.getByTestId(`status-role-${role}`)).toBeInTheDocument();
    }
  });

  it("carries the plot contract's headline rule (data separate from UI teal)", () => {
    render(<DesignDirectionsCard />);
    expect(
      screen.getByText(/separate from UI teal/i),
    ).toBeInTheDocument();
  });
});

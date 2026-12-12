import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { DesignDirectionsCard } from "@/features/introduction/DesignDirectionsCard";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 10 — the design-directions lane) — the
 * Introduction workspace's design-directions evidence card rides the
 * live locale. The English values are byte-identical to the card's
 * pre-flight literals (the parity twin re-proves it source-level); every
 * VALUE stays machine — the canvas's own extracted evidence (the
 * direction card numbers/names, the state lines, the rationale lines,
 * the principles, the plot contract, the swatch hexes and labels, the
 * status-role names) renders verbatim from the canvasTokens registry
 * in BOTH locales, so only the surrounding chrome localizes.
 */

describe("the design-directions lane under the live locale (phase 6 flight 10)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the card chrome from the dictionary with the canvas evidence machine", () => {
    render(<DesignDirectionsCard />);
    expect(screen.getByText(en.designDirections.title)).toBeInTheDocument();
    expect(screen.getByText(en.designDirections.description)).toBeInTheDocument();
    expect(screen.getByText(en.designDirections.whyTitle)).toBeInTheDocument();
    expect(screen.getByText(en.designDirections.palettesTitle)).toBeInTheDocument();
    expect(screen.getByText(en.designDirections.statusTitle)).toBeInTheDocument();
    expect(screen.getByText(en.designDirections.plotTitle)).toBeInTheDocument();
    // the canvas's own evidence stays machine end-to-end
    expect(screen.getByText("01 / MINERAL")).toBeInTheDocument();
    expect(screen.getByText("02 / SPECTRAL")).toBeInTheDocument();
    expect(screen.getByText("03 / CATALYST")).toBeInTheDocument();
    expect(screen.getByText(/Scientific clarity/)).toBeInTheDocument();
    expect(screen.getByText(/Okabe–Ito-inspired data colors/)).toBeInTheDocument();
    expect(screen.getByText("#0072B2")).toBeInTheDocument();
    // the chrome labels ride the dictionary
    expect(screen.getByText(en.designDirections.lightLabel)).toBeInTheDocument();
    expect(screen.getByText(en.designDirections.darkLabel)).toBeInTheDocument();
    // the selected-direction aria is the chrome
    expect(screen.getByLabelText(en.designDirections.selectedAria)).toBeInTheDocument();
    // the documentation-only notice (the two no-token-set alternatives)
    const notices = screen.getAllByText(en.designDirections.documentationOnly);
    expect(notices).toHaveLength(2);
  });

  it("switches to Persian at runtime: the chrome follows, the canvas evidence stays machine", () => {
    render(<DesignDirectionsCard />);
    expect(screen.getByText("01 / MINERAL")).toBeInTheDocument();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(fa.designDirections.title)).toBeInTheDocument();
    expect(screen.getByText(fa.designDirections.description)).toBeInTheDocument();
    expect(screen.getByText(fa.designDirections.whyTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.designDirections.palettesTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.designDirections.statusTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.designDirections.plotTitle)).toBeInTheDocument();
    // the machine tokens stay Latin inside the Persian prose
    expect(fa.designDirections.description).toContain("01/MINERAL");
    expect(fa.designDirections.palettesTitle).toContain("chart/*");
    expect(fa.designDirections.statusTitle).toContain("status/*");
    // the canvas's own evidence survives the switch untouched
    expect(screen.getByText("01 / MINERAL")).toBeInTheDocument();
    expect(screen.getByText("02 / SPECTRAL")).toBeInTheDocument();
    expect(screen.getByText(/Scientific clarity/)).toBeInTheDocument();
    expect(screen.getByText(/Okabe–Ito-inspired data colors/)).toBeInTheDocument();
    expect(screen.getByText("#0072B2")).toBeInTheDocument();
    // the chrome labels follow; the selected-direction aria localizes
    expect(screen.getByText(fa.designDirections.lightLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.designDirections.darkLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(fa.designDirections.selectedAria)).toBeInTheDocument();
    // the documentation-only notice renders through the Persian too
    const notices = screen.getAllByText(fa.designDirections.documentationOnly);
    expect(notices).toHaveLength(2);
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

describe("the designDirections dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.designDirections).sort()).toEqual(
      Object.keys(en.designDirections).sort(),
    );
    // the English literals are the pre-flight literals (spot pins)
    expect(en.designDirections.title).toBe(
      "The design canvas: three directions, one scientific foundation",
    );
    expect(en.designDirections.whyTitle).toBe("Why Mineral wins");
    expect(en.designDirections.selectedAria).toBe("selected direction");
    expect(en.designDirections.lightLabel).toBe("Light");
    expect(en.designDirections.darkLabel).toBe("Dark");
    expect(en.designDirections.documentationOnly).toContain(
      "Documentation only",
    );
  });

  it("keeps the machine tokens Latin inside the Persian prose; the Persian is real Persian", () => {
    expect(fa.designDirections.description).toContain("01/MINERAL");
    expect(fa.designDirections.palettesTitle).toContain("chart/*");
    expect(fa.designDirections.statusTitle).toContain("status/*");
    expect(fa.designDirections.lightFgBg).toContain("fg/bg");
    expect(fa.designDirections.darkFgBg).toContain("fg/bg");
    // the Persian is real Persian
    expect(fa.designDirections.title).toMatch(/[\u0600-\u06FF]/);
    expect(fa.designDirections.description).toMatch(/[\u0600-\u06FF]/);
    expect(fa.designDirections.documentationOnly).toMatch(/[\u0600-\u06FF]/);
    expect(fa.designDirections.palettesNote).toMatch(/[\u0600-\u06FF]/);
  });
});

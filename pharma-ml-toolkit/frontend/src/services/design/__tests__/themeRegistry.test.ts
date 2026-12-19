/**
 * part29 Phase D — the theme-family registry contract.
 *
 * The registry is the settings surface's vocabulary table; these
 * tests pin the phase's rules:
 *
 * * exactly the three documented families (no invented names);
 * * only mineral is selectable (fullTokenSet gates selectable);
 * * every entry's evidence is derived from the canvas extraction
 *   (byte-identical card/state/purpose/swatch values);
 * * the safe fallback: unknown/removed values resolve to mineral;
 * * the appearance and chart-palette axes are the documented
 *   vocabularies.
 */

import { describe, expect, it } from "vitest";

import { DESIGN_DIRECTIONS } from "@/services/design/canvasTokens";
import {
  APPEARANCE_MODES,
  CHART_PALETTES,
  DEFAULT_THEME_FAMILY,
  THEME_FAMILIES,
  THEME_FAMILY_IDS,
  getThemeFamily,
  isThemeFamilyId,
  resolveThemeFamily,
} from "@/services/design/themeRegistry";

describe("THEME_FAMILIES (the registry is the canvas's own three)", () => {
  it("carries exactly the three documented families in canvas card order", () => {
    expect(THEME_FAMILIES.map((f) => f.id)).toEqual([
      "mineral",
      "spectral",
      "catalyst",
    ]);
    expect(THEME_FAMILY_IDS).toEqual(["mineral", "spectral", "catalyst"]);
  });

  it("derives every card/state/purpose/swatch from the canvas extraction (no drift)", () => {
    THEME_FAMILIES.forEach((family, index) => {
      const direction = DESIGN_DIRECTIONS[index];
      expect(direction).toBeDefined();
      if (direction === undefined) return;
      expect(family.card).toBe(direction.card);
      expect(family.state).toBe(direction.state);
      expect(family.purpose).toBe(direction.description);
      expect(family.swatches).toEqual(direction.swatches);
      expect(family.fullTokenSet).toBe(direction.fullTokenSet);
    });
  });

  it("marks ONLY mineral selectable (the one full semantic token set)", () => {
    for (const family of THEME_FAMILIES) {
      expect(family.selectable).toBe(family.fullTokenSet);
    }
    const mineral = THEME_FAMILIES[0];
    const spectral = THEME_FAMILIES[1];
    const catalyst = THEME_FAMILIES[2];
    expect(mineral?.selectable).toBe(true);
    expect(spectral?.selectable).toBe(false);
    expect(catalyst?.selectable).toBe(false);
  });

  it("keeps Mineral the default family (Preserve Mineral identity)", () => {
    expect(DEFAULT_THEME_FAMILY).toBe("mineral");
    expect(getThemeFamily("mineral").card).toBe("01 / MINERAL");
  });
});

describe("resolveThemeFamily (the safe-fallback contract)", () => {
  it("resolves every registry id to itself", () => {
    expect(resolveThemeFamily("mineral")).toBe("mineral");
    expect(resolveThemeFamily("spectral")).toBe("spectral");
    expect(resolveThemeFamily("catalyst")).toBe("catalyst");
  });

  it("falls back to mineral for unknown, removed, or malformed values", () => {
    for (const bad of [
      "sepia",
      "",
      "Mineral",
      "MINERAL",
      42,
      null,
      undefined,
      { id: "mineral" },
      ["mineral"],
    ] as unknown[]) {
      expect(resolveThemeFamily(bad)).toBe("mineral");
      expect(isThemeFamilyId(bad)).toBe(false);
    }
  });

  it("isThemeFamilyId accepts exactly the registry ids", () => {
    for (const id of THEME_FAMILY_IDS) {
      expect(isThemeFamilyId(id)).toBe(true);
    }
  });
});

describe("the appearance + chart-palette axes (the documented vocabularies)", () => {
  it("keeps the appearance modes the settings schema persists", () => {
    expect(APPEARANCE_MODES).toEqual(["light", "dark", "system"]);
  });

  it("carries the two documented chart palettes mapped onto the persisted flag", () => {
    const canvas = CHART_PALETTES[0];
    const okabe = CHART_PALETTES[1];
    expect(CHART_PALETTES.map((p) => p.id)).toEqual(["canvas", "okabe-ito"]);
    expect(canvas?.colorblindSafe).toBe(false);
    expect(canvas?.colorCount).toBe(7);
    expect(canvas?.themeAware).toBe(true);
    expect(okabe?.colorblindSafe).toBe(true);
    expect(okabe?.colorCount).toBe(5);
    expect(okabe?.themeAware).toBe(false);
  });
});

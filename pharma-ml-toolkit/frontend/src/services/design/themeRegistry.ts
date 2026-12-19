/**
 * part29 Phase D — the theme-family registry for the settings surface.
 *
 * The phase's own rule is the scope decision here: "Support approved
 * theme family + appearance (light/dark/system) + optional chart
 * palette + density, ONLY IF SUPPORTED BY SOURCE DESIGN" and "do not
 * invent theme names". The source design (`upload/Design System.svg`,
 * the 19,899,234 B vector canvas, extracted whole by part26 R07 into
 * `canvasTokens.ts`) documents EXACTLY three directions:
 *
 * * 01 / MINERAL — selected, and the ONLY direction with a full
 *   semantic token set (light + dark, the ~20-role export the app has
 *   painted since part23 Stage D);
 * * 02 / SPECTRAL — alternative, a direction CARD with three
 *   swatches and no semantic token set;
 * * 03 / CATALYST — alternative, a direction CARD with three
 *   swatches and no semantic token set.
 *
 * So the registry models family + appearance + chart palette +
 * density as the phase orders, but only ONE family is selectable —
 * the alternatives are EXPOSED (the phase's title) as documented
 * cards with their verbatim canvas evidence, never as switchable
 * application themes, because switching to them would require
 * inventing the semantic tokens the canvas never gave them.
 *
 * This module DERIVES from `canvasTokens.ts` (the extraction
 * registry — the single source of truth): no hex, no card text, no
 * state line is re-typed here, so the two surfaces can never drift.
 */

import { DESIGN_DIRECTIONS } from "@/services/design/canvasTokens";

/** The canvas's own direction ids, verbatim (never invented). */
export type ThemeFamilyId = "mineral" | "spectral" | "catalyst";

/** The shipped family — the selected direction (Preserve Mineral). */
export const DEFAULT_THEME_FAMILY: ThemeFamilyId = "mineral";

/**
 * One theme family the settings surface exposes. Every text/hex field
 * is the canvas's own evidence, derived from DESIGN_DIRECTIONS.
 */
export interface ThemeFamilyEntry {
  /** The canvas direction id (the family's machine key). */
  readonly id: ThemeFamilyId;
  /** The card number + name, verbatim (e.g. "01 / MINERAL"). */
  readonly card: string;
  /** The state line, verbatim (e.g. "Selected · evidence before decoration"). */
  readonly state: string;
  /** The canvas description paragraph, verbatim (the family's purpose). */
  readonly purpose: string;
  /** The swatch hexes the card itself paints (extracted, not invented). */
  readonly swatches: readonly { readonly label: string; readonly hex: string }[];
  /**
   * Whether the canvas documents a FULL semantic token set for this
   * family (only Mineral does) — the selectable axis.
   */
  readonly fullTokenSet: boolean;
  /** Whether the family is a selectable application theme (= fullTokenSet). */
  readonly selectable: boolean;
}

/**
 * The registry — all three documented families, derived whole from
 * the canvas extraction. Order is the canvas's own card order.
 */
export const THEME_FAMILIES: readonly ThemeFamilyEntry[] =
  DESIGN_DIRECTIONS.map((direction) => ({
    id: direction.id,
    card: direction.card,
    state: direction.state,
    purpose: direction.description,
    swatches: direction.swatches,
    fullTokenSet: direction.fullTokenSet,
    selectable: direction.fullTokenSet,
  }));

/** The registry's own ids (the closed vocabulary the settings validates). */
export const THEME_FAMILY_IDS: readonly ThemeFamilyId[] =
  THEME_FAMILIES.map((family) => family.id);

/** Type guard — is this unknown value a registry family id? */
export function isThemeFamilyId(value: unknown): value is ThemeFamilyId {
  return (
    typeof value === "string" &&
    (THEME_FAMILY_IDS as readonly string[]).includes(value)
  );
}

/**
 * The safe fallback the phase orders: "unknown/removed theme values"
 * resolve to the default family (mineral) — a family an older build
 * selected that a later build removed NEVER degrades the whole
 * settings blob; it degrades to mineral alone.
 */
export function resolveThemeFamily(value: unknown): ThemeFamilyId {
  return isThemeFamilyId(value) ? value : DEFAULT_THEME_FAMILY;
}

/** One registry entry by id (mineral for anything unknown). */
export function getThemeFamily(id: ThemeFamilyId): ThemeFamilyEntry {
  const entry = THEME_FAMILIES.find((family) => family.id === id);
  if (entry !== undefined) {
    return entry;
  }
  // the fallback is the DEFAULT family; the loop is the type-safe
  // spelling (the registry always carries mineral — the derivation
  // order pins DESIGN_DIRECTIONS[0] = mineral).
  for (const family of THEME_FAMILIES) {
    if (family.id === DEFAULT_THEME_FAMILY) {
      return family;
    }
  }
  // unreachable: the registry always carries the default family
  throw new Error("the theme registry lost the default family");
}

/**
 * The appearance axis the family rides — the phase's "appearance
 * (light/dark/system)" vocabulary, kept in the settings schema (the
 * settings types own the persisted shape; this re-export keeps the
 * registry self-describing for the panel's card chrome).
 */
export const APPEARANCE_MODES = ["light", "dark", "system"] as const;
export type AppearanceMode = (typeof APPEARANCE_MODES)[number];

/**
 * The chart palettes the settings already expose (the phase's
 * "optional chart palette" axis — the two documented sets): the
 * canvas's paired seven-color sets (light/dark differ) and the
 * classic Okabe-Ito five-color CVD-safe set. Typed here so the
 * registry is the settings surface's complete vocabulary table; the
 * persisted flag remains `charts.colorblindSafe` (true = okabe-ito).
 */
export interface ChartPaletteEntry {
  readonly id: "canvas" | "okabe-ito";
  /** Maps onto the persisted `charts.colorblindSafe` flag. */
  readonly colorblindSafe: boolean;
  readonly colorCount: number;
  readonly themeAware: boolean;
}

export const CHART_PALETTES: readonly ChartPaletteEntry[] = [
  { id: "canvas", colorblindSafe: false, colorCount: 7, themeAware: true },
  { id: "okabe-ito", colorblindSafe: true, colorCount: 5, themeAware: false },
];

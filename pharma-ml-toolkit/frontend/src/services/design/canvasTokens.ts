/**
 * part26 R07 + R08 — the design-canvas token registry (extraction, not
 * invention).
 *
 * Every value below is extracted from `upload/Design System.svg`
 * (19,899,234 B, viewBox 8900x10012, vector-only), the authoritative
 * design source located by part23 Stage D and re-verified for this
 * extraction. Three evidence layers, all cross-checked:
 *
 * 1. The canvas's own "Primitive palette / stable sources for semantic
 *    roles" panel (rendered at canvas x~3300-6500, y~0-900) names every
 *    primitive with its hex (slate ramp, teal family, red/green/amber/
 *    blue status families, the chart/* data pairs).
 * 2. The canvas's own "Structured token export" JSON panel
 *    (pharmaui.design-tokens/1.0) maps primitives onto semantic roles
 *    for the light and dark themes.
 * 3. A whole-canvas fill/stroke histogram (48 distinct hexes + the
 *    `white` keyword) confirms each hex is actually painted on the
 *    canvas; the counts are recorded in the comments.
 *
 * The VLM transcription pass had character-level OCR doubts on a few
 * hexes; every doubtful value was resolved against the histogram (e.g.
 * "#05656B" -> #05565B teal/800, "#895400" -> #805400 amber/700). The
 * dark canvas ground #0D1B23 is painted 21 times and is the token
 * export's dark bg/canvas. Nothing in this file is invented: if the
 * canvas does not document a token, it is absent here.
 */

/** One primitive from the canvas's own palette panel. */
export interface CanvasPrimitive {
  /** The canvas's own name, verbatim (e.g. "slate/600"). */
  readonly name: string;
  /** The hex exactly as painted on the canvas. */
  readonly hex: string;
  /** How many times the hex appears as a fill/stroke on the canvas. */
  readonly canvasCount: number;
}

/**
 * The canvas's primitive palette — 48 distinct hexes plus white
 * (`slate/0`, painted via the `white` keyword 728 times). Grouped by
 * the canvas's own families.
 */
export const CANVAS_PRIMITIVES: readonly CanvasPrimitive[] = [
  // slate — the neutral surface ramp (both themes' backgrounds/text)
  { name: "slate/0", hex: "#FFFFFF", canvasCount: 728 },
  { name: "slate/25", hex: "#F4F7F8", canvasCount: 42 },
  { name: "slate/50", hex: "#EAF0F2", canvasCount: 56 },
  { name: "slate/100", hex: "#DCE6EB", canvasCount: 192 },
  { name: "slate/150", hex: "#CCD8DE", canvasCount: 196 },
  { name: "slate/300", hex: "#A9BCC6", canvasCount: 143 },
  { name: "slate/400", hex: "#697F8A", canvasCount: 195 },
  { name: "slate/600", hex: "#4D6572", canvasCount: 208 },
  { name: "slate/850", hex: "#263A45", canvasCount: 21 },
  { name: "slate/900", hex: "#1B2C35", canvasCount: 35 },
  { name: "slate/950", hex: "#14232C", canvasCount: 490 },
  // the two grounds the canvas paints outside the primitive panel's
  // naming: the outer artboard page, and the dark shell ground (the
  // token export's dark bg/canvas — the OCR read "#001B23" resolves
  // to this, the only near-match on the canvas; the app's dark
  // --background has painted it since part23 Stage D)
  { name: "canvas/artboard-page", hex: "#F5F5F5", canvasCount: 1 },
  { name: "dark bg/canvas (token export)", hex: "#0D1B23", canvasCount: 21 },
  // teal — the action family (light primary + dark highlight)
  { name: "teal/50", hex: "#E3F3F1", canvasCount: 17 },
  { name: "teal/150", hex: "#A0E9DF", canvasCount: 3 },
  { name: "teal/250", hex: "#79D9CF", canvasCount: 92 },
  { name: "teal/700", hex: "#076F73", canvasCount: 114 },
  { name: "teal/800", hex: "#05565B", canvasCount: 2 },
  { name: "teal/900", hex: "#06494E", canvasCount: 18 },
  // red — the error family (light 700 on 50; dark 250 on slate/850)
  { name: "red/50", hex: "#FCECEE", canvasCount: 1 },
  { name: "red/250", hex: "#FFADB1", canvasCount: 78 },
  { name: "red/700", hex: "#B33840", canvasCount: 79 },
  // green — the success family
  { name: "green/50", hex: "#E8F4EC", canvasCount: 1 },
  { name: "green/250", hex: "#8DD6AC", canvasCount: 1 },
  { name: "green/700", hex: "#246C48", canvasCount: 2 },
  // amber — the warning family
  { name: "amber/50", hex: "#FFF4DC", canvasCount: 1 },
  { name: "amber/250", hex: "#F3CB7A", canvasCount: 1 },
  { name: "amber/700", hex: "#805400", canvasCount: 2 },
  // blue — the info family
  { name: "blue/50", hex: "#E9F2FA", canvasCount: 1 },
  { name: "blue/250", hex: "#99CAEF", canvasCount: 1 },
  { name: "blue/700", hex: "#2468A0", canvasCount: 1 },
  // chart/* — the DATA pairs (light + its dark sibling; never the action teal)
  { name: "chart/blue", hex: "#0072B2", canvasCount: 2 },
  { name: "chart/blue-dark", hex: "#69BDE8", canvasCount: 1 },
  { name: "chart/orange", hex: "#D55E00", canvasCount: 2 },
  { name: "chart/orange-dark", hex: "#F49A6A", canvasCount: 1 },
  { name: "chart/green", hex: "#009E73", canvasCount: 2 },
  { name: "chart/green-dark", hex: "#63D3AC", canvasCount: 1 },
  { name: "chart/purple", hex: "#CC79A7", canvasCount: 2 },
  { name: "chart/purple-dark", hex: "#E4A6CF", canvasCount: 1 },
  { name: "chart/yellow", hex: "#E69F00", canvasCount: 1 },
  { name: "chart/yellow-dark", hex: "#F0CC68", canvasCount: 1 },
  { name: "chart/sky", hex: "#56B4E9", canvasCount: 1 },
  { name: "chart/ink", hex: "#444444", canvasCount: 1 },
  { name: "chart/ink-dark", hex: "#E1E7EB", canvasCount: 1 },
  // direction-card-only hexes (02 Spectral + 03 Catalyst swatches)
  { name: "direction/spectral-paper", hex: "#F5F2EC", canvasCount: 1 },
  { name: "direction/spectral-paper-alt", hex: "#F3F5F1", canvasCount: 1 },
  { name: "direction/spectral-indigo", hex: "#5048A5", canvasCount: 2 },
  { name: "direction/catalyst-navy", hex: "#172F43", canvasCount: 2 },
  { name: "direction/catalyst-lime", hex: "#C6E84B", canvasCount: 1 },
];

/**
 * The whole-canvas histogram: every hex painted at least once (48
 * distinct values; `#F5F5F5` is the outer canvas page itself).
 */
export const CANVAS_HISTOGRAM_HEXES: readonly string[] = [
  "#14232C", "#4D6572", "#CCD8DE", "#697F8A", "#DCE6EB", "#A9BCC6",
  "#076F73", "#79D9CF", "#B33840", "#FFADB1", "#EAF0F2", "#F4F7F8",
  "#1B2C35", "#0D1B23", "#263A45", "#06494E", "#E3F3F1", "#A0E9DF",
  "#5048A5", "#172F43", "#246C48", "#805400", "#0072B2", "#D55E00",
  "#009E73", "#CC79A7", "#05565B", "#F5F5F5", "#F5F2EC", "#F3F5F1",
  "#C6E84B", "#F3CB7A", "#FFF4DC", "#99CAEF", "#E9F2FA", "#2468A0",
  "#69BDE8", "#63D3AC", "#444444", "#E1E7EB", "#F49A6A", "#E4A6CF",
  "#56B4E9", "#E69F00", "#F0CC68", "#8DD6AC", "#E8F4EC", "#FCECEE",
];

/**
 * The canvas's own data palettes (the chart/* family) — seven colors
 * per surface, deliberately separate from the action teal. The dark
 * set is a SEPARATE brightened palette, not a reuse of the light set.
 */
export const CANVAS_DATA_PALETTES = {
  light: [
    "#0072B2", // chart/blue (Okabe-Ito blue)
    "#D55E00", // chart/orange (vermillion)
    "#009E73", // chart/green (bluish green)
    "#CC79A7", // chart/purple (reddish purple)
    "#E69F00", // chart/yellow
    "#56B4E9", // chart/sky
    "#444444", // chart/ink
  ],
  dark: [
    "#69BDE8", // chart/blue-dark
    "#F49A6A", // chart/orange-dark
    "#63D3AC", // chart/green-dark
    "#E4A6CF", // chart/purple-dark
    "#F0CC68", // chart/yellow-dark
    "#56B4E9", // chart/sky (shared — already CVD-safe on both)
    "#E1E7EB", // chart/ink-dark
  ],
} as const;

/** A semantic status role with its light/dark fg+bg pairs. */
export interface SemanticStatusRole {
  readonly role: "error" | "warning" | "success" | "info";
  readonly light: { readonly fg: string; readonly bg: string };
  readonly dark: { readonly fg: string; readonly bg: string };
}

/**
 * The canvas's semantic STATE colors (status/*) — extracted whole and
 * kept separate from the DATA palettes above, exactly as the canvas's
 * own token export separates them ("data ≠ actions ≠ states").
 */
export const CANVAS_STATUS_ROLES: readonly SemanticStatusRole[] = [
  {
    role: "error",
    light: { fg: "#B33840", bg: "#FCECEE" },
    dark: { fg: "#FFADB1", bg: "#263A45" },
  },
  {
    role: "warning",
    light: { fg: "#805400", bg: "#FFF4DC" },
    dark: { fg: "#F3CB7A", bg: "#263A45" },
  },
  {
    role: "success",
    light: { fg: "#246C48", bg: "#E8F4EC" },
    dark: { fg: "#8DD6AC", bg: "#263A45" },
  },
  {
    role: "info",
    light: { fg: "#2468A0", bg: "#E9F2FA" },
    dark: { fg: "#99CAEF", bg: "#263A45" },
  },
];

/** One documented design direction from the canvas's direction row. */
export interface DesignDirection {
  readonly id: "mineral" | "spectral" | "catalyst";
  /** The card number + name, verbatim (e.g. "01 / MINERAL"). */
  readonly card: string;
  /** The state line, verbatim. */
  readonly state: string;
  readonly selected: boolean;
  /** The font pairing line, verbatim. */
  readonly fonts: string;
  /** The description paragraph, verbatim. */
  readonly description: string;
  /** The strength/trade-off line, verbatim. */
  readonly assessment: string;
  /** The swatch hexes the card itself paints (extracted, not invented). */
  readonly swatches: readonly { readonly label: string; readonly hex: string }[];
  /**
   * Whether the canvas documents a FULL semantic token set for this
   * direction (only Mineral does — the alternatives exist as direction
   * cards only, which is why they are documentation, not themes).
   */
  readonly fullTokenSet: boolean;
}

/**
 * All three distinct documented direction variants — the complete set
 * the canvas contains ("Three directions. One scientific foundation.").
 * Card text transcribed from high-resolution renders of the direction
 * row (canvas x~32-1568, y~392-771); swatches verified by histogram.
 */
export const DESIGN_DIRECTIONS: readonly DesignDirection[] = [
  {
    id: "mineral",
    card: "01 / MINERAL",
    state: "Selected · evidence before decoration",
    selected: true,
    fonts: "IBM Plex Sans + JetBrains Mono",
    description:
      "Cool mineral neutrals, deep teal actions and flat, layered surfaces. " +
      "Compact 36 px controls; 1 px rules; 6 px corners.",
    assessment:
      "Strength: technical credibility and quieter long sessions. " +
      "Trade-off: less expressive branding. Best fit for dense scientific work.",
    swatches: [
      { label: "slate/25 page", hex: "#F4F7F8" },
      { label: "teal/700 action", hex: "#076F73" },
      { label: "slate/950 ink", hex: "#14232C" },
    ],
    fullTokenSet: true,
  },
  {
    id: "spectral",
    card: "02 / SPECTRAL",
    state: "Alternative · analytical and editorial",
    selected: false,
    fonts: "Inter + JetBrains Mono",
    description:
      "Warm paper, indigo actions, broader spacing and rounded panels. " +
      "A more editorial, exploratory character.",
    assessment:
      "Strength: approachable onboarding and reports. " +
      "Trade-off: warmer charts and spacious panels compete with dense analysis.",
    swatches: [
      { label: "warm paper", hex: "#F5F2EC" },
      { label: "paper alt", hex: "#F3F5F1" },
      { label: "indigo action", hex: "#5048A5" },
    ],
    fullTokenSet: false,
  },
  {
    id: "catalyst",
    card: "03 / CATALYST",
    state: "Alternative · continuity with the existing identity",
    selected: false,
    fonts: "Inter + JetBrains Mono",
    description:
      "Navy frame, ivory surfaces and electric lime selection. " +
      "Squared cards, stronger contrast and familiar navigation.",
    assessment:
      "Strength: low visual migration cost. " +
      "Trade-off: lime overemphasizes chrome and needs careful contrast pairing.",
    swatches: [
      { label: "navy frame", hex: "#172F43" },
      { label: "ivory surface", hex: "#F3F5F1" },
      { label: "electric lime", hex: "#C6E84B" },
    ],
    fullTokenSet: false,
  },
];

/** The canvas's "Why Mineral wins" rationale (transcribed). */
export const WHY_MINERAL_WINS: readonly string[] = [
  "Semantic teal separates actions from data; cool neutral surfaces " +
    "reduce competing contrast.",
  "IBM Plex Sans gives compact technical labels a consistent rhythm; " +
    "JetBrains Mono preserves familiar molecular strings.",
  "The architecture stays nine-card-first, with Advanced navigation " +
    "remaining optional.",
  "This is a design decision, not a visual refresh.",
];

/** The three numbered design principles under the rationale. */
export const DESIGN_PRINCIPLES: readonly {
  readonly number: string;
  readonly title: string;
  readonly body: string;
}[] = [
  {
    number: "01",
    title: "Scientific clarity",
    body: "Data first. Quiet chrome. Distinct train, validation and test semantics.",
  },
  {
    number: "02",
    title: "Predictable depth",
    body: "Home \u2192 Workspace \u2192 Workbench. Never hide a missing dependency.",
  },
  {
    number: "03",
    title: "Reusable by design",
    body: "One canonical component. State variants. Semantic theme aliases.",
  },
];

/** The canvas's scientific plot contract (transcribed, verbatim). */
export const SCIENTIFIC_PLOT_CONTRACT: readonly string[] = [
  "Okabe\u2013Ito-inspired data colors, separate from UI teal.",
  "Pair color with symbols and line styles.",
  "Minimum 12 px axis labels; 5\u20137 major ticks; horizontal legends; " +
    "unit-bearing axes.",
  "Sequential heatmaps use monotonic lightness; signed values use " +
    "blue\u2013neutral\u2013orange.",
  "Highlight with outline, not color alone.",
];

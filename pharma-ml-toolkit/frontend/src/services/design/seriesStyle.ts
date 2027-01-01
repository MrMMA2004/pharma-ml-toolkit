/**
 * part27 Phase 7 (r593 — the thirty-rounds firing, the chart-language
 * lane) — the shared series-differentiation engine.
 *
 * The Phase-7 contract: "Add chart series differentiation for more
 * than five categories without relying only on hues."  The chart
 * token set is a PAIRED SEVEN-COLOR set on both surfaces (the canvas
 * default and the classic Okabe-Ito CVD class both define
 * ``--chart-1``..``--chart-7``), so a chart with more series than
 * palette entries would previously wrap with a bare ``i % len`` —
 * two curves in the SAME hue, distinguishable by nothing.  This
 * engine makes every series index distinguishable by construction:
 *
 * * color  — ``var(--chart-{(i % 7) + 1})``: the hue cycle, riding
 *   the live palette token (theme- and CVD-class-aware through the
 *   CSS variable, never a frozen hex);
 * * dash   — the four-step line ladder ``solid / dash / dot /
 *   dashdot`` cycling every 7 series: series 0-6 solid, 7-13
 *   dashed, 14-20 dotted, 21-27 dashdotted — so the SECOND time a
 *   hue appears the stroke pattern differs, the third time again;
 * * symbol — the seven marker shapes (circle, square, diamond,
 *   cross, triangle-up, x, triangle-down) tracking the hue index:
 *   the CVD redundancy.  When a viewer's color vision collapses
 *   two hues (deuteranopia merging the blue and the green), the
 *   marker SHAPES still separate the two series on any
 *   marker-bearing trace.
 *
 * The triple (hue, dash, symbol) distinguishes 28 series before any
 * exact repeat — and the dash/symbol pair alone distinguishes 28
 * series with ZERO hue reliance at all (the CVD floor).  Builders of
 * arbitrary-length series lists (the multi-class PR/ROC/calibration
 * curves, the multi-run loss families) must ride this engine instead
 * of their own five-token arrays; a builder with a FIXED, small,
 * semantically-named series set (train vs validation, actual vs
 * predicted) keeps its own explicit pair — the engine is for the
 * open-ended family, not for two named lines.
 *
 * Pure module: no React, no window — the table is a cross-language
 * carrier (the Python twin guard pins the same ladder verbatim).
 */

/** The paired chart-token count both surfaces define (``--chart-1..7``). */
export const SERIES_PALETTE_SIZE = 7 as const;

/**
 * The four-step line ladder.  Plotly's own dash vocabulary; the cycle
 * period is the palette size, so a hue's second appearance ALWAYS
 * lands on a different rung.
 */
export const SERIES_DASH_LADDER = [
  "solid",
  "dash",
  "dot",
  "dashdot",
] as const;

/** The seven marker shapes — the hue-index-tracking CVD redundancy. */
export const SERIES_MARKER_SYMBOLS = [
  "circle",
  "square",
  "diamond",
  "cross",
  "triangle-up",
  "x",
  "triangle-down",
] as const;

/** The chart-token for series ``i`` (the live CSS variable, never a hex). */
export function seriesColor(i: number): string {
  return `var(--chart-${norm(i, SERIES_PALETTE_SIZE) + 1})`;
}

/** The non-negative modulo — the total wrap (negative-safe). */
function norm(i: number, n: number): number {
  return ((i % n) + n) % n;
}

/** The line-dash rung for series ``i`` (cycles every palette period). */
export function seriesDash(i: number): string {
  const rung = SERIES_DASH_LADDER[norm(Math.floor(i / SERIES_PALETTE_SIZE), SERIES_DASH_LADDER.length)];
  return rung ?? "solid"; // unreachable — norm keeps the index in range
}

/** The marker shape for series ``i`` (tracks the hue index — the CVD pair). */
export function seriesMarkerSymbol(i: number): string {
  const symbol = SERIES_MARKER_SYMBOLS[norm(i, SERIES_MARKER_SYMBOLS.length)];
  return symbol ?? "circle"; // unreachable — norm keeps the index in range
}

/** The full differentiation triple for series ``i``. */
export interface SeriesStyle {
  readonly color: string;
  readonly dash: string;
  readonly symbol: string;
}

/** The differentiation triple for series ``i`` (color + dash + symbol). */
export function seriesStyle(i: number): SeriesStyle {
  return {
    color: seriesColor(i),
    dash: seriesDash(i),
    symbol: seriesMarkerSymbol(i),
  };
}

/**
 * The differentiability contract stated for the record (asserted by
 * the twin): every pair of series indices in ``[0, 27)`` differs in
 * at least one axis, and every pair differing ONLY in hue ALSO
 * differs in symbol (the CVD floor — a hue-blind viewer still
 * separates them on marker-bearing traces).
 */
export const SERIES_DIFFERENTIATION_GUARANTEE =
  "28 series: every pair differs on (hue, dash, symbol); " +
  "a hue-only pair still differs on symbol";

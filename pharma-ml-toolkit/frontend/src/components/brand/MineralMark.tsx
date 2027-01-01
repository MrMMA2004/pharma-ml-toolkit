/**
 * part23 Stage D §7.2 — the authoritative brand mark.
 *
 * Geometry extracted verbatim from upload/Design System.svg (the
 * Mineral canvas, the app-shell mockup's brand row — the r405
 * reconciliation corrected the first tracing, which had approximated
 * the mark as bars + diagonals; a full-canvas DOM audit of all 35
 * teal-stroked paths shows the canvas mark is a BOWTIE — two
 * apex-joined triangles, one path, two subpaths):
 *
 *   source (light brand row): M48.64 1222.56 L44.48 1218.92 H52.8
 *   L48.64 1222.56 Z M48.64 1222.56 L44.48 1226.2 H52.8 L48.64
 *   1222.56 Z — stroke #076F73, stroke-width 0.832, round caps/joins
 *   (bounding 8.32 x 7.28; the stroke is exactly 10% of glyph width);
 *   the dark shell renders the identical geometry in #79D9CF; the
 *   icon-grid board carries the same bowtie at 2x (16 x 14, stroke
 *   1.6). No bars, no full-length diagonals, and no other candidate
 *   geometry exists anywhere on the canvas.
 *
 * Below: the same two subpaths normalized to the 24-grid — the source
 * glyph is 8.32 wide × 7.28 tall with the apex at its exact center
 * (3.64 above = 3.64 below), so width→16 / height→14 maps the apex to
 * (12,12) and the bases to x=4..20 at y=5 and y=19; stroke 1.6 = 10%
 * of glyph width, round caps and joins, exactly as the source draws
 * it. The wordmark it sits beside ("PharmaML Studio") is set by the
 * callers.
 *
 * The mark inherits its color through `currentColor`, so the theme's
 * --primary / --primary-foreground flip drives light and dark without
 * a second glyph.
 */
export function MineralMark({
  className,
  title,
}: {
  className?: string;
  /** Accessible name; omit for decorative use (the default is aria-hidden). */
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* the canvas bowtie: top triangle + bottom triangle, apex-joined
          at the glyph's center (the verbatim source's own symmetry) */}
      <path d="M12 12L4 5H20L12 12ZM12 12L4 19H20L12 12Z" />
    </svg>
  );
}

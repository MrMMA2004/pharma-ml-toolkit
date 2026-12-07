# The tracked-SVG token audit (part25 Phase 11 item 64)

## The recorded absence

The authoritative design reference (upload/Design System.svg, the
"Mineral" canvas part23 Stage D sampled every token from) is NOT
tracked in the GitHub tree — no tracked design-system reference
exists. The tokens' provenance stays documented in
docs/QA/PART23_STAGE_D_BASELINE_AND_ACCEPTANCE.md §D.1.1. Nothing
here guesses at a reference; the audit maps what IS tracked.

## The exact asset, re-verified (r439 / REQ-15)

The owner re-supplied the exact reference (`upload/Design System.svg`,
19,899,234 B) on 2026-12-07. It is byte-identical to the part23 provenance record
and now carries a sha256 identity pin:

- bytes: `19,899,234` (pinned 19,899,234)
- sha256: `417bd670d3f86ada600a43e7cda97891e31e468da3307372607b714daeeddb4c`
- extraction cross-check: 49 primitive paint-count claims re-verified against the actual asset (every fill/stroke histogram count recorded in `canvasTokens.ts`)
- histogram parity: the set of hexes actually painted on the canvas equals `CANVAS_HISTOGRAM_HEXES` exactly

The asset remains untracked in the GitHub tree (the recorded
absence above stands); this section pins its identity so any
substitute fails the audit loudly instead of passing silently.

## frontend/public/brand-mark.svg (designed)

structure: 0 gradients, 0 shadow filters, 1 paths, 0 circles, 0 text elements
- `#076f73` -> :root --primary / :root --ring (token)

## frontend/public/favicon.svg (designed)

structure: 0 gradients, 0 shadow filters, 1 paths, 0 circles, 0 text elements
- `#076f73` -> :root --primary / :root --ring (token)

## docs/assets/github-hero.svg (designed)

structure: 2 gradients, 0 shadow filters, 8 paths, 6 circles, 14 text elements
- `#076f73` -> :root --primary / :root --ring (token)
- `#0d1b23` -> .dark --background (token)
- `#14232c` -> :root --foreground / :root --card-foreground / :root --secondary-foreground / .dark --card (token)
- `#263a45` -> .dark --accent / .dark --border / .dark --status-error-bg / .dark --status-warning-bg / .dark --status-success-bg / .dark --status-info-bg (token)
- `#79d9cf` -> .dark --primary / .dark --ring (token)
- `#a9bcc6` -> .dark --muted-foreground (token)
- `#eaf0f2` -> :root --muted / :root --secondary / .dark --foreground / .dark --card-foreground / .dark --secondary-foreground / .dark --accent-foreground (token)

## download/pg152-morgan-bit-legend.svg (program-output)

structure: 0 gradients, 0 shadow filters, 4 paths, 0 circles, 0 text elements
- `#000000` -> exempt (program output: the generating tool's own palette; evidence is never re-colored)
- `#191919` -> exempt (program output: the generating tool's own palette; evidence is never re-colored)
- `#9999e5` -> exempt (program output: the generating tool's own palette; evidence is never re-colored)
- `#e5e5e5` -> exempt (program output: the generating tool's own palette; evidence is never re-colored)
- `#ffffff` -> exempt (program output: the generating tool's own palette; evidence is never re-colored)


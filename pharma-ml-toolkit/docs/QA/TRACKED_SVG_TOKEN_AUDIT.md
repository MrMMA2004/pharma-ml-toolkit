# The tracked-SVG token audit (part25 Phase 11 item 64)

## The recorded absence

The authoritative design reference (upload/Design System.svg, the
"Mineral" canvas part23 Stage D sampled every token from) is NOT
tracked in the GitHub tree — no tracked design-system reference
exists. The tokens' provenance stays documented in
docs/QA/PART23_STAGE_D_BASELINE_AND_ACCEPTANCE.md §D.1.1. Nothing
here guesses at a reference; the audit maps what IS tracked.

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
- `#14232c` -> :root --foreground / :root --card-foreground / :root --secondary-foreground / .dark --card / .dark --destructive-foreground (token)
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


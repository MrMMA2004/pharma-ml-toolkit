# DESIGN — the PharmaML Studio design system (part18 §12.4)

This document is the single reference for the product's visual
language.  It describes what IS (the shipped token set, the Mineral
Design System direction the part11 §10.3 migration established and
part23 Stage D re-derived from the authoritative canvas) and the rules
that keep scientific output readable.  It is authored from the live
token sources — `frontend/src/styles/globals.css` (the React/Tauri
app), `frontend/src/services/design/canvasTokens.ts` (the extraction
registry) and `ui/design_tokens.py` (the legacy GUI's token twin, kept
in lockstep) — not from aspirations.

## 0. The authoritative source and its provenance (r439 / REQ-15)

Every token value below is extracted from `upload/Design System.svg`
— the "Mineral" canvas: 19,899,234 B, viewBox 8900×10012, vector-only,
sha256 `417bd670d3f86ada600a43e7cda97891e31e468da3307372607b714daeeddb4c`
(re-supplied by the owner 2026-12-07 and verified byte-identical to
the part23 §D.1.1 record).  `tools/audit_tracked_svgs.py` re-verifies
the exact asset against the tracked extraction whenever it is present
— all 49 primitive paint-count claims plus the 48-hex histogram set
parity — and fails loudly on any substitute; when it is absent (every
CI machine), the recorded-absence branch stands.  The canvas is NOT
tracked in the GitHub tree; the recorded absence and the identity pin
live in `docs/QA/TRACKED_SVG_TOKEN_AUDIT.md`.

The canvas documents exactly ONE full theme — 01/MINERAL (Selected,
"evidence before decoration"), light and dark.  The 02/SPECTRAL and
03/CATALYST cards are direction documentation (a handful of swatches,
no semantic token set); offering them as themes would invent tokens,
so they are not themes.  The registry keeps their extracted cards in
`canvasTokens.ts` (`DESIGN_DIRECTIONS`) for provenance.

## 1. Color tokens (hex, sampled from the canvas)

### 1.1 The React/Tauri app (Tailwind v4)

| Token | Light | Dark | Role |
|---|---|---|---|
| `--background` | `#F4F7F8` (slate/25) | `#0D1B23` | canvas |
| `--foreground` | `#14232C` (slate/950) | `#EAF0F2` (slate/50) | primary text |
| `--card` / `--card-foreground` | `#FFFFFF` (slate/0) / `#14232C` | `#14232C` / `#EAF0F2` | surface + text |
| `--muted` / `--muted-foreground` | `#EAF0F2` (slate/50) / `#4D6572` (slate/600) | `#1B2C35` (slate/900) / `#A9BCC6` (slate/300) | quiet fills / secondary text |
| `--primary` / `--primary-foreground` | `#076F73` (teal/700) / `#F4F7F8` | `#79D9CF` (teal/250) / `#052A2E` | the teal action colour |
| `--secondary` / `--secondary-foreground` | `#EAF0F2` / `#14232C` | `#1B2C35` / `#EAF0F2` | neutral fills |
| `--accent` / `--accent-foreground` | `#E3F3F1` (teal/50) / `#06494E` (teal/900) | `#263A45` (slate/850) / `#EAF0F2` | tinted fills |
| `--destructive` | `#B33840` (red/700) | `#E56A71`† | errors / destructive actions |
| `--destructive-foreground` | `#FFFFFF` | `#14232C` | text on the destructive fill (r764) |
| `--border` / `--input` | `#CCD8DE` (slate/150) / `#DCE6EB` (slate/100) | `#263A45` / `#1B2C35` | outlines |
| `--ring` | `#076F73` | `#79D9CF` | focus ring |

† the canvas's own dark destructive `#D24952` measures 3.69:1 on the
dark card — below the 4.5:1 text floor — so the shipped token is the
same-red-family `#E56A71` (5.08:1 card / 5.53:1 page / 4.55:1 muted);
the canvas value stays recorded here as provenance.

The Mineral direction is canonical: **teal actions, cool slate
neutrals, no indigo/blue primaries** (the part11 rule; the canvas's
own "data ≠ actions ≠ states" separation).  Direction-card hexes
(`#5048A5` spectral indigo, `#172F43`/`#C6E84B` catalyst) are
documentation swatches, never UI tokens.

### 1.2 The semantic STATE colours (fg on bg pairs, both themes)

| Status | Light fg / bg | Dark fg / bg |
|---|---|---|
| error | `#B33840` / `#FCECEE` | `#FFADB1` / `#263A45` |
| warning | `#805400` / `#FFF4DC` | `#F3CB7A` / `#263A45` |
| success | `#246C48` / `#E8F4EC` | `#8DD6AC` / `#263A45` |
| info | `#2468A0` / `#E9F2FA` | `#99CAEF` / `#263A45` |

States are separate tokens (`--status-*` and `--status-*-bg`) — they
never borrow the data palette, and the data palette never borrows
them.  Contrast is tuned for the accessibility gates (v1.2.204):
body text ≥ 4.5:1 on canvas AND surface; disabled ≥ 3:1; the guards
live in `tests/test_design_system_guards.py`.

All four status pairs pass 4.5:1 on their own soft background in both
themes (r764 guard). Components render state text, chips, panels and
banners with these tokens — raw Tailwind palette utilities such as
`text-red-600` or `bg-amber-50` are not allowed in `frontend/src`
components; a guard test fails on any new one. The destructive fill
takes its own text token `--destructive-foreground` (`#FFFFFF` light,
`#14232C` dark) so a destructive button stays readable in both themes
(r764; the old `text-white` measured 3.17:1 in dark).

## 2. Typography

* Families: **IBM Plex Sans** (UI) + **JetBrains Mono** (molecular
  strings, identifiers, technical labels) — the canvas's own Mineral
  pairing, bundled via `@fontsource` (OFL) and imported in
  `main.tsx`; the system stacks cover only the offline fallback
  window before the woff2 assets resolve.
* `font-mono` renders code, identifiers, model IDs, SMILES and
  scientific result summaries verbatim.
* Scale: Tailwind's default type scale; body text `text-sm` (14px),
  card descriptions `text-xs`, numeric tables `text-xs`–`text-sm`,
  stage titles `text-base` semibold.  Density switches (comfortable
  16px / compact 14px root) ride `html[data-density]`.

## 3. Spacing

The 4px base grid (Tailwind's spacing scale): intra-card gaps
`gap-2`/`gap-3`, control rows `gap-3`, section spacing `mt-8`, card
padding `p-4`–`p-6`.  Cards never mix paddings within one stage; lane
stacks use `space-y-6`.  The canvas's Mineral card: "compact 36 px
controls; 1 px rules" — dense scientific work is the design target,
not a compromise.

## 4. Border radii

`--radius: 0.375rem` (the canvas's "6 px corners"); derived
`--radius-sm = radius − 4px`, `--radius-md = radius − 2px`,
`--radius-lg = radius`.  Controls take `--radius-md`, cards
`--radius-lg`, chips `rounded` (4px).

## 5. Shadows and surface hierarchy

Three levels, all neutral — the app is flat-by-default:

1. **canvas** (`--background`);
2. **card** (`--card`, the workspace surface, 1px `--border`) — the
   `shadow-card` token: `0 1px 3px oklch(0 0 0 / 8%)`;
3. **elevated** (menus/dialogs/popovers/toasts — the legacy twin's
   `#FFFFFF`-on-surface layer) — the `shadow-elevated` token:
   `0 8px 24px oklch(0 0 0 / 14%)`.

The two shadow tokens live in the `@theme inline` block of
`globals.css` (r764), so `shadow-card` and `shadow-elevated` are the
only elevation utilities the primitives use.

## 6. Light / dark theming

Both themes share the same token names (§1.1); the `.dark` class on
the root flips them.  First paint respects `prefers-color-scheme`;
the host toggle is instant (no flash).  The settings panel offers
Light / Dark / System plus the density switch.  Plotly charts re-theme
live through the `PlotlyFigure` MutationObserver on the same class
attribute — charts never carry stale theme colours.

## 7. Chart palettes (data ≠ actions)

The canvas's own `chart/*` family — SEVEN data colors per surface,
with the dark surface carrying its OWN brightened set, not a reuse
(the part23 five-color pin's `#5048A5` was 02/SPECTRAL's indigo
swatch, not a data color — corrected in part26 R08):

| Slot | Light | Dark | Canvas name |
|---|---|---|---|
| `--chart-1` | `#0072B2` | `#69BDE8` | chart/blue (Okabe-Ito blue) |
| `--chart-2` | `#D55E00` | `#F49A6A` | chart/orange (vermillion) |
| `--chart-3` | `#009E73` | `#63D3AC` | chart/green (bluish green) |
| `--chart-4` | `#CC79A7` | `#E4A6CF` | chart/purple (reddish purple) |
| `--chart-5` | `#E69F00` | `#F0CC68` | chart/yellow |
| `--chart-6` | `#56B4E9` | `#56B4E9` | chart/sky (shared — CVD-safe on both) |
| `--chart-7` | `#444444` | `#E1E7EB` | chart/ink (text-adjacent data) |

The settings picker offers exactly the two palettes the canvas
documents: the **canvas paired set** (default; follows the theme) and
the classic **five-color Okabe-Ito lane** (`.charts-cvd` — the same
five hexes on both surfaces: blue `#0072B2`, orange `#E69F00`, green
`#009E73`, purple `#CC79A7`, sky `#56B4E9`; plus yellow-dark/ink
carried so six/seven-trace charts stay distinct).  Nothing else is
invented; data traces never borrow the action teal, and the guard
pins registry ↔ carrier parity (`test_design_system_guards.py`).

## 8. Motion principles

* Motion is decoration, never information: transitions exist for
  focus/expansion feedback (150–200ms, ease-out).
* `prefers-reduced-motion: reduce` collapses every animation and
  transition to ~0ms — a hard, global contract.
* No WebGL/WebGPU decorative layers, no heavy background video, no
  second animation engine (Motion is the sanctioned engine class if
  richer transitions are ever introduced; no Anime.js alongside it).

## 9. Responsive breakpoints

Mobile-first Tailwind prefixes (`sm` 640, `md` 768, `lg` 1024,
`xl` 1280).  The desktop app's minimum ergonomic target is ~1024px;
the lanes wrap (`flex-wrap`) rather than clip.  Touch targets stay
≥44px on touch-capable hosts.  Long tables and lists scroll inside
bounded containers (`max-h` + overflow) — the page never grows
unbounded.

## 10. Accessibility requirements

* Semantic landmarks (`main`/`nav`/`section`) and labelled controls
  (`<label>` wrapping or `aria-labelledby`); every interactive icon
  is `aria-hidden` with a text label sibling.
* Errors surface through `role="alert"` paragraphs; status text is
  text (colour never the only signal).
* Focus rings (`--ring`) never removed; keyboard order follows DOM
  order; the global `*:focus-visible` baseline backstops anything
  that forgot its own ring.
* Contrast gates: body text ≥ 4.5:1, large text/UI ≥ 3:1 (the
  v1.2.204 tuning, §1.2).

## 11. Scientific data-visualization rules

1. **Data dominates**: a result view's space goes to the table/plot,
   not to illustration; empty-state art is allowed only where no
   data exists yet.
2. **Honest axes**: scientific units on every axis title; legends name
   series exactly; sampling/truncation always labelled (the existing
   bounded-preview conventions: "preview rows", "top-N features").
3. **One engine**: Plotly is the interactive chart engine — no second
   chart library without a demonstrated need.
4. **Never fabricated**: synthetic/demo results carry their labels
   wherever they render; degenerate statistical answers (`n/a`, null
   metrics) print as their own states, never as 0.
5. **Colourblind lane**: the canvas paired set is CVD-safe by design
   and the classic Okabe-Ito lane is one toggle away, both
   theme-stable.
6. **Export parity**: PNG/SVG/PDF exports come from the same figure
   the screen shows.

## 12. The legacy GUI twin

`ui/design_tokens.py` keeps the retired PySide6 GUI's QSS on the same
semantic values (see `DESIGN_SYSTEM_MIGRATION.md`).  It is
maintenance-only: the quarantined legacy surface (part18 §10) adopts
no new design features — new UI work happens in the React/Tauri app
only.

## 12. The chart-language contract (part27 Phase 7 residual — r593-r598)

The Phase-7 requirement "Add chart series differentiation for more
than five categories without relying only on hues" is now an engine:
`frontend/src/services/design/seriesStyle.ts` (the cross-language
carrier — the Python twin guards pin the same table).  The open-ended
multi-series families (the multi-class PR/ROC curves) ride the
seven-token hue cycle with the four-step dash ladder engaging exactly
at the palette period and the seven marker symbols tracking the hue
index (the CVD redundancy) — 28 series pairwise distinguishable, a
hue-collapsed pair always separated by dash or symbol.  The
contrast/CVD guards (`tests/test_chart_contrast.py`,
`tests/test_chart_cvd_separability.py`) measure every token against
its real surface: the dark set holds WCAG 1.4.11 3:1 whole; the light
canvas set carries three below-bar tokens pinned at their measured
values (the canvas's own authority — inventing darker hexes is the
exact fabrication class this file forbids); the classic Okabe-Ito
CVD class keeps its documented identity with its measured record.
The legacy twin (`legacy/ui/design_tokens.py`) rides the same
lockstep (the r598 truing: the dark sky returned to the canvas's
shared `#56B4E9` from the drifted mint companion; the marker
discipline moved to the honest collapsed pair — the blue companion
vs the shared sky).

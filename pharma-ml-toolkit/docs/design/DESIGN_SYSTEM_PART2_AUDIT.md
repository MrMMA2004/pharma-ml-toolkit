# Design System part2 — Delta Audit and Incremental Application (part28, 2026-12-16)

Source: `upload/Design System part2.zip` (100,104,413 B) — three SVG reference
boards, all text converted to vector outlines (zero `<text>` nodes; every
"quoted phrase" below was recovered from rendered views, so transcriptions
are high-confidence readings, not byte-exact literals).

**Storage decision (§6.5 of the brief)**: the ~102 MB of uncompressed SVGs
are **not committed** — not to regular history, not via LFS. The checked-in
carrier is this document plus the palette extraction table (§2) and the
code changes justified below. The rendered previews (`/tmp/design-part2/render/`)
are session-local evidence and are not committed either (the screenshot-flood
rule); the after-fix app captures are referenced by filename in the
worklog entry.

## 1. Board-by-board synopsis

### Board 1 — `Design System part2(1).svg` (19,897,771 B, viewBox 8900×10012)

A five-column foundations sheet: the hero ("a cleaner path from molecules
to evidence" class headline), the type specimens (a Plex-class sans with a
mono companion), an opacity/layer ramp, a ~24-icon line set, the semantic
swatch matrix ("printable palette: stable swatches for semantic roles"),
component state rows duplicated as light/dark pairs (buttons, inputs with
focus rings, cards, badges, toggles, stage strips), and the monospaced
structured-token export panel. Migration-vocabulary notes: "one vocabulary,
incremental migration", "dark migrates in stages", "relations are not a fix-all".

**Relationship to part 1**: byte-nearly-identical to the part-1 board the
repo already extracted (19,899,234 B, same viewBox). The fill histogram
matches `canvasTokens.ts` primitive-for-primitive (see §2) — board 1
**re-ships the part-1 foundations with no material delta**. The existing
token extraction remains authoritative; nothing to re-derive.

### Board 2 — `Design System part2(2).svg` (32,290,229 B, viewBox 11270×9740)

A full-screen workflow catalog for a sibling product family (quant/AI
research screens): ~50 page templates, a left sidebar nav rail with active
teal items, a per-screen "+ New entity" primary action in the header,
KPI stat cards with ▲/▼ delta chips (teal/orange), dense sortable tables
with teal edit-links, dropdown menus in paired light/dark, a "Controls &
fields" specimen group, an explicit chart gallery panel ("visual/graphics
system"), and the teal ramp token strip. Pattern-level guidance for
workspaces — not PharmaML screens themselves.

### Board 3 — `Design System part2(3).svg` (50,299,413 B, viewBox 6060×19020)

**The PharmaML-specific board**: a tall gallery pairing every chart type
as light/dark twins (line with dashed variants, scatter+trend, grouped
bars, histogram+curve, box plots, sequential AND diverging heatmaps,
confusion matrices with value labels, ROC/PR curves with reference
diagonals, calibration scatters with confidence envelopes, learning
curves, residual plots, feature-importance horizontal bars, t-SNE
clusters, sensitivity small-multiples, pairwise scatter matrices, stacked
areas), followed by eight dialog specimens in both themes (Import dataset,
Export results, Cancel job, Error details, Advanced parameters, Dependency
details, Confirm keywords, Validate report — the last with inline red field
errors), then the full application screens for the actual workspaces
(Datasets, Machine Learning, Deep Learning, Generative AI, Molecular
Docking, PK/PD, Molecular Dynamics, Visualization, Data Explorer, Job
Center, Job details, Settings/Appearance — home grid + feature pages, both
themes, results screens with honest uncertainty KPIs of the "0.852 ± 0.034"
form).

Written principles recovered from the render: **"Organize complexity, do
not hide it"**; dark-mode note — **dark surfaces are not simply inverted
(background lifted so edges read correctly; highlight tones adjusted)**;
**"Desktop behavior, not mobile styling"** (dense data UIs target desktop);
near the scatter charts — pair shape/dash differentiation with color
(color-blind-safe encoding); card anatomy — 6–8 px corners, 1 px hairline
borders.

## 2. Palette extraction (fill histogram, all three boards)

The whole-archive histogram reproduces the part-1 families exactly:

| Family | Hexes (count across boards) |
|---|---|
| Slate neutrals | `#14232C`(2133) `#1B2C35`(161) `#263a45`(30) `#0D1B23`(23) `#4D6572`(2089) `#697f8a`(194) `#A9BCC6`(1070) `#CCD8DE`(241) `#DCE6EB`(686) `#EAF0F2`(433) `#F4F7F8`(131) `#F5F5F5`(3) |
| Teal actions | `#076f73`(562) `#06494e`(21) `#05565b`(2) `#79d9cf`(255) `#a0e9df`(3) `#e3f3f1`(94) |
| Status | red `#b33840`(89)/`#ffadb1`(83)/`#fcecee`(1); green `#246c48`(7); amber `#805400`(10)/`#f3cb7a`(4); blue `#2468a0`(1) |
| Chart data (Okabe–Ito) | `#0072b2`(584) `#d55e00`(297) `#009e73`(2) `#cc79a7`(2) `#56b4e9`(8) `#69bde8`(799) `#f49a6a`(203) `#5048a5`(2) `#f3cb7a` |
| Direction cards | `#5048a5`, `#172f43`(2) |

Every hex the boards paint already exists in `canvasTokens.ts`
(`CANVAS_HISTOGRAM_HEXES` + the chart-dark siblings). **The palette delta
is zero** — the existing implementation's tokens are the part2 tokens.

## 3. Delta matrix (board principle → existing implementation → verdict)

| # | Reference principle (board) | Existing implementation | Gap observed | Disposition |
|---|---|---|---|---|
| D-1 | Semantic teal separates actions from data; Okabe–Ito data family separate (b1/b3) | `globals.css` `--primary #076F73` + `--chart-1..7` Okabe–Ito; `canvasTokens.ts` documents the separation | none | **no change** |
| D-2 | Dark surfaces are not simply inverted; lifted ground + adjusted highlights (b3) | `.dark { --background #0D1B23; --card #14232C; --primary #79D9CF }` — the exact lifted ramp | none | **no change** |
| D-3 | Pair color with dash + shape for CVD safety (b3) | `seriesStyle.ts` — the hue+dash+symbol engine, 28-series guarantee, Python twin guard | none | **no change** |
| D-4 | Paired light/dark chart palettes (b3) | light `--chart-*` + the separate dark set (`#69BDE8` family) in `.dark` | none | **no change** |
| D-5 | "Minimum 12 px axis labels; unit-bearing axes" (b1 token export → `SCIENTIFIC_PLOT_CONTRACT`) | `PlotlyFigure.tsx` themed `titlefont` inherited the layout's **11 px** | **real violation of the app's own documented contract** | **FIXED** — `titlefont { size: 12 }` on both axes + regression test (`PlotlyFigure.test.tsx`, 9/9 green) |
| D-6 | Horizontal legends below charts (b1/b3) | default `legend { orientation: "h", y: -0.16 }` | none | **no change** |
| D-7 | 6 px corners, 1 px hairline borders (b1/b3) | `--radius: 0.375rem` ("6 px corners"), 1 px rules per the Mineral direction | none | **no change** |
| D-8 | Status semantics distinct from data (b1/b3) | `--status-*` fg/bg pairs, separate from `--chart-*` | none | **no change** |
| D-9 | Dialogs with inline error states (b3) | the app's dialog family carries the error lane (Validate-report class) | none observed at this pass | **no change** |
| D-10 | Honest uncertainty display "0.852 ± 0.034" (b3) | the results/KPI lanes carry ± columns and honest nulls (pinned by existing tests) | none | **no change** |
| D-11 | "Desktop behavior, not mobile styling" — all nav destinations visible on desktop (b3) | root app header: title(294) + nav(712) + wide search cluster(234) + gaps = 1272 px against the 1232 px container the `max-w-7xl` caps — **the "Download" pill clipped at every desktop width** | **real layout defect** (caught by the rendered-gate; DOM-measured) | **FIXED** — the header carries the compact palette trigger (icon/⌘K opens the same palette), all five pills fit (nav 822/822, DOM-verified); nav gains `md:min-w-0 md:flex-1` so it owns the row's remaining space |
| D-12 | Header search affordance (b2 shows wide pills on full screens) | the compact trigger preserves the affordance (icon + ⌘K); the palette is unchanged | accepted trade — the row physically cannot hold the wide box (D-11 math) | **accepted** (documented) |
| D-13 | Dark mode complete, no light-only patches (b1/b3) | rendered-gate dark capture: consistent tokens, legible text, visible borders | none | **no change** (verified) |
| D-14 | Empty/loading/error/partial/success states never faked (b3 dialogs; `frontend-design-direction` contract) | `PlotlyFigure` empty hint + loading + failure lanes; the workspaces' honest-null cards | none | **no change** |

## 4. Verification gate (§6.4 of the brief)

- Baseline captures before changes: light-1440 (pre), light-390.
- After-fix captures: light-1440 (DOM-verified `allFit: true`, `navNeed=navHas=822`),
  dark-1440 (VLM: PASS on both five-label visibility and theme consistency),
  390 narrow (captured; the mobile pattern — title row + scrollable pills — unchanged).
- Console errors during the render pass: none reported by the browser error lane.
- The chart-contract regression pin rides the vitest suite
  (`PlotlyFigure.test.tsx` — 9/9 green after the change).
- Viewports exercised: 1440×900 and 390×844 (the contract's representative
  pair; the desktop-first target per board 3).

## 5. What was deliberately NOT changed

- No redesign, no new dependency, no renderer change (Plotly stays), no
  token renames, no workspace-ID/page-ID churn — the brief's preservation
  rules.
- The B2 screen-pattern catalog (sidebar rails, "+ New entity" header CTAs,
  KPI delta chips) is pattern-level inspiration only; the app's established
  chrome already has its equivalents (workspace shell + stage strips), and
  no evidence-backed gap was found to justify transplanting them.
- The 24-icon line set and the structured token export panel of board 1 are
  informational carriers already reflected in `canvasTokens.ts`.

# Task 4-b-2 — implementation agent (part23 PHASE 5.2 chart repair + PHASE 5.3 point inspection, ML + DL)

Round R404, task ID 4-b-2. Repo: `/home/z/my-project/pharma-ml-toolkit` (React + TS
frontend in `frontend/`, vitest, `cd frontend && bun run typecheck`). Ownership:
`frontend/src/features/ml/*` + `frontend/src/features/dl/*` only (pages + their
`__tests__`). Agents 4-c (PlotlyFigure/evaluation/LossCurveChart) and 4-b-1
(docking/md/generative) own everything else — untouched by me.

## Interrupted-launch recovery

`git status` showed a partially-applied prior attempt of THIS task already across
my owned files. I audited it site-by-site against the mission (schema claims
re-verified from `services/ml/client.ts` + `services/dl/client.ts`), found it
structurally complete (the apparent `per_targetrResidualTarget` / `atrix`
"corruption" in diff output was a terminal ANSI artifact — `git show HEAD:` +
grep proved both blobs clean; typecheck was already green), then completed the
two genuine gaps it left (see "Repairs this session") and re-proved the suite.
No duplicated work; nothing outside ownership touched.

## SITE 1 — MLPage.tsx (charts added, response fields, trace types)

a. **Multiresponse target_correlation_matrix → `MrCorrelationHeatmap`** (new
   component ~9124, rendered above the kept table ~7519). One `heatmap` trace:
   `z` = the matrix rows (`matrix[row][col]`, null-safe), `x`/`y` = the target
   names (`Object.keys`), `hovertemplate "target %{y} × %{x}: r = %{z}"`,
   colorscale `[var(--chart-3), neutral-grey, var(--chart-1)]` pinned
   zmin/zmax ±1. Cell click rides the heatmap `[row, col]` `pointNumber` through
   the §5.3 contract → detail line `target A × target B: r = X` (+ Clear button,
   aria-live), out-of-range pairs ignored, selection reset on new matrix
   identity. Table kept alongside.

b. **Drift PSI → horizontal bar chart** (`buildDriftPsiTraces`, ~5109, above the
   kept verdict table). One `bar` trace `orientation:"h"`: `y`=feature,
   `x`=psi, `customdata`=[feature, psi, ks_statistic|"—", ks_pvalue|"—",
   verdict] + hovertemplate (psi/KS/p/verdict), marker color by verdict
   (`var(--chart-3)` shifted / `var(--chart-2)` moderate / `var(--chart-1)`
   stable). Ascending sort = worst PSI drawn at the top. Honest empty state =
   the existing no-shared-numeric-features note (chart not rendered; asserted in
   test).

c. **Conformal regression → interval plot** (~6914, tables kept). Schema
   (`ConformalIntervalRow`) carries per-row `{prediction, lower, upper}` but NO
   actual → rendered `buildConformalIntervalTraces`: prediction `scatter`
   markers over the test-row index with `customdata` [i, lower, prediction,
   upper] + hovertemplate, plus lower/upper dashed `scatter` lines
   (`interactive: false` — bounds are decoration). Honest note under the chart:
   no per-row actual labels → no actual points drawn; `intervals === null`
   renders the honest "no interval plot possible" line. Classification lane:
   honest note that label sets are categorical — no numeric lower/upper per row,
   so no interval plot exists (sets are not fabricated into one).

d. **Train-split block → carve-sizes bar chart** (~4246). `TrainSplitBlock`
   carries split sizes (`sides.train.rows` / `sides.heldout.rows`, `n_rows`,
   `strategy`) but NO class distribution (`TrainSplitSide` = `{rows}` only) →
   small `bar` trace, x=["train","held-out"], y=[rows], customdata
   [strategy, "N% of M rows"] + hovertemplate, colors var(--chart-1)/
   var(--chart-4). Legacy results without a split block render no chart
   (asserted).

e. **Point inspection on the existing scatters**: `ADQueryScatter` — customdata
   extended to [name, ad-verdict, uncertainty, reliability, knn_distance,
   predicted, prediction_sd] on BOTH the domain and the §24.2.C sd traces;
   shared `onPointSelect` compound detail panel under the section ("name ·
   verdict · kNN distance X · predicted Y · prediction sd Z"), reset on new
   frame. `WilliamsScatter` — training rows customdata [name, verdict, leverage,
   std_residual, "std residual"], anonymous query rows ["query row i", verdict,
   leverage, predicted, "predicted"] (the schema's `WilliamsTestRow` carries no
   names — the index is the honest identity), one shared detail panel, reset on
   new analysis. Multiresponse residual `scattergl` — customdata [test-row
   index, actual, predicted, residual] + hovertemplate (the residual block
   carries no row names; index is the honest identity), y=x line
   `interactive: false`. RSM `contour` — hovertemplate names factor_y x, factor_x
   y and the modelled z.

## SITE 2 — DLPage.tsx

a. **Tune results → `TuneTrialsChart`** (~851 new component, rendered after the
   kept best_params text, before the kept trial table). `scatter` markers
   x=trial.number, y=trial.value (the study's own smaller-is-better objective),
   customdata [number, JSON.stringify(params)] + hovertemplate; the argmin
   trial(s) marked by a second `scatter` diamond trace ("best trial").
   `onPointSelect` → "trial N · objective X · params {...}" detail line, reset on
   new report identity.

b. **Autoencoder latent scatter** — `buildLatentTraces` customdata
   [row index, reconstructionErrors[i]] + hovertemplate on both the rows trace
   and the top-outliers trace; new `AeLatentScatter` wrapper renders it with
   `onPointSelect` → "latent point i · reconstruction error X" detail line,
   reset on a new encode answer. (topOutliers still drives the outlier split;
   the per-row error comes from the response's own aligned
   `reconstructionErrors` array.)

c. **GNN explain** (optional item — was natural): sized-edge markers customdata
   [edge index, src, dst, score, top flag]; edges/nodes decoration traces
   `interactive: false`; click → "edge i (a→b): importance X · top edge" detail
   line per graph row, reset on a new explained graph.

## Repairs this session (beyond the interrupted attempt)

1. Pinned the multiresponse residual scattergl colors to app tokens — the
   markers had no explicit color (plotly default #1f77b4 blue) and the y=x line
   none: now `marker {size 5, color var(--chart-1)}` and the reference line
   `{color var(--chart-5), width 1, dash dot}` (the ParityChart convention).
2. MultiresponseLane test extended: locks both pinned colors, and a NEW
   reset assertion — after a cell-click detail lands, a second train answer
   (new matrix identity, r=0.5) re-renders the heatmap and the stale
   "target response_a × target response_b: r = 0.46" detail is gone.

## Tests (all assert real trace content, not smoke)

Upgraded from the bare plotly-stub to the ariaLabel-keyed props probe (with
per-trace select buttons firing the full §5.3 payload where a panel exists):
- `ml/__tests__/TrainSplitLane` — carve bar type/x/y/customdata/hovertemplate +
  no-chart-on-legacy-result.
- `ml/__tests__/DriftLane` — h-bar orientation/x/y/customdata (feature, psi, ks,
  ks p, verdict)/verdict colors + no-chart-on-empty.
- `ml/__tests__/ConformalLane` — 3 traces: markers x=[0..3], y=predictions,
  customdata rows [i, lower, prediction, upper], hovertemplate; bound traces
  y-arrays + dash + `interactive:false`; honest no-actual note.
- `ml/__tests__/MultiresponseLane` — heatmap x/y/z (the real 3×3 matrix),
  zmin/zmax, hovertemplate; heatmap [row,col] click → detail line; scattergl
  x/y/customdata/hovertemplate + reference-line opt-out + colors + the new
  second-train reset.
- `ml/__tests__/RsmLane` — contour type/x/y/z + the three-part hovertemplate.
- `ml/__tests__/AdWilliamsScatterLane` — NEW file: AD domain + sd traces'
  customdata (7-slot compound identity), Williams training + query customdata
  (anonymous "query row i" identity), click → detail lines on all three charts.
- `dl/__tests__/TuneLane` — trials x/y/customdata ([number, params-string]),
  best-trial diamond trace, click → detail line.
- `dl/__tests__/CnnAutoencoderLane` — latent rows/outliers x/y/customdata
  ([index, error]), hovertemplate, click → detail line.
- `dl/__tests__/GnnExplainLane` — 3 traces, decoration `interactive:false`,
  edge customdata, click → "edge 0 (0→1): importance 0.9000 · top edge".

## Verification

- `cd frontend && bunx vitest run` → **103 files / 735 tests passed** (baseline
  held: my net additions ride inside existing test files + one new lane file,
  matching the mission's stated 103/735 baseline which already included the
  interrupted attempt's tests).
- `cd frontend && bun run typecheck` → clean (`tsc --noEmit`, zero errors).

## Honest deviations

1. Mission sketched the residual scattergl customdata as `[name, actual,
   predicted, residual]` — `MultiresponseResidualBlock` carries no row names;
   the test-row INDEX is the per-point identity (documented in the trace
   comment and asserted in the test).
2. Williams query rows: `WilliamsTestRow` = {leverage, inside, predicted} — no
   names; "query row i" (the row's own index into the test frame) is the
   identity in customdata/hover/panel.
3. Conformal: the schema carries per-row lower/prediction/upper but NO actual —
   the interval plot is rendered from what exists (points + dashed bounds) with
   the explicit no-actuals note, rather than declining the chart entirely (the
   mission's "if it lacks per-row arrays" branch does not apply — arrays exist).
4. Train-split: split sizes ARE carried → chart drawn; class distribution is
   NOT carried (`TrainSplitSide` = {rows}) → none fabricated, no extra note
   needed beyond the schema-honest chart.
5. AD/Williams detail panels sit under the whole section (one shared panel for
   the domain + sd charts / the (a)+(b) grid) rather than one per chart — the
   mission's "a compound detail panel under the chart" is satisfied by the
   shared panel directly under the charts it serves.

## For later agents

- The §5.3 identity resets in these pages are all identity-keyed `useEffect`s
  on the response object/array — a lane re-run that keeps the SAME object
  identity would not reset (no lane does).
- `asNumberOrNull` is duplicated in MLPage and DLPage (module-local, lowercase
  factual helpers) — kept per-file since the pages are independently owned.

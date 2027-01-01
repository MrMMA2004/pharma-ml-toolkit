# Task 4-c — implementation agent (part23 PHASE 5.3: interactive point inspection)

Round R404, task ID 4-c. Repo: `/home/z/my-project/pharma-ml-toolkit` (React + TS frontend in
`frontend/`, vitest, `cd frontend && bun run typecheck`).

## Summary

Extended the common chart interaction contract (`PlotlyFigure`) and the whole evaluation
family + `LossCurveChart` to the part23 §5.3 interactive point-inspection contract: every
click hands back the point's own stable identity (customdata / trace identity / heatmap
[row, col] pair), reference/decoration traces opt out via `interactive: false`, every chart
family answers a click with a real detail readout, and no stale selection survives a new
result (per-chart data-identity resets + the rows-identity reset inside `EvaluationCharts`).

Note for the record: an earlier interrupted run of this same task had already laid down most
of the diff; this session performed the full audit against the mission (every bullet, both
the backend alignment claim and the schema claims re-verified from source), fixed nothing
further (the audit found no gaps), and re-proved the suite + typecheck green. Details and
deviations below are the authoritative state.

## Files touched (all within task 4-c ownership)

- `frontend/src/components/charts/PlotlyFigure.tsx` — the contract extension:
  - `PlotTrace.interactive?: boolean` (absent = interactive).
  - `PlotPoint` extended: `pointNumber: number | readonly number[] | null` (heatmap
    `[row, col]` passthrough), `curveNumber: number | null`, `traceName: string | null`
    (nullable because a plotly event may carry no curveNumber — never a fabricated trace).
  - One shared `extractPoint` for BOTH lanes: §22.5 customdata identity + trace identity +
    the interactive:false drop (a reference-line click never reaches any callback).
  - `onPointHover?: (point: PlotPoint) => void` wired to `plotly_hover` (same payload, same
    filtering), handler stored in a ref like `onPointSelect` (closure churn never remounts
    the plot); `plotly_hover` also removed on cleanup.
  - Module doc comment documents the extended contract.
- `frontend/src/components/charts/__tests__/PlotlyFigure.test.tsx` — 5 → 8 tests: §22.5
  payload now asserts curveNumber + traceName (customdata `smiles:"CCCC"` point 2 intact);
  interactive:false click dropped; plotly_hover fires the same payload and applies the same
  filter; heatmap `[row, col]` pointNumber passes through verbatim (pointIndex null).
- `frontend/src/components/evaluation/ParityChart.tsx` — `interactive: false` on the y=x
  reference trace + belt-and-suspenders rejection in the select handler
  (`traceName === "y = x" || curveNumber === 1`) before the bounds check.
- `frontend/src/components/evaluation/EvaluationCharts.tsx` — selection reset to null on
  evaluation-rows identity change (useEffect on `evaluation?.rows`), INSIDE this component
  so it holds regardless of page wiring; passes `probabilities` + `rowIndex` into the
  inspector.
- `frontend/src/components/evaluation/EvalRowInspector.tsx` — class probabilities from the
  response-level `ProbabilitiesBlock` (positionally aligned with evaluation rows — verified
  in `src/pharmaml/api/routes/ml.py`: evaluation.rows and probabilities.rows are both built
  over the same first-rows range of the same X); hidden when absent; no fields displayed
  that do not exist in `EvaluationRow` (dataset row id / compound id are NOT in the schema).
- `frontend/src/components/evaluation/ConfusionChart.tsx` — heatmap cell click → class-pair
  panel: `actual <label> → predicted <label>: N samples (P% of row)` + up to 8 example row
  names; honest real-zero line for empty cells; raw counts stay the source of truth in both
  display modes; selection reset on new rows; out-of-range pairs ignored.
- `frontend/src/components/evaluation/RocCurveChart.tsx` / `PrCurveChart.tsx` — click →
  threshold detail line from the point's own customdata (label/threshold/FPR/TPR/AUC and
  label/precision/recall/threshold/AP/prevalence); chance diagonal + prevalence baselines
  `interactive: false`; reset on new curves; malformed customdata ignored.
- `frontend/src/components/evaluation/QqPlotChart.tsx` / `CalibrationChart.tsx` /
  `ResidualHistogramChart.tsx` — click → "theoretical t vs empirical e (point i of n)" /
  "bin mean-predicted p vs observed o (count c)" / "bin [lo, hi): count"; reference lines
  non-interactive; reset on data change; honest no-metadata handling.
- `frontend/src/components/training/LossCurveChart.tsx` — click → "epoch N · train loss X ·
  val loss Y" (+ "best validation loss so far" note when val_loss === the envelope's own
  best_val); reset on new telemetry set.
- `frontend/src/components/training/__tests__/LossCurveChart.test.tsx` — NEW, first
  dedicated test: trace construction (2 scatter lines, names, epoch customdata, null-loss
  epoch skipped), <2-points honest empty state, click detail (plain, best-val, missing-val
  "—"), reset on new telemetry. Mirrors the PlotlyFigure-stub convention (probe fires the
  full §5.3 payload per trace/point).

## How the confusion click maps cells

Plotly heatmap clicks deliver `pointNumber` as `[row, col]` (row indexes the y axis =
actual class, col the x axis = predicted class — the same orientation as `z`).
`PlotlyFigure` passes the pair through verbatim; `ConfusionChart` validates it (two
integers in range), maps through its own `classes` array (sorted labels derived from the
rows), reads the count from the internally tallied raw matrix `counts[row][col]` (the same
matrix the heatmap renders in raw mode; the normalized display never replaces it), computes
the share against the actual-class row total, and lists up to 8 example row names where
`actual === classes[row] && predicted === classes[col]`.

## Verification

- `cd frontend && bunx vitest run` → 99 files / **717 tests passed** (all green; includes
  other agents' concurrent features/datasets + features/visualization changes — their
  deleted/added files offset my +19 net new tests to the same 717 total). My three owned
  files: PlotlyFigure 8, EvaluationCharts 20 (was 10), LossCurveChart 6 (new) = 34.
- `cd frontend && bun run typecheck` → clean (`tsc --noEmit`, zero errors).
- Backend alignment claim verified from `src/pharmaml/api/routes/ml.py` (evaluation.rows and
  probabilities.rows are both built over the first rows of the same dataset/predict pass).

## Honest deviations

1. `PlotPoint.curveNumber` is `number | null` (not the bare `number` the mission sketched):
   a plotly event can omit curveNumber; null is the honest read, never a fabricated trace
   (asserted in the §22.5 test).
2. `ConfusionChart.rows` stays REQUIRED (mission said "optional"): the part21 signature
   already takes `rows` and derives labels + matrix from it, so a rows-less render has no
   matrix to click at all; the honest no-row-detail state is expressed as the count-0
   "real zero, not a missing value" line, and the empty-rows case renders the honest empty
   hint. The only caller (EvaluationCharts) always passes rows and renders the chart only
   when rows.length > 0.
3. No evaluation chart consumes `onPointHover` yet — the mission wires the app-level hover
   lane (done in PlotlyFigure, filtered identically to clicks) but prescribes click detail
   panels for the chart families; native `hovertemplate` tooltips (customdata-driven,
   meaningful sample info) remain the default compact hover readout everywhere.

## For later agents

- Feature pages (MLPage/DLPage) consume `EvaluationCharts`/`LossCurveChart` with unchanged
  props — no wiring needed on your side; the resets live inside the components.
- `PlotTrace.interactive: false` is the opt-out for any reference/decoration trace you add
  (chance lines, baselines, guides) so its points never reach onPointSelect/onPointHover.
- Heatmap-style traces: read `point.pointNumber` as the `[row, col]` pair; `pointIndex` is
  null there (the scalar lane is cartesian-only).

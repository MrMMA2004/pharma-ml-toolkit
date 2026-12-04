# Part23 §5.2 — Workflow-by-Workflow Chart Integration Matrix

**Directive**: MASTER_PROMPT part23, Phase 5.2 — *"Create a workflow-by-workflow chart
integration matrix listing: Chart name. Backend calculation. API route. Response schema.
Frontend transformation. Plotly trace type. Expected number of points/traces. Test.
Screenshot/evidence."*

**How this matrix was built**: every row was written from the source of the three
involved lanes (backend route → response schema → frontend component), not from chart
titles or `PlotlyFigure` imports — the directive's own prohibition. The trace types and
expected counts are what the components actually construct; the tests are the vitest /
pytest files that assert the trace arrays (the capture-probe convention: the stubbed
`PlotlyFigure` records the real trace arrays, the probe fires the real interaction
payloads), and the parity tests anchor route/client/page/component drift.

**Columns**: Chart · Backend calculation · API route · Response schema · Frontend
transformation · Plotly trace type · Expected points/traces · Test · Evidence.

**Evidence status**: the component-level tests assert the actual trace arrays from the
real payloads (mocked only at the network boundary). The browser-rendered screenshot
evidence for the representative lanes was captured in the r404 round (Stage C browser
acceptance, `docs/gui/screenshots/r404-*.png`); lanes marked "component test" carry the
trace-array test as their primary evidence with the browser pass over the shared
`PlotlyFigure` renderer.

---

## 1. Datasets workflow (`features/datasets/DatasetsPage.tsx`)

| Chart | Backend calculation | API route | Response schema | Frontend transformation | Plotly trace type | Expected points/traces | Test | Evidence |
|---|---|---|---|---|---|---|---|---|
| Split side sizes + class balance | split executor's own side rows + `target_balance` | `POST /api/v1/datasets/{id}/split` | `SplitReport` | side names → x, `rows` → y; per-class balance labels → grouped series | `bar` (grouped, `barmode: "group"`) | 1 bar per split side (+1 per class label per side carrying a balance) | `DatasetsPage.test.tsx` | component test |
| Descriptor missing cells | descriptor computation's own per-column missing summary | descriptor lane of the dataset create/statistic routes | descriptor stats stats block | column names → y, missing counts → x (horizontal); customdata `[name, count, rowCount]` | `bar` with `orientation: "h"` | ≤ `MISSING_CHART_MAX_COLUMNS` worst columns; zero columns → the honest empty hint, no trace | `DatasetsPage.test.tsx` | component test |
| Column histogram | backend-computed bins (centers + counts — never client-binned) | `GET /api/v1/datasets/{id}/column/{column}` | column stats block | `centers` → x, `counts` → y verbatim; length mismatch → no trace, honest state | `bar` | 1 bar per backend bin (centers.length === counts.length enforced) | `DatasetsPage.test.tsx` | component test |
| Chemistry figures (descriptor-distributions / similarity-heatmap / table-comparison) | `viz/chem_plots.py` renders the figure server-side | `POST /api/v1/visualization/chem` | `ChemFigureResponse` + artifact digest | **not a Plotly chart** — the server-rendered PNG/SVG artifact renders under the digest contract; bounds asserted pre-flight (`assertChemFigureBounds`) | server-rendered image artifact | one artifact per request; the three dataset-owning kinds (§5.1: relocated from the Visualization workspace — no duplicate chips) | `tests/test_frontend_viz_chem_families.py` (4-lane parity) + `DatasetsPage.test.tsx` | parity test |

## 2. Machine Learning workflow (`features/ml/MLPage.tsx` + `components/evaluation/*`)

The seven evaluation charts render from the train response's own evaluation rows
(`enrich_evaluation_block`); every chart resets its selection when the rows identity
changes (§5.3 no-stale-selection rule) and reference traces carry `interactive: false`.

| Chart | Backend calculation | API route | Response schema | Frontend transformation | Plotly trace type | Expected points/traces | Test | Evidence |
|---|---|---|---|---|---|---|---|---|
| Confusion matrix | raw count matrix tallied from the evaluation rows (sorted class labels) | `POST /api/v1/ml/train` (evaluation block) | `EvaluationRow[]` | rows tallied client-side from `actual`/`predicted` pairs; z = raw counts in both display modes | `heatmap` | `len(classes)` × `len(classes)` cells; customdata `[actual, predicted, count]` per cell; cell click → class-pair panel | `EvaluationCharts.test.tsx` | component test + browser |
| ROC per class | per-class curve points with FPR/TPR/threshold customdata + AUC | `POST /api/v1/ml/train` (evaluation block) | `RocCurveSeries[]` | one scatter per class + the chance diagonal (`interactive: false` — never clickable) | `scatter` (lines) | 1 trace per class with both pos/neg samples + 1 diagonal; point click → threshold detail line | `EvaluationCharts.test.tsx`, `RocCurveChart` click pair | component test |
| Precision–Recall per class | per-class precision/recall/threshold customdata + AP + prevalence | `POST /api/v1/ml/train` (evaluation block) | `PrCurveSeries[]` | one scatter per class + prevalence baselines (`interactive: false`) | `scatter` (lines) | 1 trace per class + baselines; click → precision/recall/threshold detail | `EvaluationCharts.test.tsx` | component test |
| Parity (actual vs predicted) | the rows' own actual/predicted pairs | `POST /api/v1/ml/train` (evaluation block) | `EvaluationRow[]` | points + the y = x reference (`interactive: false` + handler-side rejection); y-bounds from the data | `scatter` (markers + line) | 1 marker point per evaluation row + 1 reference line; click → the row inspector | `EvaluationCharts.test.tsx` (10→20 tests) | component test + browser |
| Residual QQ plot | empirical vs theoretical normal quantiles of the residuals | `POST /api/v1/ml/train` (evaluation block) | `EvaluationRow[]` | sorted residual quantiles; reference line `interactive: false`; click → "theoretical t vs empirical e (point i of n)" | `scatter` (markers + line) | 1 point per row; malformed/empty arrays → honest empty state | `EvaluationCharts.test.tsx` | component test |
| Calibration (reliability diagram) | per-bin mean-predicted vs observed positive rate | `POST /api/v1/ml/train` (evaluation block, probabilities) | `EvaluationRow[]` + probability block | backend bins; diagonal `interactive: false`; click → "bin mean-predicted p vs observed o (count c)" | `scatter` (markers + diagonal) | 1 point per populated bin | `EvaluationCharts.test.tsx` | component test |
| Residual histogram | residual binning (backend bins when present, client histogram fallback mirrors the same edges) | `POST /api/v1/ml/train` (evaluation block) | `EvaluationRow[]` | bin edges → x, counts → y; click → "bin [lo, hi): count" | `bar` | one bar per bin | `EvaluationCharts.test.tsx` | component test |
| Row inspector (detail panel) | the clicked row's full record + positionally aligned class probabilities | `POST /api/v1/ml/train` (evaluation + probabilities blocks — both built over the same first-rows range of the same pass, verified in `api/routes/ml.py`) | `EvaluationRow` + `ProbabilitiesBlock` | click payload → row identity + actual/predicted/residual + probabilities when present; hidden fields never fabricated | panel (not a trace) | one inspector per click; clears on new rows | `EvaluationCharts.test.tsx` | component test + browser |
| AD kNN-distance vs predicted (in/out domain) | applicability-domain kNN distances + domain membership + threshold | `POST /api/v1/ml/predict` (AD block) | AD response block | in-domain vs out-of-domain series + the distance-threshold line (`interactive: false`); customdata the compound identity | `scatter` | 1 point per query compound (two series) + 1 threshold line | `AdWilliamsScatterLane.test.tsx` (new) | component test |
| AD bootstrap std by distance | bootstrap prediction std vs kNN distance + uncertainty threshold | `POST /api/v1/ml/predict` (AD block) | AD response block | std series + threshold line; click → the compound's own record | `scatter` | 1 point per query compound + threshold line | `AdWilliamsScatterLane.test.tsx` (new) | component test |
| Williams plot | training leverage vs standardized residual + warning-leverage line + residual band | `POST /api/v1/ml/predict` (AD block) | AD response block | leverage × std-residual points, `h*` and ±3σ reference lines `interactive: false` | `scatter` | 1 point per training compound + 2–4 reference lines | `AdWilliamsScatterLane.test.tsx` (new) | component test |
| Query extrapolation view | query compounds' leverage vs the model's own predictions | `POST /api/v1/ml/predict` (AD block) | AD response block | leverage × predicted scatter with the leverage threshold | `scatter` | 1 point per query compound + threshold line | `AdWilliamsScatterLane.test.tsx` (new) | component test |
| Conformal / drift / RSM / multi-response / train-split lanes | each lane's own backend computation (conformal intervals, drift PSI, RSM surface, multi-response heads, split summary) | `POST /api/v1/ml/*` (drift, train, predict) | per-lane schemas | per-lane transforms; every lane's chart renders its own numeric result (§5.2 sweep verified — no text-dump substitutes) | `scatter` / `bar` / `heatmap` per lane | per-lane | `ConformalLane.test.tsx`, `DriftLane.test.tsx`, `RsmLane.test.tsx`, `MultiresponseLane.test.tsx`, `TrainSplitLane.test.tsx` | component test |

## 3. Deep Learning workflow (`features/dl/DLPage.tsx` + `components/training/LossCurveChart.tsx`)

| Chart | Backend calculation | API route | Response schema | Frontend transformation | Plotly trace type | Expected points/traces | Test | Evidence |
|---|---|---|---|---|---|---|---|---|
| Train/validation loss curves | the trainer's per-epoch telemetry history | `POST /api/v1/dl/train` (telemetry envelope) | `LossPoint[]` history | epoch → x; `train_loss`/`val_loss` → two series; null-loss epochs skipped (never a fabricated point); the best-val epoch annotated on click | `scatter` (2 lines; the validation trace honestly EMPTY when the run carries no validation — never a fabricated second curve) | 1 point per logged epoch per series; click → "epoch N · train loss X · val loss Y" | `LossCurveChart.test.tsx` (new, first dedicated test) | component test |
| Autoencoder 2-D latent projection | the encoder's own 2-D latent codes | `POST /api/v1/dl/train` (autoencoder lane) | latent projection block | code pairs → scatter points; class/color from the lane's own labels | `scatter` | 1 point per encoded sample | `CnnAutoencoderLane.test.tsx` | component test |
| GNN explanation lane | the GNN explainer's own attribution output | `POST /api/v1/dl/*` (explain lane) | explain block | attribution rendering per the lane's own schema | per-lane | per-lane | `GnnExplainLane.test.tsx` | component test |

## 4. Generative AI workflow (`features/generative/GenerativePage.tsx`)

| Chart | Backend calculation | API route | Response schema | Frontend transformation | Plotly trace type | Expected points/traces | Test | Evidence |
|---|---|---|---|---|---|---|---|---|
| MOSES property shifts | the MOSES audit's own `property_shifts` rows (generated mean vs reference mean per property) | `POST /api/v1/generative/metrics` | metrics response `property_shifts` | property names → x; the two means → grouped bars; customdata `[property, shift]`; click → the property's shift record | `bar` (grouped) | 2 bars per audited property | `ResultCharts.test.tsx` (new) | component test |
| Prior loss curve | the prior training run's own losses envelope | `POST /api/v1/generative/rnn/train` (metrics) | training metrics envelope | rendered INLINE through the shared `LossCurveChart` — one train-loss series; the validation trace stays honestly empty when absent | `scatter` (via LossCurveChart) | 1 point per logged epoch | `ResultCharts.test.tsx` (new) | component test |
| RL per-iteration step curve | the RL optimize run's own history rows | `POST /api/v1/generative/optimize` (RL history) | history rows | iteration → x, score → y; each point's full record in customdata; click → the iteration's own detail line | `scatter` | 1 point per iteration | `ResultCharts.test.tsx` (new) | component test |
| MCTS per-cycle step curve | the MCTS run's own history rows | `POST /api/v1/generative/optimize` (MCTS history) | history rows | cycle → x, score → y, record customdata; click → detail | `scatter` | 1 point per cycle | `ResultCharts.test.tsx` (new) | component test |
| SELFIES robustness lane | `viz/chem_plots.py` selfies-robustness kind (relocated §5.1 from Visualization) | `POST /api/v1/visualization/chem` (`kind: "selfies-robustness"`) | `ChemFigureResponse` | server-rendered artifact under the digest contract; the client's pre-flight bounds refusal honored | server-rendered image | one artifact | `ResultCharts.test.tsx` (new) + `test_frontend_viz_chem_families.py` | parity test |

## 5. Molecular Docking workflow (`features/docking/DockingPage.tsx` + `components/docking/GridBoxViewer.tsx`)

| Chart | Backend calculation | API route | Response schema | Frontend transformation | Plotly trace type | Expected points/traces | Test | Evidence |
|---|---|---|---|---|---|---|---|---|
| Pose affinity per mode | the Vina log parser's own parsed poses | `POST /api/v1/docking/parse/vina` | `VinaParseResponse` | mode → x, affinity → y; customdata the full parsed record `[mode, affinity, rmsd_lb, rmsd_ub]`; favorable negative affinities in the palette's red token; zero finite affinities → the honest stated note, NO trace | `bar` | 1 bar per parsed mode with a finite affinity | `PosePlifCharts.test.tsx` (new) | component test |
| PLIF interaction-count heatmap | the contacts engine's own PLIF matrix (rows residues, columns the backend's interaction classes) | `POST /api/v1/docking/contacts` | contacts response `plif[]` + `interaction_classes` | backend's own classes → x, residues → y, counts → z — never re-derived client-side; customdata `[residue, class, count]` per cell; cell click → "RESIDUE × class: N contacts" (the `[row, col]` pointNumber lane) | `heatmap` | `len(residues)` × `len(interaction_classes)` cells; zero rows → honest note, no heatmap | `PosePlifCharts.test.tsx` (new) | component test |
| Contact map figure | `compute_contacts` server-rendered figure | `POST /api/v1/docking/figures/{family}` (`contact-map`) | figure artifact + digest | server-rendered artifact under the digest contract (not client Plotly) | server-rendered image | one artifact | `DockFigureLane.test.tsx` | component test |
| Energy distribution figure | the parsed poses' energy rows rendered server-side | `POST /api/v1/docking/figures/{family}` (`energy-distribution`) | figure artifact + digest | rows `{folder: "mode N", best_lowest_energy}` → server figure | server-rendered image | one artifact | `DockFigureLane.test.tsx` | component test |
| Grid box 3D (§4.1) | the box config + prepared receptor atoms (client-side scene geometry from the config the route validated) | receptor prepare + box state | `GridBoxConfig` | **three.js WebGL scene** (box wireframe + face shading + XYZ axes + receptor atom spheres; the box renders from the config even with no receptor atoms — the "Blank Grid Box 3D Viewer" defect class closed); WebGL-unavailable → the honest SVG 2D projection fallback (`gridbox-fallback-svg`) drawing the real box geometry — never a blank canvas | three.js scene / SVG fallback (not Plotly) | 1 box + all receptor atoms; malformed config → the stated-note card | `GridBoxViewer.test.tsx` | component test + browser |
| Manual grid-box spacing (§4.2) | the spacing value rides the dock request verbatim (AutoDock4 quantises to npts; vina ignores) | `POST /api/v1/docking/…` (dock request) | dock request config | the dedicated spacing control validates 0.1–2 Å (`spacingIssue`) — non-finite/out-of-range blocks the request honestly, never a silent clamp or default; the live note names the exact value + npts rule | numeric control (not a trace) | — | `GridBoxViewer.test.tsx` + `services/docking/gridBox.test.ts` | component test |

## 6. Molecular Dynamics workflow (`features/md/MDPage.tsx`)

| Chart | Backend calculation | API route | Response schema | Frontend transformation | Plotly trace type | Expected points/traces | Test | Evidence |
|---|---|---|---|---|---|---|---|---|
| RMSD / Rg / radius-of-gyration / per-frame q curves | the analysis bundle's own per-frame series | `POST /api/v1/md/analyze` | analysis bundle metric block | frame → x, metric → y; customdata the frame's own record; click → "frame N · rmsd X Å" | `scatter` | 1 point per analyzed frame | `ResultCharts.test.tsx` (new) | component test |
| RMSF per-atom curve | the bundle's per-atom fluctuation verdict | `POST /api/v1/md/analyze` | analysis bundle RMSF block | atom index → x, fluctuation → y — the REAL inline curve (the "N entries · max X" text-row substitute class closed) | `scatter` | 1 point per atom | `ResultCharts.test.tsx` (new) | component test |
| PCA projections | the PCA route's own projections + explained variance | `POST /api/v1/md/pca` | PCA response | PC1 × PC2 scatter (customdata the frame index; click inspects the frame) + the variance bars | `scatter` + `bar` | 1 point per projected frame; 1 bar per component; <2 components → honest stated note (never a fabricated plane) | `ResultCharts.test.tsx` (new) | component test |
| H-bond / salt-bridge timeline | `POST /api/v1/md/hbond` per-frame counts | `POST /api/v1/md/hbond` | hbond timeline block | frame → x, counts → y series | `scatter` | 1 point per frame per interaction family | `ResultCharts.test.tsx` (new) | component test |
| Per-frame interaction heatmap | the PLIF route's own matrix | `POST /api/v1/md/plif` | md PLIF response | backend matrix verbatim | `heatmap` | residues × interaction classes | `ResultCharts.test.tsx` (new) | component test |
| Collective-variable series | `POST /api/v1/md/cv` | `POST /api/v1/md/cv` | CV series block | time → x, CV → y | `scatter` | 1 point per saved frame | `ResultCharts.test.tsx` (new) | component test |
| Dihedral-angle histograms | the analysis bundle's own dihedral distributions | `POST /api/v1/md/analyze` | dihedral block | bins verbatim | `bar` | 1 bar per dihedral bin | `ResultCharts.test.tsx` (new) | component test |
| ANM/ENM fluctuations | `POST /api/v1/md/enm` per-atom fluctuations | `POST /api/v1/md/enm` | ENM response | atom → x, fluctuation → y curve beside the table | `scatter` | 1 point per atom | `ResultCharts.test.tsx` (new) | component test |
| MD time axis (§3.2 metadata) | the load response's own first/last/dt axis | `POST /api/v1/md/…` (load) | load response time-axis metadata | axis metadata labels the curves; null when the reader has none — never fabricated | metadata (not a trace) | — | backend API tests (Stage B) | API test |

## 7. PK/PD workflow (`features/pkpd/PKPDPage.tsx`)

| Chart | Backend calculation | API route | Response schema | Frontend transformation | Plotly trace type | Expected points/traces | Test | Evidence |
|---|---|---|---|---|---|---|---|---|
| Concentration–time curve | the model's own simulator output (iv-bolus / bateman / superposition / pbpk / ode) | `POST /api/v1/pkpd/{model}` | per-model response points | time → x, concentration → y over the N real returned points — "…curve over N real points" names the count in its aria-label | `scatter` (line) | 1 point per simulated timepoint | `PKPDPage.test.tsx` | component test |
| Sensitivity tornado | the sensitivity analysis's own per-parameter rows | `POST /api/v1/pkpd/…` (sensitivity lane) | sensitivity response `rows` | parameter names → y, effect → x (horizontal bars) | `bar` (`orientation: "h"`) | 1 bar per parameter | `PKPDPage.test.tsx` | component test |

## 8. Visualization workspace (general-purpose residual per §5.1)

§5.1 disposition: the workflow-owned plots moved to their workflows (the chem-figure
families → Datasets; the SELFIES-robustness lane → Generative). The Visualization
workspace keeps only the genuinely general-purpose lanes the directive lists.

| Chart | Backend calculation | API route | Response schema | Frontend transformation | Plotly trace type | Expected points/traces | Test | Evidence |
|---|---|---|---|---|---|---|---|---|
| Interactive figure echo (user-created plots) | the route's own figure payload passed through verbatim | `POST /api/v1/visualization/interactive` | interactive figure response | the payload's own traces rendered inline — the page never re-derives them | arbitrary (payload-verbatim) | payload-determined | `test_frontend_viz_plotly_echo.py` + `InteractiveFigureLane.test.tsx` | parity test |
| Column histogram bridge (general dataset exploration) | backend-computed bins over any registered dataset column | `GET /api/v1/datasets/{id}/column/{col}` via the viz bridge | column stats | centers/counts verbatim | `bar` | 1 bar per backend bin | `DatasetColumnBridge.test.tsx` | component test |
| Cross-workflow figure lanes (concentration-profile / dose-accumulation / md-series / stat) | each lane's backend computation | `POST /api/v1/visualization/{lane}` | per-lane responses | per-lane verbatim transforms | `scatter` / `bar` per lane | per-lane | `test_frontend_viz_*.py` parity set | parity test |

---

## Acceptance-test mapping (the §5.2 per-chart battery)

Per the directive's acceptance list — *execute the real backend calculation → receive
the actual payload → construct the actual trace → render → verify trace type, nonempty
finite values, axes/labels, visible rendering, no numeric-matrix/JSON-dump substitute →
screenshots*:

1. **Trace-level (every chart family)**: the vitest capture-probe suite asserts, per
   chart, the real trace `type`, the exact x/y/z arrays from the actual payload, the
   customdata identity, the hovertemplate, and the honest empty/no-metadata lanes. The
   new r404 files (`PosePlifCharts.test.tsx`, `ResultCharts.test.tsx` ×2,
   `AdWilliamsScatterLane.test.tsx`, `LossCurveChart.test.tsx`) plus the extended
   `EvaluationCharts.test.tsx` (20 tests) and `PlotlyFigure.test.tsx` (8 tests) cover
   every workflow and every chart family named above.
2. **Parity-level**: `test_frontend_viz_chem_families.py` (route/client/page/contract
   four-lane drift) and `test_frontend_viz_plotly_echo.py` anchor the lanes whose
   payloads are server-rendered or verbatim.
3. **Browser-level**: the Stage C browser acceptance pass renders the representative
   chart lanes in the real WebView (desktop + the 390px mobile viewport), verifies
   visible rendering and the absence of numeric-dump substitutes, and captures the
   screenshots committed under `docs/gui/screenshots/r404-*.png`.

## The "numbers instead of shapes" defect sweep (§5.2's named class)

The sweep's repairs landed at source this round: the MD workspace's RMSF and PCA
lanes rendered the summary table's text rows instead of curves (closed — real inline
curves, tests assert the trace arrays); the Generative property-shifts rendered as
cells/table only (closed — real grouped bars); the Docking parsed-poses lane had no
inline affinity profile (closed — real bar chart beside the table); the evaluation
charts existed but answered no click (closed — the §5.3 contract); the Grid Box 3D
viewer rendered blank without receptor atoms (closed — §4.1's box-renders-always rule
+ the WebGL fallback).

---

> **r411 reconciliation note (2026-12-02, part25 Phase 0):** no
> chart-contract changes since Stage C (r404) — part24 touched no chart
> lanes. The matrix stands as the current chart contract of record.

> **r424 reconciliation note (2026-12-06, part25 Phase 19):** no
> chart-contract changes since the r411 note (part25's phases touched
> no chart lanes; the r424 connection audit verified every
> visualization lane's connection one by one). The matrix stands.

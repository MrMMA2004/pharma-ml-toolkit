# Workflow-Owned Visualization Audit — round 436 (part26 Phase 10 / R10 + R19)

Executed on the standing part26 directive (Phase 10 — "WORKFLOW-OWNED
VISUALIZATION AND COMPARISON-ONLY VISUALIZATION"). Every row below is
derived from the LIVE source at this round's working tree: each
workflow page's compute surfaces were enumerated, the result
section/card that follows each computation was located in the page
source, and the component-test file that pins each lane was named.
No claim below rides a prior round's report.

## 1. The two rules audited

* **R10 (workflow-owned visualization)** — "Every computational
  result must be followed immediately by its own result section/card
  with relevant plots, table/summary, warnings, parameters,
  provenance and export/download actions", riding the existing
  `WorkflowArtifactsCard` + the `provenance.workflow` ownership
  contract; "each calculation refreshes its card after success and
  supports multiple runs".
* **R19 (comparison-only generic Visualization)** — "Generic
  Visualization is only for cross-workflow comparison: require
  artifacts/results from at least TWO distinct workflow IDs; show
  their source IDs, run IDs and metric/units compatibility. If only
  one workflow is selected, refuse comparison and explain the
  requirement."

## 2. The per-workflow audit (R10)

| Workflow | Compute surfaces (the lanes) | The result card that follows each computation | Test evidence | Verdict |
| --- | --- | --- | --- | --- |
| **Datasets** | dataset register/view/preview; the statplots distribution; the chemistry figure families (descriptor-distributions / similarity-heatmap / table-comparison); the rows-based table export | the preview + stats tables render per dataset; the histogram's own bins render inline after the run; the chem families answer the registered figure artifact with digest-verified downloads; the export registers a real artifact (the previous run's artifact retired first) | `features/datasets/__tests__/` (3 files: DatasetsPage, DescriptorCatalogPanel, StageDSuggestedInputs) + `tests/test_frontend_viz_chem_families.py` | **PASS** — every lane's output renders beside its producing control; honest limit: these artifacts register UNOWNED (they stay browsable in the generic consumption hub; a `datasets`-tagged card is a named future refinement, §5) |
| **Machine Learning** | train/evaluate per family; the SHAP explain lane; the applicability-domain stage (box/distance/Williams); conformal; feature selection; semi-supervised regression; ADMEt; drift; multiobjective; repurposing; drug response; pharmacogenomics; RSM | `ExplainResultCard` (the SHAP gallery: global importance bar, beeswarm — r432's R15), `ADResultCard`, `WilliamsResultCard`, the inline `PlotlyFigure` figures per lane, and the `WorkflowArtifactsCard workflow="ml"` footer | `features/ml/__tests__/` (25 lane files incl. ResultExplainabilityLane, AdDistanceBoxLane, AdWilliamsScatterLane, SemiSupervisedRegressionLane) | **PASS** |
| **Deep Learning** | train per architecture (MLP/CNN/GNN/autoencoder/DTA); evaluate; the efficiency lane; the GNN explain lane | `EvaluateStageCharts` (loss/metric curves, confusion/ROC/PR/calibration — r432's R15), `GnnExplainLane`, the inline figures, the `WorkflowArtifactsCard workflow="dl"` | `features/dl/__tests__/` (10 files) | **PASS** — plus this round's fix: the loss-curve figure post now carries `provenance.workflow="dl"` (§4) |
| **Generative AI** | the prior training; the evolution (GA/RL/MCTS/operator modes); the filter/rank stages | `ResultCharts` (property distributions, the filter funnel, Pareto fronts, the chemical-space projection), `MetricsLane`, the `WorkflowArtifactsCard workflow="generative"` | `features/generative/__tests__/` (9 files) | **PASS** — plus this round's fix: both figure posts (prior loss, ranked scores) now carry `provenance.workflow="generative"` (§4) |
| **Molecular Docking** | the dock run (Vina/AD4); campaigns; the poses view; the poses-vs-control figure (R17); PLIF | `DockFigureLane`, `PosePlifCharts` (the interaction heatmap, per-residue contact frequency), the poses-vs-control stats strip, the `WorkflowArtifactsCard workflow="docking"` | `features/docking/__tests__/` (10 files) | **PASS** — plus this round's fix: the pose-affinity figure post now carries `provenance.workflow="docking"` (§4) |
| **PK/PD** | NCA; the ODE models; steady state; superposition; population fits; sensitivity; DDI | `ConcentrationTimeCharts`, `SensitivityTornadoCard`, `NlmeEstimationCard`, `OdeModelCard`, `DdiVerdictCard`, the `WorkflowArtifactsCard workflow="pkpd"` | `features/pkpd/__tests__/` (7 files) | **PASS** — plus this round's fix: both figure posts (exposure, sigmoid Emax) now carry `provenance.workflow="pkpd"` (§4) |
| **Molecular Dynamics** | trajectory load; the .xvg series analyses (RMSD/RMSF/Rg); hydrogen bonds; RDF/dihedrals; PLIF occupancy; CV series | `ResultCharts`, `CvSeriesCard`, `HbondTimelineCard`, `PlifOccupancyCard`, `RdfDihedralLane`, the `WorkflowArtifactsCard workflow="md"` | `features/md/__tests__/` (8 files) | **PASS** |
| **Bacteriology & AMR** | isolate registration; AST interpretation; resistance classification; antibiogram; genomics import + the genome-assembly upload (R12); AMR ML train; surveillance import | the `AmrFiguresCard` in all four data-owning stages (R435's R20: the seven figure families over REAL session data), the per-lane tables/summaries, the genome-upload provenance card | `features/bacteriology/__tests__/` (5 files incl. BacteriologyPage.figures, BacteriologyPage.genomeUpload) | **PASS** (rides the r435 evidence; the installed-app round trip rides the release matrix) |

## 3. The generic Visualization audit (R19)

* The Stage-1 gallery serves ONLY the unowned set
  (`artifactsApi.list({ unowned: true })` — part25 Phase 8): the
  workflow-owned single-source figures were already removed from the
  generic surface; no workflow-owned figure RENDERS here (the page
  renders only its own generated stat/interactive figures).
* **This round's build — the comparison-only gate**: the Stage-7
  cross-workflow lane is now a real comparison, not just the rollup
  table. The rollup keeps its per-workflow inventory (count, kinds,
  bytes, newest) and gains a Select toggle per workflow row (the
  unowned row carries none — "no unowned artifact should be silently
  classified as cross-workflow"); selecting a workflow loads ITS OWN
  rows through the same typed `artifactsApi.list({ workflow, limit:
  20 })` lane; the picker takes one artifact per selected workflow;
  the **Compare** action refuses any set that does not span ≥2
  DISTINCT workflow IDs with the explanation naming the requirement
  (single-workflow figures render under their producing workflow's
  own result cards); a valid set compares side by side with the
  **source IDs** (artifact_id, sha256), the **run IDs**
  (`provenance.run_id`, falling back to `job_id`), the kind,
  filename, size, family/units (honestly "not stated" when the
  metadata carries none), the timestamps, the digest-verified
  download, and the **metric/units compatibility verdict** (same kind
  = format-compatible; the same stated family/units strengthen it;
  different kinds = the explicit "no metric comparability is implied"
  note — never a fabricated equivalence).
* The Stage-6 pane is relabeled honestly: it compares THIS page's own
  generated (unowned) artifacts and explicitly defers the
  cross-workflow lane to stage 7.
* Tests: `VisualizationPage.comparison.test.tsx` — 6 component tests
  (the rollup toggles; the per-workflow pull through the workflow
  filter; the one-workflow refusal with the two-distinct-IDs
  wording; the two-workflow comparison rendering source IDs + run IDs
  + the verdict; the different-kinds honesty; the pull-failure
  verbatim surface + honest deselect). The Python guards
  (`test_visualization_workspace.py` — the shared-registry ride, the
  provenance note, the stage order) all stay green.

## 4. The refresh-after-success rule (this round's R10 increment)

The audit found one real defect class and one real gap:

* **The defect** — six client figure lanes (DL loss-curve; Generative
  prior-loss + ranked-scores; PK/PD exposure + sigmoid; Docking
  pose-affinity) posted through `POST /api/v1/artifacts/figure`
  WITHOUT the `provenance.workflow` tag, so their artifacts
  registered UNOWNED: the producing workflow's own
  `WorkflowArtifactsCard` (which queries
  `?workflow=<family>`) would never list them, and its honest empty
  state would be lying. **Fixed this round**: all six posts now carry
  their workflow tag, pinned by the new drift guard
  `tests/test_frontend_figure_ownership.py` (3 tests: the per-lane
  tags, the tags-vs-card-props agreement, the pkpd double-lane count).
* **The gap** — the card loaded once per mount: a finished
  calculation's new artifacts did not appear until a page remount.
  **Fixed this round**: the card now subscribes to the session event
  stream and reloads itself (debounced, the `job.completed` +
  `result.ready` pair coalesced into one reload) whenever a job
  finishes; the manual Refresh button stays (now test-pinned) for the
  sync lanes; when the stream is unavailable (the startup handshake
  incomplete) the card degrades honestly to the manual Refresh only.
  Pinned by 3 new component tests in
  `components/artifacts/__tests__/WorkflowArtifactsCard.test.tsx`
  (9 total).

## 5. Honest limits (what stays queued)

* The refresh subscription covers the JOB lanes' completions
  (the event bus's own terminal-result pair); a SYNC lane's
  artifact (a figure answered in the POST's own body) renders in the
  calling lane's own result card immediately, and the workflow card
  catches it on the next job event, the manual Refresh, or a remount
  — a `artifact.registered` push event (the bus gains an event type)
  is the named future increment if the sync-lane catch-up is ever
  wanted push-based.
* The Datasets page's stat/chem/table artifacts register UNOWNED
  (the part23 relocation's legacy): they render beside their
  producing computation in Datasets and stay browsable in the generic
  consumption hub. A `datasets`-tagged card + tag migration is a
  named refinement, deliberately NOT done this round (tagging them
  now would hide them from the only registry view they have).
* The installed-Tauri-app dimensions (the R05/R06/R13 packaged
  reproductions) and the R18 pen-test rides stay on the standing
  blocked/unsupplied lists — untouched by this round.

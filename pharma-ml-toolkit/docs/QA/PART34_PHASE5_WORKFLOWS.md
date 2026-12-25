# Part 34 Phase 5 — integrated research workflows, Result Inspector, workflow comparison, and capability roadmap (r764)

Scope (from [`PART34_PHASE0_BASELINE.md`](PART34_PHASE0_BASELINE.md) §7):
audit the existing `pharmaml.workflow` engine, typed contracts, templates,
Result Inspector and experiment comparison; implement only evidence-backed
gaps; deliver one end-to-end pipeline over real backends with typed lineage;
audit the scientific capability candidates and keep unmeasured or unimplemented
items explicit.

All commands ran in the temp venv `/tmp/p34venv` with `PYTHONPATH=src` from
`pharma-ml-toolkit/` (Python 3.12.3, fastapi 0.168.4, pandas 3.1.2,
scikit-learn 1.10.0, rdkit 2026.09.3, shap 0.54.1, matplotlib 3.10.9,
psutil installed). Frontend checks ran with Bun 1.3.14 / Node 24.22.1 in
`frontend/`.

## 1. Audit of the existing workflow surface (before r764)

Evidence read: `src/pharmaml/workflow/contracts.py`, `engine.py`, `runners.py`,
`templates.py`, `api/routes/workflow.py`, `frontend/src/features/ml/MLPage.tsx`
(the `workflow-builder` stage), `frontend/src/services/ml/client.ts`, and the
pinned suites `tests/test_workflow_engine.py`, `tests/api/test_workflow.py`.

| Area | Observed state before r764 |
| --- | --- |
| Engine | In-tree lightweight engine over `JobManager`; graph validation (steps, params, wiring, kind equality, cycles), topological execution, cooperative cancel between nodes, partial-failure semantics (`FAILED`/`SKIPPED`, artifacts survive), bounded 100-run in-session ledger, job-mode persistence through `JobManager` SQLite history |
| Step registry | 10 steps, 8 port kinds: `dataset.import`, `chem.standardize`, `chem.descriptors`, `ml.split`, `ml.feature_selection`, `ml.train`, `ml.evaluate`, `ml.applicability`, `ml.shap`, `report.generate` |
| Templates | 2: `guided-qsar` (10 nodes) and `minimal-regression` (6 nodes); both QSAR-only |
| Artifact lineage | `node`, `port`, `kind`, `digest`, `digest_kind`, transitive `lineage`; no producing `step_id`, no `run_id`, no schema version, no bounded scalar summary |
| Node/run records | Node results carried state/error/artifacts but not the effective params; run record carried reproducibility block and node list but no input summary |
| Result inspection | Only `GET /api/v1/workflow/runs/{run_id}` (raw run record). No unified inspector payload (tables, step provenance, limitations). Frontend: ledger drill-down rendered the raw record |
| Workflow comparison | None for workflow runs. The G-7 `POST /api/v1/runs/compare` covers completed `ml.train` RunStore runs only |
| Frontend | Workflow Builder stage in `MLPage.tsx` (templates, editable spec, validate, run, batch, ledger, drill-down); all strings through `mlWorkflowBuilder` (49 keys in en + fa) |

The audited gaps that had direct user impact and were fixed this round are
recorded as P5-01..P5-04 below.

## 2. Implemented changes (r764)

### P5-01 — typed cross-domain step + second integrated pipeline (ADMET triage)

- `workflow/contracts.py`: `PORT_KINDS` gains the closed kind `admet_report`
  (now 9 kinds); new step `admet.scorecard` delegates to the REAL
  `pharmaml.ml.admet.summarize_molecule` backend; `report.generate` gains the
  optional `admet_report` input.
- `workflow/runners.py`: `_run_admet_scorecard` scores every SMILES in the
  frame, reports valid/invalid counts with the first 12 invalid rows verbatim
  (never silently dropped), lists the first 12 valid molecule rows, computes
  the mean physchem/radial panels over every valid row, and carries the
  backend's own provenance block (shipped ensembles = 0, model estimates not
  experimental facts). The report runner renders the scorecard table into the
  PDF.
- `workflow/templates.py`: new `admet-triage` template (9 nodes):
  import → standardize → descriptors → split → selection → train → evaluate
  + `admet.scorecard` over the standardized frame → report carrying metrics
  and scorecard. Metadata states the leakage reorder and the ADMET offline
  scope.

### P5-02 — edge provenance and bounded summaries on artifact records

- `ArtifactRecord` now carries `step_id`, `run_id`, `schema_version`
  (`ARTIFACT_SCHEMA = "pharmaml-artifact/1"`) and a JSON-safe bounded
  `summary` (dataframe shape/columns, split sizes, metric values, AD
  counts, SHAP top-10, ADMET scalars, report sha256/bytes, standardization
  status counts). Raw frames, fitted weights, rows and PDF bytes stay
  in-process.
- `NodeResult` records the effective node `params`; `RunRecord` records an
  `inputs_summary` (records count + columns) without copying raw rows.

### P5-03 — Result Inspector

- Engine `inspect_run(record)` returns
  `schema = "pharmaml-workflow-inspect/1"` with: producer identity
  (run/workflow/spec digest/state/seed/node counts/toolkit version/artifact
  schema), bounded inputs summary, full node records, scalar `tables` per
  node/port, `step_provenance` (step → real backend), and `limitations`
  (every step's honest notes, the determinism scope, and FAILED/SKIPPED/
  CANCELLED node reasons verbatim).
- Route: `GET /api/v1/workflow/runs/{run_id}/inspect` (404 for unknown ids).
- Frontend: ledger drill-down gains an **Inspect result** button that calls
  the endpoint and renders the inspector block (tables, step provenance,
  limitations, notice) through the `mlWorkflowBuilder` dictionary keys.

### P5-04 — compatibility-gated workflow-run comparison

- Engine `compare_runs(records)` returns
  `schema = "pharmaml-workflow-compare/1"`. It refuses heterogeneous
  selections with `WorkflowComparisonError` naming the dimension: different
  workflows, or different canonical spec digests (graph/wiring/params).
  Same-spec runs compare arithmetically: per-run seeds/states/node states/
  metrics, and a metric table with direction (documented map for rmse/mae/
  max_error/r2/pearson_r/accuracy/f1_macro/train_*; unknown metrics stay
  unranked), values, deltas against the first run, and `best_run_id` only
  for direction-known metrics. The notice states the output is arithmetic
  facts, never a scientific conclusion.
- Route: `POST /api/v1/workflow/compare` (`workflow.run_ids` 2..5; 404 for
  unknown ids; 422 for heterogeneous runs).
- Frontend: ledger rows gain a compare checkbox; a **Compare selected** button
  renders the metric table (seeds as columns, best column, notice) and the
  422 message through the existing error banner.

### Contract pins updated (measurement-last)

- `contracts/openapi.json` regenerated: 247 paths, 254 operations,
  188 schemas (+2 paths: inspect GET + compare POST; +1 schema:
  `WorkflowCompareRequest`). `frontend/src/types/api.d.ts` regenerated.
- `tools/connection_audit.py --check`:
  `paths=247 ops=254 schemas=188 sites=298 connected=253 backend_only=1
  unclassified=0 contract_gap=0 orphans=0 parity=True` — both new operations
  have real SPA callers.
- Path-count pins trued 245 → 247 in four suites; schema-count pins trued
  187 → 188 in two suites; `mlWorkflowBuilder` dictionary key count trued
  49 → 65 (en + fa, 16 new keys).

## 3. Scientific capability roadmap audit (Existing / Partial / Missing)

Probes over `src/pharmaml` (`grep -rli`) and `studio/capability_registry.py`
(54 registered capabilities) — evidence-based, not a feature wish list.
Nothing marked Missing was implemented this round; each is a candidate for a
later, separately validated slice.

| Family | Candidate | Status | Evidence |
| --- | --- | --- | --- |
| Cheminformatics / Drug Discovery | Standardization, descriptors, fingerprints | Existing | `chem.csv_standardize`, `chem.descriptors`, capabilities `data.standardize`, `data.descriptors`, `data.fingerprints`; workflow steps exist |
| | Matched molecular pairs | Existing | `ml/sar.py` (`mmp_fragmentation`, `matched_molecular_pairs`), capability `ml.sar` |
| | Multi-parameter optimization | Existing | `api/routes/multiobjective.py` + `ml/multiobjective` optimize numeric objectives; molecule-level MPO with property constraints wired as `/api/v1/mpo/registry` + `/api/v1/mpo/score` over `ml/mpo.py` (card in ADMET Profile stage) |
| | R-group decomposition | Missing | probe matched only generic "per-group" aggregation (`utils/reshape.py`); no molecular R-group module |
| | Scaffold networks | Missing | 0 files mention scaffold networks; scaffold splits exist (`DATA_SPLITTING`) |
| ML / DL | Calibration, conformal (regression + classification), coverage diagnostics, multi-response, active learning | Existing | capabilities `ml.calibration`, `ml.conformal`, `ml.conformal_cls`, `ml.coverage_diag`; `ml/multiresponse.py`, `api/routes/multiresponse.py`; `ml/active_learning.py` (`ActiveLearningLoop`) |
| | Multi-task / transfer learning | Partial | multi-response supports several numeric targets; no multi-task neural or domain-adaptation lane |
| | External validation | Partial | DTA route carries an external-validation metric (`api/routes/dta.py`); no general external-cohort workflow step |
| Transporter / Pharmacogenomics | Pharmacogenomics, repurposing | Existing routes | `api/routes/pharmacogenomics.py`, `api/routes/repurposing.py`; capability registry does not list these two user-facing families (recorded as roadmap gap in documentation coverage, not a missing engine) |
| | Transporter-mediated DDI (ABCB1/P-gp, ABCG2) | Missing | transporter/ABCB1/P-gp names appear only in reference/registry text inside pharmacogenomics/repurposing modules; no dedicated prediction or DDI module |
| Docking / MD | Docking campaigns, pose scoring, MD analysis/ENM | Existing | capabilities `dock.vina`, `dock.scoring`, `md.trajectory`, `md.analysis`, `md.enm` |
| | Consensus scoring | Partial | capability `dock.scoring` exposes `consensus_rescore`; the verbatim "consensus scoring" surface is not named in code/prose probes |
| | Batch virtual screening | Missing | 0 files mention batch virtual screening; docking route is campaign-based per request |
| | Docking → MD integrated pipeline | Missing | no workflow-engine step for docking or MD; workflow templates are QSAR/ADMET only (this round added the second one) |
| PK/PD | NCA, compartmental ODE, PBPK, first-in-human | Existing | capabilities `pkpd.nca`, `pkpd.ode`, `pkpd.pbpk`; `pharma/pbpk.py`, `pharma/fih.py` |
| | Population PK | Partial | `pharma/nlme.py` implements a single-dose joint-likelihood NLME with honest boundaries (no Laplace term, no covariance step, no infusion/steady-state) |
| | Exposure-response | Missing | 0 files mention exposure-response; no dedicated module |
| | Dose-scenario simulation | Partial | `pkpd.ode` `DosingEvent` supports dosing simulation; no scenario-comparison UI/workflow slice |
| Bacteriology / AMR | AST/MIC analytics, breakpoint engine, antibiograms, surveillance | Existing | `amr/__init__.py` module map (Breakpoint Engine EUCAST/CLSI/FDA, Epidemiology antibiograms), `amr/breakpoints.py`, `amr/epidemiology.py`, `viz/amr_plots.py` |
| | Predictive resistance models | Partial | AMR ML routes exist (`api/routes/amr.py`); model-level acceptance evidence stays per-suite |

## 4. Scope limits (honest boundary)

- **External scientific connectors (ChEMBL, PubChem, DepMap, GDSC) are NOT
  implemented.** The runtime stays offline-first; network retrieval remains
  opt-in and none is needed by the delivered workflow.
- **Workflow runs remain an in-session ledger** (bounded 100 runs);
  job-mode runs persist through `JobManager` SQLite history. The Result
  Inspector and comparison read the in-session ledger only.
- **Docking/MD/PK-PD workflow steps are not added.** The engine's port kinds
  stay closed at 9; adding those steps needs new canonical port contracts and
  is left as roadmap work (see §3, Missing rows).
- **No second workflow engine, no external orchestrator, no new database.**
- Verified here: focused backend suites, focused Vitest suites, TypeScript
  typecheck, OpenAPI regeneration, connection audit, ruff, architecture
  metrics. NOT verified here: the full backend ten-chunk gate, the full
  frontend Vitest battery, browser E2E, Tauri/Rust build, Windows
  EXE/MSI/Install Smoke, and the on-device owner walk.

## 5. Verification (fresh this round)

| Command | Result |
| --- | --- |
| `PYTHONPATH=src python -m pytest tests/test_phase5_workflows.py tests/api/test_phase5_workflow_api.py tests/test_workflow_engine.py tests/api/test_workflow.py -q` | **58 passed** |
| `PYTHONPATH=src python -m pytest tests/test_frontend_registry.py tests/test_frontend_multiresponse.py tests/test_frontend_rsm.py tests/test_frontend_runs.py tests/test_connection_audit.py tests/test_frontend_i18n.py -q` | **all passed** |
| `bun run typecheck` (frontend) | exit 0 |
| `bunx vitest run src/features/ml/__tests__/WorkflowBuilderLane.test.tsx src/features/ml/__tests__/MLWorkflowBuilder.i18n.test.tsx` | 15 passed |
| `bunx vitest run src/services/ml/__tests__/workflow-inspect-compare.test.ts` | 4 passed |
| `PYTHONPATH=src python tools/connection_audit.py --check` | exit 0 — 247 paths / 254 ops / 188 schemas / 253 connected / 1 documented backend-only / 0 gaps / 0 orphans / parity true |
| `PYTHONPATH=src python tools/architecture_metrics.py --pretty docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json` | `files=402 modules=402 edges=1075 cycles=0 forbidden=0` |
| `ruff check src/pharmaml tests/test_phase5_workflows.py tests/api/test_phase5_workflow_api.py` | All checks passed |
| Combined 17-file backend run (phase 5 + workflow suites + frontend pins + architecture boundaries/hygiene + documentation consistency/leakage/warning-budget/reproducible-gates) | **1035 passed in 62.53s**, exit 0 |
| `git diff --check` | clean |

The new-feature pins in `tests/test_phase5_workflows.py`,
`tests/api/test_phase5_workflow_api.py`, and
`frontend/src/services/ml/__tests__/workflow-inspect-compare.test.ts` were
written after the implementation and verified green; two test-side defects
found on first run (lineage tuple access, RunRecord subscript) were fixed in
the tests, not hidden. No claim of red-first TDD is made for the new
features.

## 6. Change record

- **Objective**: continue MASTER_PROMPT part34 at Phase 5 — audit the existing
  workflow engine, typed contracts, Result Inspector and comparison; deliver
  one complete typed pipeline over real backends; add inspect/compare
  surfaces wired to the SPA; record the scientific capability roadmap.
- **Skills routed and read completely**: security-audit (mandatory),
  test-driven-development (mandatory), verification-before-completion
  (mandatory), react-patterns (mandatory), frontend-a11y (recommended),
  python-engineering (mandatory). Router run:
  `python3 .agents/skills/pharmaml-skill-router/scripts/route.py
  "part34 Phase 5 integrated research workflows: typed workflow contracts,
  Result Inspector, workflow comparison, scientific capability audit"
  --files ...`.
- **Changed files**: `src/pharmaml/workflow/{contracts,runners,engine,templates}.py`,
  `src/pharmaml/api/routes/workflow.py`, `contracts/openapi.json`,
  `frontend/src/types/api.d.ts`, `frontend/src/services/ml/client.ts`,
  `frontend/src/features/ml/MLPage.tsx`,
  `frontend/src/services/i18n/{en,fa}.ts`, new tests
  (`tests/test_phase5_workflows.py`, `tests/api/test_phase5_workflow_api.py`,
  `frontend/src/services/ml/__tests__/workflow-inspect-compare.test.ts`), pin
  trues in `tests/test_workflow_engine.py`, `tests/api/test_workflow.py`,
  `tests/test_frontend_{registry,multiresponse,rsm,runs}.py`,
  `tests/test_frontend_i18n.py`, regenerated
  `docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json`, this document, baseline
  addendum, `docs/QA/REMAINING_GAPS.md`, `worklog.md`.
- **Architecture impact**: 402 modules, 1075 internal edges (+2),
  0 cycles, 0 forbidden-direction edges; OpenAPI contract 247 paths /
  254 operations / 188 schemas; no new module or dependency.
- **Data/schema impact**: additive run-record fields (`step_id`, `run_id`,
  `schema_version`, `summary` on artifacts; `params` on nodes;
  `inputs_summary` on runs). No SQLite migration, no change to existing
  routes' request contracts; the old run-record fields stay unchanged.
- **Tests executed / benchmark evidence / CI & Windows evidence**: see §5;
  no benchmark or Windows lane ran this round (not applicable to the changed
  paths; Windows/CI evidence rides the pushed branch).
- **Known risks**: in-session ledger lifetime (unchanged, stated in every
  answer); comparison only accepts same-workflow/same-spec runs by design;
  ADMET scorecard is the offline physchem/DrugBank stand-in (shipped learned
  ensembles = 0), stated in the step notes, the artifact summary, and the
  inspector limitations; frontend full suite not run here.
- **Rollback/recovery**: `git revert <commit>` restores the previous workflow
  surface; the additive artifact/run fields are ignored by old readers.

## 7. Open items carried forward (Phase 6 and later)

1. Phase 6 start (not part of this r764 commit): local-first observability
   audit, Tauri/FastAPI trust-boundary review, data-durability audit,
   documentation governance, and final same-SHA release evidence.
2. Scientific capability roadmap Missing items (§3) — each needs its own
   dataset/provenance/baseline acceptance before implementation.
3. Windows Release / Install Smoke and on-device acceptance stay with the
   Windows runner and the owner's hardware, as recorded in
   `REMAINING_GAPS.md`.

— prepared 2026-12-24 on `freebuff/part34-phase0` basis (branch
`freebuff/5606c65543e27cfcf0b108f5-part34`).

## 8. Roadmap close-out addendum (r768)

Directive: "Implement remaining items of phase 5." A fresh probe of §3
against the tree showed three **Missing** rows were probe false negatives;
they are Existing, not new work:

| §3 row (was Missing) | Actual evidence in the tree |
| --- | --- |
| R-group decomposition | `ml/sar.py` — `RGroup`, `rgroup_decomposition`, `rgroup_table`; workspace cap `ml.sar`; `tests/test_sar.py` |
| Transporter-mediated DDI (P-gp / ABCB1, ABCG2) | `pkpd/ddi.py` — `P_GP_DDI_RECORDS`, `ddi_classification`, `qualification_metrics`, `ddi_network_summary`; ABCB1/ABCG2 in `pkpd/_physiology_data.py` |
| Batch virtual screening | docking campaign lane — `docking/workflow.py::run_vina_batch`, `/api/v1/docking/campaign`, census and `test_frontend_docking_campaign.py` |

True gaps implemented in r768 (no new dependency, offline-first):

- **Scaffold networks** — new `ml/scaffold_network.py`
  (`build_scaffold_network`, `scaffold_network_summary`, schema
  `pharmaml-scaffold-network/1`): two-tier graph (exact Murcko + generic
  scaffolds via RDKit), node/edge counts, acyclic count, invalid SMILES rows
  counted and listed verbatim (not a string / empty / unparsable), bounded
  rows; lazy exports in `ml/__init__.py`.
- **Exposure-response** — new `pharma/exposure_response.py`
  (`fit_exposure_response`, `predict_exposure_response`,
  `ExposureResponseFit`, schema `pharmaml-exposure-response/1`): Emax,
  sigmoid Emax (free or fixed Hill) and inhibitory Emax fitted with
  `scipy.optimize.least_squares` over the toolkit's own `pharma.pd` forward
  models; bounded parameters, n / R² / RMSE / nfev reported, flat-effect R²
  is `None` (undefined, never 0); validation errors are verbatim.
- **Docking → MD workflow pipeline** — two new workflow steps and one
  template: `docking.score` (`pharmaml.docking.scoring.
  ligand_efficiency_series` + optional `consensus_rescore`), `md.timeseries`
  (`pharmaml.md.study.metric_correlations` over `XvgSeries`), and the
  `docking-md` template (import → docking.score + md.timeseries → report)
  with the two new port kinds `docking_report` / `md_report`.
  `report.generate` now takes optional `docking_report` / `md_report` and
  its `metrics` input is optional (`required=False`), so the docking-MD
  report carries the docking score table, the top-ligand table and the MD
  per-group table without a metrics block.
- Registry pins: `STEP_REGISTRY` 11 → 13, `PORT_KINDS` 9 → 11,
  `TEMPLATE_REGISTRY` 3 → 4; Result Inspector and artifact summaries carry
  both report kinds. No workflow route request contract changed, so
  `contracts/openapi.json` is unchanged.
- Honest scope (stated in step notes, summaries, inspector limitations and
  template metadata): the pipeline scores an inline handoff table (per-frame
  MD rows joined with each ligand's docking columns); it launches no docking
  engine binary, reads no trajectory file and runs no MDAnalysis engine.
- New pins: `tests/test_phase5_remaining.py` (scaffold network, exposure-
  response, docking/md runners, `docking-md` end to end incl. PDF artifact,
  inspector tables and verbatim node failure); pin re-trues in
  `tests/test_workflow_engine.py`, `tests/test_phase5_workflows.py`,
  `tests/api/test_workflow.py`.
- Still NOT implemented: external scientific connectors (ChEMBL, PubChem,
  DepMap, GDSC) — offline-first runtime; `ml.evaluate`/docking/MD items in §3
  that are Partial stay Partial.

Verification for r768 is recorded in `worklog.md` (entry r768) and baseline
§19; commands ran in `/tmp/p34venv` with `PYTHONPATH=src`.

## 9. Docking-MD UI wiring and molecule-level MPO addendum (r769)

Directive: "Wire docking-md in UI. Then next phase 5 gap."

**docking-md UI wiring.**

- The Workflow Builder's template select and step chain are served from
  `GET /api/v1/workflow/templates` and `GET /api/v1/workflow/steps`, so the
  `docking-md` template (4 nodes) and the `docking.score` / `md.timeseries`
  steps already appear without a hardcoded template list. The missing UI
  slice was the Result Inspector's table summary: `wfTableSummaryText` in
  `frontend/src/features/ml/MLPage.tsx` fell back to raw JSON for the two
  new report kinds. It now renders `docking_report` as
  `ligands … · invalid … · duplicate repeats … · best LE …` and
  `md_report` as `groups … (analyzed) · rows … · metrics … · with
  correlations …`.
- Frontend lane pins in `WorkflowBuilderLane.test.tsx` were trued to the
  real registry (13 steps / 11 port kinds), the template stub gained
  `docking-md`, and new cases cover selecting that template (spec seeds
  `docking.score` / `md.timeseries` / both report ports, the chain renders
  the registry's own step titles, no leakage suffix is invented) and the
  ledger drill-down Result Inspector rendering both report-table summaries.
  `workflow-inspect-compare.test.ts` pins both tables through the parser.
- Verified: `bun run typecheck` exit 0; focused Vitest 16 passed across the
  two files. Frontend production build was not run.

**Next Phase 5 gap — molecule-level multi-parameter optimisation (MPO).**

- §3 row "Multi-parameter optimization" (Partial) named the missing slice
  as "not molecule-level MPO with property constraints". Implemented in new
  `src/pharmaml/ml/mpo.py` (`MPO_GOALS`, `MPO_SCHEMA = "pharmaml-mpo/1"`,
  `PropertyConstraint`, `score_mpo`; lazy exports in `ml/__init__.py`).
- Goals `maximize` / `minimize` / `target` / `range` with Derringer-Suich
  individual desirabilities (bounds, exponent, weight); the combined score
  is the weighted geometric mean (any zero desirability yields `0.0`);
  optional `required` constraints are acceptance gates. Properties resolve
  from frame columns verbatim when present, otherwise from
  `ml.admet.physchem_panel` over RDKit (computed estimates, not experimental
  facts). Ranking puts feasible rows first, then score descending, then row
  order; payload is JSON-safe and bounded (50 rows, 12 invalid rows).
- Honest accounting: non-string / empty / unparsable SMILES and non-finite
  property values are counted and listed verbatim, never dropped.
  Validation errors are verbatim `DataValidationError`s.
- Pins: new `TestMoleculeMpo` (5 tests) in `tests/test_phase5_remaining.py`
  plus one doctest. The §3 row stays Partial in the sense that MPO is a
  module only — no API route and no workflow step were added.
- Not changed: `contracts/openapi.json` (no route change), workflow
  registry (13 steps / 11 port kinds / 4 templates), external connectors
  (offline-first, still NOT implemented).

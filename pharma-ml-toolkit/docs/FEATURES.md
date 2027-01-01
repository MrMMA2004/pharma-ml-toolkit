# Feature inventory — the truthful traceability matrix

This is the §4.5 deliverable of the MASTER_PROMPT part 4 specification:
**every major feature classified honestly, with a feature-to-backend-to-UI-to-test
traceability matrix.** All evidence on this page was collected live against the
working tree (imports grepped, pages/cards/routes enumerated, tests collected
with `pytest --collect-only`), not copied from prose. This is a historical
inventory, not a current certification: counts and grades have not been
revalidated against every current UI and dependency profile. **Current
interface boundary:** the supported desktop application is React + TypeScript
hosted by Tauri 2; the separate Next.js console is another application. The
PySide6 page matrix below describes only the retired, archival UI and does not
state current Studio capabilities or feature parity. See
[frontend development notes](../frontend/README.md), [Part 5 audit](PART5_PHASE0_AUDIT.md),
and [test profiles](TEST_PROFILES.md) for current scope and bounded evidence.
Matrix inputs were frozen at v1.2.167 (`9130c6b`); the inventory itself ships
with v1.2.315 (the
r315 Phase-4 search/job-center/workspace rows and the Phase-5 glossary/
presets/doctor rows are registry-level additions, not matrix changes;
r312 added the `/api/v1/model-evaluation` conformal + coverage family and
the `/api/v1/dl/gnn` API lane — registry-level additions, not matrix
changes; r313 added the GNN GUI card in the Deep Learning workspace (the
frontend lane over the `/api/v1/dl/gnn` API) — the component-test count
moves with it, not the matrix;
r314 added the ADMET lane — the `/api/v1/admet` registry + scorecard
family over the vendored `ml/admet.py` backend plus the Machine Learning
workspace's "ADMET Profile" stage (both legs in one round, 8 route
tests + 7 component tests) — a registry-level addition, not a matrix
change;
r315 added the drug–target interaction lane — the `/api/v1/dta`
registry + paired-featurization family over the in-tree `ml/dta.py`
backend (DeepDTA's verbatim alphabets + the ECFP/AAC pairing) plus the
Machine Learning workspace's "Drug–Target Interaction" stage (both
legs in one round, 10 route tests + 8 component tests) — a
registry-level addition, not a matrix change;
r321 added the multi-objective optimization lane — the
`/api/v1/multiobjective` registry + optimize family over the in-tree
`ml/multiobjective.py` backend (the r319-gated API leg: the Pareto
front, the exact 2-D hypervolume indicator, NSGA-II's crowding, the
MOEA/D Tchebycheff decomposition driving both samplers) plus the
Machine Learning workspace's "Multi-objective Optimization" stage
(the r321 GUI leg, 8 component tests) — a registry-level addition,
not a matrix change;
r266 arena absorption landed the former E-row conformal/coverage/split-audit
suite from `arena/8696775e`; the r265 §24.3/24.4 rows were trued live;
the r271 Response AI web twin closed the last Studio-only row — census
35 cards / 30 routes; the r750 truing — the r749 freebuff absorption's
web-console `health` liveness route (commit e35e7441) landed without the
route-set pin following: the Windows Release unit gate caught the stale
29 pin on the clean rebuild dispatch (the same honest fix-up class as the
r730 fix, the lane the CI gate never carries); the r285/r286 rounds flipped the §11.5 Molecular
Docking and §11.6 PK/PD workspaces from shell to connected workflow
(7 of 9 rows) — registry flips, not matrix changes; the r272 round added the part9 Windows-installer
packaging suite under `packaging/windows/`, documented in its own
BUILD_REPORT, not as a GUI matrix row; the r273 round verified that
packaging policy for real by freezing the app on the Linux host —
`tools/freeze_equivalent.py` + `tools/freeze_smoke_driver.py`, the
evidence under `packaging/windows/evidence/`; the r289 round closed the
Phase Sixteen audit's one FAIL row — the §14.1 startup gate
(`services/api/startup.ts` + `app/StartupGate.tsx`: the whole shell
mounts inside the gate only after the handshake → health → WS-open
sequence, with 8 drift guards and the 12/12 no-injection browser
verification), an integration-level fix, not a matrix row; the r304 round completed the
Tk playground's true retirement — `playground.py` and its 753-test suite
left the shipped tree (the v1.2.141 declaration, finally executed) and
the r304 architecture-hygiene guard (`tests/test_architecture_hygiene.py`,
472 tests: the duplicate-symbol map, the library-surface import graph,
the mabel/noael parity grid, the SBOM artifact pins) re-trued the
collection to 8,362 — no matrix row changed: the retired surfaces were
never matrix rows; the r400 round consolidated the eight-group
round-evidence-screenshots duplicate class — 10 byte-identical
round-artifact twins retired with one canonical copy kept per group,
a docs-tree change, not a matrix row; the r432 part26 round added the
R07/R08 design-canvas extraction (the `services/design/canvasTokens.ts`
registry + the Introduction page's `DesignDirectionsCard` evidence card
+ the paired seven-color chart palettes with the semantic state tokens
and the two-palette settings picker), the R15 ML/DL result-card
explainability gallery (the SHAP runner with the client-side scope
gate, the CV fold-scores and loss-curve families — zero backend
changes), and the R16 capability-aware compute selector
(`GET /api/v1/system/compute-devices` + the `DeviceSelector` + the
honest ML/docking compute notes) — registry-level additions, not
matrix changes; the r433 part26 round (the NO-RELEASE round by owner
directive — the tree ships at v1.2.295 unchanged) added the R14
playground-parity feature-frame lane (`POST /api/v1/chemistry/
feature-frames/register` over the 20-family engine + the twelve
missing catalog families with the `ENGINE_FAMILIES` mapping + the
DatasetsPage feature-frame register mode) and the R11 computation-
lifecycle guard (`src/hooks/useActiveRun.ts` + the MD Execute and
Visualization Generate pilot wirings + the 66-file test-fixture
`onStateChange` re-pin) — registry-level additions, not matrix
changes;
r777–r780 (the absorption + verification close): the twenty-three-branch
absorption (r777/r778) landed the docking MOAD pocket-extraction lane
(`POST /api/v1/docking/moad-pocket` + the typed client + the Prepare
Receptor UI lane), the pkpd dimension-safe unit-conversion core with the
restored pharmacotherapy quick calculators (Configure stage), the
feature-selection job-lifecycle union (the FeatureSelectionLane job-mode
run + the useJob relay + cancellation UI beside the sync provenance-bound
apply), the nested-validation strict parser guards (task/model
consistency, fold bounds and numbering, metric range checks), the Image
Lab dedicated clients, the docking canonical ligand identity service,
the native Save As fallback with the framework hashing contract pins,
and the cell-line analysis operation descriptions; the r779 interleaved
seat added the reproducibility/provenance API family (`GET
/api/v1/ml/provenance/environment` + the declared-manifest builder +
the two pure-comparison lanes — backend-first, classified in the
connection audit) and the generative invalid-SMILES-vs-zero-score
distinction; r780 trued the lint/exec-bit state, the connection-audit
census (5 deliberate backend-only lanes) and the four web pins
(TEST 11,777 / COMPONENT 2,457 / FILE 2,923 / LINES 837,501) —
registry-level additions, not matrix changes). The §5
nine-card mapping (§10 below) was
derived live at v1.2.169.

For later incremental data-audit, uncertainty, validation, provenance, and
checkpoint-inspection entry points, see [Research workflows](RESEARCH_WORKFLOWS.md).
The matrix below remains a historical snapshot.

## Status legend (the six §4.5 classes)

| Code | Class |
| --- | --- |
| **A** | Implemented and tested |
| **B** | Implemented but incompletely tested |
| **C** | Backend available but not integrated into the GUI |
| **D** | Partially implemented |
| **E** | Not implemented |
| **F** | Blocked by an optional dependency or external engine |

The three honesty rules are applied literally:

1. **A GUI button is not proof of backend functionality** — every row's UI
   entry point was traced to the backend call it makes (Studio page imports,
   web route → bridge op → `pharmaml` function). CLI counts come from
   `python -m pharmaml --help` and `cli.py`'s 44 `add_parser` sites
   (8 groups / 36 subcommands).
2. **A backend function is not proof of GUI integration** — backend modules
   with no page, card, or route are listed as class **C** below, not hidden.
3. **A synthetic demonstration is not proof of real experimental or production
   data support** — features whose shipped demos are synthetic say so
   explicitly (§ "Synthetic-demo register").

## 1. Retired PySide6 interface — historical 18-page inventory

Backend column = modules the archived page imported/called at the inventory
baseline. Tests column = the historical page test + backend suites recorded
then; it is not a current UI-coverage claim. All pages additionally ride
`legacy/tests_ui/test_pages_smoke.py` (8 smoke tests) and the offscreen
platform checks (`legacy/tests_ui/test_headless_platform.py`,
`legacy/tests_ui/test_qt_doctor.py`) when that retired suite is run
explicitly from its quarantine home. Current React/Tauri Studio coverage is
documented separately in [`frontend/README.md`](../frontend/README.md) and
[`TEST_PROFILES.md`](TEST_PROFILES.md).

| Page (nav key) | Backend | UI tests | Backend tests | Status | Notes |
| --- | --- | --- | --- | --- | --- |
| Dashboard (`dashboard`) | `pharmaml` meta, `ml.models` registry, `ui.nine_cards`, `ui.widgets.workflow_guide` | `test_nine_cards.py` (26) + `test_workflow_guide.py` (26) + `test_workflow_guide_lint.py` (14) + `test_nine_card_first.py` (23) | — | **A** | Statistics panel + the §5 nine-card workflow-entry grid (exact directive order, live dependency probes, external-engine honesty, real `go_to` routing) + the Phase-3 polish since v1.2.170: the responsive 3/2/1 re-flow and the real screening-library SMILES preview on the Datasets card. |
| Data Explorer (`data`) | `utils.io` | `test_data_table.py` (6) | `test_io.py` (69), `test_data_loading.py`, `test_data_provenance.py` | **A** | Page-level depth is the data-table widget; the import/export library side carries 69 focused tests. |
| Chemistry Workbench (`chemistry`) | `chem.csv_standardize`, `chem.features`, `utils.io` | `test_chemistry_page.py` (13) | `test_chem_*`, `test_descriptors.py` (73), `test_csv_standardize.py` (57), `test_similarity.py`, `test_diversity.py` | **A** | RISM descriptors are opt-in (see §5). |
| PK/PD Workbench (`pkpd`) | `pharma.pk`, `pkpd.compartments` (incl. the r771 `scenario_summary` validated dose-scenario engine), `pkpd.events/nca_ext/ode` | `test_pkpd_page.py` (18), `frontend/src/features/pkpd/__tests__/PKPDQuickCalculators.test.tsx` | `test_pk.py` (49), `test_pd.py`, `test_pkpd_engines.py` (99), `test_dosage.py` (24), `tests/api/test_pkpd_chart_contract.py` (12) + the drift guard `test_pkpd_chart_contract.py` (7) + the vitest `ConcentrationTimeCharts.test.tsx` (6) — the part25 Phase-7 chart-contract lane | **A** | The Stage-4/5 charts ride the response's own arrays (times on every concentration-time family, the mean/p5/p95 envelope, the signed-elasticity tornado with the zero baseline) under the registered `docs/QA/PKPD_CHART_CONTRACT.md`. The r431 part26-R02/R04 round migrated the page to the shared `WorkflowShell` (the pilot: the `PKPD_STAGES` registry, the Overview + number-prefixed navigation, honest per-stage status, the boundary banner) with the seven vitest suites re-pinned to the shell's navigation. |
| Biology Workbench (`biology`) | `biology` (incl. `load_response_table`) | `test_biology_page.py` (13) | `test_biology.py` (93), `test_cellline_examples.py`, `test_variable_genes` parity | **A** | Demo cell-line data is synthetic-but-realistic (see §6). |
| Docking Workbench (`docking`) | `docking` | `test_docking_page.py` (17) | `test_docking.py`, `test_docking_prep.py` (84), `test_docking_contacts.py` (55), `test_pose_rmsd.py` (48), `test_receptor_bad_res.py` (15 — the part25 Phase-5 bad-residue lane), `test_grid_sites.py` (48 — the part25 Phase-6 auto-grid lane: the four valid sources + the LIGSITE-style pocket scan + the centroid refusal, pinned), `tests/api/test_docking_grid_site.py` (25) + the drift guard `test_frontend_docking_grid_site.py` (8), `test_campaign_preparation.py` (21, incl. the allow_bad_res campaign lanes) | **A** | Prep/parse/rescore only — no bundled docking engine (class **F** note in §5). The Contacts & PLIF tab ships the pose-level reading: contact geometry + interaction fingerprints (r264). The r430/r431 part26-R17 lane serves the two-panel poses-vs-control figure (the seventh figure family, the strict n_better/n_valid stats in the artifact metadata) with the r431 DockingPage button + the required explicit control score. |
| Model Analysis (`models`) | `ml.cv_results`, `ml.models`, `ml.training` | `test_model_analysis_page.py` (13) + `test_njobs_field.py` (TestModelAnalysisNJobs, 3) | `test_cv_results.py`, `test_ml_pipeline.py` (211) | **A** | part8 round 4: the manual n_jobs field feeds train_model and learning_curve (previously hard-pinned serial); invalid input falls back to serial with a shell toast. |
| ML Workbench (`mlworkbench`) | `ml` core, `ml.evaluation`, `ml.persistence`, `ml.tuner`, `ml.conformal`, `ml.calibration`, `ml.decision`, `ml.drift`, `ml.comparison`, `ml.multiplicity`, `ml.power`, `ml.coverage_diagnostics`, `ml.subgroups`, `ml.scaffold_coverage` (the part13 §9.3 scaffold-aware coverage bridge, r311 — backend-side; the Statistical tools tab's group selector stays manual), `utils.checkpoints` | `test_ml_workbench_page.py` (19) + `test_ml_statistical_tools.py` (11) + `test_active_learning_tab.py` (8) + `test_ml_statistics_batch2.py` (13) | `test_ml_pipeline.py` (211), `test_tuner.py` (118), `test_conformal.py`, `test_calibration.py`, `test_decision.py`, `test_drift.py` | **A** | Stacking/voting exposed; part8 round 4: the family benchmark takes the manual n_jobs field (previously serial) with the serial-fallback toast; round 5 added the §14.1 Active learning tab (pool holdout → six query strategies → ranked candidates with rationale → CSV export → measured-label import → retrain, no fabricated labels); the v1.2.187–188 Statistical tools tab (conformal intervals, calibration report, decision curve, drift detection, comparison test, p-value correction, power report, coverage by group, subgroup audit) + the v1.2.188 model-card writer (model_card module); boosting families optional-gated (§5). r312: the `/api/v1/model-evaluation` family (part13 Phase 4's queued API connection CLOSED — `conformal-regression` + `conformal-classification` (split | label-conditional) + `coverage-diagnostics` (groups | scaffold-aware) over the session model store, sync-only per the light-compute precedent, 17 route tests). |
| Unsupervised (`unsupervised`) | `ml.manifold`, `ml.unsupervised`, `utils.io` | `test_unsupervised_page.py` (23) | `test_unsupervised.py`, `test_manifold.py`, `test_hierarchical.py` | **A** | |
| Deep Learning (`deep_learning`) | `ml.neural`, `ml.transformer` (r367), `ml.cnn` (r367), `ml.autoencoder` (r367), `ml.numpy_neural`, `ml.runboard`, `ml.curation`, `ml.pruning`, `ml.quantization`, `ml.harness`, `ml.geometric`, `ml.gnn`, `ml.gnnxai`, `generative.gan`/`generative.diffusion` (r367, the feature-space pair in the Generative workspace) | `test_deep_learning_page.py` (27) + `test_dl_efficiency_lab.py` (6) | `test_neural.py` (95), `test_numpy_neural_checkpoints.py`, `test_runboard.py`, `test_umap.py`, `test_curation.py`, `test_pruning.py` (48), `test_quantization.py` (50), `test_harness.py` (56), `test_geometric.py` (36), `test_gnn.py` (48), `tests/api/test_model_evaluation.py::TestGnnApiLane` (13, r312), `test_transformer.py`/`test_cnn.py`/`test_autoencoder.py`/`test_generative_gan_diffusion.py` (83) + `tests/api/test_dl_architectures.py` (27, r367) + the vitest `CnnAutoencoderLane.test.tsx`/`FeatureGenerativeLane.test.tsx` (11, r367) | **A** | Torch optional-gated (§5). The v1.2.189 Efficiency lab (pruning + quantization + ZeRO planner) and GNN lab (motif train + explain) closed the Deep Learning cluster. r312: the GNN API lane — `POST /api/v1/dl/gnn-train` (inline graphs or the motif fixture, sync/job) + `POST /api/v1/dl/gnn-predict` (the graph models' own prediction path; `/api/v1/ml/predict` + `/ml/explain` refuse graph models up front with the pointer). r313: the GNN GUI card — the graph-lane section in the Deep Learning workspace over the same API (the live conv/pool vocabulary off the catalog, the synthetic/inline source switch with client-side validation, the job-mode COMPLETED relay, the predict lane with the class-probability columns; 7 component tests, `GnnLane.test.tsx`). The r432 part26 round: the result card's explainability lane (the honest torch refusal naming what IS covered + the loss-curve family over the run's own training history) and the R16 capability-aware device selector (the train config's device control renders only the measured options off `/api/v1/system/compute-devices`). |
| Generative Workbench (`generative`) | `generative`, `chem.oracles`, `chem.sa_scoring` | `test_generative_page.py` (31) | `test_generative.py` (291), `test_mcts.py` (12), `test_sa_score.py`, `test_generative_sa_cli.py` | **A** | The MCTS search rides the web twin too since v1.2.214 (the `gen-mcts` card over `scripts/mcts_bridge.py`). |
| Foundations (`foundations`) | `ml.stats`, `ml.inferential`, `profiling` | `test_foundations_page.py` (13) — end-to-end (`_start_stats()` runs the real Welch ANOVA / Tukey / Games-Howell / `profile_dataset`) | none dedicated | **B** | No focused library suite for `ml.stats`/`ml.inferential`/`profiling`; the 13 page tests are the only direct pins. |
| Best-of ML (`bestofml`) | `ml.adversarial/annsearch/apriori/catalog/privacy/recommend` | `test_bestofml_page.py` (19) | `test_campaign.py` (111), `test_catalog_foldins.py` (27), plus per-module suites | **A** | Six absorbed engines, four cards each. |
| Response AI (`responseai`) | `ml.drugresponse` | `test_responseai_page.py` (17) — end-to-end hill-fit/metrics/rank over the real module (the module's first tests rode the page) | `test_drugresponse.py` — the focused headless suite | **A** | The web twin rides since v1.2.215: the `ml-drugresponse` card over `scripts/drugresponse_bridge.py` (hill / metrics+rank / model / cv, the page's four headline tabs; the deeper diagnostics stay desktop-side). The dedicated backend suite closed the old B note. |
| Image Lab (`imagelab`) | `biology` imaging, `chem.descriptors`, `chem.similarity`, `viz.export` | `test_image_lab_page.py` (18) + `test_image_1to1_246.py` (16) + `test_image_subpixel_245.py` (16) + `test_image_hover_probe.py` (20) | `test_export_images.py`, `test_viz.py` (221) | **A** | Pixel-policy pins are first-class tests. |
| Molecular Dynamics (`molecular_dynamics`) | `md`, `viz` | `test_molecular_dynamics_page.py` (3) | `test_md_analysis.py` (63), `test_md_cv.py` (65), `test_md_plots.py` + `test_viz_md_plots.py` | **A** | Page-test depth is 3 but the feature's backend+web coverage is the deepest in the toolkit (5 bridge ops, 5 cards). Synthetic trajectories (§6). |
| Utilities (`utilities`) | `chem.converters`, `docking` collect, `pharma`, `utils.io`, `viz`, §17A/B `studio.pipelines` (workflow templates + sequential engine), §17C `studio.comparison`, §17D `studio.reports` | `test_utilities_page.py` (19), `test_design_tokens.py` (20), `test_font_loader.py` (8), `test_mono_adoption.py` (8), `test_marker_discipline.py` (9), `test_theme_screenshots.py` (7), `test_biology_expression_path.py` (8), `test_focus_visibility.py` (13), `test_chart_export.py` (12) + `test_workflow_templates.py` (13) + `test_experiment_compare.py` (4) + `test_run_report.py` (3) + `test_resource_monitor.py` (6) | `test_converters.py` (74), `test_format_converters.py` (50), `test_campaign.py` (111), `test_approvals.py` (15), `test_workflow_pipelines.py` (19), `test_experiment_comparison.py` (10), `test_run_reports.py` (8), `test_report_figures.py` (5), `test_workspace_gaps.py` (5) | **A** | Campaign + approvals management live here; round 24 added the §17A workflow-template tab (7 chains) and the §17B sequential pipeline engine; round 25 added the §17C experiment comparison (Job Center multi-select → compatibility groups, cross-condition pairs refused) and the §17D scientific run report (eight sections, units + sig-figs, no auto-conclusions); round 26 closed §17: the §17E live resource monitor in the Job Center, card-integrated forms for all seven templates (every chain runnable from the tab), and the §17G favorites/export-folder-recall/layout-prefs workspace extensions; round 27 embedded exported PNG figures into the §17D run reports (HTMLReport.add_image — the file's own bytes, missing files stay honest text lines), auto-listed the response screen's compound values, auto-detected SMILES columns from any CSV header, and restored the utilities last-opened tab from the layout preference.; round 28 landed the part7 visual identity: the studio theme provider (QSS generated from ui/design_tokens.py — Deep Navy + Warm Ivory + Electric Lime, light and dark, studio/light the fresh-install default with persisted choices preserved), the bundled Inter + JetBrains Mono (SIL OFL) with full fallback chains, and the Okabe-Ito scientific chart palette wired through ChartPalette.; round 29 completed the identity's adoption: set_mono() pins JetBrains Mono on the technical widgets (SMILES input, Vina box config, four audit/SAR log panes) with the three-provider font contract pinned in tests, PlotPanel enforces marker discipline (flagged low-contrast light-theme series gain symbols/shapes, keyed by a per-panel counter that resets on clear), screenshot regression verifies both themes at the pixel level (real offscreen grabs: ivory canvas + white cards + navy status in light; midnight + elevated surface in dark), and the biology page's MAD + biomarker tabs share one expression-matrix path row (bundled default, Browse, live preview, cache invalidated on change).; round 30 closed the loop: the Ligand Sets reconciliation now rides the session report (a ligands group with the bucket-count metrics card, a bar-trace comparison figure through the report bridge, and per-bucket name tables capped at 50 with an honest +N confession), keyboard focus is visible on every focusable widget class across all nine workspaces (16 accent-colored :focus rules in the studio QSS, audited by test), and every chart-bearing page carries an Export chart… button wired to the §17 raster engine at the 640×480 legibility floor. |
| Settings (`settings`) | (none — Qt/theme/app settings only) | smoke only | `test_theme_manager.py` (15), `test_app_settings` via main-window tests | **B** | No backend surface by design; theme/settings logic is tested, the page itself is smoke-only. |

## 2. The web console — 9 sub-tabs, 64 always-rendered cards, 30 API routes

Cards are the canonical `PLAYGROUND_CARDS` registry
(`src/components/explorer/playground/card-directory.ts`, 64 entries, pinned
by `TestCardFinderParity` + the E2E probe that walks every entry — the r723
Data & Tables + PK/PD calculator lanes and the r724 Chem Lab / Diagnostics /
Deep Learning / docking / generative gap closures are all finder-registered). Routes are
the live `src/app/api/**/route.ts` set. Backend columns trace through the
`scripts/*_bridge.py` processes to the real `pharmaml` functions.

| Area | Cards | Routes | Backend | Tests | Status |
| --- | --- | --- | --- | --- | --- |
| Calculators | `crcl`, `bsa`, `pediatric`, `loading`, `halflife`, `auc`, `pd-emax`, `units`, `renal-dose`, `infusion`, `tdm-trough` (11 — the r723 renal/infusion/TDM trio) | — (client-side TS) | TS ports of `pharma.pk`/`pharma` formulas; `UnitConverterParity` pins the converter | `test_web_parity.py` (74, unit-converter + contracts), E2E ritual | **B** — TS cards render+interact under E2E; only the unit converter has an automated TS↔Python parity pin; the clinical formulas share the spec, not a test |
| Data & Tables (r723/r724) | `audit-csv`, `merge-csv`, `split-csv`, `clean-csv`, `activity-pic50`, `split-overlap`, `merge-folder`, `campaign-files`, `export-word`, `heatmap` (10) | — (client-side TS over `src/lib/table-tools.ts`) | CSV audit / merge / split / clean / pIC50 / overlap-exact are pure TS (`table-tools.ts`, 10/10 node tests); the folder merge + campaign planner are upload-driven dry-runs; `export-word` rides the studio bridge → `python-docx`; the heatmap explorer renders colormaps/ROI/histogram client-side | `tests/table-tools.test.ts` (10), `TestCardFinderParity` census 64, the studio-bridge lane tests | **A** for the TS table ops; the docx export is bridge-verified |
| Chem Lab (r724) | `chem-structures`, `chem-descriptors`, `chem-similarity`, `chem-selfies`, `chem-scoring` (5) | `studio` (the unified zod-validated route over `scripts/studio_bridge.py`, 17 actions) | Structure converter/3D writer, descriptor + fingerprint tables, similarity matrix + threshold scan, SELFIES codec round-trip audit, REINVENT score transforms — all via the studio bridge → `chem.*` (real rdkit/selfies on the server) | `TestCardFinderParity` census 64, the studio bridge lane tests (each action verified with sample payloads) | **A** (bridge-verified per action) |
| Diagnostics (r724) | `diag-validation`, `diag-uncertainty`, `diag-environment`, `diag-manifest` (4) | (rides `studio`) | Nested validation, held-out uncertainty, reproducibility environment, declared-manifest compare — via the studio bridge → `ml.validation`/`ml.uncertainty`/the environment probe | same studio bridge lane tests | **A** (bridge-verified; the manifest compare covers declared metadata, not training proof) |
| PK / PD Explorer | `pk-regimen`, `pk-profile`, `pk-pd-effect`, `pk-nca` (4) | `ml/dataset`, `ml/dataset/csv` (data plumbing) | `pkpd.*` engines via TS simulation (`src/lib/pk-pd.ts`) | `test_pkpd_engines.py` (99) pins the engines; session-report contracts | **B** — same TS-parity structure as calculators |
| Machine Learning | `ml-setup`, `ml-calibration`, `ml-drugresponse`, `ml-deep` (4) + post-run cards (results/leaderboard/comparison/tuning — deliberately not in the finder registry) | `ml/train`, `ml/compare`, `ml/tune`, `ml/ad`, `ml/shap`, `ml/learning-curve`, `ml/drugresponse` (7) | `ml` core via bridges; SHAP via `scripts/shap_bridge.py` → `ml.explain`; drug-response learning via `scripts/drugresponse_bridge.py` → `ml.drugresponse` | `test_ml_pipeline.py` (211), `test_explain.py` (115), `test_drugresponse.py`, `TestApplicabilityDomainParity`, `TestLearningCurveContract`, `TestAcquisitionParity`, `TestHyperbandRungFold`, `TestDrugResponseBridge`, `TestDrugResponseWebWiring` | **A** The r430/r431 part26-R21 lane: the separate semi-supervised REGRESSION surface (engine + API + client at r430; the r431 MLPage card — the stage-18 twin with the mirror gate, the per-iteration pseudo-label audit and the supervised-baseline comparison tables rendered). The r432 part26-R15 lane: the train result card's "Explainability & plots" section — the SHAP runner over the just-trained model (the client-side scope gate mirroring the engine's contract: the tree families accepted, adaboost/xgboost-classifiers refused up front), the ranking bar + beeswarm preview + digest-verified artifact downloads, and the CV fold-scores chart family over the run's own data. |
| Biology | `bio-biomarkers` (1) + post-run matrix cards | `biology/biomarkers` (1) | `biology` biomarker discovery | `test_biology.py` (93), `TestVariableGenesParity` | **A** |
| Docking | `dock-parse`, `dock-torsion`, `dock-vina-scan`, `dock-rescore`, `dock-pose-rmsd`, `dock-pocket`, `dock-receptor`, `dock-campaign` (8 — the r724 pose-RMSD/pocket-extraction/receptor-prep/campaign-wizard quartet, plan-only for the campaign) | `docking/parse`, `docking/prep`, `docking/rescore` (3) | `docking.parsing/prep/rescore` via bridges | `test_docking.py`, `test_docking_prep.py` (84), `test_pose_rmsd.py` (48), `TestDockingConfigsParity` | **A** |
| Cheminformatics | `feat-factory` (1) | `chem/features`, `chem/sa-score` (2) | `chem.features`, `chem.sa_scoring` via bridges; since v1.2.283 also `POST /api/v1/chemistry/sa-score` on the sidecar (the frozen/installed reference lane) | `test_features.py` (119), `test_sa_score.py`, `test_sa_score_data.py` (16 — the official fpscores SHA-256 pin, the digest-gated unpickle, the `_internal`-free resolver), `test_sa_score_packaging.py` (11 — both specs' build guard, the validator, the sidecar verifier, the doctor, the Linux frozen-probe evidence), `tests/api/test_chemistry_sa_score.py` (17) | **A** |
| Ligand prep | `ligand-prep`, `ligand-batch` (2) | (rides `docking/prep`) | `docking.ligands` GPF/DPF writers | `test_docking_prep.py` (84) | **A** |
| Reconciler | `ligand-sets` (1) | — | TS reconciliation over uploaded sets | session-report contracts + E2E | **B** — TS-side, E2E-verified only |
| Generative | `gen-topology`, `gen-breed`, `gen-sa-score`, `gen-mcts`, `gen-ga`, `gen-rl` (6 — the r724 genetic + reinforcement optimizers over the studio bridge) | | `gen/surgery`, `gen/mcts` (2) | `generative` surgery + the ChemTSv2-style `MctsOptimizer` search via `scripts/surgery_bridge.py` + `scripts/mcts_bridge.py` (real RDKit + torch on the server) | `test_generative.py` (291) subsets, `test_mcts.py` (12), `TestSurgeryBridge`, `TestSurgeryWebWiring`, `TestMctsBridge`, `TestMctsWebWiring` | **A** |
| Molecular Dynamics | `md-xvg`, `md-traj`, `md-hbond`, `md-saltbridge`, `md-cv`, `md-eco` (6) | `md/trajectory`, `md/hbond`, `md/saltbridge`, `md/cv`, `md/xvg` (5) | `md.*` via `scripts/md_bridge.py` (5 ops) | `test_md_analysis.py` (63), `test_md_cv.py` (65), `TestMdCvBridge`, `TestMdCvWebWiring` | **A** — the newest card (`md-cv`, r258) has the deepest bridge pins |
| Session report | `session-report` (1, above the tab strip) | `report/session` (1) | `viz`/report bundle via `scripts/report_bridge.py` | `TestSessionReport*` (7 classes) + preview-contents census | **A** |
| Toolkit internals | — (download panel, API reference, file tree) | `toolkit/download`, `toolkit/file`, `toolkit/reference`, `toolkit/tree`, `toolkit/zip-size` (5) + `health` (the web-console liveness probe — the r749 freebuff absorption's pair member, e35e7441; 200 + `{status: ok}` JSON, no-store, the deploy smoke check) | zip homes, `toolkit-fs.ts` | zip endpoint exact:true pinned every round; `test_requirements.py` | **A** |

## 3. The backend library — module-by-module

Line/file counts are live `wc` over `src/pharmaml/<pkg>/*.py` at the freeze
commit. "GUI" = Studio page(s); "Web" = card(s)/route(s) from §2.

| Package | Size | Feature headline | GUI | Web | Tests | Status |
| --- | --- | --- | --- | --- | --- | --- |
| `chem` | 24 files / line count pending remeasurement | standardize, bounded structures converter (SMILES/tautomer/ETKDGv3 SDF), descriptors (incl. RISM opt-in), tables, similarity, diversity, SELFIES, SA scoring, oracles, the r303 chirality toggle (`compute_fingerprints(include_chirality=…)` morgan-only, default OFF — byte-identical history; `FeatureConfig.include_chirality` recorded in metadata; the `/api/v1/chemistry/fingerprints` field + the Datasets fingerprint-card toggle) | Chemistry | `feat-factory`, `gen-sa-score` | `test_chem_*`, `test_descriptors.py` (73+8 chirality), `test_selfies_codec.py`, `tests/api/test_chemistry_structures_convert.py`, `test_sa_score.py` | **A** |
| `ml` | 69 files / 67,251 L + the r303 Williams lane (`ml/applicability.py::leverage_williams` — the hat-matrix leverage + standardized-residual band, regression-only, 23 unit tests; `/api/v1/applicability-domain/leverage-williams` job/sync + the plot_williams artifact; the React/Tauri ML workspace's AD stage carries the live Williams lane) | registry (30+ estimator families), train/evaluate, persistence, CV diagnostics, HPO/multiobjective, XAI, drugresponse, unsupervised/manifold, adversarial, privacy, recommend, apriori, annsearch, catalog, runboard, umap, curation; the r731 part30 Phase-4 AD feature space (ml/ad_space.py — the full/subset/PCA representations fitted on training rows only, the model keeping its FULL matrix; the /analyze + /leverage-williams lanes accept 1000+-feature models through the auto-PCA space, the paste lane's 50-cap held as the explicit method-level constraint);  the r430 part26-R21 semi-supervised REGRESSION lane (ml/semi_supervised_regression.py — ensemble-agreement self-training with the per-iteration pseudo-label audit + the mandated supervised-baseline MAE/RMSE/R2 comparison, the route refusing classification datasets as the classification lane refuses regression) | ML Workbench, Model Analysis, Foundations, Best-of ML, Response AI, Deep Learning, Unsupervised | `ml/*` cards + routes | `test_ml_pipeline.py` (211), `test_tuner.py` (118), `test_explain.py` (115), `test_hpo.py` (64) + 20 more suites | **A** (except the §4 C-list) |
| `viz` | 23 files / 19,403 L (re-measured r437: the part26 R22 `gene-phenotype-concordance` family joined — `amr_plots.py` 1,782 L + the `__init__` exports) | publication plots, interactive (express-layer), MD plots, docking contact-map/PLIF twins, SA-score distributions, export bundle, PDF reports, the part26 R20+R22 Bacteriology & AMR figure families (AST S/I/R heatmap, MIC distribution, stacked antibiogram, resistance prevalence with Wilson CI, surveillance trend, genome QC, the ML ROC/PR/calibration drawn from REAL per-row evaluation scores, and the gene-phenotype concordance joining the imported gene-call sets to the called interpretations) | every page; Utilities; the Bacteriology figure cards; the r436 part26 R10/R19 increment rides the frontend: every workflow-owned figure post carries provenance.workflow (the six client lanes pinned by the drift guard), the WorkflowArtifactsCard refreshes itself on the session bus's terminal-result events, and the generic Visualization surface is comparison-only (>=2 distinct workflow IDs, an honest refusal below that) | session report | `test_viz.py` (229), `test_viz_md_plots.py`, `test_export_images.py`, `test_generative_result_sa.py`, `test_amr_plots.py` (35, the R20+R22 known-answer suite) | **A** |
| `api` | the FastAPI service layer (r275) + the r372 part21 evaluation-curves extension: `api/evaluation_curves.py` — the predict pass's evaluation block now carries the sample-derived diagnostics (regression: the residual histogram + summary stats + normal Q–Q; classification: per-class P/R/F1/support in the estimator's own class order + the one-vs-rest ROC/PR curves + the binary reliability diagram, each class's own prevalence as the PR baseline) computed server-side from the pass's aligned rows + probabilities, every attachment conditional on its real data being present | ML + DL (the SHARED `components/evaluation/` layer — both workspaces render one component over one contract, r372) | the same `/api/v1/ml/predict` answer | `tests/api/test_ml_predict_evaluation_curves.py` (7) + the vitest `EvaluationCharts.test.tsx` (10) + `EvaluateStageCharts.test.tsx` (2) | **A** |
| `generative` | 16 files / 9,682 L | graph surgery, ring topology moves, breeding, MCTS search, SA-constrained generation, the raw-SA results lens (`sa_frame` / `filter_by_sa` / `sa_summary`) | Generative | `gen-*` cards | `test_generative.py` (291), `test_mcts.py` (12), `test_generative_result_sa.py` (31) | **A** |
| `pharma` | 19 files / 12,545 L | PK summaries, dosing design, unit conversions, pharmaceutical calculators | PK/PD, Utilities | calculators (TS ports) | `test_pk.py` (49), `test_dosage.py` (24), `test_units.py` (25) | **A** |
| `docking` | 16 files / 10,152 L (raw `wc -l` excl. `__init__.py`, re-measured r416 — the honest re-true: the r415 row's 12/8,266 undercounted the package; the `grid_sites.py` auto-grid lane joins) | ligand/protein prep (GPF/DPF), output parsing, torsion QA, consensus rescore, DOCKSTRING benchmark boxes, contact geometry + PLIF fingerprints, the part25 Phase-6 auto-grid lane (the four valid sources + the LIGSITE-style pocket detector + the pinned centroid refusal), the r430 part26 lanes: the R09 engine-failure evidence belt (returncode + decoded stdout/stderr + safe command + the durable .failure.log across run_vina / run_autodock4 / run_vina_batch) and the R17 two-panel poses-vs-control figure (pose_control_statistics + the seventh figure family with the strict n_better/n_valid stats in the artifact metadata) | Docking, Utilities | `dock-*` cards | `test_docking*.py`, `test_docking_contacts.py` (55), `test_pose_rmsd.py` (48), `test_grid_sites.py` (48) | **A** (engine: class **F**) |
| `pkpd` | 15 files / 7,375 L (re-measured r771: the +174 = the `scenario_summary` validated engine + the `ScenarioSummary` export riding in `compartments.py` — the `pkpd.scenario` step's library home) | compartment ODEs, events, NCA, PD engines, dose-scenario summaries | PK/PD | PK/PD Explorer | `test_pkpd_engines.py` (99) | **A** |
| `amr` | 14 files / 6,177 L (re-measured r435: the +51 = the part26 R20 `score_rows` exposure in `ml.py` — the per-row evaluation scores the ROC/PR figure draws; 6,126 at r434, the row honestly added that round — the package had been missing from this table since part24) | the Bacteriology & AMR workspace engine (part24/part25/part26): taxonomy (seed + the NCBI-taxdump/BacDive data-driven import lane), isolate registry (duplicate flagging, never merged), antibiotic catalog (AWaRe), raw AST validation (censoring operators), the versioned breakpoint engine (EUCAST/CLSI/FDA providers, synthetic-demo tables only, no cross-standard fallback), resistance phenotypes (MDR/XDR/PDR coverage arithmetic), genomics adapters (AMRFinderPlus TSV + ResFinder JSON, NOT_ASSESSED gate, discordance both-sides), epidemiology (antibiogram with first-isolate policy + Wilson CI, surveillance CSV import), AMR ML (leakage-controlled synthetic cohorts), the part26 R12 genome-assembly upload lane (validated FASTA/FA/FNA + GenBank/GBK/GBFF: magic/alphabet/length/record-count caps, sha256 + immutable retention + parsed normalized representation, isolate-linked provenance, duplicate flagging; FASTQ honestly refused); the part26 R20 figure lane (the trainer exposes per-row evaluation scores per split — the figure's recomputed AUROC equals the reported one; `POST /api/v1/amr/figures/{family}` serves all eight families (the R22 `gene-phenotype-concordance` joins the session's imported gene-call sets — the store keeps the full records with their resistance classes beside the symbol display lane — to the called interpretations through the import lane's coarse class matching, single-sided isolates stated, never dropped) through the REAL engine + the digest-verified artifact lane, consumed by the SPA figure cards (the genomics stage carries two: genome-qc + the concordance card)) | Bacteriology & AMR (all 11 stages) | `amr` lanes via the workspace client | 10 suites: `test_amr_domain`, `_breakpoints`, `_resistance`, `_genomics`, `_genome_upload` (27), `_epi`, `_ml`, `_taxonomy_sources`, `_workspace_audit`, `tests/api/test_amr.py` (33), `tests/api/test_amr_figures.py` (20, the R20+R22 figure lane) | **A** (breakpoint tables: synthetic-demo honesty class; CARD/RGI license-gated; FASTQ unsupported by content sniff) |
| `biology` | 6 files / 3,508 L | cell-line response tables, biomarker discovery, variable genes | Biology, Image Lab, Response AI | `bio-biomarkers` | `test_biology.py` (93) | **A** |
| `md` | 11 files / 3,683 L | synthetic trajectories, RMSD/RMSF, H-bond & salt-bridge timelines, PLUMED-style CVs, XVG parsing | Molecular Dynamics | 6 `md-*` cards, 5 routes | `test_md_analysis.py` (63), `test_md_cv.py` (65) | **A** (data: synthetic — §6) |
| `utils` | 7 files / 3,185 L | io, checkpoints, conversions | all | — | `test_io.py` (69), `test_checkpoints.py` | **A** |
| top-level | 9 files | `cli.py` (16 command groups), `data.py`/`data_profiling.py`/`profiling.py`, `config`, `exceptions`, `logger` | Foundations, Utilities | — | `test_cli_features.py` (96), `test_data_*`, `test_format_converters.py` (50) | **A** |

## 4. Backend-only modules — class C (no GUI integration, by honest grep)

These modules have real implementations and real tests, and **no** Studio
page, web card, or API route references them. They are importable library
surface (and CLI where noted) — listed here instead of being papered over.
**EMPTY since v1.2.190** — every backend module has a GUI workflow
(`ml/conformal.py` left in v1.2.187, the ML statistics cluster in
v1.2.188, the Deep Learning cluster in v1.2.189, and v1.2.190's batch-4
closer: the classification conformal card on the Workbench's Statistical
tools tab plus the split-overlap audit and SAR matched-pairs panels on
the Data Explorer).

| Module | Tests | What it does | Why no GUI |
| --- | --- | --- | --- |
| *(none — the class-C table is empty)* | | | |

Internal plumbing that is tested but intentionally not user-facing(classified under its parent feature, listed for honesty):
`ml/split_categorical` (stratified splits), `ml/scoring_transforms`,
`ml/catalog` fold-ins, `ml/harness` early-stopping callbacks.

## 5. Optional-dependency and external-engine boundaries — class F

Everything in the pinned stack (`requirements.txt`) is installed in the
shipped environment and tested green; these rows are about what happens
**without** the dependency or engine, so users are never surprised:

| Feature | Gate | Behaviour when absent |
| --- | --- | --- |
| `xgboost` / `lightgbm` / `catboost` families | optional imports in `ml/models.py` | clean `OptionalDependencyError`; registry skips the family |
| Torch DNN / residual DNN | optional import in `ml/neural.py` | clean refusal; the numpy MLP remains available |
| SHAP explanations | `ml/explain.py` + `scripts/shap_bridge.py` | clean refusal; permutation importances remain |
| 2D structure depiction | optional `rdkit` wheel (`[chem]` extra) in `chem/depiction.py` | typed `DependencyError` naming the fix; the API's `/chemistry/structure/svg` route answers 422 with the `pip install -e '.[chem]'` hint — never a bare 500 |
| `meeko`/`gemmi` prep paths | `docking/receptor.py`, `chem/standardize.py` | fallback parsers; prep card reports the limitation |
| **Docking execution itself** | compatible Vina runtime + user-supplied receptor PDBQT | the source/ZIP bundles Windows engines; native builds or Wine may be needed; Studio focuses on prep/parse/rescore/consensus; **scores are user or engine-generated inputs** — a target-table entry is not a docking result (the `dockstring.py` docstring's own contract) |
| **Real MD trajectories** | external GROMACS/PLUMED (never bundled) | analysis runs on the deterministic synthetic demos; XVG/COLVAR parsers accept real exports when the user supplies them |
| DOCKSTRING 260k-ligand dataset | external download | only the 58 target boxes + benchmark objectives ship |

## 6. Synthetic-demo register (honesty rule 3)

These features are fully implemented and tested, **and** their shipped
demonstrations are synthetic — none of them claims real experimental or
production data support:

- **MD trajectories** (`md/trajectory.py`): deterministic helix/ligand demos;
  the salt-bridge demo *is* the distance-only criterion, stated as such.
- **Cell-line response tables**: designed demo matrices, loadable real CSVs.
- **Docking scores**: user inputs throughout; the benchmark boxes carry no
  results.
- **Generative oracles**: in-house synthetic objectives (SA/QED-style),
  not wet-lab assays.

## 7. CLI surface (8 command groups, 36 subcommands, 96 tests)

`models`, `data inspect|split|convert`, `ml train|compare|check|tune|ad`,
`chem pic50|descriptors|rism|compare|merge`, `pharma pk|dose|approvals`,
`docking scan|check|prep-ligands|prep-protein|dpf|collect|torsion|gpf-scan|
vina-scan|rescore` (+ `campaign list|distribute|cleanup|delete|reindex`),
`biology audit|top`, `generative run|corpus` — pinned by
`test_cli_features.py`.

## 8. Notebooks

8 executed notebooks (7 `complete_*_workflow` + `pharmaml_walkthrough`) with
7 clean no-output twins, re-executed at every release (the r260 OOM ritual:
dev server down, foreground run, error-outputs=0, home-path-survivors=0).

## 9. Status summary

Counted over the matrix rows above (18 Studio pages, 12 web areas,
11 backend packages, 0 backend-only modules):

| Status | Count | What |
| --- | --- | --- |
| **A** | 46 | implemented and tested end-to-end (the §5 nine-card workflow dashboard rides the Dashboard row — see §10; A grows by three in v1.2.190 as the last class-C modules ride the ML Workbench and Data Explorer rows) |
| **B** | 6 | implemented, incompletely tested — settings (smoke only), foundations + responseai (page-suite-only backends), TS calculators + PK/PD explorer + reconciler (no automated TS↔Python parity pins) |
| **C** | 0 | backend-only — none since v1.2.190 (see §4: the class-C table is empty) |
| **D** | 0 | nothing currently classified **D** — the nine-card workflow dashboard moved to **A** in v1.2.169 (§10) |
| **E** | 0 | nothing currently classified **E** — the conformal/coverage/split-audit suite landed in v1.2.173 (the `arena/8696775e` absorption, formerly "PR #9 parked") and moved to **C** |
| **F** | 3 | docking execution (external Vina), real MD data (external GROMACS/PLUMED), DOCKSTRING dataset (external download) |

## 10. The nine-card dashboard mapping (§5 of the directive)

Shipped v1.2.169: the Studio home renders the directive's nine
high-level cards as navigation and workflow entry points onto the
existing pages — never duplicated implementations. The single source
of truth is `ui/nine_cards.py` (`NINE_CARDS`);
`legacy/tests_ui/test_nine_cards.py` (26 tests) pins the exact order, the
mapping below, live coverage of every specialized page, the
exception-safe dependency probes, and the `go_to` routing through the
real MainWindow. The page stack stays 18 widgets.

Phase-3 polish (§8, v1.2.170): the grid is responsive —
`NineCardGrid` re-flows the SAME card widgets row-major across three,
two (below 880 logical px) or one (below 560) columns, always in the
§5 order, never rebuilding state — and the Datasets card carries a
real SMILES preview: the genuine first row of
`examples/data/screening_library.csv` (aspirin) rendered through the
Studio's own §22 `MoleculeRenderer`, with the honest text refusal
when rdkit or a QApplication is absent. No other card renders a
molecule ("where meaningful", not everywhere).

| # | Card | Entry points (nav keys) | Backend home | Tests |
| --- | --- | --- | --- | --- |
| 01 | Introduction | `dashboard` | `pharmaml` meta | `test_nine_cards.py` |
| 02 | Datasets | `data`, `chemistry`, `utilities` | `utils.io`, `chem.*` | `test_nine_cards.py`, `test_io.py`, `test_structure_converter_workspace.py`, `StructureConverterPanel.test.tsx` |
| 03 | Machine Learning | `models`, `mlworkbench`, `unsupervised`, `bestofml`, `foundations` | `ml.*` | `test_nine_cards.py`, `test_ml_pipeline.py` |
| 04 | Deep Learning | `deep_learning` | `ml.neural`, `ml.pruning`/`ml.quantization`/`ml.harness` (Efficiency lab), `ml.geometric`/`ml.gnn`/`ml.gnnxai` (GNN lab) | `test_nine_cards.py`, `test_dl_efficiency_lab.py` |
| 05 | Generative AI | `generative` | `generative.*`, `chem.selfies_codec` | `test_nine_cards.py`, `test_generative.py`, `tests/api/test_generative_selfies_roundtrip.py`, `SelfiesCodecPanel.test.tsx`, `RlLane.test.tsx` |
| 06 | Molecular Docking | `docking` | `docking.*` (platform-dependent engine runtime) | `test_nine_cards.py`, `test_docking.py`, `test_docking_prep.py` |
| 07 | PK/PD | `pkpd`, `biology`, `responseai` | `pkpd.*`, `pharma.*` | `test_nine_cards.py`, `test_pkpd_engines.py` |
| 08 | Molecular Dynamics Analysis | `molecular_dynamics` | `md.*` (data external) | `test_nine_cards.py`, `test_md_analysis.py` |
| 09 | Visualization | `imagelab` | `viz.*` | `test_nine_cards.py`, `test_viz.py` |

The optional-dependency chips are computed live per card
(`probe_available` — one honest import probe, never a hardcoded
answer): `shap` (ML explanations), `torch` (DL + generative backends),
`rdkit` (generative scoring + docking prep), `matplotlib` (figure
export). The class-F boundaries are stated on the cards themselves:
docking execution needs a compatible engine runtime plus user-supplied receptor
PDBQT (source/ZIP includes Windows engines; native builds or Wine may be
needed, and scores are user or engine-generated inputs). MD
trajectories come from external GROMACS/PLUMED runs (the analysis
engines are bundled, the simulations are not).

**Maintenance rule**: this file must be re-trued whenever a page, card,
route, backend module, or §5 nine-card entry is added or retired — the
`tests/test_feature_inventory.py` suite fails the release if the matrix
drifts from the live registries (18 pages, 34 cards, 28 routes, the
9-card mapping, the C-list, the six legend classes).

# Windows Studio Legacy / Web GUI Parity Review — 2026-12-30

## Executive summary

The supported installable Windows product is the React + TypeScript frontend hosted by Tauri, backed by the local FastAPI/Python service. The retired Python launcher and archived Playground are historical evidence only; they are not valid packaging entry points and must not be reintroduced as parallel applications.

The audit compared:

- Archived legacy desktop implementation and UI tests under `legacy/ui/pages/` and `legacy/tests_ui/`.
- Historical Playground copies under `scratch/r337-wip/` and `scratch/quarantine_*/`.
- The current installable Studio frontend under `frontend/src/features/`, its service clients, backend routes, and shared workflow shell.
- The separate Next.js Web Console cards under `src/components/explorer/playground/`.
- The full `upload/` inventory, including old scripts, notebooks, executables, screenshots, design prompts, and project archives.

The clearest safe parity gap was the legacy **Table Tools** surface. Its eight operations already had validated Python engines and tests, but the installable Datasets workflow did not expose them. This gap is implemented on branch `feat/windows-gui-legacy-parity-2026-12-30` as a single Datasets Inspect panel, without adding a ninth stage or mutating source datasets.

## Product boundaries and source findings

### Supported installable Windows Studio

The shipping UI comprises ten workflows:

1. Introduction
2. Datasets
3. Machine Learning
4. Deep Learning
5. Generative AI
6. Molecular Docking
7. PK/PD
8. Molecular Dynamics Analysis
9. Bacteriology & AMR
10. Visualization

The current architecture is the local-first React/Vite + Tauri 2 + FastAPI/Python application. Existing workflow boundaries, session-secured API, local persistence, typed service clients, artifact download, and visualization/export patterns remain authoritative.

### Retired / archived desktop GUI

- `legacy/studio.py` is a retired launcher shim, not a feature-complete desktop implementation. It must not become the installer entry point again.
- The archived UI contains 29 page/dialog modules and 74 UI test modules. They are useful for discovering workflows and interaction details, but their widgets, Qt lifecycle, state handling, and direct service assumptions are not suitable for copying into the current React/Tauri application.
- Historical page areas reviewed include chemistry, data explorer, table tools, biology, ML, DL, unsupervised learning, Best of ML, foundations, generative AI, docking, PK/PD, molecular dynamics, ResponseAI, utilities, image lab, model analysis, dialogs for calibration, uncertainty, validation, split audit, preparation, experiment manifest, and campaign workflows.
- The old Playground code is retained under scratch/quarantine paths. Its broad tab inventory includes Home, Chemistry, PK/PD, Cell Lines, Docking, Data & ML, Unsupervised, Deep Learning, Foundations, Best of ML, ResponseAI, Generative, and Utilities. It must not be run as a second supported application or bundled in the Windows installer.

### Separate Web Console

The Web Console has its own card directory and 31 playground components. It is not the Windows Studio frontend and its browser constraints differ from an installed, local-first application.

Relevant Web Console surfaces include data tools, feature factory, ML/DL playgrounds, biology playground, response AI, chem lab, ligand preparation/reconciliation, docking extras/parser, Vina folder scan, generative extras, consensus re-score, MCTS, heatmap explorer, MD analysis, PK simulator, PD effect, calibration, diagnostics, and session reports.

A web card is not automatically a Windows parity requirement. Porting is justified only when there is a supported backend engine, a safe local data path, a clear domain workflow owner, and tests. Browser-only file-system assumptions and remote-only UI should not be copied into the offline desktop.

### Uploaded materials

The `upload/` inventory contains 60 entries. The content falls into four practical groups:

- Design-system and architecture prompts / blocker registers / documentation.
- Historical screenshots, notebooks, reference scripts, and code extracts.
- Legacy docking executables, configuration files, and wrappers.
- Project archives and miscellaneous pasted material.

The following disposition rules were applied:

| Uploaded source | Audit disposition | Reason |
|---|---|---|
| `MD_analysis.py` | Do not copy | Its analysis domain overlaps the supported MD workflow and current `pharmaml.md` engines. Compare only for an explicitly missing analysis method. |
| `Applicability_domain_analysis.py` | Reference only | Current ML Applicability Domain implementation is authoritative; avoid a second AD pipeline. |
| `fak_ml.ipynb` | Do not duplicate | Its feature-generation role overlaps the maintained Feature Factory / descriptor engines. |
| `xxx.ipynb` | Reject as an implementation template | Preprocessing/selection before the train/test split creates leakage risk. |
| `D2.py` | Reject as a direct port | Fixed high parallelism and broad warning suppression are unsafe on varied Windows hardware. |
| `pred.py` | Reference only | Pickle-centric inference and hand-maintained feature ordering are weaker than the current model-bundle / feature-manifest contract. |
| `pdbfromsmile.py`, `pdbqtgeneration.py`, old Vina wrappers | Do not port | Hard-coded paths, legacy MGLTools / Python assumptions, and unmanaged executables are not suitable for the packaged product. |
| Vina binaries and extracted executable folders | Do not bundle from upload | Binary provenance, licensing, architecture, checksums, and installer lifecycle must be handled through the maintained dependency/release process. |
| Design-system / master prompts | Reference only | Adopt only requirements that remain consistent with the currently implemented ten-workflow design system and source-of-truth documentation. |
| Notebooks, screenshots, archives, pasted notes | Evidence only | They do not establish a safe production feature or a maintained API contract by themselves. |

## Parity matrix

Legend: **Present** = current Windows GUI has an owned workflow; **Implemented in this branch** = included in this branch but awaits CI / installed-app acceptance; **Partial / verify** = overlapping functionality exists but parity is not yet demonstrated; **Gap** = no equivalent user-facing lane was confirmed on the current main branch.

| Source capability | Windows destination | Status | Decision |
|---|---|---|---|
| Dataset import, inspect/profile, validation, clean/standardize, descriptors/fingerprints, splits/leakage audit, visualization, export | Datasets | Present | Preserve existing stages and avoid duplication. |
| Dataset combine, merge, GroupBy, pivot, string cleaning, time-series resampling, rolling statistics, safe row filtering | Datasets → Inspect | Implemented in this branch | Expose existing reshape engines through a typed API and preview/register UI. |
| ML supervised / unsupervised / semi-supervised, model fitting, evaluation, feature analysis, AD, explainability | Machine Learning | Present / verify feature-by-feature | Keep current ML engines and current resource-aware scheduling; do not port old worker code. |
| DL workflows and efficiency options | Deep Learning | Present / verify feature-by-feature | Reuse current DL service contracts. |
| Generative model families | Generative AI | Present / verify feature-by-feature | Keep this workflow as the owner. |
| REINVENT score-transform configuration and preview | Generative AI | Partial / verify | Backend transform utilities and tests exist; an explicit Windows configuration/preview surface was not confirmed in this pass. |
| Docking and Vina jobs | Molecular Docking | Present | Do not copy fixed-path legacy wrappers or uploaded binaries. |
| PK/PD and DDI / exposure-response | PK/PD | Present | Keep current domain-specific engines. |
| Trajectory / MD analyses | Molecular Dynamics Analysis | Present | Do not duplicate `MD_analysis.py`; verify each requested metric against current API/tests. |
| Bacteriology and AMR | Bacteriology & AMR | Present | This is not automatically equivalent to the legacy Cell Lines / drug-response workbench. |
| Cell-line expression / drug-response workbench | Bacteriology & AMR or a domain-owned response lane | Partial / verify | Existing biology and drug-response modules are not proof of complete GUI parity. Map each input/output and scientific validation rule before adding UI. |
| ResponseAI family / multi-response workflow | ML or domain-owned response lane | Partial / verify | Separate generic response modelling from synthetic demo cards; require real data contracts, target semantics, and validation tests. |
| Calibration, uncertainty, preparation, declared manifest, reproducibility dialogs | Owning ML / Datasets stage | Partial / verify | Some concepts are already represented in current run/evaluation/provenance surfaces; compare exact API/UI behavior before adding another panel. |
| Legacy campaign wizard / active-learning extras | Machine Learning | Partial / verify | Port only if the current active-learning workflow does not already cover the same action and safety gates. |
| Web-only Chem Lab, ligand reconciliation, consensus re-score, MCTS, Vina folder scan, session report, studio diagnostics | Existing domain workflow only where supported | Gap / intentionally deferred | These require individual local-first contracts and should not be copied wholesale from the Web Console. |
| Utilities, settings, theme, system/resource information | Introduction / application shell | Present / verify | Preserve current application settings and system-monitor contracts; no duplicate legacy settings window. |

## Detailed legacy page audit

This table records the 29 legacy UI page/dialog modules individually. "Present" means the current Windows workflow owns the same user task; it does not imply pixel-level parity with the retired Qt UI. "Partial" means only part of the old task or a neighboring implementation is present.

| Legacy module | Current Windows owner / evidence | Parity | Transfer decision |
|---|---|---|---|
| `bestofml.py` | ML algorithm catalogue/search, current model training/evaluation, Datasets similarity/feature tools | Partial | Catalogue is present. Differential privacy, recommender evaluation, generic ANN/LSH benchmarking, adversarial audit, generic time-series and Apriori association mining do not have a confirmed owned Windows lane/API. Assess independently; do not copy this legacy page as a whole. |
| `biology.py` | Bacteriology & AMR workflow; ML drug-response and multi-response lanes | Partial | AMR/genomics are present. Cell-line assay design, response-matrix screening and legacy biology analyses require a separate input/output parity map; AMR is not a substitute for them. |
| `calibration_dialog.py` | ML model evaluation / model-evaluation workflows | Partial | Cross-validation and conformal evaluation exist. The legacy file-based binary probability recalibration workflow is not yet demonstrated as the same Windows action. |
| `campaign_status_dialog.py` | Docking jobs, campaign lane and Job Center | Present / verify | Use the current job lifecycle and progress events; do not add a parallel Qt-style status manager. |
| `campaign_wizard.py` | Molecular Docking → Campaign lane | Present / verify | Keep review-before-launch, path validation, cancellation boundaries and engine provenance. Never adopt the old executable-path defaults or bundle arbitrary binaries from `upload/`. |
| `chemistry.py` | Datasets descriptor/fingerprint panels, chemistry service and Docking structure-import lane | Present / verify | Keep RDKit descriptor/fingerprint selection and current feature-manifest semantics; avoid a second chemistry workbench. |
| `dashboard.py` | Introduction workflow and application shell | Present | Version, workflow entry points and current run/session information belong to the supported shell, not a second dashboard. |
| `data_explorer.py` | Datasets → Import / Inspect / Validate / Export | Present | Dataset registry, preview, profile, column selection and provenance are authoritative. |
| `declared_manifest_dialog.py` | Dataset cards, run records and experiment provenance | Partial / verify | Current lineage and run metadata exist; exact parity with the legacy user-declared split/parameter manifest and its save/export affordance remains to be demonstrated. |
| `deep_learning.py` | Deep Learning workflow | Present | Preserve the current DL model configuration, training, evaluation and explainability stages. |
| `docking.py` | Molecular Docking workflow | Present | Preserve receptor/ligand preparation, grids, scoring, pose inspection, export and campaign lifecycle already owned by Docking. |
| `file_split_audit_dialog.py` | Datasets → Split & Leakage Audit | Present | Use the canonical split/manifest lane rather than the old standalone dialog. |
| `foundations.py` | Datasets profile/inspect; ML distributions and cleaning/sampling panels; Distribution and Sampling APIs; ML → Distributions | Implemented in this branch | Profiling/sample/distribution work were already present. The old Inferential Tests tab is restored with Welch ANOVA, Tukey HSD and Games–Howell using the shared inferential engine. |
| `generative.py` | Generative AI workflow | Present / verify | Prior training, GA, RL, MCTS, constraints, validation, properties and export have current ownership. Compare every historic objective/transform against the live objective catalogue before claiming exact parity. |
| `image_lab.py` | Datasets Similarity panel, ML Drug Response, Visualization matrix/interactive figure lanes | Partial | Similarity and response visualization overlap. A 1:1 ROI workflow and exact legacy response-screen matrix interaction are not confirmed; avoid adding another generic heatmap if current Visualization already covers the same data/selection task. |
| `ml_workbench.py` | Machine Learning workflow | Present | Current ML lanes own dataset selection, feature prep, model fitting, evaluation, comparison and explainability. |
| `model_analysis.py` | ML Train/Evaluate and Model Evaluation components | Present / verify | The current workflow owns modelling and results. The legacy standalone dialogs for recalibration, nested validation and independent-partition uncertainty still need feature-by-feature parity evidence. |
| `molecular_dynamics.py` | Molecular Dynamics Analysis workflow | Present | Keep trajectory loading, analysis selection, execution, visualization and export in the current MD stages. |
| `pkpd.py` | PK/PD workflow | Present | Preserve current PK, PD, exposure-response, DDI, NCA and parameter-estimation lanes. |
| `preparation_dialog.py` | Datasets clean/standardize; Docking ligand/receptor preparation | Present / verify | Reuse domain-owned preparation steps; compare file formats, warnings and validation before claiming full parity. |
| `reproducibility_dialog.py` | Runs, dataset provenance and experiment records | Partial / verify | Current run records and dataset lineage exist; a complete environment/dependency snapshot and user-facing reproducibility bundle should be validated against exact legacy outputs. |
| `responseai.py` | ML Drug Response, Multiresponse, Explainability and pharmacogenomics lanes | Present / verify | The main response-modeling workflows are represented; verify historic report formats and cell-line-specific input assumptions individually. |
| `settings_page.py` | Application shell settings and design-system theme controls | Present | Keep settings centralized; do not port a second legacy settings screen. |
| `table_tools.py` | Datasets → Inspect → Table Tools panel on this branch | Implemented in this branch | Eight validated operations restored; see implementation section. |
| `uncertainty_dialog.py` | ML Conformal Evaluation, applicability domain and model-evaluation diagnostics | Partial | Current uncertainty-related measures exist, but the old independent-partition uncertainty workbench and saved-report comparison need exact API parity verification. |
| `unsupervised.py` | ML → Unsupervised Learning | Present | Keep clustering/dimensionality-reduction ownership in the current ML workflow. |
| `utilities.py` | Datasets tools, chemistry, Docking file/ligand workflows and export | Partial | Table merge/filter overlaps are now covered. Legacy table-compare, SMILES annotation, approved-drug filtering and arbitrary docking-folder file operations are not a single coherent new Windows feature; port only those with supported domain contracts and safe managed storage. |
| `validation_dialog.py` | Datasets validation and ML/DL validation/evaluation | Partial | Data-quality validation is present; nested logistic/ridge validation with inner/outer folds, group handling and fold-boundary cancellation is not confirmed as the same ML action. |

## Detailed Web Console component audit

The Web Console remains a separate Next.js surface. Its 31 playground components were compared individually; an existing backend engine or similarly named workflow is not by itself proof that the Windows interaction is present.

| Web Console component | Closest Windows owner | Parity / disposition |
|---|---|---|
| `batch-configs.tsx` | Workflow/configuration controls | Configuration support exists in owning workflows; no separate desktop card required. |
| `biology-playground.tsx` | Bacteriology & AMR; ML Drug Response | Partial; cell-line and screening tasks need an exact mapping. |
| `calc-ui.tsx` | PK/PD and workflow calculators | Partial; only domain-validated calculations should be ported. |
| `calibration-widget.tsx` | ML / Model Evaluation | Partial; compare with legacy probability recalibration and current conformal lanes. |
| `card-directory.ts` | Workflow registry/search | Present at the workflow-navigation level; Web Console cards do not become desktop workflows. |
| `card-finder.tsx` | Workflow search | Present in the current shell's workflow search/navigation. |
| `chem-lab.tsx` | Datasets chemistry/descriptor and Molecular Docking | Partial; only missing chemistry operations with stable backend contracts should move. |
| `consensus-rescore.tsx` | Generative AI / Docking | Not confirmed; no direct port until scoring provenance, reference set and calibration semantics are specified. |
| `data-extras.tsx` | Datasets | Partial; each utility must map to a supported dataset lifecycle and avoid parallel import/export paths. |
| `data-tools.tsx` | Datasets → Inspect; Table Tools | Table transforms restored on this branch; compare remaining file/table utilities separately. |
| `deep-learning-card.tsx` | Deep Learning | Present at workflow level; compare only card-specific missing actions. |
| `docking-extras.tsx` | Molecular Docking | Partial; Docking owns core tasks, while folder scanning and extras need separate safety review. |
| `docking-parser.tsx` | Molecular Docking results/pose import | Partial / verify exact supported file formats and parser failure handling. |
| `feature-factory.tsx` | Datasets descriptors/fingerprints/feature generation | Present; current descriptor catalog and feature-manifest path are authoritative. |
| `generative-extras.tsx` | Generative AI | Partial; do not assume every card is wired to the real shared objective/validation pipeline. |
| `heatmap-explorer.tsx` | Visualization / ML figures | Present / verify; avoid a duplicate heatmap implementation. |
| `ligand-prep.tsx` | Molecular Docking ligand preparation | Present at workflow level; validate format and protonation parity. |
| `ligand-reconciler.tsx` | Molecular Docking / chemistry | Not confirmed; reconcile by stable molecule identity and preserve provenance before porting. |
| `mcts-card.tsx` | Generative AI MCTS lane | Present. |
| `md-analysis.tsx` | Molecular Dynamics Analysis | Present. |
| `ml-playground.tsx` | Machine Learning | Present at workflow level. |
| `nca-panel.tsx` | PK/PD | Present / verify NCA action parity and assumptions. |
| `pd-effect.tsx` | PK/PD | Present / verify. |
| `pharma-calcs.tsx` | PK/PD and domain calculators | Partial; keep calculations in their domain-specific workflow. |
| `pk-simulator.tsx` | PK/PD | Present / verify. |
| `responseai-card.tsx` | ML Drug Response / Multiresponse | Present / verify. |
| `sa-score-card.tsx` | Generative AI properties/validation | Present / verify; keep one SA-score authority and bundled-resource behavior. |
| `session-report.tsx` | Runs, dataset cards and export | Partial; full session-summary/report generation is not confirmed as a desktop affordance. |
| `studio-diagnostics.tsx` | Settings / system monitor / diagnostics | Partial; verify resource telemetry and actionable diagnostics in the installed application. |
| `surgery-cards.tsx` | Dataset cleaning / chemistry preparation | Not transferred wholesale; each data-changing surgery needs explicit operation semantics, source immutability and lineage. |
| `vina-folder-scan.tsx` | Molecular Docking campaign/folder import | Not confirmed; preserve safe file selection and provenance; do not copy Web-only directory traversal. |

### Newly sharpened gap candidates

1. **Inferential statistics (Foundations):** resolved in this branch. The archived Welch ANOVA / Tukey HSD / Games–Howell tab now has a session-guarded API and a panel in the existing ML → Distributions stage. The other Best of ML, Image Lab ROI, nested-validation, uncertainty and diagnostics candidates remain subject to separate verification.
2. **Best of ML add-ons:** the legacy UI calls `ml.privacy`, `ml.recommend`, `ml.annsearch`, `ml.adversarial`, `ml.timeseries` and `ml.apriori`. No dedicated matching API router/panel was confirmed for these in the current Windows surface. These are candidates, not approved ports: privacy guarantees, recommenders, ANN recall, adversarial threat models and association-rule support require their own scientific/validation criteria.
3. **Image Lab ROI / screening:** current Windows covers similarity, drug response and interactive/heatmap visualizations, but ROI selection and the exact legacy response-screen workflow remain unverified. Any port must reuse the current chart/selection components and avoid a second matrix engine.
4. **Nested validation and uncertainty:** the legacy dialogs expose grouped nested CV, probability recalibration, independent-partition uncertainty and report comparison. Current general CV, conformal evaluation and applicability-domain work are related but not automatically equivalent.
5. **Session report / studio diagnostics:** Web Console cards should be considered only after the installed Tauri shell's run report, resource telemetry and diagnostics contracts are verified end-to-end.

## Implemented in this branch: Foundations Inferential Tests

### Backend

New endpoint:

`POST /api/v1/inferential/analyze`

New module:

`src/pharmaml/api/routes/inferential.py`

Uses the existing `pharmaml.ml.inferential` implementation:

- Welch one-way ANOVA (unequal-variance omnibus test).
- Tukey HSD pairwise comparisons.
- Games–Howell pairwise comparisons.

Validation and numerical safeguards:

- Requires 2–12 named groups.
- Requires at least two observations per group, at most 10,000 observations per group, and at most 100,000 observations total.
- Rejects blank or duplicate labels (case-insensitive).
- Rejects non-finite observations and zero within-group variance before calculating Welch weights or pairwise standard errors.
- Returns user-supplied group names in pairwise tables rather than internal `g0/g1` identifiers.
- Returns normalized pairwise fields, explicit method labels, group means/standard deviations, and Welch F / degrees of freedom / p-value.
- Remains session-token guarded through the existing API application boundary.

### Windows UI

New component:

`frontend/src/features/ml/InferentialTestsPanel.tsx`

Mounted within the existing **Machine Learning → Distributions** stage. It does not create a new workflow or stage.

The panel accepts one group per line, validates the text before sending, displays an actual-observation box plot, group summary, Welch ANOVA metrics, and separate Tukey HSD / Games–Howell tables. The combined result joins the existing stage result pipeline, so it is available through the normal visualization/export controls. Editing submitted input invalidates the inferential export until the analysis is run again.

### Tests and contracts

- API tests cover named pairwise mapping, Welch ANOVA output, duplicate/blank labels, constant groups, minimum group/observation counts, total input cap, and session guard.
- Frontend tests cover the analysis call, the plotted/exportable stage result, local rejection of constant groups, and export invalidation after edits.
- API route coverage, OpenAPI contract and generated TypeScript declarations are updated.

**Verification status:** code and test definitions are committed on the feature branch. Hosted CI must pass on the final branch HEAD, and installed Windows Tauri/WebView2 acceptance remains a separate release requirement.

## Implemented in this branch: Datasets Table Tools

### Backend

New endpoint:

`POST /api/v1/datasets/{dataset_id}/reshape`

New module:

`src/pharmaml/api/routes/table_tools.py`

The route delegates to the existing, tested `pharmaml.utils.reshape` engines:

- `combine_frames`
- `merge_frames`
- `groupby_summary`
- `pivot_table`
- `clean_strings`
- `resample_timeseries`
- `rolling_window`
- `filter_frame`

Safety and lifecycle rules:

- Read-only preview is the default action; registration is a separate explicit request.
- Input rows, columns, and per-input cell counts are bounded.
- Merge cardinality is estimated from per-key counts before materializing the join; oversized many-to-many output is rejected before the expensive allocation.
- Combine, GroupBy, and Pivot also preflight their expected output dimensions against the cell budget; all operations retain a final post-engine size check.
- Side-by-side Combine preserves source column names and prefixes duplicate names with source-file identifiers so preview headers and target selection remain stable.
- Default GroupBy aggregation excludes numeric grouping keys; explicitly aggregating a key is rejected with a clear validation message instead of producing duplicate output columns.
- Final result cell counts are checked again after the engine returns.
- The filter action uses the existing safe expression parser; it does not use `eval` or `DataFrame.query`.
- A second registered dataset is required for Combine and Merge.
- The preview reports resulting columns and shape before registration.
- Target selection is explicit. The service never guesses a new target after GroupBy/Pivot/other shape-changing operations.
- A target containing missing values is rejected before registration instead of allowing an implicit row drop during dataset loading.
- Registration creates a new derived dataset with source IDs, complete operation parameters, report summary, and target/task provenance.
- The source dataset remains unchanged.
- The derived dataset appears in the normal registry and can be exported through the existing Export stage.

### Frontend

New panel:

`frontend/src/features/datasets/DatasetTableToolsPanel.tsx`

Integrated inside the existing **Inspect** stage of `DatasetsPage.tsx`. No new workflow or stage was added. The same typed `datasetsApi.reshape` client handles preview and registration. After registration, the new dataset is selected and refreshed in the registry.

### Tests and contracts

- API tests added for preview non-mutation, derived registration, target requirements, missing target rejection, merge, combine, GroupBy, pivot, invalid safe-filter expressions, missing dataset IDs, and session protection.
- Frontend/backend route coverage test extended.
- OpenAPI contract and generated TypeScript API definitions updated for the new typed endpoint.

**Verification status:** the source, tests, and contract changes are committed to the feature branch. They have not been executed in a local Windows installation in this environment. A green hosted CI run and an installed MSI/WebView2 acceptance run are still required before calling the feature release-verified.

## Follow-up priorities

1. **P0 — hosted verification:** run API tests, OpenAPI drift gate, frontend typecheck/build, component tests, full-stack Playwright, Windows Tauri compile, and the installed-studio acceptance runner. Resolve every failure before merge.
2. **P1 — Generative score transforms:** complete the parity check against `scoring_transforms.py` and expose only the supported transform families with a preview of the score distribution; preserve the engine as the single source of truth.
3. **P1 — cell-line / ResponseAI parity:** map the archived biology and ResponseAI workflows to current biology, drug-response, and multi-response APIs. Do not equate synthetic demos with an actual scientific implementation.
4. **P1 — nested validation:** compare the historical validation dialog and API against current Datasets validation. Add a dedicated result panel only for validation dimensions that are actually missing.
5. **P2 — reproducibility / diagnostics:** check the archived declared-manifest, run-report, environment snapshot, and resource-monitor behaviors against the current experiment/run records and Windows process monitor.
6. **P2 — Web Console extras:** assess Chem Lab, ligand reconciliation, consensus re-score, MCTS, Vina folder scan, and session reporting individually. Do not import browser-only or binary-management assumptions into the desktop.

## Acceptance criteria

- The Windows application remains one local-first Tauri product with the existing ten-workflow structure.
- No retired `studio.py` or archived Playground runtime is reintroduced as an installer entry point.
- New operations use the existing Python scientific engine, typed API/service client, session guard, bounded I/O, and derived-artifact lifecycle.
- Dataset source immutability and explicit target semantics are covered by tests.
- OpenAPI and generated TypeScript stay in sync.
- Hosted CI is green.
- The packaged Windows application is rebuilt and manually exercised through the installed WebView2/Tauri runtime.

# Windows Studio Legacy / Web GUI Parity Review — 2026-12-30

## Executive summary

The supported installable Windows product is the React + TypeScript frontend hosted by Tauri, backed by the local FastAPI/Python service. The retired Python launcher and archived Playground are historical evidence only; they are not valid packaging entry points and must not be reintroduced as parallel applications.

The audit compared:

- Archived legacy desktop implementation and UI tests under `legacy/ui/pages/` and `legacy/tests_ui/`.
- Historical Playground copies under `scratch/r337-wip/` and `scratch/quarantine_*/`.
- The current installable Studio frontend under `frontend/src/features/`, its service clients, backend routes, and shared workflow shell.
- The separate Next.js Web Console cards under `src/components/explorer/playground/`.
- The full `upload/` inventory, including old scripts, notebooks, executables, screenshots, design prompts, and project archives.

The initial parity pass restored the legacy **Table Tools** surface as a single Datasets Inspect panel, without adding a ninth stage or mutating source datasets. This follow-up additionally restores local saved-uncertainty report comparison and ranked Vina folder summaries with digest-verified CSV export.

A second domain gap is now addressed on this branch: the legacy Cell-line Biology workbench could load real response and expression tables, while the installable ML Drug Response lane was a synthetic seeded CaDRReS demonstration. The new dataset-backed Cell-line Biology panel uses the registered Datasets, the maintained `pharmaml.biology` engines, session-secured API and the existing ML result/download path; it does not replace or relabel the synthetic demo.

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

A web card is not automatically a Windows parity requirement. Porting is justified only when there is a supported backend engine, a safe local data path, a clear domain workflow owner, and tests. Browser-only file-system assumptions and remote-only UI should not be copied into the offline desktop. The Vina folder scan was the concrete safe exception: it now uses the existing bounded native Tauri picker and maintained artifact-save contract; fuzzy ligand reconciliation remains deferred.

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

#### Reconciled source-by-source disposition

The tracked inventory contains **60 tree entries: 53 files and 7 directories**. The 53 files comprise 18 Python scripts, 8 Windows executables, 5 PDFs, 9 text files, 3 PNGs, 3 notebooks, 2 ZIP archives, 1 DOCX, 1 RAR, 1 CONF file and 2 RTF files.

| Source group | Current supported replacement / decision | Packaging decision |
|---|---|---|
| `Applicability_domain_analysis.py` | `pharmaml.ml.applicability`, kNN/Williams-domain measures, bootstrap uncertainty, reliability figure, ML Applicability Domain lane and CLI | Do not add a second AD implementation. |
| `MD_analysis.py` | `pharmaml.md.xvg`, `pharmaml.md.study`, registered MD workflow and GROMACS import | Do not execute the uploaded script or bundle GROMACS; parse supported exported data through maintained engines. |
| `extracted_ali_code/…/Ml/D2.py` | `prepare_pic50_dataset`, `permutation_feature_importance`, `plot_permutation_importance`, ECFP3 family, quantile prediction intervals and SHAP modules | Scientific methods are absorbed, but the script's fixed high `N_JOBS` and broad warning suppression are not copied. |
| `extracted_ali_code/…/Ml/pred.py` | Model Registry, model-bundle persistence, feature manifest and typed inference contracts | Do not use its pickle-only/manual-column-order inference path. |
| `mismatchcheck.py`, `mismatch2.py` and `niggamatch.py` | Docking torsion audit: TORSDOF vs active REMARK torsion definitions vs BRANCH count, with MGLTools/Meeko convention handling | Use maintained parser; no Excel-only or fixed-path batch script. |
| `pdbfromsmile.py`, `nigga.py`, `pdbqtgeneration.py`, `niggaqt.py` | Maintained SMILES→3D ligand generation, Meeko preparation and PDB/PDBQT/SDF workflows | Do not restore Python-2/MGLTools assumptions or arbitrary subprocess execution. |
| `niggavinamulti.py`, `niggavina.py`, `batch.py`, `vinar.py`, `vinar_multiple.py`, `vina_reader.py`, `adder.py` | `docking.run_vina`, resource-aware `run_vina_batch`, skip-existing resume, config parsing, pose parsing, receptor distribution and the new ranked native folder scan | Keep external docking engines under the maintained dependency/provenance/release inventory. |
| `fak_ml.ipynb`, `look.ipynb`, `xxx.ipynb` | Feature Factory, Datasets inspection, ML workflow and notebooks that use fold-local preprocessing | `xxx.ipynb`'s pre-split feature selection/scaling is explicitly rejected as leakage-prone. Notebooks are not copied into the installer. |
| `کدهای ماشین لرنینگ.rar` and `pharma-ml-toolkit-v1.2.314.zip` | Reusable methods have been audited into the maintained `pharmaml` package; archives remain evidence, not runtime dependencies | Do not unpack or execute bundled binaries/scripts at installation time. |
| PDFs, prompts, DOCX, screenshots, `skill.txt`, `ظظظ.txt` and pasted notes | Historical requirements, blocker evidence, design reference and user-reported issues | Reference material only; adopt an item only after reconciliation with current architecture and tests. |
| `autodock4.exe`, `autogrid4.exe`, `vina.exe`, duplicate Vina binaries and `vina_split.exe` | External engines whose API/process lifecycle is owned by maintained docking integration | No executable from `upload/` was run or added to the MSI. Verify origin, version, licence, signature, SHA-256, architecture and update/removal behavior through the release dependency inventory first. |

This is an inventory disposition, not a claim that every historical script is runnable or that each archived binary is redistributable. The Model Registry now imports trusted PharmaML bundles for tabular, GNN, sequence-CNN, D-MPNN and tabular-autoencoder estimators. Imported graph, sequence, molecular and autoencoder models keep their dedicated inference endpoints; they are never coerced into the generic tabular prediction route. Installed Windows acceptance and trusted-file handling remain separate release checks.

## Parity matrix

Legend: **Present** = current Windows GUI has an owned workflow; **Implemented in this branch** = included in this branch but awaits CI / installed-app acceptance; **Partial / verify** = overlapping functionality exists but parity is not yet demonstrated; **Gap** = no equivalent user-facing lane was confirmed on the current main branch.

| Source capability | Windows destination | Status | Decision |
|---|---|---|---|
| Dataset import, inspect/profile, validation, clean/standardize, descriptors/fingerprints, splits/leakage audit, visualization, export | Datasets | Present | Preserve existing stages and avoid duplication. |
| Dataset combine, merge, GroupBy, pivot, string cleaning, time-series resampling, rolling statistics, safe row filtering | Datasets → Inspect | Implemented in this branch | Expose existing reshape engines through a typed API and preview/register UI. |
| ML supervised / unsupervised / semi-supervised, model fitting, evaluation, feature analysis, AD, explainability | Machine Learning | Present / verify feature-by-feature | Keep current ML engines and current resource-aware scheduling; do not port old worker code. |
| Best-of-ML add-ons (privacy, recommender, LSH/ANN, adversarial audit, time-series, Apriori) | ML → Algorithm Catalog | Implemented in this branch | Six bounded dataset-backed operations now use the maintained scientific engines; DP remains explicitly non-production without a persistent release ledger. |
| DL workflows and efficiency options | Deep Learning | Present / verify feature-by-feature | Reuse current DL service contracts. |
| Generative model families | Generative AI | Present / verify feature-by-feature | Keep this workflow as the owner. |
| REINVENT score-transform configuration and preview | Generative AI | Partial / verify | Backend transform utilities and tests exist; an explicit Windows configuration/preview surface was not confirmed in this pass. |
| Docking and Vina jobs | Molecular Docking | Present | Do not copy fixed-path legacy wrappers or uploaded binaries. |
| PK/PD and DDI / exposure-response | PK/PD | Present | Keep current domain-specific engines. |
| Trajectory / MD analyses | Molecular Dynamics Analysis | Present | Do not duplicate `MD_analysis.py`; verify each requested metric against current API/tests. |
| Numeric Image Lab matrix, cell inspection and ROI summaries | Visualization → Inspect | Implemented in this branch | Bounded registered-dataset matrix projection, optional z-score, click-to-inspect heatmap and half-open ROI statistics; specialized cell-line plate semantics remain out of scope. |
| Bacteriology and AMR | Bacteriology & AMR | Present | This is not automatically equivalent to the legacy Cell Lines / drug-response workbench. |
| Cell-line expression / drug-response workbench | Machine Learning → Drug Response → Cell-line Biology | Implemented in this branch | Dataset-backed screen audit, replicate QC, median collapse, sensitivity matrix/calls, MAD ranking and expression-response biomarker discovery with BH-FDR; source datasets remain unchanged. |
| ResponseAI family / multi-response workflow | ML or domain-owned response lane | Partial / verify | Separate generic response modelling from synthetic demo cards; require real data contracts, target semantics, and validation tests. |
| Nested validation, three-way uncertainty and binary probability recalibration | ML → Evaluate | Present / implemented | Uses registered train/calibration/test datasets and exact key-overlap checks. Nested runs are managed by Job Center with persisted outer-fold checkpoints, progress, cancellation and resume guarded by dataset SHA-256 plus the complete request contract. |
| Session reports and local run diagnostics | Introduction → System | Implemented / present | Existing Diagnostics, Resource Monitor, Job Center and Audit Trail are retained; the new Session Report uses persisted Runs/Jobs/Artifacts and digest-verified HTML artifact download. |
| Legacy campaign wizard / active-learning extras | Machine Learning | Partial / verify | Port only if the current active-learning workflow does not already cover the same action and safety gates. |
| Web Console Chem Lab, Docking Parser, Consensus Re-score, pose/RMSD extras, MCTS and most studio diagnostics | Existing domain workflows | Present / verify | Desktop already has the shared chemistry, docking parse/consensus, MCTS, Diagnostics, Resource Monitor and Job Center paths. Avoid duplicate panels. |
| Utilities, settings, theme, system/resource information | Introduction / application shell | Present / verify | Preserve current application settings and system-monitor contracts; no duplicate legacy settings window. |

## Detailed legacy page audit

This table records the 29 legacy UI page/dialog modules individually. "Present" means the current Windows workflow owns the same user task; it does not imply pixel-level parity with the retired Qt UI. "Partial" means only part of the old task or a neighboring implementation is present.

| Legacy module | Current Windows owner / evidence | Parity | Transfer decision |
|---|---|---|---|
| `bestofml.py` | ML → Algorithm Catalog | Implemented in this branch | Adds bounded registered-dataset privacy statistics, collaborative filtering, LSH benchmark, held-out adversarial audit, time-series analysis and Apriori association rules; no synthetic fallback. |
| `biology.py` | Machine Learning → Drug Response → Cell-line Biology | Implemented in this branch | The four legacy real-data analyses now consume registered response/expression datasets through `pharmaml.biology`; Bacteriology & AMR remains separate. |
| `calibration_dialog.py` | ML → Evaluate → Advanced validation | Implemented in this branch | Binary probability recalibration now uses separate registered train/calibration/test partitions. It is explicitly distinguished from conformal calibration. |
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
| `similarity.py` | Datasets → Clean → Similarity scan | Implemented and stage-owned | The RDKit/Tanimoto scan keeps its full JSON download; up to 2,000 backend-returned pairs join the Clean stage export table and the top 25 backend-ranked matches render as a Plotly bar figure through the shared StageVisualizationDownload block. |
| `image_lab.py` | Datasets → Visualize → Image Lab Matrix / ROI and plate assay | Implemented and workflow-owned | The registered-dataset matrix, optional per-column z-score, click-to-inspect heatmap, half-open ROI statistics, and explicitly mapped plate-assay normalization run beside the dataset figures. Results join the Datasets stage result/download pipeline; generic paste/upload matrix exploration remains in Visualization. |
| `ml_workbench.py` | Machine Learning workflow | Present | Current ML lanes own dataset selection, feature prep, model fitting, evaluation, comparison and explainability. |
| `model_analysis.py` | ML → Evaluate → Advanced validation | Implemented in this branch | Nested Ridge/Logistic validation, independent-partition uncertainty and binary probability recalibration have explicit API and UI lanes; cancellation/resume is not yet available for the synchronous nested endpoint. |
| `molecular_dynamics.py` | Molecular Dynamics Analysis workflow | Present | Keep trajectory loading, analysis selection, execution, visualization and export in the current MD stages. |
| `pkpd.py` | PK/PD workflow | Present | Preserve current PK, PD, exposure-response, DDI, NCA and parameter-estimation lanes. |
| `preparation_dialog.py` | Datasets clean/standardize; Docking ligand/receptor preparation | Present / verify | Reuse domain-owned preparation steps; compare file formats, warnings and validation before claiming full parity. |
| `reproducibility_dialog.py` | Runs, dataset provenance and experiment records | Partial / verify | Current run records and dataset lineage exist; a complete environment/dependency snapshot and user-facing reproducibility bundle should be validated against exact legacy outputs. |
| `responseai.py` | ML Drug Response, Multiresponse, Explainability and pharmacogenomics lanes | Present / verify | The main response-modeling workflows are represented; verify historic report formats and cell-line-specific input assumptions individually. |
| `settings_page.py` | Application shell settings and design-system theme controls | Present | Keep settings centralized; do not port a second legacy settings screen. |
| `table_tools.py` | Datasets → Inspect → Table Tools panel on this branch | Implemented in this branch | Eight validated operations restored; see implementation section. |
| `uncertainty_dialog.py` | ML → Evaluate → Advanced validation | Implemented | Explicit registered train/calibration/test inputs, exact key-overlap checks, regression/classification uncertainty, optional diagnostics and local two-report JSON comparison. Comparison validates provenance schema and all three input SHA-256 values; it never uploads report bytes. |
| `unsupervised.py` | ML → Unsupervised Learning | Present | Keep clustering/dimensionality-reduction ownership in the current ML workflow. |
| `utilities.py` | Datasets tools, chemistry, Docking file/ligand workflows and export | Partial | Table merge/filter overlaps are now covered. Legacy table-compare, SMILES annotation, approved-drug filtering and arbitrary docking-folder file operations are not a single coherent new Windows feature; port only those with supported domain contracts and safe managed storage. |
| `validation_dialog.py` | Machine Learning → Evaluate → Advanced validation | Implemented | Nested Ridge/Logistic validation uses managed jobs, persisted fold checkpoints, cancellation and resume; group-aware splitting remains supported by the engine. Installed-app restart/recovery acceptance remains pending. |

## Detailed Web Console component audit

The Web Console remains a separate Next.js surface. Its 31 playground components were compared individually; an existing backend engine or similarly named workflow is not by itself proof that the Windows interaction is present.

| Web Console component | Closest Windows owner | Parity / disposition |
|---|---|---|
| `batch-configs.tsx` | Workflow/configuration controls | Configuration support exists in owning workflows; no separate desktop card required. |
| `biology-playground.tsx` | Machine Learning → Drug Response → Cell-line Biology | The Web Console card is a synthetic biomarker demo. The installable Studio now has a separate real-data cell-line lane; the synthetic demo remains explicitly labelled and separate. |
| `calc-ui.tsx` | PK/PD and workflow calculators | Partial; only domain-validated calculations should be ported. |
| `calibration-widget.tsx` | ML → Evaluate → Advanced validation | Implemented in this branch; binary probability recalibration and split-conformal uncertainty are distinct actions. |
| `card-directory.ts` | Workflow registry/search | Present at the workflow-navigation level; Web Console cards do not become desktop workflows. |
| `card-finder.tsx` | Workflow search | Present in the current shell's workflow search/navigation. |
| `chem-lab.tsx` | Datasets chemistry/descriptor and Molecular Docking | Partial; only missing chemistry operations with stable backend contracts should move. |
| `consensus-rescore.tsx` | Molecular Docking → Results / Consensus | Present | Existing Desktop Consensus route and UI select scoring columns, direction and weights over parsed Vina poses. No duplicate rescoring engine is added. |
| `data-extras.tsx` | Datasets | Partial; each utility must map to a supported dataset lifecycle and avoid parallel import/export paths. |
| `data-tools.tsx` | Datasets → Inspect; Table Tools | Implemented for the eight validated table operations; other Web-only helpers remain individually scoped. |
| `deep-learning-card.tsx` | Deep Learning | Present at workflow level; compare only card-specific missing actions. |
| `docking-extras.tsx` | Molecular Docking | Present / partial | Core pose RMSD, contacts/PLIF, consensus and campaign workflow are present. Arbitrary folder traversal is not copied from the Web Console. |
| `docking-parser.tsx` | Molecular Docking → Inspect Poses | Present | Vina and DLG parsing routes already feed the desktop pose/result lane. |
| `feature-factory.tsx` | Datasets descriptors/fingerprints/feature generation | Present; current descriptor catalog and feature-manifest path are authoritative. |
| `generative-extras.tsx` | Generative AI → Generate | Core objectives/score transforms remain owned by the current Generative workflow; Molecule Surgery is now restored in this branch. Other card-specific helpers remain under review. |
| `heatmap-explorer.tsx` | Visualization / ML figures | Present / verify; avoid a duplicate heatmap implementation. |
| `ligand-prep.tsx` | Molecular Docking ligand preparation | Present at workflow level; validate format and protonation parity. |
| `ligand-reconciler.tsx` | Molecular Docking → ligand preparation/import | Deferred / needs domain contract | A generic browser-side fuzzy-name reconciliation is not equivalent to molecular identity. A future desktop port must use canonical structure identifiers, explicit conflict resolution and provenance. |
| `mcts-card.tsx` | Generative AI MCTS lane | Present. |
| `md-analysis.tsx` | Molecular Dynamics Analysis | Present. |
| `ml-playground.tsx` | Machine Learning | Present at workflow level. |
| `nca-panel.tsx` | PK/PD | Present / verify NCA action parity and assumptions. |
| `pd-effect.tsx` | PK/PD | Present / verify. |
| `pharma-calcs.tsx` | PK/PD and domain calculators | Partial; keep calculations in their domain-specific workflow. |
| `pk-simulator.tsx` | PK/PD | Present / verify. |
| `responseai-card.tsx` | ML Drug Response / Multiresponse | Present / verify. |
| `sa-score-card.tsx` | Generative AI properties/validation | Present / verify; keep one SA-score authority and bundled-resource behavior. |
| `session-report.tsx` | Introduction → System → Session Report | Implemented in this branch | Builds an HTML report from persisted Runs, Jobs, managed Artifacts and up to ten run environment snapshots, then uses the SHA-256 verified Tauri save lane. |
| `studio-diagnostics.tsx` | Introduction → System / application shell | Present | Existing DiagnosticsCard, ResourceMonitor, Job Center and Audit Trail own the desktop diagnostics task; no duplicate card was created. Installed MSI/WebView2 acceptance remains required. |
| `surgery-cards.tsx` | Generative AI → Generate → Molecule Surgery | Implemented in this branch | Ports RDKit ring-topology moves and seeded scaffold-hop crossover; reports non-viable children, preserves seed/parents and stores the structure grid as a managed artifact. Does not claim synthesis/activity. |
| `vina-folder-scan.tsx` | Molecular Docking → Poses → Recursive Vina Folder Scan | Implemented / bounded | The existing Tauri picker applies depth/file/entry/byte limits and skips links/reparse points. The Windows panel ranks per-log affinity, retains unscored runs, opens a selected log in the backend parser and exports summary-only CSV through the digest-verified native Save path. Browser-side arbitrary paths and fuzzy ligand matching remain excluded. |

### Remaining gaps after this implementation pass

1. **Installed nested-validation lifecycle verification:** the PR's installed-MSI acceptance runner now executes cancellation at a persisted outer-fold checkpoint, gracefully closes the installed Tauri host and backend sidecar, starts the same installed executable against the same PHARMAML_STUDIO_DATA/WebView2 user-data directories, reconnects to the replacement WebView2 process, reloads the saved run, verifies the checkpoint count and resumes to completion. The source and workflow gates are implemented; the hosted Windows acceptance run must still pass before this is accepted as verified. Retain the synchronous endpoint only for compatibility with API clients.
2. **Scientific interpretation of saved uncertainty comparisons:** the local report-to-report comparison is implemented. Preserve the displayed limitation that unsigned metadata matches do not prove reproducibility, independence, exchangeability or validity; never rank one run as scientifically superior based on provenance equality.
3. **Legacy Image Lab fixture and plate semantics:** the registered-dataset cell-line sensitivity matrix now renders a backend-derived, gap-preserving heatmap in Machine Learning → Drug Response and exports the same matrix/figure through the stage result pipeline. Replicates are collapsed by the biology engine's median rule; untested cell-line/compound pairs remain null and are not imputed. The old bundled 23 × 8 screen fixture is not silently injected into user sessions. Plate normalization remains a separate Image Lab panel with explicit well, plate, cell-line, treatment, replicate, readout and control-column mapping; no control labels or plate convention are inferred.
4. **Best-of-ML DP governance:** the previously open persistence gap is resolved in the current branch. The local SQLite accountant fixes the epsilon limit on first use, replays an identical idempotency key without a second charge, refuses an exhausted budget, charges interrupted/failed reservations, and survives application restart (covered by `tests/api/test_best_of_ml.py`). Residual limitation: this is a single-user local ledger, not tamper-proof, centrally administered, multi-tenant, or a production compliance service; the DP-SGD RDP section remains a planning preview, not a trained model.
5. **Canonical ligand reconciliation:** the chemistry identity gap is resolved by the dataset-backed reconciliation lane. The backend uses exact full Standard InChI 1S equality generated by RDKit and returns invalid SMILES as explicit rejects; it does not silently equate salts, neutralize, enumerate tautomers, or use substructure/similarity matching. Browser-side fuzzy display-name matching remains intentionally excluded: names are not molecular identity. The panel reports matched and one-sided records with their source rows, identifiers and provenance.
6. **SPA reproducibility/provenance surface:** the backend-first r779 routes are now connected to the ML Export stage by `ExperimentProvenancePanel`. It reads a runtime environment card, creates an unsigned declared manifest from a registered dataset's source SHA-256, saves the registered JSON artifact through the verified save lane, and compares manifest/training-record JSON. JSON inputs are size-bounded and never execute code or deserialize models. The UI preserves the unsigned-metadata limitation; equality is not evidence of reproducibility or scientific validity. PR CI must still prove the new frontend tests and installed MSI lane.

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

## Implemented in this branch: Best-of-ML workbench

- Six session-guarded endpoints under `/api/v1/ml/best-of-ml`: DP statistics, recommender, LSH/ANN benchmark, adversarial robustness, time-series analysis and Apriori association rules.
- The panel is mounted in **Machine Learning → Algorithm Catalog** and consumes selected registered datasets or explicit transaction baskets; no synthetic data fallback is used.
- DP requires explicit public clipping bounds, returns noisy statistics only, uses fresh randomness and exposes a warning that repeated queries need an external composition/release ledger.
- Recommender requires user/item/rating columns and bounds users/items; duplicate pairs are explicitly averaged.
- ANN benchmark compares candidate recall with exact neighbours over a bounded numeric matrix.
- Adversarial audit fits only on the train partition and evaluates held-out rows. The response states that its sign-pattern attack family is not a certified worst-case robustness guarantee.
- Time-series analysis requires an explicit order column or clearly uses existing row order; it does not infer a sampling interval from arbitrary row IDs.
- Apriori uses bounded explicit baskets and bounded item vocabulary.
- API tests, frontend route-coverage tests, OpenAPI schemas and TypeScript declarations were added.

## Implemented in this branch: Image Lab Matrix and ROI

- Adds `POST /api/v1/visualization/matrix`, which returns a bounded projection from a registered numeric dataset (2–40 columns and at most 200 rows).
- Row identity and selected column labels are preserved; missing cells are represented as null. Optional z-score normalization is performed per selected column on a copy, with constant/missing columns explicitly reported.
- The source dataset remains immutable.
- **Visualization → Inspect** now includes a heatmap with click-to-inspect cell identity/value, and an editable zero-based half-open rectangular ROI `[start,end)`.
- ROI summaries include finite cell count, missing count, mean, population standard deviation, minimum and maximum. The matrix and ROI summary are passed to the existing stage result/download lane.
- API/session tests, frontend route coverage, OpenAPI and TypeScript declarations were added.
- This is a general numeric matrix/ROI tool; it does not claim to reproduce specialized cell-line plate layout or assay normalization semantics.

## Implemented in this branch: Advanced Validation, Calibration and Uncertainty

- Adds `POST /api/v1/ml/advanced-validation/nested`, `/uncertainty` and `/probability-calibration`.
- **Machine Learning → Evaluate** contains a single Advanced Validation panel with nested Ridge/Logistic validation, regression/classification split-conformal uncertainty, and binary probability recalibration as separate operations.
- All inputs must reference session-registered datasets. Three-way workflows require three distinct dataset IDs and a leakage-unit key; shared keys are rejected by the underlying workbench engines.
- Nested validation uses the maintained engines, with preprocessing and parameter selection inside the nested CV implementation. It is synchronous and does not yet expose fold-level cancellation/resume.
- Uncertainty and probability recalibration remain distinct procedures. The UI explicitly states that probability recalibration is not conformal calibration and does not imply independence/exchangeability merely because IDs are disjoint.
- Reports are returned through the existing ML stage result/download pipeline.
- API tests cover regression/classification, nested validation, three-way partition identity/key overlap, and session guard. Frontend tests cover calls and result routing. OpenAPI, generated types and route coverage were updated.

## Implemented in this branch: Session Report and Diagnostics parity

- The desktop already had a DiagnosticsCard, ResourceMonitor, Audit Trail, Job Center and persisted Run Registry. Those were retained as the single desktop diagnostics surfaces; no duplicate system monitor was created.
- A new **Introduction → System → Session Report** panel snapshots up to 100 persisted experiment runs, 100 recent jobs, 200 managed artifacts and environment/configuration details for up to 10 completed runs.
- The report uses the current Visualization HTML-report engine and is stored in the managed Artifact Registry. Download uses the existing digest-verified Tauri save dialog.
- Optional report sections can be excluded. Job state counts use the actual JobView `state` field.
- Component tests cover snapshot collection, report generation, optional sections and verified download.
- The panel reads local API registries; it does not use Next.js or Web Console in-memory session state.

## Implemented in this branch: Web Console extras with supported local engines

- **Generative AI → Generate → Molecule Surgery** restores the Web Console surgery cards using the current RDKit engines:
  - Ring-topology enumeration for conservative saturated, non-fused ring-size moves.
  - Seeded BREED-style scaffold-hop crossover with parent SMILES, child count, seed, maximum SMILES length and minimum heavy atoms.
- Results preserve the parent/source SMILES, seed and non-viable children. A structure-grid PNG is registered as a managed artifact and the SMILES/results are attached to the existing Generate stage download.
- API and frontend tests cover parsing/validation, deterministic seeding, returned candidates, artifact provenance and stage export.
- Docking Parser (Vina/DLG), Docking Consensus Re-score, pose/RMSD/contacts/PLIF and MCTS already have local Desktop APIs and UI; they were not duplicated.
- The Chem Lab's descriptor/fingerprint/standardization/SA-score/SAR and existing generative objective/score-transform capabilities remain owned by Chemistry and Generative workflows.
- Ligand reconciliation and recursive Vina folder scanning remain deferred because a browser-side fuzzy identity matcher or arbitrary recursive filesystem traversal is not an adequate local-first Desktop contract.

## Follow-up priorities

1. **P0 — hosted verification:** run API tests, OpenAPI drift gate, frontend typecheck/build, component tests, full-stack Playwright and Windows Tauri compile on the final PR HEAD; resolve every failure before merge.
2. **P0 — installed-app acceptance:** rebuild and install the MSI, then verify WebView2 session bootstrap, local API authentication, Table Tools, Image Lab matrix/ROI, Advanced Validation, Best-of-ML, Molecule Surgery, report generation and digest-verified downloads on the installed Windows app.
3. **P1 — installed nested-validation lifecycle verification:** the current Studio uses managed Job Center-backed fold execution with persisted outer-fold checkpoints, progress, cancellation and resume guarded by the dataset SHA-256 and full analysis configuration. The Windows MSI acceptance runner now performs a real host + sidecar process restart between cancellation and resume, verifies that the same SQLite-backed run history and fold count survive, and reconnects to the restarted installed WebView2 host. Hosted acceptance is still pending; retain the synchronous endpoint only for compatibility with other API clients.
4. **P1 — Image Lab domain screening:** add cell-line plate layout/normalization only when the source schema, controls, replicate structure and normalization assumptions are explicit. Do not infer plate semantics from a generic numeric matrix.
5. **P2 — secure Vina folder import and ligand identity reconciliation:** use Tauri-selected files, a managed import manifest, canonical molecular identity and explicit conflict review; do not copy browser-only recursive file access.

## Acceptance criteria

- The Windows application remains one local-first Tauri product with the existing ten-workflow structure.
- No retired `studio.py` or archived Playground runtime is reintroduced as an installer entry point.
- New operations use the existing Python scientific engine, typed API/service client, session guard, bounded I/O, and derived-artifact lifecycle.
- Dataset source immutability and explicit target semantics are covered by tests.
- OpenAPI and generated TypeScript stay in sync.
- Hosted CI is green.
- The packaged Windows application is rebuilt and manually exercised through the installed WebView2/Tauri runtime.


## Implemented on the current feature branch: dataset-backed Cell-line Biology

### Source-to-Desktop trace

| Source | Observed capability | Windows Studio decision |
|---|---|---|
| `legacy/ui/pages/biology.py` | Four real-data tabs: response-screen audit, replicate variability/collapse, sensitivity matrix/calls, variable-gene MAD ranking and expression-response biomarker discovery. | Preserve the scientific workflows, but replace Qt file dialogs and worker objects with registered dataset IDs, typed REST and the current stage result lifecycle. |
| Legacy Playground Cell Lines tab | Same four analysis families and the shared screen/expression data contract. | No separate Playground runtime or duplicate data store. |
| Web Console `biology-playground.tsx` | A seeded synthetic 24-line / 10-tissue biomarker demonstration. | Keep it labelled as a synthetic demo; do not treat it as real user-data analysis or copy its hard-coded synthetic panel into Studio. |
| Current ML Drug Response lane | A seeded synthetic CaDRReS-style model, score matrix, ranking, per-drug weights and cell-line folds. | Retain it as a separate model demonstration; add a real-data workbench beside it rather than changing its scientific meaning. |
| `pharmaml.biology` | Production response-table, replicate, sensitivity, omics normalization/imputation, MAD and BH-FDR association engines. | Reuse the existing engines directly; no second implementation of these calculations. |

### Implemented Windows workflow

The new **Cell-line Biology — real dataset analysis** panel is mounted inside the existing **Machine Learning → Drug Response** stage. It does not add a workflow or stage. It supports four operations over datasets already registered in the Datasets workflow:

1. **Screen audit and replicate QC** — identifier/metric/tissue issues, replicate variability, median-collapse-derived compound summaries.
2. **Sensitivity matrix** — cell-line × compound pivot, untested pairs preserved as missing, replicate pairs collapsed by the domain median rule, and explicit sensitive/intermediate/resistant calls with a selectable direction convention.
3. **Variable genes (MAD)** — robust median absolute deviation ranking over a registered expression matrix.
4. **Biomarker discovery** — align cell-line IDs across response and expression datasets, apply optional log2(x+1), per-gene z-score and per-gene imputation, then compute Spearman/Pearson associations with Benjamini-Hochberg FDR correction and direction-aware interpretation.

The new route is `POST /api/v1/biology/analyze`. It resolves only live, session-registered dataset IDs; it does not accept arbitrary local paths or mutate source datasets. The response and expression datasets are independently selected and their cell-line identifiers must overlap. The API applies row/column/cell budgets, rejects ambiguous or invalid column mappings, and returns bounded tables for the existing stage visualization/download pipeline.

### Scientific and data-integrity boundaries

- Screen replicate pairs are audited before median collapse; the raw registered source is never overwritten.
- Metric direction is explicit: the user chooses whether lower or higher values indicate greater sensitivity. The API does not infer direction from a metric label.
- Expression and response datasets are aligned by exact cell-line identifiers; biomarker analysis requires a minimum number of matched, observed pairs.
- Normalization is explicit. Log2(x+1) refuses negative expression values; z-score and imputation are performed by the maintained engines.
- Biomarker associations are exploratory correlations with BH-FDR control, not causal findings, validated predictive models or clinical recommendations.
- The synthetic CaDRReS demonstration and the synthetic Web Console biomarker card remain separately labelled; neither is used as a fallback when a user dataset is missing.
- Specialized cell-line plate layout, assay control normalization and edge-effect correction are not claimed by this response-screen workflow. Those remain distinct Image Lab domain requirements.

### Tests and contract

Added API tests for screen audit/replicate variability, source non-mutation, median-collapsed sensitivity calls, MAD ranking, real-data biomarker alignment/BH-FDR and session-token protection. The typed service client, ML stage mount, route-parity guard, OpenAPI contract and generated TypeScript declarations include the new route and request model.

**Verification status:** implementation and tests are on this branch. Hosted API, contract/type generation, frontend typecheck/component tests, Windows MSI acceptance and installed WebView2 export remain pending on the final branch HEAD.

## Implemented on the current feature branch: GROMACS multi-ligand folder import

### Source-to-Desktop trace

| Source | Observed capability | Windows Studio decision |
|---|---|---|
| `upload/MD_analysis.py` | Walks a campaign directory, parses GROMACS `.xvg` and H-bond `.ndx` exports per ligand, applies the supported unit conversions and optional 3-point H-bond smoothing, computes per-ligand statistics/correlations and writes a global summary CSV. | Reuse the production `pharmaml.md.study` engine. Do not copy or execute the uploaded script. |
| `legacy/ui/pages/molecular_dynamics.py` | Legacy PySide page provides folder-based multi-ligand selection, a background study operation, ligand/metric inspection and plot/export controls. | Port the user workflow into the current MD Load/Validate stage. Do not revive the PySide runtime. |
| Web Console MD playground | Provides demo/paste-oriented MD cards and single-ligand input patterns; it is not the installed desktop's file system or session boundary. | Do not transplant demo data or Next.js state. Use the local authenticated FastAPI service and the Tauri artifact save path. |
| `frontend/src/features/md/MDPage.tsx` before this change | Supports synthetic and inline coordinates, one topology/trajectory upload through MDAnalysis, and pasted single-series XVG analysis; it has no campaign folder import. | Add a dedicated GROMACS campaign card inside the existing Load Topology/Trajectory stage. Do not add a new workspace or workflow stage. |

### Implemented Windows workflow

The new **GROMACS multi-ligand study import** panel is mounted in the existing MD Load/Validate stage. It uses the Chromium/WebView2 directory picker and preserves each file's browser-provided relative path. The typed MD client posts only `.xvg` and `.ndx` files to `POST /api/v1/md/study/import`.

The backend delegates all domain calculations to the existing production code:

- `classify_metric`, `parse_xvg` and `parse_ndx_hbnum` identify and parse metric exports.
- `read_ligand_folder` retains the package's established metric recognition, unit normalization and optional H-bond smoothing.
- `metric_correlations` builds the within-ligand Pearson matrices using the engine's minimum-common-length alignment.
- `MDStudy.summary_csv` produces the global per-ligand mean / population-SD / CV table. CSV quoting now preserves ligand names containing commas, quotes or newlines.

The result panel supports ligand and metric selection, per-ligand summaries, like-for-like metric comparison across ligand folders, the within-ligand correlation heatmap, import warnings and the digest-verified CSV save flow. The source XVG/NDX files are not retained as arbitrary filesystem paths; they are decoded in a temporary working directory and the summary is registered as a normal `md` workflow artifact.

### Import and resource boundaries

- Maximum 500 submitted files.
- Maximum 1 MiB per file and 32 MiB total uploaded bytes.
- Maximum 100 ligands and 100,000 parsed numeric points.
- Only `.xvg` and `.ndx` are accepted by the API; unknown metric names are skipped with an explicit warning.
- Relative paths are restricted to `root/file` or `root/ligand/file`. Absolute paths, drive prefixes, backslashes, traversal segments, control characters, nested folders, non-portable Windows names and reserved device names are rejected.
- No ZIP extraction, arbitrary file-system traversal, execution of uploaded content, shell calls or external network access is involved.
- The legacy `Global_plots` subfolder is ignored rather than trusted or imported.
- A correlation matrix is descriptive, not causal. It does not imply a common sampling grid across ligands; each ligand keeps its own source x-axis and series length. Cross-ligand plots are shown only for a selected metric and do not silently interpolate trajectories.
- The importer reads analysis exports, not molecular topology/trajectory files. The existing MDAnalysis topology/trajectory upload remains the separate structure-aware analysis route.

### Tests and verification state

Added API coverage for the multi-ligand and flat-folder cases, parsing/unit normalization, H-bond smoothing on/off, warning behavior, correlation availability, summary-artifact SHA-256 round-trip, traversal/absolute/nested paths, Windows-invalid folder names, duplicate metric keys, unsupported extensions and per-file/total upload caps. The existing MD workspace route-parity guard now includes `/api/v1/md/study/import`.

Added Studio component tests for directory selection, unsupported-file filtering, result rendering, ligand switching, H-bond smoothing selection, preflight rejection and digest-verified CSV save. The hosted CI run and installed Windows MSI/WebView2 interaction still determine final acceptance.

**Verification status:** implementation and test definitions are committed on the feature branch. This is not yet a claim that hosted API/frontend tests or the installed MSI have passed. A green final-head CI run and installed WebView2 test of the actual directory picker and CSV save dialog are still required.


## Second implemented parity port: REINVENT score-transform laboratory

### Web-to-installed trace

The Web Chem Lab `ScoringCard` accepted up to 50 SMILES, selected a numeric RDKit component, chose a REINVENT4 numeric transform, edited transform parameters as JSON, entered optional custom-alert SMARTS, displayed raw/transformed/standardized values and exported CSV. The installable Studio's Generative AI workflow already used the same objective library for optimization, but did not expose a standalone transform preview or a local verified result artifact.

### Windows Studio implementation

A **REINVENT score transforms and standardization** panel is mounted in the existing **Configure Constraints/Objectives** stage. It exposes the seven numeric transforms supported for RDKit raw components:

- Sigmoid and ReverseSigmoid
- DoubleSigmoid
- Step, LeftStep and RightStep
- ExponentialDecay

The categorical `ValueMapping` transform is intentionally not offered in this numeric-descriptor panel; it remains a separate transform class because its input domain is categorical rather than a numeric RDKit descriptor.

The new local route `POST /api/v1/generative/scoring/preview` delegates the computation to `RAW_COMPONENTS`, `RawComponentObjective`, `make_transform`, `CustomAlertsObjective` and `reinvent_standardize_smiles` from the production package. Invalid SMILES follow the library's zero-score behavior and are visibly marked. Standardization is reported separately and never silently replaces the molecule that was scored. SMARTS hits are structural pattern flags, not clinical or toxicity conclusions.

The panel validates finite numeric transform parameters and bounded text before submission, reports each raw value / transformed score / standardized SMILES / alert hit, and saves the result through the existing ArtifactStore + Tauri `saveArtifact` digest-verification path.

### Scope and validation boundaries

- Maximum 50 SMILES per request; maximum 4096 characters per molecule.
- Maximum 50 alert SMARTS strings; maximum 512 characters per pattern.
- Only numeric raw-component transforms are supported by this preview; arbitrary Python or user-supplied executable code is never accepted.
- Malformed component names, transform names, numeric parameters and SMARTS are refused as validation errors.
- Each result CSV is registered as a normal `generative-ai` workflow artifact with the component, transform, parameters, RDKit version and molecule count in its metadata.
- This is a transform preview and audit surface, not a persistent optimizer objective and not a claim that generated molecules meet pharmacological or safety criteria.

### Tests and verification state

Added API tests for numeric scores, invalid-SMILES handling, custom-alert matches, artifact digest read-back, unknown components, invalid/categorical transforms, invalid parameter combinations, malformed SMARTS and the 50-molecule bound. Added React component tests for the input/parameter workflow, transform-specific defaults, score/standardization result display, the verified artifact save and client-side bounds. The Generative route-inventory guard now includes `/api/v1/generative/scoring/preview`.

**Verification status:** code and test definitions are on this feature branch. Final hosted API/frontend checks, live OpenAPI/type generation and installed MSI/WebView2 acceptance are still required before either parity port is considered fully accepted.


## Restored on the current Windows Studio branch: saved uncertainty-report comparison

The retired Qt uncertainty dialog exposed **Compare saved reports**, backed by `pharmaml.ml.provenance.compare_uncertainty_reports`. The current installable Studio had split-conformal uncertainty execution and report export, but lacked this report-to-report review action. The workflow is now restored in **Machine Learning → Advanced Validation, calibration and uncertainty → Compare saved uncertainty reports (JSON)** without reintroducing PySide6.

### Local-only comparison

- Select two JSON reports from prior held-out uncertainty runs using the native WebView file inputs. Each report is capped at 5 MiB.
- File contents are read locally with the WebView `File.text()` API. The comparison does not upload report bytes to FastAPI or a remote service.
- Validate the `pharmaml-uncertainty-run/1` schema, provenance parameters/workflow, environment and train/calibration/test SHA-256 fingerprints before comparison.
- Compare partition fingerprints, workflow, complete parameters and environment with JSON key-order-independent comparison.
- Show empirical coverage, mean interval width, mean set size, empty-set count and test-set size only when both reports use the same uncertainty workflow. Workflow mismatches suppress metric-to-metric comparison.
- Publish the comparison table and provenance summary through the existing ML stage result/export lane. Selecting a new file or starting a new comparison clears the previous stage export.
- Display the unsigned-record limitation: matching metadata does not prove reproducibility, independence or validity.

### Validation

Added helper tests for key-order independence, changed fingerprints/parameters, workflow mismatch and malformed provenance. Added component tests for two-file local selection, comparison result publication and rejection of an unsupported schema. Hosted CI and installed MSI/WebView2 acceptance are tracked separately; source changes alone do not establish installer acceptance.


## Web Console docking parity follow-up: ranked Vina results-folder scan

A concrete Web Console surface was not yet present in the installable Windows Docking workflow. The root Web Console's `VinaFolderScan` ranked selected `.log/.txt` files by each log's lowest affinity, retained failed/unscored rows, and exported a CSV. The existing Desktop `VinaFolderScanPanel` already had a safer native recursive folder picker, but only listed paths and offered one-at-a-time loading into the parser.

### Installed Studio enhancement

- Adds per-log affinity and pose-count summaries using a bounded local parser compatible with the backend's Vina table and PDBQT `REMARK VINA RESULT` records.
- Orders lower (more negative) affinities first; preserves unscored/interrupted logs at the bottom with an explicit `Unscored` state.
- Adds scan totals, best affinity, best-log pose count and unscored-run count.
- Preserves the per-file **Load in parser** action; the backend parser remains authoritative for full pose parsing.
- Adds **Export ranked CSV** using `dockingApi.exportTable` and `saveArtifact`: the summary is registered as a normal `docking` artifact, verified by SHA-256 and file signature, then written through the native Save dialog.
- Exports only the relative log label and summary columns; log contents and absolute paths never leave the WebView. Spreadsheet-formula-leading text is neutralized before the table export.

### Existing security and scope preserved

The Rust folder picker still enforces the 12-level depth, 10,000-entry, 500-file, 4 MiB per-file and 32 MiB aggregate caps; skips symlinks and Windows reparse points; and returns only root-relative names. No browser-only directory input, shell execution, Vina binary, or arbitrary file read was introduced.

### Tests added

Pure helper tests cover table parsing, PDBQT REMARK parsing, scientific notation, long-line rejection, score ranking, crash-row retention and formula-safe CSV values. Component tests cover ranking, individual parser loading, artifact registration + digest-verified save, and native-picker cancellation.


## Windows MSI acceptance blocker — Rust toolchain pin corrected

The first Windows Tauri attempt on commit `d10c153` did not reach Rust compilation because the workflow requested the nonexistent toolchain `1.120.0` and rustup returned HTTP 404. The pin was corrected to `1.90.0`, which allowed Rust setup, frontend build, backend-stack installation, source inventory audit, PyInstaller sidecar freeze, frozen-sidecar runtime verification and all declared feature probes to succeed. The subsequent actual Tauri dependency resolution then identified the real minimum: the resolved `tauri 2.13.1`, `wry 0.58.3`, `muda 0.22.3`, `tao 0.38.1` and related crates require rustc 1.92.0. Cargo therefore rejected the build before compiling the Tauri host.

The CI toolchain is aligned with the repository's current `main` workflow pin `dtolnay/rust-toolchain@1.92.0`, and `src-tauri/Cargo.toml`'s `rust-version` is raised from 1.90 to the evidence-backed 1.92 minimum. This is a dependency/MSRV correction, not a workaround to suppress Cargo's compatibility check. The current run proves the frozen sidecar and all declared feature probes work, but MSI creation, MSI installation, installed-sidecar audit, WebView2 picker/Save dialog acceptance and 45-minute soak remain unaccepted until the new Rust 1.92 run completes.


### 3D feature-factory control correction

The installable Feature Factory exposes 21 families: the 20 historical
playground families plus opt-in `mordred_3d`. The ML family benchmark
continues to use only 18 2D families by default, excluding all three
per-molecule 3D families. The shared `n_conformers`
control (1–10) applies to both `shape_3d` and `mordred_3d`, and is forwarded
to the pre-run estimate and managed registration job. The Windows installer
already pins Mordred 1.2.0 and collects its submodules; a new required frozen
feature-matrix probe verifies the exact 213-name 3D inventory in the packaged
sidecar. Mordred 3D has dynamic-width estimates and its derived dataset records
the package version plus SHA-256 of its ordered column inventory. Mordred 2D
remains isolated with `ignore_3D=True`. MSI creation/installation and the
installed GUI smoke remain separate acceptance gates.


### Image Lab performance benchmark — installed Datasets owner

The retired Image Lab performance tab is restored as **Datasets → Visualize → Tanimoto performance benchmark**. It queues the production `tanimoto_matrix` engine over deterministic seeded 2048-bit binary fingerprints (density 0.15; seed 42) at 64–4096 molecules in 64-molecule steps. The maximum 4096-molecule matrix has 16,777,216 pairs and an approximately 128 MiB float64 output matrix; the backend reserves five output-matrix equivalents plus bounded fingerprint-generation buffers through ComputeScheduler before running. The matrix itself is discarded server-side. The job returns measured wall time, pairs/sec, M pairs/sec, off-diagonal mean, diagonal integrity and engine identity only. Result rows join the Datasets stage's normal CSV/XLSX download surface. Cancellation is cooperative at native-kernel boundaries; a running NumPy matrix product cannot be forcibly interrupted.

The seeded input is a synthetic engine workload, not a measurement of user-dataset molecules. Wall time is host/load dependent and is displayed as an observation, not a guarantee.

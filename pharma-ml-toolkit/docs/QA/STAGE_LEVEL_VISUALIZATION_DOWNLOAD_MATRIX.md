# Stage-Level Visualization & Download Coverage Matrix

_Derived from the live source by `scripts/build_stage_coverage_matrix.py` (2026-12-21T16:09:16Z); the machine-readable twin lives at `STAGE_COVERAGE_STATUS.json`._

Every row is a navigation stage's producer surface. `Viz/Dl` carries ✓ only when the stage feeds the automatic Visualization + Download section (a `stageResult` payload case, an annex lane's direct `StageVisualizationDownload`, or the shell's registered-artifact fallback).

## ml — ml/MLPage.tsx

| Stage | Operation | Viz/Dl | FE tests | BE tests | Status |
|---|---|---|---|---|---|
| overview | the shell's overview navigation chrome | n/a | — | — | NOT_APPLICABLE |
| select-dataset | Select Dataset — Pick the prepared dataset — the session reg | ✓ | 4 | 0 | PASS |
| target-features | Target & Features — The read-only target and feature columns | ✓ | 4 | 0 | PASS |
| preprocess | Preprocess — The training pipeline's own imputation and scal | ✓ | 9 | 0 | PASS |
| configure-split-cv | Configure Split / CV — The CV folds, hyperparameter search,  | ✓ | 2 | 0 | PASS |
| select-algorithm | Select Algorithm — Pick the estimator from the registry cata | ✓ | 6 | 0 | PASS |
| configure-hyperparameters | Configure Hyperparameters — The estimator's parameter overri | ✓ | 1 | 0 | PASS |
| train | Train — Fit the model as a real managed job — live progress, | ✓ | 57 | 0 | PASS |
| evaluate-predictions | Evaluate — Inspect Predictions — The model's predictions ove | ✓ | 2 | 0 | PASS |
| compare | Compare — The session's trained models side by side, ranked  | ✓ | 3 | 0 | PASS |
| applicability-domain | Applicability Domain — The bounded column bridge + the boots | ✓ | 11 | 0 | PASS |
| admet-profile | ADMET Profile — The vendored admet_ai registry + the physche | ✓ | 4 | 0 | PASS |
| drug-target-interaction | Drug–Target Interaction — DeepDTA's alphabets + the paired E | ✓ | 6 | 0 | PASS |
| drug-repurposing | Drug Repurposing — The CaDRReS recommender over the seeded S | ✓ | 4 | 0 | PASS |
| drug-response | Cancer Cell-Line Drug Response — The bilinear CaDRReS-style  | ✓ | 7 | 0 | PASS |
| pharmacogenomics | Pharmacogenomics — The classic GDSC ANOVA over the seeded SY | ✓ | 5 | 0 | PASS |
| multiobjective-optimization | Multi-objective Optimization — The Pareto HPO study over the | ✓ | 3 | 0 | PASS |
| workflow-builder | Workflow Builder — The construct/save/reproduce surface over | ✓ | 3 | 0 | PASS |
| semi-supervised-learning | Semi-supervised Learning — The classification lane + the sem | ✓ | 7 | 0 | PASS |
| explainability | Explainability & Uncertainty — The real SHAP lane + the AD b | ✓ | 4 | 0 | PASS |
| multiresponse-regression | Multi-Response Regression — The generic multi-output ML lane | ✓ | 7 | 0 | PASS |
| experimental-design | Experimental Design & Response Surface — The RSM engine — de | ✓ | 2 | 0 | PASS |
| export | Export — A registered table artifact + a digest-verified dow | ✓ | 8 | 0 | PASS |
| unsupervised-learning | Unsupervised Learning — Density, mode-seeking, graph cluster | ✓ | 4 | 25 | PASS |
| reinforcement-learning | Reinforcement Learning — The EXPERIMENTAL Q-learning / SARSA | ✓ | 4 | 0 | PASS |
| distributions | Statistical Distributions — The nine scipy-backed families — | ✓ | 3 | 25 | PASS |
| cleaning-sampling | Data Cleaning & Sampling — The auditable cleaning pipeline w | ✓ | 2 | 25 | PASS |
| algorithm-catalog | Algorithm Catalog — The algorithm taxonomy over the live reg | ✓ | 5 | 0 | PASS |
| feature-selection | Feature Selection — The leakage-safe Top-K lane — supervised | ✓ | 3 | 25 | PASS |
| ad-method-catalog | AD Method Catalog — The applicability-domain method catalog  | ✓ | 11 | 25 | PASS |

## dl — dl/DLPage.tsx

| Stage | Operation | Viz/Dl | FE tests | BE tests | Status |
|---|---|---|---|---|---|
| overview | the shell's overview navigation chrome | n/a | — | — | NOT_APPLICABLE |
| select-dataset | Select Dataset — The session registry, one dataset selected. | ✓ | 3 | 0 | PASS |
| validate | Validate — Read-only, from the registered dataset's own load | ✓ | 7 | 0 | PASS |
| preprocess | Preprocess — The torch estimator's own standardisation, fitt | ✓ | 2 | 0 | PASS |
| select-architecture | Select Architecture — The live torch catalog, task-matched. | ✓ | 4 | 0 | PASS |
| configure-model | Configure Model — The architecture overrides (hidden layers, | ✓ | 2 | 0 | PASS |
| configure-training | Configure Training — Epochs, batch size, optimiser, early st | ✓ | 2 | 0 | PASS |
| train | Train — Job mode — the torch network's own fit, tracked live | ✓ | 30 | 0 | PASS |
| monitor | Monitor — The live loss and validation curves — the REAL per | ✓ | 2 | 0 | PASS |
| evaluate-predictions | Evaluate — Inspect Predictions — The SINGLE session predicti | ✓ | 2 | 0 | PASS |
| visualize | Visualize — The loss-curve figure artifact through the real  | ✓ | 2 | 0 | PASS |
| save-checkpoint | Save Checkpoint / Export — The joblib bundle with the metada | ✓ | 2 | 0 | PASS |
| graph-neural-network | GNN / MPNN — the graph lane — The REAL GraphClassifier (conv | ✓ | 4 | 0 | PASS |
| directed-mpnn | D-MPNN — the molecular lane — The REAL numpy chemprop-style  | ✓ | 2 | 0 | PASS |
| sequence-cnn | Sequence CNN — the convolutional lane — The REAL 1-D tempora | ✓ | 3 | 0 | PASS |
| tabular-autoencoder | Tabular autoencoder — the representation lane — The REAL enc | ✓ | 3 | 0 | PASS |

## docking — docking/DockingPage.tsx

| Stage | Operation | Viz/Dl | FE tests | BE tests | Status |
|---|---|---|---|---|---|
| overview | the shell's overview navigation chrome | n/a | — | — | NOT_APPLICABLE |
| ligands | Select Ligands — Paste one SMILES per row — parsed to the de | ✓ | 4 | 0 | PASS |
| prepare | Prepare Ligands — The REAL RDKit ETKDG embedding + Meeko typ | ✓ | 5 | 0 | PASS |
| receptor | Prepare Receptor — The REAL prepare_protein audit + the clea | ✓ | 13 | 0 | PASS |
| binding-site-grid | Define Binding Site/Grid — A manual center/size box or a REA | ✓ | 4 | 0 | PASS |
| engine | Configure Engine — The route's own honest catalog + the DOCK | ✓ | 17 | 0 | PASS |
| dock | Run Docking — The REAL dock_smiles_array — job mode by defau | ✓ | 17 | 0 | PASS |
| poses | Inspect Poses — The REAL parsers over pasted engine logs — v | ✓ | 8 | 0 | PASS |
| interactions | Analyze Interactions — Contacts + PLIF, symmetry-aware pose  | ✓ | 2 | 0 | PASS |
| visualize | Visualize — The parsed poses' REAL affinity profile — a bar  | ✓ | 1 | 0 | PASS |
| export | Export — The pose/dock rows through the rows-based table lan | ✓ | 2 | 0 | PASS |

## generative — generative/GenerativePage.tsx

| Stage | Operation | Viz/Dl | FE tests | BE tests | Status |
|---|---|---|---|---|---|
| overview | the shell's overview navigation chrome | n/a | — | — | NOT_APPLICABLE |
| select-method | Select Generation Method — Pick the generative method — the  | ✓ | 5 | 0 | PASS |
| starting-molecules | Define Starting Molecules — Supply the seed structures the m | ✓ | 1 | 0 | PASS |
| constraints-objectives | Configure Constraints/Objectives — State the hard constraint | ✓ | 2 | 0 | PASS |
| generate | Generate — Run the generator as a real job — live progress w | ✓ | 9 | 0 | PASS |
| validate | Validate — Check every candidate: parseable, chemically vali | ✓ | 5 | 0 | PASS |
| properties | Calculate Properties — Compute each survivor's property prof | ✓ | 1 | 0 | PASS |
| filter | Filter — Apply the filters — the hard cuts that decide what  | ✓ | 3 | 0 | PASS |
| rank | Rank — Order the survivors by the declared objectives. | ✓ | 4 | 0 | PASS |
| visualize | Visualize — The structures and their property landscape — th | ✓ | 1 | 0 | PASS |
| export | Export — Write the ranked structures and their profiles to p | ✓ | 1 | 0 | PASS |
| selfies-robustness | SELFIES robustness — validity under corruption — VIZ-3's che | ✓ | 2 | 0 | PASS |
| feature-generative | Feature-space GAN & diffusion — the generative model lanes — | ✓ | 8 | 0 | PASS |

## pkpd — pkpd/PKPDPage.tsx

| Stage | Operation | Viz/Dl | FE tests | BE tests | Status |
|---|---|---|---|---|---|
| overview | the shell's overview navigation chrome | n/a | — | — | NOT_APPLICABLE |
| import | Import Data — The pasted concentration-time series (time con | ✓ | 13 | 0 | PASS |
| inspect | Non-Compartmental Analysis — The REAL non-compartmental anal | ✓ | 1 | 0 | PASS |
| select-model | Select Model — The backend's own /pkpd/catalog model invento | ✓ | 2 | 0 | PASS |
| configure | Configure Parameters — The selected model's own parameters ( | ✓ | 3 | 0 | PASS |
| fit | Fit/Simulate — The selected model executed on the REAL backe | ✓ | 8 | 0 | PASS |
| diagnostics | Diagnostics — The DDI risk assessment, the NLME estimation,  | ✓ | 4 | 0 | PASS |
| visualize | Exposure/Response Visualization — REAL figure artifacts thro | ✓ | 1 | 0 | PASS |
| export | Export — The rows-based table lane (the backend's own 5000-r | ✓ | 2 | 0 | PASS |

## md — md/MDPage.tsx

| Stage | Operation | Viz/Dl | FE tests | BE tests | Status |
|---|---|---|---|---|---|
| overview | the shell's overview navigation chrome | n/a | — | — | NOT_APPLICABLE |
| load-topology-trajectory | Load Topology/Trajectory — Bring the simulation's topology a | ✓ | 2 | 0 | PASS |
| validate | Validate — Check the topology/trajectory consistency before  | ✓ | 6 | 0 | PASS |
| select-analysis | Select Analysis — Pick the documented trajectory analyses —  | ✓ | 3 | 0 | PASS |
| execute | Run Selected Analysis — Run the analysis as a real job with  | ✓ | 1 | 0 | PASS |
| inspect | Inspect — Read the analysis outputs — the numbers behind the | ✓ | 3 | 0 | PASS |
| visualize | Visualize — The trajectory's own plots — the workflow-owned  | ✓ | 1 | 0 | PASS |
| export | Export — Write the analysis tables and figures to portable f | ✓ | 1 | 0 | PASS |

## bacteriology — bacteriology/BacteriologyPage.tsx

| Stage | Operation | Viz/Dl | FE tests | BE tests | Status |
|---|---|---|---|---|---|
| overview | the shell's overview navigation chrome | n/a | — | — | NOT_APPLICABLE |
| organisms | Organisms — Manage the reference organism vocabulary the sur | ✓ | 6 | 0 | PASS |
| isolates | Isolates — Register the isolates — the laboratory's own enti | ✓ | 9 | 0 | PASS |
| antibiotics | Antibiotics — Manage the antibiotic vocabulary and its class | ✓ | 4 | 17 | PASS |
| ast | AST & Breakpoints — Enter the susceptibility measurements an | ✓ | 7 | 17 | PASS |
| resistance | Resistance — Classify the resistance phenotypes — MDR/XDR/PD | ✓ | 4 | 17 | PASS |
| genomics | Genomics — The genomics lane — resistance determinants over  | ✓ | 6 | 17 | PASS |
| epidemiology | Epidemiology — The surveillance view — the resistance epidem | ✓ | 3 | 17 | PASS |
| ml | AMR ML — The leakage-controlled genotype→phenotype training  | ✓ | 9 | 17 | PASS |
| reports | Reports — Assemble the audit-ready outputs — the workflow's  | ✓ | 1 | 0 | PASS |
| audit | Workspace Audit — The live workspace audit — the executable  | ✓ | 5 | 17 | PASS |

## datasets — datasets/DatasetsPage.tsx

| Stage | Operation | Viz/Dl | FE tests | BE tests | Status |
|---|---|---|---|---|---|
| overview | the shell's overview navigation chrome | n/a | — | — | NOT_APPLICABLE |
| import | Import — Bring a molecular table in from CSV/TSV/Excel or re | ✓ | 14 | 0 | PASS |
| inspect | Inspect — Profile the table before any science — types, miss | ✓ | 2 | 0 | PASS |
| validate | Validate — Run the validation rules — structures that parse, | ✓ | 1 | 0 | PASS |
| clean | Clean / Standardize / Select Columns — Chemically-aware clea | ✓ | 4 | 0 | PASS |
| descriptor-generation | Descriptor / Fingerprint Generation — The backend's own feat | ✓ | 3 | 0 | PASS |
| split-leakage-audit | Split / Leakage Audit — Carve train/validation/test splits a | ✓ | 2 | 0 | PASS |
| visualize | Visualize — The dataset's own distribution and property plot | ✓ | 1 | 0 | PASS |
| export | Export — Write the dataset, its features, and its audit trai | ✓ | 3 | 0 | PASS |

## visualization — visualization/VisualizationPage.tsx

| Stage | Operation | Viz/Dl | FE tests | BE tests | Status |
|---|---|---|---|---|---|
| overview | the shell's overview navigation chrome | n/a | — | — | NOT_APPLICABLE |
| select-source | Select Dataset/Analysis Result — Pick the dataset or analysi | ✓ | 6 | 0 | PASS |
| choose-visualization | Choose Visualization — Choose the visualization type for the | ✓ | 3 | 0 | PASS |
| variables | Variables — Map the variables — which columns and roles the  | ✓ | 1 | 0 | PASS |
| generate | Generate — Render the figure from the mapped data. | ✓ | 4 | 0 | PASS |
| inspect | Inspect — Read the figure — the interactive inspection of wh | ✓ | 1 | 0 | PASS |
| compare | Compare — The comparison lane — side-by-side reads across so | ✓ | 4 | 0 | PASS |
| export | Export — Write the figures and their data to portable format | ✓ | 11 | 0 | PASS |


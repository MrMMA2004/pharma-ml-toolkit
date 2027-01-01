# The part26 R22 publication-chart gallery matrix — round 437

R22's requirement: "Research-paper chart types per workflow — add
domain-appropriate chart catalogs, only when source data and
statistical assumptions support them." Phase 11's acceptance: "each
workflow has a reviewed gallery matrix, chart data-contract tests and
export parity tests." This document IS the reviewed gallery matrix:
every workflow's publication-style chart families inventoried against
the part26 Phase 11 catalog, each with its "available only when…" rule,
the data-contract test that pins its numbers, and the export lane it
rides. The catalog's non-negotiables (publication conventions: correct
axis units, visible cohort N and denominators, confidence intervals
where defensible, zero/reference lines, colorblind-safe palettes, no
misleading axis transformations) are enforced per family in the
`pharmaml/viz` engines and stated on every figure itself.

## How to read this matrix

* **Engine** — the `pharmaml/viz` function (or the route that serves
  the family) that draws REAL session data; there is no placeholder
  path anywhere in the catalog.
* **Available only when** — the honest precondition; a family whose
  inputs are absent answers with the explicit refusal (HTTP 422 with
  the reason), never a fabricated or empty chart.
* **Contract pin** — the test that pins the hand-checkable numbers or
  the data contract (the chart-data-contract half of the acceptance).
* **Export parity** — every engine figure family rides the shared
  `export_figure` four-format stack (PNG / SVG / TIFF / JPEG) and the
  digest-verified artifact store; the four-format vocabulary is pinned
  per lane (the format-lane tests) and the download digest round-trip
  is pinned in the API tests (the export-parity half).

## 1. Datasets

| Chart (Phase 11 catalog) | Engine | Available only when | Contract pin |
|---|---|---|---|
| Variable distributions (histogram / ECDF / box) | `viz/statplots.plot_histogram` / `plot_ecdf` / `plot_box` | a dataset table is loaded (demo or upload) | `tests/test_statplots.py` |
| Correlation heatmap / clustermap | `viz/statplots.plot_clustermap` (+ correlation matrices in the dataset stage's inline statplots lane) | ≥ 2 numeric columns | `tests/test_statplots.py` |
| Pairwise scatter grid | `viz/statplots.plot_pairgrid` | ≥ 2 numeric columns | `tests/test_statplots.py` |
| Regression diagnostic (fit + residual lanes) | `viz/statplots.plot_regression` | both axes present | `tests/test_statplots.py` |
| Descriptor distributions + similarity heatmap (scaffold/fingerprint diversity where relevant) | `viz/chem_plots.plot_descriptor_distributions` / `plot_similarity_heatmap` | molecules parsed in the session | `tests/test_chem_plots.py` |

The Datasets workflow additionally registers its inline stat/chem
figures through the artifact store (the R436 audit's Datasets row);
they stay UNOWNED by legacy design — a `datasets`-tagged card + the
migration is the named increment from R10, unchanged here.

## 2. ML

| Chart | Engine | Available only when | Contract pin |
|---|---|---|---|
| Regression parity (predicted-vs-actual) | `viz/ml_plots.plot_predicted_vs_actual` | a fitted regression with holdout rows | `tests/test_ml_plots.py` |
| Residual diagnostics (residual-vs-fitted / distribution) | `viz/ml_plots.plot_residuals` | the same holdout rows | `tests/test_ml_plots.py` |
| Learning curve | `viz/ml_plots.plot_learning_curve` | the training lane produced fold metrics | `tests/test_ml_plots.py` |
| Training history (loss curves) | `viz/ml_plots.plot_training_history` | epochs recorded | `tests/test_ml_plots.py` |
| Confusion matrix | `viz/ml_plots.plot_confusion_matrix` | a classification with held-out labels | `tests/test_ml_plots.py` |
| ROC / PR curves | `viz/ml_plots.plot_roc_curves` / `plot_pr_curves` | both classes present in the evaluation split (single-class honestly refused, the same rule the AMR ROC lane pins) | `tests/test_ml_plots.py` |
| Calibration + decision-curve analysis | `viz/ml_plots.plot_calibration_curve` / `plot_decision_curve` | probabilities from a real split | `tests/test_ml_plots.py` |
| Subgroup performance | `viz/ml_plots.plot_subgroup_performance` | subgroup columns present | `tests/test_ml_plots.py` |
| Uncertainty / prediction intervals (GP + interval lanes) | `viz/ml_plots.plot_gp_uncertainty` / `plot_prediction_intervals` | a model exposing variance | `tests/test_ml_plots.py` |
| SHAP gallery (global importance, beeswarm, local waterfall, interactions, group difference) | `ml/explain.shap_summary` / `shap_interactions` / `group_difference` + the `ExplainResultCard` gallery (R15, r432) | an explainable model fitted in the session | the ML explain tests + the R15 card tests |

## 3. DL

| Chart | Engine | Available only when | Contract pin |
|---|---|---|---|
| Train/validation loss + metric curves | `viz/ml_plots.plot_training_history` + the DL `EvaluateStageCharts` lane | the DL run recorded per-epoch metrics | the DL evaluation tests + the R436 client-lane guard |
| Classification confusion / ROC / PR / calibration | the `ml_plots` engines via the DL evaluate lane | both classes present | `tests/test_ml_plots.py` |
| Regression parity / residuals | the `ml_plots` engines via the DL evaluate lane | holdout rows | `tests/test_ml_plots.py` |
| Integrated gradients / saliency / attention | `ml/attention.py` + the GNN explain lane | the actual model exposes the explanation surface — attention is drawn ONLY where the model has a meaningful attention output (never implied for a dense MLP) | the attention / GNN explain tests |
| GNN graph explanation | the GNN explain lane | a graph model | the GNN explain tests |

## 4. Generative AI

| Chart | Engine | Available only when | Contract pin |
|---|---|---|---|
| Property distributions | the Generative stage's inline statplots families over the generated set | a generated set exists | the generative stage tests |
| Filter funnel / valid-invalid accounting | the generative run report (valid/invalid molecule accounting preserved verbatim) | a generation run | the generative engine tests |
| Novelty / similarity | `viz/chem_plots.plot_similarity_heatmap` over the generated vs reference set | both sets present | `tests/test_chem_plots.py` |
| Chemical-space projection | the stage's inline projection lane | descriptors computed | the generative stage tests |
| Pareto front + optimization history | `viz/generative_plots.plot_pareto_front` / `plot_operator_trajectory` / `plot_study_pareto` | a multi-objective or adaptive-GA study ran | `tests/test_generative_plots.py` |
| SA distribution | `viz/generative_plots.plot_sa_distribution` | a generation run | `tests/test_generative_plots.py` |
| RL / MCTS introspection | `viz/generative_plots.plot_rl_introspection` / `plot_mcts_introspection` | the corresponding optimizer ran | `tests/test_generative_plots.py` |

## 5. Docking

| Chart | Engine | Available only when | Contract pin |
|---|---|---|---|
| Pose scores by mode | `viz/docking_plots.plot_energy_distribution` | docked poses in the session | `tests/test_docking_plots.py` |
| Top ligands / consensus ranking | `viz/docking_plots.plot_top_ligands` / `plot_consensus_ranking` | ≥ 1 completed docking run | `tests/test_docking_plots.py` |
| Best-pose/control figure (R17) | `viz/docking_plots.plot_pose_scores_vs_control` — strict `score < control`, no-pose ligands excluded from the denominator AND reported, median/IQR strip (never a violin) | control ligand(s) + scored poses | `tests/test_docking_plots.py` (37 tests across engine + API + drift guards, r424-era) |
| Interaction / PLIF heatmap | `viz/docking_plots.plot_plif_heatmap` | PLIF contacts computed | `tests/test_docking_plots.py` |
| Per-residue contact frequency | `viz/docking_plots.plot_contact_map` | contacts computed | `tests/test_docking_plots.py` |
| Receptor atom types | `viz/docking_plots.plot_receptor_atom_types` | a receptor prepared | `tests/test_docking_plots.py` |
| RMSD where computed | the docking run's validation lane | reference poses present | the docking engine tests |

## 6. PK/PD

| Chart | Engine | Available only when | Contract pin |
|---|---|---|---|
| Concentration-time profiles | `viz/pharma_plots.plot_concentration_profile` | a PK session with dosing + sampling | `tests/test_pharma_plots.py` |
| Dose accumulation | `viz/pharma_plots.plot_dose_accumulation` | the same session | `tests/test_pharma_plots.py` |
| Observed-vs-predicted / VPC / residual diagnostics | the PK/PD stage's inline regression + statplots lanes over the fit rows | a fitted model with observed rows | the PK/PD stage tests |
| Dose-exposure / effect-response | the PK/PD stage's lanes over the NCA/fit outputs | the same fit | the PK/PD stage tests |
| Sensitivity tornado | the `SensitivityTornadoCard` lane | a parameterized model | the PK/PD component tests |
| NCA terminal-phase regression | the NCA lane (the regression is drawn with the phase points, never implied from the summary alone) | terminal-phase samples | the NCA tests |

## 7. MD

| Chart | Engine | Available only when | Contract pin |
|---|---|---|---|
| RMSD / RMSF / radius of gyration series | `viz/md_plots.plot_md_series` | REAL loaded frames/trajectories (the R13 upload lane; never synthesized) | `tests/test_md_plots.py` + `TrajectoryUploadLane.test.tsx` |
| Correlation / matrix views | `viz/md_plots.plot_md_correlation` | ≥ 2 series | `tests/test_md_plots.py` |
| Hydrogen-bond timeline / occupancy | the `HbondTimelineCard` lane | hbond analysis ran | the MD stage tests |
| PLIF / contact heatmap | the `PlifOccupancyCard` lane | contacts computed | the MD stage tests |
| RDF / dihedral distributions | the `RdfDihedralLane` | the analysis produced the distributions | the MD stage tests |
| PCA eigenvalues / projections | the MD stage's PCA lane | a trajectory analyzed | the MD stage tests |

## 8. Bacteriology & AMR

Served through `POST /api/v1/amr/figures/{family}` (the R20 four-format
lane + digest-verified artifacts; the R22 family joins the registry):

| Family | Engine | Available only when | Contract pin |
|---|---|---|---|
| `ast-heatmap` | `viz/amr_plots.plot_ast_sir_heatmap` | ≥ 1 interpreted cell (honest states drawn, never dropped) | `tests/api/test_amr_figures.py` — 16-cell demo known answers |
| `mic-distribution` | `plot_mic_distribution` — log2 dilution scale, censored values annotated, zones excluded and counted | ≥ 1 MIC report | the 8-exact / 4-censored / 4-zone-excluded known answers |
| `antibiogram-stacked` | `plot_antibiogram_stacked` — denominators + excluded counts under every bar | ≥ 1 called cell | the 12-called-cell known answers |
| `resistance-prevalence` | `plot_resistance_prevalence` — Wilson 95% CI, n-tested labels | ≥ 1 called cell | the prevalence meta pins |
| `surveillance-trend` | `plot_surveillance_trend` — reported proportions verbatim, never an incidence derivation | the client passes the import lane's records back | the round-trip + malformed-row refusals |
| `genome-qc` | `plot_genome_qc` — N50/length, GC/ambiguous pairs | ≥ 1 validated upload | the upload-lane test |
| `amr-ml-roc` | `plot_amr_ml_roc` — the FOUR-panel figure (ROC, PR, calibration, score-by-class) from the trainer's exposed per-row scores, never the aggregate AUROC | a trained run with exposed score rows; single-class splits refused | the recomputed-AUROC-equals-reported consistency pin |
| `gene-phenotype-concordance` **(R22, new this round)** | `plot_gene_phenotype_concordance` — per-isolate four-category stacked bars joining the imported gene-call sets (their resistance classes) to the called interpretations through the import lane's coarse class matching; session Wilson 95% CI; BOTH single-sided isolate groups stated, never dropped; class-less call sets refused | ≥ 1 isolate carries BOTH an imported gene-call set AND a called interpretation | `tests/test_amr_plots.py::TestGenePhenotypeConcordance` + the API known answers (2 pairs / 1 concordant / 50.0% over the demo cohort + demo AMRFinder import) |

The Phase 11 Bacteriology catalog is therefore fully served: MIC
distributions (log scale + censored honesty), antibiogram S/I/R
heatmaps and stacked bars, resistance prevalence with denominators/CI,
**gene-phenotype concordance** (the item the R436 ledger explicitly
queued with R22), temporal surveillance trends, and ROC/PR/calibration
for AMR ML (the four-panel family). The genome-QC pair rides the
Phase-12 upload lane.

## The multiple-comparisons rule

Inferential claims in the engines stay descriptive unless a stated
multiple-comparison correction exists: the AMR prevalence family
reports Wilson intervals per antimicrobial WITHOUT cross-family
inferential claims (no family-wise error rate is implied), the ML
subgroup/decision-curve lanes label their axes descriptively, and the
AMR ML lane reports per-split AUROC/average-precision/Brier without
declaring significance. Any future inferential overlay must name its
correction (e.g. Holm–Bonferroni) on the figure itself.

## Honest gaps (the catalog's remaining "where relevant" items)

* **Datasets scaffold diversity** — the descriptor/similarity pair
  covers fingerprint diversity; a dedicated scaffold-network view
  stays a named enhancement (no data-contract gap).
* **PK/PD VPC** — the visual predictive check renders through the
  stage's percentile-band lane only when simulated replicate rows
  exist; a run without replicates answers honestly (the band lane's
  "not available without replicates" state), no fabricated band.
* **Docking RMSD** — drawn only where a reference pose exists (the
  validation lane's own condition); no fabricated reference.
* The **packaged-Tauri-app dimension of every family** (the
  installed-app rendering + the R05/R06/R13 installed-app
  reproductions) rides the release matrix — with THIS round's release
  the installed binaries can finally be exercised against these
  families; that verification stays named as the open dimension, not
  claimed.

## Acceptance recap

* **Reviewed gallery matrix** — this document, every workflow covered.
* **Chart data-contract tests** — the per-family pins above (known
  answers over the demo cohort; honest refusals for every "available
  only when" precondition).
* **Export parity tests** — the four-format export vocabulary pinned
  per figure lane; the digest-verified download round-trip pinned in
  every artifact-serving test (the `_assert_digest_contract` pattern).

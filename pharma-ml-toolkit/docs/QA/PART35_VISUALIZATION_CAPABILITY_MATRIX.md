# Part 35 Phase 1 — Visualization capability-to-producer matrix

- **Branch**: `feat/scientific-platform-modernization-part35`
- **Base**: `60f46fd0` (r760, origin/main)
- **Status**: source-audited (Python routes + `viz/*` engines + frontend stage
  registries + `STAGE_COVERAGE_STATUS.json`). The frozen Windows sidecar
  evidence remains NOT TESTED in this Linux environment.

This matrix is the authoritative capability-to-producer mapping requested by
Part 35 §1.4. It refines the 110-producer / 147-operation stage inventory in
`STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md` (status: 106 PASS, 4
NOT_APPLICABLE) by naming which visualization capability belongs to which
producer operations, under which explicit applicability condition.

Rules:

- A stage's shared Visualization/Download block is not proof that every chart
  in the catalog is scientifically valid for that stage.
- A capability appears only for producers that actually produce its required
  result fields.
- Missing prerequisites must surface an honest empty/unavailable state; no
  chart is fabricated.

## 1. Imported-dataset statistical plots (`POST /api/v1/visualization/stat`)

Producer operations: `datasets:visualize`, `visualization:generate`,
`visualization:variables` (aligned `/datasets/{id}/columns/batch` bridge) and
the paste lanes in the Visualization workspace.

| Capability (engine) | Input contract | Applicability condition | Limits / refusal | Formats | Evidence tests |
| --- | --- | --- | --- | --- | --- |
| `histogram_stats` / `plot_histogram` | one finite numeric vector, n≥4 | numeric column selected | non-finite → 422; >5000 points refused | PNG, SVG | `tests/api/test_statplots_imported_dataset.py`, `tests/api/test_visualization_stat_matrix.py` |
| `box_stats` / `plot_box` | one finite numeric vector, n≥4 | numeric column selected | `whis` 0–10; non-finite → 422 | PNG, SVG | same |
| `ecdf_stats` / `plot_ecdf` | one finite numeric vector, n≥4 | numeric column selected | non-finite → 422 | PNG, SVG | same |
| `regression_stats` / `plot_regression` | aligned x/y pairs, equal length, n≥4 | two distinct numeric columns | constant x → 422; null row excluded by aligned mask before request, count disclosed in UI | PNG, SVG | `test_statplots_imported_dataset.py`, `StatDatasetLane.test.tsx` |
| `plot_pairgrid` | aligned numeric matrix, 2–200 rows × 2–9 columns | ≥2 selected numeric columns | constant column → 422; ragged rows → 422; width >9 → 422 (bounded pairwise work) | PNG, SVG | `test_visualization_stat_matrix.py`, `StatMatrixKinds.test.tsx` |
| `plot_clustermap` | aligned numeric matrix, 2–200 rows × 2–9 columns | ≥2 selected numeric columns | non-finite → 422; ragged rows → 422; width >9 → 422 | PNG, SVG | same |

Phase 1 §1.5 changes: the matrix column cap is enforced server-side in
`routes/visualization.py` (`_MAX_STAT_MATRIX_COLUMNS = 9`) and mirrored in the
frontend pre-flight (`STAT_MATRIX_MAX_COLUMNS`), the page's registered-dataset
bridge (multi-select clamp and batch pull), the Imported-dataset lane
(legend, checkbox disable threshold, pre-flight message) and the shared stage
block (`StageVisualizationDownload`, which clamps to 9 columns × 200 rows and
discloses the clamp). This prevents a pasted or API-crafted wide matrix from
creating O(columns²) pair-grid panels or an unbounded UPGMA seriation. The
200-row cap remains `StatRequest.matrix`'s outer list bound.

Shared stage-block applicability (all producer result cards):

- histogram / box / ecdf are offered only when the selected numeric column has
  at least 4 finite values;
- regression is offered only with two distinct numeric columns and at least 4
  aligned finite x/y pairs; one-sided null rows are excluded from the pair;
- pairgrid / clustermap are offered only with at least 2 complete numeric
  columns and 2 rows, within the 9 × 200 cap;
- inapplicable charts are not listed, and a view that becomes inapplicable
  states its missing field requirement instead of drawing an empty chart.

## 2. Dataset column data contract (`POST /api/v1/datasets/{id}/columns`)

| Capability | Contract | Evidence tests |
| --- | --- | --- |
| Aligned multi-column batch | requested column order, dataset id, returned row count, original `row_index`, per-column `null_masks`, dtype/unit metadata, `truncated` + `sampling_method`, bounded preview | `tests/api/test_statplots_imported_dataset.py`, `DatasetColumnBridge.test.tsx`, `StatDatasetLane.test.tsx` |

The preview is never presented as the complete dataset; the UI reports total
rows, returned rows, sampling method, and excluded rows. Full underlying data
access stays with the dataset endpoints.

## 3. Machine learning and explainability

| Capability (engine) | Producer operations | Route / owner | Applicability condition |
| --- | --- | --- | --- |
| ROC, PR, calibration, confusion matrix, residual/parity, prediction distribution, learning curves, CV metrics (`viz/ml_eval_plots.py`) | `machine-learning:evaluate-predictions`, `machine-learning:compare`, `deep-learning:evaluate-predictions`, `machine-learning:experimental-design` | ML evaluation result cards / reports | only when the result carries scores/probabilities, labels, and observations; classifier-only charts are refused for regression and vice versa |
| SHAP importance/beeswarm/dependence/waterfall, permutation importance, correlation heatmap (`viz/ml_shap_plots.py`) | `machine-learning:explainability`, `machine-learning:feature-selection`, `machine-learning:admet-profile` | `POST /api/v1/ml/explain` | trained compatible model and feature matrix; incompatible estimators return typed 422 |
| Applicability domain, Williams, PCA variance, clustering diagnostics (`viz/ml_domain_plots.py`) | `machine-learning:applicability-domain`, `machine-learning:unsupervised-learning`, `machine-learning:admet-profile` | AD and unsupervised result lanes | model/dataset context present; AD never computed for an untrained imported dataset |
| Optimization history/slice/parallel coordinates/EDF (`viz/ml_optim_plots.py`, `multiobjective_plots.py`) | `machine-learning:multiobjective-optimization`, `machine-learning:configure-hyperparameters`, `machine-learning:experimental-design` | ML optimization result lanes | optimization study results exist |
| Statistical distributions, feature-selection ranking, missingness | `machine-learning:distributions`, `machine-learning:feature-selection`, `machine-learning:cleaning-sampling` | ML result lanes | numeric feature table / model result |
| Unsupervised and deep-learning training diagnostics (`viz/figures.py`, DL lanes) | `deep-learning:train`, `deep-learning:monitor`, `deep-learning:visualize`, `deep-learning:graph-neural-network`, `deep-learning:directed-mpnn`, `deep-learning:sequence-cnn`, `deep-learning:tabular-autoencoder`, `machine-learning:semi-supervised-learning`, `machine-learning:multiresponse-regression`, `machine-learning:drug-response`, `machine-learning:pharmacogenomics`, `machine-learning:drug-target-interaction`, `machine-learning:drug-repurposing`, `machine-learning:reinforcement-learning`, `machine-learning:workflow-builder` | DL/ML result lanes | task-appropriate result fields (history/epochs, predictions, embeddings) |

## 4. Cheminformatics

| Capability (engine) | Producer operations | Route | Applicability condition |
| --- | --- | --- | --- |
| Descriptor distributions, similarity heatmap, table comparison, SELFIES robustness (`viz/chem_plots.py`) | `datasets:descriptor-generation`, `generative-ai:selfies-robustness`, `generative-ai:validate`, `visualization:generate` | `POST /api/v1/visualization/chem` | valid structures in the registered dataset; descriptor/fingerprint computation succeeded |
| 2D/3D molecule previews and property distributions | `datasets:inspect`, `generative-ai:properties`, `generative-ai:filter`, `generative-ai:rank`, `molecular-docking:ligands`, `molecular-docking:prepare` | chemistry result cards | parsed valid SMILES / prepared structures |

## 5. Molecular docking

| Capability (engine) | Producer operations | Route / owner | Applicability condition |
| --- | --- | --- | --- |
| Receptor atom types (`plot_receptor_atom_types`), ligand affinity ranking (`plot_top_ligands`), consensus ranking (`plot_consensus_ranking`), interaction/PLIF heatmap and contact map (`viz/docking_plots.py`) | `molecular-docking:receptor`, `molecular-docking:poses`, `molecular-docking:interactions`, `molecular-docking:visualize`, `molecular-docking:export` | docking figure routes / result cards | prepared receptor and parsed finite-affinity poses; a failed run never becomes a completed chart |

## 6. Molecular dynamics

| Capability (engine) | Producer operations | Route | Applicability condition |
| --- | --- | --- | --- |
| RMSD/RMSF/Rg/H-bond/RDF/dihedral time series, metric correlation (`viz/md_plots.py`) | `molecular-dynamics:execute`, `molecular-dynamics:inspect`, `molecular-dynamics:visualize` | `POST /api/v1/visualization/md-series`, `POST /api/v1/md/correlation` | parsed topology/trajectory and selected analysis produce finite series |

## 7. PK/PD

| Capability (engine) | Producer operations | Route | Applicability condition |
| --- | --- | --- | --- |
| Concentration-time curve, observed-vs-predicted, residual/diagnostics (`viz/pharma_plots.py`) | `pkpd:import`, `pkpd:inspect`, `pkpd:fit`, `pkpd:diagnostics`, `pkpd:visualize` | `POST /api/v1/visualization/concentration-profile` | concentration/time arrays with matching length, valid units, and model context |
| Dose accumulation (`plot_dose_accumulation`) | `pkpd:configure`, `pkpd:visualize` | `POST /api/v1/visualization/dose-accumulation` | explicit dose/tau/volume parameters |

## 8. Bacteriology and AMR

| Capability (engine) | Producer operations | Route / owner | Applicability condition |
| --- | --- | --- | --- |
| AST S/I/R heatmap, MIC distribution, antibiogram, resistance prevalence, surveillance trend, genome QC, AMR ROC, gene–phenotype concordance (`viz/amr_plots.py`) | `bacteriology-amr:ast`, `bacteriology-amr:isolates`, `bacteriology-amr:antibiotics`, `bacteriology-amr:resistance`, `bacteriology-amr:genomics`, `bacteriology-amr:epidemiology`, `bacteriology-amr:ml`, `bacteriology-amr:reports`, `bacteriology-amr:audit` | AMR figure families / result cards | typed AMR result rows exist (isolates, AST interpretations, breakpoints, resistance classes, or ML scores) |

## 9. Generative AI

| Capability (engine) | Producer operations | Applicability condition |
| --- | --- | --- |
| Operator trajectory, Pareto front, RL/MCTS introspection, SA-score distribution (`viz/generative_plots.py`) | `generative-ai:generate`, `generative-ai:selfies-robustness`, `generative-ai:feature-generative`, `generative-ai:visualize`, `generative-ai:export` | generated molecules / search history produced |

## 10. Cross-cutting formats and provenance

- Figure routes accept their own declared allowlists only (catalog `formats`
  is the frontend source); `/visualization/stat` is PNG/SVG only.
- Table/report routes: `POST /visualization/table` (csv, tsv, xlsx, md, json,
  html) and `POST /visualization/report` (self-contained HTML).
- Interactive figures: `POST /visualization/interactive` (self-contained HTML
  plus figure JSON).
- Artifact ownership, SHA-256 verification, producer provenance, cancellation,
  and retry are enforced by `StageVisualizationDownload.tsx` and the artifact
  routes; see `ARTIFACT_FORMAT_SUPPORT_MATRIX.md`.

## Remaining verification gaps

- Installed Windows frozen sidecar execution of the 26-row feature matrix is
  NOT TESTED here (no Windows runner/PyInstaller build). The Windows Release
  lane (`frozen_feature_probe.py --dist`) remains the required evidence.
- Browser-level Playwright execution was not run in this sandbox; the
  frontend component lanes and `tsc --noEmit` were run.
- Per-producer field-by-field applicability for all 147 operations is not yet
  enforced; the shared block applies the generic result-field guards above,
  and `tests/test_part35_viz_applicability.py` checks that every
  producer/operation reference in this matrix exists in
  `STAGE_COVERAGE_STATUS.json`.
- No new backend plotting module was added in this phase; the matrix reflects
  the existing audited engines.

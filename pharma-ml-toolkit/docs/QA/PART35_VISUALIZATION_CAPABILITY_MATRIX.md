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
- Producer-level policy blocks backend stat charts for selection, catalog and
  configuration stages (`NON_OBSERVATIONAL_STAGE_SUFFIXES` in
  `StageVisualizationDownload.tsx`): their rows are records, not observations.
- Per-producer field-level applicability enforcement is not yet complete:
  all 110 producers / 147 operations are accounted for in Appendix A, the
  shared block applies the generic result-field guards above, and
  `tests/test_part35_viz_applicability.py` checks that every producer and
  operation in `STAGE_COVERAGE_STATUS.json` appears in this matrix. The
  **P2 partial close (the 2026-12-26 merge-tree increment)**: the
  per-producer result-schema registry
  (`frontend/src/services/visualization/producerSchemas.ts`) now declares,
  for 21 source-verified producers, the emission shape of the rows they
  actually emit (per-model / catalog / metric-list / config /
  dataset-preview / registry / artifact-list / predictions /
  artifacts-only) — the shared block discloses the shape in the stat
  section (`data-producer-schema`) and pre-selects the producer's own
  numeric column when the current rows carry it. The registry never
  restricts the generic guards; unregistered producers keep them, and
  the drift guard
  (`test_producer_schema_registry_pins_the_shared_block_only_producers`)
  refuses a registry entry that the matrix does not account for.
- No new backend plotting module was added in this phase; the matrix reflects
  the existing audited engines.


## Appendix A — full producer-operation applicability inventory

Generated from `docs/QA/STAGE_COVERAGE_STATUS.json` (110 producers, 147
operations). Every producer operation is accounted for: producers named in
§§1–9 have a dedicated capability table above; the remaining operations use
only the shared stage block under the result-field guards in §1.

| Producer ID | Operation IDs | Applicability |
| --- | --- | --- |
| `bacteriology-amr:organisms` | `bacteriology-amr:organisms:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `bacteriology-amr:isolates` | `bacteriology-amr:isolates:primary`; `bacteriology-amr:isolates:demo-cohort` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `bacteriology-amr:antibiotics` | `bacteriology-amr:antibiotics:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `bacteriology-amr:ast` | `bacteriology-amr:ast:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `bacteriology-amr:resistance` | `bacteriology-amr:resistance:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `bacteriology-amr:genomics` | `bacteriology-amr:genomics:primary`; `bacteriology-amr:genomics:genome-upload` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `bacteriology-amr:epidemiology` | `bacteriology-amr:epidemiology:primary`; `bacteriology-amr:epidemiology:surveillance-import` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `bacteriology-amr:ml` | `bacteriology-amr:ml:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `bacteriology-amr:reports` | `bacteriology-amr:reports:primary`; `bacteriology-amr:reports:session-report-export` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `bacteriology-amr:audit` | `bacteriology-amr:audit:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `datasets:import` | `datasets:import:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `datasets:inspect` | `datasets:inspect:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `datasets:validate` | `datasets:validate:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `datasets:clean` | `datasets:clean:primary`; `datasets:clean:standardize`; `datasets:clean:prepare-endpoint` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `datasets:descriptor-generation` | `datasets:descriptor-generation:primary`; `datasets:descriptor-generation:descriptors`; `datasets:descriptor-generation:fingerprints`; `datasets:descriptor-generation:register-feature-frames` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `datasets:split-leakage-audit` | `datasets:split-leakage-audit:primary`; `datasets:split-leakage-audit:split` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `datasets:visualize` | `datasets:visualize:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `datasets:export` | `datasets:export:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `deep-learning:select-dataset` | `deep-learning:select-dataset:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `deep-learning:validate` | `deep-learning:validate:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `deep-learning:preprocess` | `deep-learning:preprocess:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `deep-learning:select-architecture` | `deep-learning:select-architecture:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `deep-learning:configure-model` | `deep-learning:configure-model:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `deep-learning:configure-training` | `deep-learning:configure-training:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `deep-learning:train` | `deep-learning:train:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `deep-learning:monitor` | `deep-learning:monitor:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `deep-learning:evaluate-predictions` | `deep-learning:evaluate-predictions:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `deep-learning:visualize` | `deep-learning:visualize:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `deep-learning:save-checkpoint` | `deep-learning:save-checkpoint:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `deep-learning:graph-neural-network` | `deep-learning:graph-neural-network:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `deep-learning:directed-mpnn` | `deep-learning:directed-mpnn:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `deep-learning:sequence-cnn` | `deep-learning:sequence-cnn:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `deep-learning:tabular-autoencoder` | `deep-learning:tabular-autoencoder:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `molecular-docking:ligands` | `molecular-docking:ligands:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `molecular-docking:prepare` | `molecular-docking:prepare:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `molecular-docking:receptor` | `molecular-docking:receptor:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `molecular-docking:binding-site-grid` | `molecular-docking:binding-site-grid:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `molecular-docking:engine` | `molecular-docking:engine:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `molecular-docking:dock` | `molecular-docking:dock:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `molecular-docking:poses` | `molecular-docking:poses:primary`; `molecular-docking:poses:parse-vina`; `molecular-docking:poses:parse-dlg` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `molecular-docking:interactions` | `molecular-docking:interactions:primary`; `molecular-docking:interactions:contacts`; `molecular-docking:interactions:pose-rmsd`; `molecular-docking:interactions:ligand-efficiency`; `molecular-docking:interactions:consensus` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `molecular-docking:visualize` | `molecular-docking:visualize:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `molecular-docking:export` | `molecular-docking:export:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `generative-ai:select-method` | `generative-ai:select-method:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `generative-ai:starting-molecules` | `generative-ai:starting-molecules:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `generative-ai:constraints-objectives` | `generative-ai:constraints-objectives:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `generative-ai:generate` | `generative-ai:generate:primary`; `generative-ai:generate:rnn`; `generative-ai:generate:gan`; `generative-ai:generate:diffusion`; `generative-ai:generate:mcts`; `generative-ai:generate:rl`; `generative-ai:generate:evolutionary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `generative-ai:validate` | `generative-ai:validate:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `generative-ai:properties` | `generative-ai:properties:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `generative-ai:filter` | `generative-ai:filter:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `generative-ai:rank` | `generative-ai:rank:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `generative-ai:visualize` | `generative-ai:visualize:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `generative-ai:export` | `generative-ai:export:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `generative-ai:selfies-robustness` | `generative-ai:selfies-robustness:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `generative-ai:feature-generative` | `generative-ai:feature-generative:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `introduction:workspaces` | — (informational stage, no producer operations) | Informational stage; no result rows. The shared block shows the honest empty state (NOT_APPLICABLE in the stage matrix). |
| `introduction:census` | — (informational stage, no producer operations) | Informational stage; no result rows. The shared block shows the honest empty state (NOT_APPLICABLE in the stage matrix). |
| `introduction:design-directions` | — (informational stage, no producer operations) | Informational stage; no result rows. The shared block shows the honest empty state (NOT_APPLICABLE in the stage matrix). |
| `introduction:database` | — (informational stage, no producer operations) | Informational stage; no result rows. The shared block shows the honest empty state (NOT_APPLICABLE in the stage matrix). |
| `molecular-dynamics:load-topology-trajectory` | `molecular-dynamics:load-topology-trajectory:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `molecular-dynamics:validate` | `molecular-dynamics:validate:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `molecular-dynamics:select-analysis` | `molecular-dynamics:select-analysis:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `molecular-dynamics:execute` | `molecular-dynamics:execute:primary`; `molecular-dynamics:execute:pca`; `molecular-dynamics:execute:hbond`; `molecular-dynamics:execute:plif`; `molecular-dynamics:execute:cv`; `molecular-dynamics:execute:enm` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `molecular-dynamics:inspect` | `molecular-dynamics:inspect:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `molecular-dynamics:visualize` | `molecular-dynamics:visualize:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `molecular-dynamics:export` | `molecular-dynamics:export:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `machine-learning:select-dataset` | `machine-learning:select-dataset:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `machine-learning:target-features` | `machine-learning:target-features:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `machine-learning:preprocess` | `machine-learning:preprocess:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `machine-learning:configure-split-cv` | `machine-learning:configure-split-cv:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `machine-learning:select-algorithm` | `machine-learning:select-algorithm:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `machine-learning:configure-hyperparameters` | `machine-learning:configure-hyperparameters:primary` | Dedicated optimization capability table above applies to optimization study results; for configuration rows, Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `machine-learning:train` | `machine-learning:train:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `machine-learning:evaluate-predictions` | `machine-learning:evaluate-predictions:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:compare` | `machine-learning:compare:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:applicability-domain` | `machine-learning:applicability-domain:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:admet-profile` | `machine-learning:admet-profile:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:drug-target-interaction` | `machine-learning:drug-target-interaction:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:drug-repurposing` | `machine-learning:drug-repurposing:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:drug-response` | `machine-learning:drug-response:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:pharmacogenomics` | `machine-learning:pharmacogenomics:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:multiobjective-optimization` | `machine-learning:multiobjective-optimization:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:workflow-builder` | `machine-learning:workflow-builder:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:semi-supervised-learning` | `machine-learning:semi-supervised-learning:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:explainability` | `machine-learning:explainability:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:multiresponse-regression` | `machine-learning:multiresponse-regression:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:experimental-design` | `machine-learning:experimental-design:primary`; `machine-learning:experimental-design:rsm-design`; `machine-learning:experimental-design:rsm-fit-predict`; `machine-learning:experimental-design:rsm-contour`; `machine-learning:experimental-design:rsm-optimize`; `machine-learning:experimental-design:rsm-export` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:export` | `machine-learning:export:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `machine-learning:unsupervised-learning` | `machine-learning:unsupervised-learning:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:reinforcement-learning` | `machine-learning:reinforcement-learning:primary`; `machine-learning:reinforcement-learning:q-learning`; `machine-learning:reinforcement-learning:sarsa` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:distributions` | `machine-learning:distributions:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:cleaning-sampling` | `machine-learning:cleaning-sampling:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:algorithm-catalog` | `machine-learning:algorithm-catalog:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `machine-learning:feature-selection` | `machine-learning:feature-selection:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `machine-learning:ad-method-catalog` | `machine-learning:ad-method-catalog:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `pkpd:import` | `pkpd:import:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `pkpd:inspect` | `pkpd:inspect:primary`; `pkpd:inspect:steady-state` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `pkpd:select-model` | `pkpd:select-model:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `pkpd:configure` | `pkpd:configure:primary`; `pkpd:configure:sensitivity` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `pkpd:fit` | `pkpd:fit:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `pkpd:diagnostics` | `pkpd:diagnostics:primary`; `pkpd:diagnostics:ddi`; `pkpd:diagnostics:nlme-fit`; `pkpd:diagnostics:nlme-diagnostics` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `pkpd:visualize` | `pkpd:visualize:primary`; `pkpd:visualize:concentration-profile`; `pkpd:visualize:dose-accumulation` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `pkpd:export` | `pkpd:export:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `visualization:select-source` | `visualization:select-source:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `visualization:choose-visualization` | `visualization:choose-visualization:primary` | Producer policy: registry, catalog, selection or configuration rows (not observations). Table and local charts only; backend stat charts are blocked. |
| `visualization:variables` | `visualization:variables:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `visualization:generate` | `visualization:generate:primary` | Dedicated capability table above; applicability condition in that table and the shared result-field guards in §1. |
| `visualization:inspect` | `visualization:inspect:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `visualization:compare` | `visualization:compare:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |
| `visualization:export` | `visualization:export:primary` | Shared-block views only (table, local charts, backend statplots) when result rows meet the §1 result-field guards; no dedicated plot family assigned. |

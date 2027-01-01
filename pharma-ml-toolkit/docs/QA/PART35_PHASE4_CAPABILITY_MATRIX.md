# Part 35 Phase 4 — scientific capability discovery matrix

- **Branch**: `feat/scientific-platform-modernization-part35`
- **Started**: 2026-12-26 (Phase 4 step 4.1 — capability discovery before new implementation)
- **Scope**: audit only for this start increment. No new capability is claimed
  as delivered here; the matrix classifies what exists at source and sets the
  implementation queue for the next increments.

Part 35 §4.1 requires a capability discovery audit before new implementation.
Each row below was checked against the actual engine modules, FastAPI routes,
frontend feature files, tests, and demo data. Classifications:

- **V** — implemented and wired end-to-end (engine + API + React UI + tests)
- **E** — engine/library only (tests exist, but no API route or no React UI)
- **P** — partial (some of engine / API / UI exists, a leg is missing)
- **M** — missing at source

## 4.2 Cheminformatics and drug discovery

| Capability | Engine | API | UI | Tests / data | Class |
| --- | --- | --- | --- | --- | --- |
| Molecular standardization | `chem/standardize.py` | `POST /chemistry/standardize` | `frontend/src/services/chemistry/client.ts` | chemistry pins | V |
| Descriptors / fingerprints | `chem/descriptors.py`, `chem/featurize.py` | `POST /chemistry/descriptors`, `/fingerprints` | Datasets descriptor catalog / generation | chemistry pins | V |
| Molecular similarity | `chem/similarity.py` (`tanimoto_matrix`, `similarity_scan`, `top_matches`, `run_similarity_campaign`) | `POST /chemistry/similarity/scan` (scan + campaign modes) | `SimilarityPanel.tsx` in Datasets Clean stage (`chemistryApi.similarityScan`) | `tests/test_similarity.py`, `tests/test_similarity_campaign_resumability.py`, `tests/api/test_chemistry_similarity.py`, `tests/test_frontend_similarity.py`, `SimilarityPanel.test.tsx` | V (Phase 4 slice 3; needs RDKit and refusal is a typed 422) |
| Diversity selection / generative diversity filters | `generative/diversity.py` | generative scoring lane | Generative workspace | generative pins | V (generative use); standalone representative selection M |
| Scaffold network | `ml/scaffold_network.py` (`build_scaffold_network`, `scaffold_network_summary`) | `POST /chemistry/scaffold-network` | `ScaffoldNetworkPanel.tsx` in Datasets Clean stage (`chemistryApi.scaffoldNetwork`) | `tests/test_phase5_remaining.py`, `tests/api/test_chemistry_scaffold_network.py`, `tests/test_frontend_scaffold.py`, `ScaffoldNetworkPanel.test.tsx` | V (Phase 4 slice 2; needs RDKit and refusal is a typed 422) |
| Matched molecular pairs / activity cliffs / R-groups (SAR) | `ml/sar.py` (`matched_pairs`, `mmp_deltas`, `activity_cliffs`, `rgroup_decomposition`, `rgroup_table`) | `POST /chemistry/sar/mmp`, `POST /chemistry/sar/rgroups` | `SarPanel.tsx` in Datasets Clean stage (`chemistryApi.sarMmp/sarRgroups`) | `tests/test_sar.py` (33), `tests/api/test_chemistry_sar.py`, `tests/test_frontend_sar.py`, `SarPanel.test.tsx` | V (Phase 4 slice delivered; R-groups needs RDKit and refusal is a typed 422) |
| Multi-parameter optimization | `ml/multiobjective.py` + `api/routes/mpo.py` | `GET /mpo/registry`, `POST /mpo/score` | `MultiobjectiveLane.tsx` | mpo pins | V |
| ADMET endpoints | `ml/admet.py` | `GET /admet/endpoints`, `POST /admet/score` | `AdmetProfileLane.tsx` | ADMET pins | V (transporter endpoints absent; see 4.4) |

## 4.3 Advanced machine learning and deep learning

| Capability | Evidence | Class |
| --- | --- | --- |
| Multi-response regression | `ml/multiresponse.py`, `api/routes/multiresponse.py`, `ExplainabilityMultiresponseLane.tsx`, `test_frontend_multiresponse.py` | V |
| Probability calibration / conformal prediction | `ml/calibration.py`, `ml/conformal*.py`, `api/routes/model_evaluation.py`, `ExplainabilityStage` | V |
| Applicability domain / uncertainty | `ml/applicability.py`, `ml/ad_space.py`, `api/routes/applicability_domain.py`, `CompareApplicabilityLane.tsx` | V |
| Group / scaffold / time-aware splits | split registry + `ml/splits` surface, ML Configure Split/CV stage | V |
| Active learning | `ml/active_learning.py` (`ActiveLearningLoop`, `QUERY_STRATEGIES`, `QueryRecord`), `runtime/stores.py` (`ActiveLearningRunStore`) | `POST /ml/active-learning/query`, `POST /ml/active-learning/import-labels`, `POST /ml/active-learning/retrain` | `ActiveLearningPanel.tsx` in Datasets Clean stage (`mlApi.activeLearningQuery`, `mlApi.importActiveLearningLabels`, `mlApi.retrainActiveLearning`) | `tests/test_active_learning.py`, `tests/api/test_active_learning_api.py`, `tests/api/test_active_learning_persistence.py` (run-store write-through + restart recovery), `tests/test_frontend_active_learning.py`, `ActiveLearningPanel.test.tsx` | V (Phase 4 slices 4–6; real query, label-import, and retrain paths run without RDKit; browser-verified 2026-12-31) |
| Bayesian optimization | `ml/bayesopt.py`, consumed by `ml/multiobjective.py` | V (through MPO) |
| Transfer learning / domain adaptation | `ml/metalearn.py` (`TaskFamily`, `fomaml_train`, `adapt`, `few_shot_report`), `POST /api/v1/ml/transfer/evaluate`, `TransferPanel.tsx` in Datasets Clean stage (`mlApi.transferEvaluate`), `tests/api/test_transfer_api.py`, `tests/test_frontend_transfer.py` | V (Phase 4 slice: dataset-backed task family, real engine path, typed refusals) |
| Multi-task learning | `ml/multitask.py` (`label_mask`, `label_mask_summary`, `train_multitask`), lazy `pharmaml.ml` exports; `POST /api/v1/ml/multitask/train` + `POST /api/v1/ml/multitask/analyze` (r776), `mlApi.multitaskTrain` + `mlApi.multitaskAnalyze` (r776), `MultitaskPanel.tsx` in Datasets Clean stage (`DatasetsPage.tsx`, bilingual since r776 — both lanes render the per-task table + the analyze lane renders the label-mask verdict); `tests/test_multitask.py`, `tests/test_part35_followups.py`, `MultitaskPanel.test.tsx`, `tests/api/test_multitask_api.py` | V (engine + API + typed client + React panel, both the train and the analyze lane; the r773-registered SPA panel shipped r776) |

## 4.4 Drug transporter, cell-line response, pharmacogenomics

| Capability | Evidence | Class |
| --- | --- | --- |
| Transporter prediction (substrate / inhibitor) | no transporter endpoint in `api/routes/admet.py` (`/endpoints`, `/score` only); no transporter model in `ml/admet.py`; decision 2027-01-01: not planned until a licensed endpoint dataset is approved | M (blocked on data decision) |
| Drug–transporter interaction analysis | no table / route / UI found | M |
| Cell-line drug response | `ml/drugresponse.py`, `api/routes/drugresponse.py`, `DrugResponseLane.tsx` | V |
| Pharmacogenomics | `ml/pharmacogenomics.py`, `api/routes/pharmacogenomics.py`, `PharmacogenomicsLane.tsx` | V |
| Chemosensitizer prioritisation | no dedicated engine/route/UI found | M |
| DTA (drug–target interaction) | `ml/dta.py`, `api/routes/dta.py`, `DtaLane.tsx`, `RepurposingLane.tsx` | V |

## 4.5 Molecular docking

| Capability | Evidence | Class |
| --- | --- | --- |
| Docking campaign / pose parsing | `api/routes/docking.py`, docking workspace | V |
| Consensus docking | `POST /docking/scoring/consensus` in `api/routes/docking.py` | V (API); UI coverage not audited in this increment |
| Pose clustering / interaction fingerprints / contact analysis | `chem/interactions.py` + docking routes (`/docking/*`) | P (API surface exists; per-pose UI not audited here) |

## 4.6 Molecular dynamics

| Capability | Evidence | Class |
| --- | --- | --- |
| Trajectory validation, RMSD/RMSF/Rg, H-bond occupancy, contact frequency, RDF, dihedrals | `md/` engine family, `api/routes/md.py`, MD workspace | V (route-by-route audit not repeated here) |

## 4.7 Pharmacokinetics and pharmacodynamics

| Capability | Evidence | Class |
| --- | --- | --- |
| NCA / steady state / IV bolus / Bateman / superposition / ODE | `pkpd/` engine, `api/routes/pkpd.py` (`/nca`, `/steady-state`, `/iv-bolus`, `/bateman`, `/superposition`, `/ode`) | V |
| PBPK | `POST /pkpd/pbpk`, `pkpd/physiology.py` + `_physiology_data.py` | V |
| DDI / exposure-response | `POST /pkpd/ddi`; `pharma/exposure_response.py` | V (API); dose-optimisation scenario UI not audited here |

## 4.8 Integrated research workflow

| Capability | Evidence | Class |
| --- | --- | --- |
| Workflow engine + templates | `workflow/templates.py`, `workflow/runners.py`, `api/routes/workflow.py` (`/run-batch`), Workflow Builder UI | V |
| Docking + MD handoff template | `docking-md` template (r768): `docking.score` + `md.timeseries` → report | V |
| Real engine workflow steps | `docking.vina` (real Vina run), `md.trajectory` (real file read over MDAnalysis), `pkpd.ode` (real ODE solver), `pkpd.nlme` (real population NLME fit, optional `dose_column`/`weight_column`) — `tests/test_phase5_real_engines.py`, `tests/test_part35_followups.py` | V (engine steps); Vina binary path verified with a stub executable, not the real binary in this sandbox; `.github/workflows/vina-acceptance.yml` + `tools/vina_acceptance.py` are the unrun real-binary lane |
| Workflow preflight / uploaded assets / persisted runs / saved specs / raw run downloads | `workflow/preflight.py`, `workflow/assets.py`, `workflow/run_artifacts.py`, migration v5 (`workflow_runs`, `workflow_specs`), node cache + telemetry + file-digest provenance; routes `/workflow/preflight`, `/workflow/assets`, `/workflow/specs`, `/workflow/runs/{run_id}/nodes/{node_id}/artifacts/{port}/download`, `/workflow/runs/{run_id}/raw`; Workflow Builder controls | V (engine + API + typed client + builder controls; browser-verified 2026-12-31 in a Linux dev session — preflight, asset upload, saved spec, replay — no Windows/Tauri run); raw frame CSV, fitted-model joblib and bounded plain-JSON outputs plus the run-level zip archive with manifest are tested by pytest across restart; raw vault files of ledger-evicted runs are deleted on prune; preserved files in the process-local asset store are still a temp folder |
| Report export | `POST /ml/report`, `POST /visualization/report`, `POST /amr/export/report` | V |
| Full compound → docking → MD → PK/PD → report as one typed chain | `research-pipeline` template (import → standardize → docking.score + md.timeseries + pkpd.nca + pkpd.scenario + pkpd.ode + pkpd.nlme + admet.scorecard → report, typed edge contracts); the real Vina/trajectory file steps are separate steps, not wired into the table-only chain | V (table chain + real ODE/NLME); real docking binary / trajectory read are separate steps |

## 4.9 Experiment registry and comparison

| Capability | Evidence | Class |
| --- | --- | --- |
| Run records / lineage / artifact ownership | `api/routes/runs.py`, `api/routes/artifacts.py`, `api/routes/workflow.py` | V |
| Reproducibility bundle | artifacts route zips artifacts + reproducibility manifest | V |
| Cross-workflow experiment comparison / reproducibility report | `POST /api/v1/runs/compare` (`api/routes/runs.py`), `RunLineage.tsx` (G-7 compare + Download JSON export via `downloadJson`), `tests/test_frontend_runs.py`, `tests/test_part35_capability_matrix.py` | V (compatibility-gated cross-workflow compare + client-side JSON export) |

## 4.10 External scientific resources

| Source | Evidence | Class |
| --- | --- | --- |
| ChEMBL / PubChem / DepMap / GDSC connectors | `pharmaml.connectors.map_pubchem_compounds` and `pharmaml.connectors.map_chembl_compounds` (offline PubChem and ChEMBL CSV mappers); `POST /api/v1/connectors/pubchem/import` and `POST /api/v1/connectors/chembl/import` (cache mapped CSV artifact + optional dataset registration); `ConnectorsPanel.tsx` in Datasets Import stage (`connectorsApi.importPubchemCsv`); `tests/test_pubchem_connector.py`, `tests/api/test_connectors_api.py`, `tests/test_frontend_connectors.py`, `ConnectorsPanel.test.tsx`; live online connectors still absent (offline-first, no remote calls) | V (offline cached import only; live connectors remain absent by design) |

## Implementation queue (vertical slices)

Ordered by existing domain strength and wiring cost. Each slice must ship
engine + API contract + typed client + UI + tests + docs, without duplicating
existing engines.

1. **SAR (MMP / activity cliffs / R-groups)** — DELIVERED (2026-12-26).
   `POST /api/v1/chemistry/sar/mmp` and `POST /api/v1/chemistry/sar/rgroups`
   are thin contracts over `ml/sar.py`; the generated contract and types are
   refreshed, `chemistryApi.sarMmp`/`sarRgroups` parse the answers, and
   `SarPanel.tsx` is mounted in the Datasets Clean stage. Pure-Python
   MMP/cliffs run without RDKit; R-group decomposition maps the engine's
   typed `DependencyError` to a 422 carrying the engine's own refusal text.
   Verified by `tests/api/test_chemistry_sar.py`, `tests/test_frontend_sar.py`,
   `SarPanel.test.tsx`, `test_frontend_services.py`, and
   `tools/connection_audit.py --check`.
2. **Scaffold network** — DELIVERED (2026-12-27).
   `POST /api/v1/chemistry/scaffold-network` is a thin contract over
   `ml/scaffold_network.py`; the generated contract and types are refreshed,
   `chemistryApi.scaffoldNetwork` parses the answer, and
   `ScaffoldNetworkPanel.tsx` is mounted in the Datasets Clean stage next to
   `SarPanel`. Nodes and edges carry molecule counts; invalid rows are
   reported verbatim. The engine needs RDKit; an absent RDKit returns the
   engine's typed refusal as a 422, never an empty network. Verified by
   `tests/api/test_chemistry_scaffold_network.py`, `tests/test_frontend_scaffold.py`,
   `ScaffoldNetworkPanel.test.tsx`, `test_frontend_services.py`, and
   `tools/connection_audit.py --check`.
3. **Similarity scan / campaign** — DELIVERED (2026-12-27).
   `POST /api/v1/chemistry/similarity/scan` is a thin contract over
   `chem/similarity.py` (`mode=scan` calls `similarity_scan`; `mode=campaign`
   calls `run_similarity_campaign`; checkpoint persistence stays a library
   feature). The target library is either an explicit SMILES list or one
   dataset's SMILES column. The generated contract and types are refreshed,
   `chemistryApi.similarityScan` parses the answer, and `SimilarityPanel.tsx`
   is mounted in the Datasets Clean stage. The engine needs RDKit; an absent
   RDKit returns the engine's typed refusal as a 422, never an empty result.
   Verified by `tests/api/test_chemistry_similarity.py`,
   `tests/test_frontend_similarity.py`, `SimilarityPanel.test.tsx`,
   `test_frontend_services.py`, and `tools/connection_audit.py --check`.
4. **Active learning** — DELIVERED (2026-12-27).
   `POST /api/v1/ml/active-learning/query` is a thin contract over
   `ml/active_learning.py`: one labeled dataset trains the default model,
   one pool dataset supplies unlabeled candidates, and the route returns the
   ranked batch with the §14.1 retention set and per-molecule rationale. The
   generated contract and types are refreshed, `mlApi.activeLearningQuery`
   parses the answer, and `ActiveLearningPanel.tsx` is mounted in the
   Datasets Clean stage. The engine runs without RDKit, so the API tests
   exercise the real query path. Verified by
   `tests/api/test_active_learning_api.py`, `tests/test_frontend_active_learning.py`,
   `ActiveLearningPanel.test.tsx`, `tests/test_ml_workspace.py`, and
   `tools/connection_audit.py --check`.
   Slice 5 (2026-12-27) adds `POST /api/v1/ml/active-learning/import-labels`
   over a server-side active-learning run store (`ActiveLearningRunStore`,
   `app.state.active_learning_runs`): the query answer now carries `run_id`
   and `exported_ids`, and an import must reference that run's exported IDs
   and an unused ID. Unexported, cross-run, duplicate, and already-imported
   IDs are typed 422 refusals; null labels are skipped, never guessed; the
   route calls the engine's own `import_experimental_labels`, which moves
   pool rows to the labeled set. The panel gained the run-ID display and the
   label-import box; the typed client gained
   `mlApi.importActiveLearningLabels`. Verified by the API tests (real engine
   path), `tests/test_frontend_active_learning.py`,
   `ActiveLearningPanel.test.tsx`, `tests/api/test_contracts.py`, and
   `tools/connection_audit.py --check`, plus a manual dev-server browser view
   of the Datasets Clean stage (query + import + refusal alert).
   Slice 6 (2026-12-27) adds `POST /api/v1/ml/active-learning/retrain`:
   the route calls `loop.retrain()` on the stored run loop and returns the new
   round, model class, and labeled/pool counts. A run with no imported labels
   yet, or no new labels since the last retrain, is a typed 422 refusal so a
   plain refit is never labeled as a new round. The typed client gained
   `mlApi.retrainActiveLearning`, and the panel gained the retrain button with
   its summary/refusal. Verified by API tests (real engine path, incl. a
   follow-up query in round 1 that sees the imported class),
   `tests/test_frontend_active_learning.py`, `ActiveLearningPanel.test.tsx`,
   contract/services/ML workspace tests, and `tools/connection_audit.py --check`.
5. **Transporter endpoints** — missing; requires a defensible endpoint
   definition and labelled data policy before any model is added. Do not
   fabricate a transporter predictor. Decision 2027-01-01: not planned
   until a licensed endpoint dataset is approved.
6. **Multi-task learning** — DELIVERED (2026-12-27, engine module; API route
   and typed client added later; UI panel added in the Part 35 follow-ups):
   `ml/multitask.py` carries the missing-label mask contract
   (`label_mask`, `label_mask_summary`) and per-task metrics
   (`train_multitask`); `POST /api/v1/ml/multitask/train` and
   `MultitaskPanel.tsx` in the Datasets Clean stage close the vertical.
7. **Transfer/domain adaptation** — delivered as a dataset vertical
   slice (Phase 4 follow-up). `POST /api/v1/ml/transfer/evaluate` wraps
   `ml/metalearn.py` over a family of >=2 registered datasets sharing
   one feature space (support/query splits), with one held-out task
   scored zero-shot / K-shot / from-scratch. Client, `TransferPanel.tsx`,
   contract/types, and tests ship with it. Engine remains pure NumPy.
8. **External connectors** — DELIVERED (2026-12-31, offline cached import only; second offline family — ChEMBL molecule CSV — added 2027-01-01).
   `POST /api/v1/connectors/pubchem/import` wraps
   `pharmaml.connectors.map_pubchem_compounds`: a local PubChem CSV
   dump is mapped to canonical columns and cached as a downloadable CSV
   artifact; an explicit `target` column also registers the mapped table
   as a dataset through `load_dataset` + `DatasetStore.register` (no
   target is fabricated). `ConnectorsPanel.tsx` in the Datasets Import
   stage calls the route via `connectorsApi.importPubchemCsv`. Verified
   by `tests/api/test_connectors_api.py`,
   `tests/test_frontend_connectors.py`, `ConnectorsPanel.test.tsx`, and
   `tools/connection_audit.py --check`. No online ChEMBL/PubChem/DepMap/
   GDSC clients exist (offline-first, no mandatory online calls, no
   restricted data bundled).

## Drift guard (2026-12-31)

The capability matrix is guarded by `tools/capability_matrix_guard.py`
(pinned by `tests/test_part35_capability_matrix.py`): every backticked
file path in a table row must exist, every cited `VERB /path` must be a
live path in `contracts/openapi.json`, every Class cell must be
`V` / `E` / `P` / `M`, and a `P`/`M` row that cites an existing UI file
and route is flagged for re-checking. Run
`python tools/capability_matrix_guard.py` (exit 0 when clean, 1 on drift).

## Slice 6 delivery notes (2026-12-27)

- Added `POST /api/v1/ml/active-learning/retrain` (`run_id` body). The route
  calls the engine's own `loop.retrain()` on the live loop in
  `ActiveLearningRunStore`, and the store records `retrained_import_count`
  and `retrained_round` (`mark_retrained`). Refusals: unknown run 404;
  no imported labels yet 422; no new imported labels since the last retrain
  422; engine validation errors 422.
- Refreshed `contracts/openapi.json` (256 paths, 198 schemas) and
  `frontend/src/types/api.d.ts`; added typed `mlApi.retrainActiveLearning`
  and its parser, plus the panel's "Retrain model" button, note, summary, and
  refusal alert (44 dictionary keys per locale).
- API tests exercise the real engine path (no skips): retrain refusal before
  import, retrain after import with a third class visible in a follow-up
  query, no-new-labels refusal then second round after a new import, unknown
  run 404, missing `run_id` validation.
- No browser or Windows run was done for this slice.

## Slice 5 delivery notes (2026-12-27)

- Added `POST /api/v1/ml/active-learning/import-labels` and the session-scoped
  `ActiveLearningRunStore` (`runtime/stores.py`, exported through the
  `api/stores.py` facade, registered as `app.state.active_learning_runs`).
  The query route now registers each real `ActiveLearningLoop` run and returns
  `run_id` + `exported_ids`; the import route verifies every ID against the
  stored exported ledger before calling the engine's own
  `import_experimental_labels` (pool row moves to the labeled set; a null
  value is skipped, never guessed).
- Refreshed `contracts/openapi.json` (255 paths, 197 schemas) and
  `frontend/src/types/api.d.ts`; added the typed
  `mlApi.importActiveLearningLabels` method and parser plus the run-ID and
  label-import UI in `ActiveLearningPanel.tsx` (40 dictionary keys per locale).
- API tests exercise the real engine path (no skips): measured import, string
  labels, unexported ID refusal with no row moved, cross-run ID refusal,
  re-import refusal, duplicate IDs, unknown run 404, empty labels validation.
- Manual browser view (dev server in the preview browser): the Datasets Clean
  stage shows the SAR, scaffold, similarity, and active-learning panels; a
  real query returned 10 candidates and a run ID; importing one measured label
  plus one blank value reported "1 label(s) imported · 1 skipped · 25 labeled
  row(s) · 19 pool row(s)"; an unexported ID showed the API 422 refusal.
  No automated Playwright spec was added; Windows was not checked.
- At slice 5 retraining was not yet exposed; slice 6 added the retrain route.
  The run store is in-memory and session-scoped (oldest run evicts at 32).

## Slice 4 delivery notes (2026-12-27)

- Added one ML route (`POST /api/v1/ml/active-learning/query`), refreshed
  `contracts/openapi.json` (254 paths, 195 schemas) and
  `frontend/src/types/api.d.ts`, added the typed client method and parser,
  added the Datasets Clean-stage panel, and added API, source-pin, and
  component tests. `tools/connection_audit.py --check` passes with zero
  contract gaps and zero orphans.
- The API tests run the real engine query path (no RDKit gate and no skips):
  labeled/pool upload split, uncertainty and diversity strategies,
  deterministic seed, pool-size cap, and the typed validation gates.
- No browser or Windows verification was run for this slice.
- At slice 4 the route was query-only; slice 5 added the label-import route
  over the run store. Retraining the loop remains a library API
  (`ActiveLearningLoop.retrain`), and no labels are fabricated by the GUI.

## Slice 3 delivery notes (2026-12-27)

- Added one chemistry route (`POST /api/v1/chemistry/similarity/scan` covering
  the direct scan and the chunked campaign), refreshed `contracts/openapi.json`
  (253 paths, 194 schemas) and `frontend/src/types/api.d.ts`, added the typed
  client method and parser, added the Datasets Clean-stage panel, and added
  API, source-pin, and component tests. `tools/connection_audit.py --check`
  passes with zero contract gaps and zero orphans.
- No browser or Windows verification was run for this slice.
- The local test environment has no RDKit, so the real engine refusal (422)
  ran and passed; the real RDKit scan test is skipped there.

## Slice 2 delivery notes (2026-12-27)

- Added one chemistry route (`POST /api/v1/chemistry/scaffold-network`),
  refreshed `contracts/openapi.json` (252 paths, 193 schemas) and
  `frontend/src/types/api.d.ts`, added the typed client method and parser,
  added the Datasets Clean-stage panel, and added API, source-pin, and
  component tests. `tools/connection_audit.py --check` passes with zero
  contract gaps and zero orphans.
- No browser or Windows verification was run for this slice.
- The local test environment has no RDKit, so the real engine refusal (422)
  ran and passed; the real RDKit network test is skipped there.

## Slice 1 delivery notes (2026-12-26)

- Added two chemistry routes, refreshed `contracts/openapi.json` and
  `frontend/src/types/api.d.ts`, added typed client methods and parsers,
  added the Datasets Clean-stage panel, and added API, source-pin, and
  component tests. `tools/connection_audit.py --check` passes with zero
  contract gaps and zero orphans.
- No browser or Windows verification was run for this slice.
- The per-route/per-capability deep audit for docking, MD, and PK/PD UI
  coverage remains queued with the later slices.

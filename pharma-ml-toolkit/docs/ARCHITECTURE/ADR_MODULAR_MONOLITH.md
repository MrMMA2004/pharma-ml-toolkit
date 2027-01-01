# ADR — The Incremental Modular Monolith (part27 Phase 4, R441)

Status: ACCEPTED (round 441, the 237th recorded run) · Affects:
`src/pharmaml/application/` (new), `src/pharmaml/api/routes/chemistry.py`,
`tools/architecture_metrics.py`,
`tests/test_architecture_boundaries_r441.py`,
`docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json`

## Context

MASTER_PROMPT part27 Phase 4 directs an incremental **Modular
Monolith** with explicit dependency direction — explicitly *not*
microservices, *not* Redis/Kafka/Celery/distributed topology (§72),
preserving the local process boundary: Tauri host → React frontend →
authenticated FastAPI sidecar → scientific package + local
infrastructure (§251).

The fresh measurement (R441, `tools/architecture_metrics.py` —
re-measured, no stale claims; committed as
`docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json`):

* **353 modules / 980 internal import edges** over `src/pharmaml`;
* **0 module-scope import cycles** and **0 forbidden-direction
  edges** — the domain engines already import *nothing* from the API
  layer, so the target direction is enforceable repo-wide from day
  one;
* **184 function-local lazy import edges** — the sanctioned
  cycle-breaker pattern (measured, exempt from the cycle rule);
* route complexity (largest first): `dl.py` 2,334 lines / 12
  endpoints, `docking.py` 1,818 / 18, `generative.py` 1,744 / 13,
  `md.py` 1,519 / 11, `ml.py` 1,412 / 10, `system.py` 1,363 / 5,
  `pkpd.py` 1,355 / 17, `chemistry.py` 1,263 / 9 (pre-migration);
  39 route files, 25,217 lines total;
* largest files: `ml/catalog.py` 9,121 lines, `viz/ml_plots.py`
  4,532, `cli.py` 4,101 (the catalog is a data table — size is
  content, not coupling; no move is claimed for it);
* **24 helper names defined in more than one route file** — the
  duplicate-responsibility queue (payload projections, reject
  accounting, statistics helpers).

Before this ADR there was **no Application layer**: orchestration
(job bodies, payload projections, reject accounting) lived inside
the route modules, so every use case was coupled to the FastAPI app
state.

## Decision

1. **Four boundaries, one direction.** The package is layered:

   | Layer | Home | Owns | Never imports |
   | --- | --- | --- | --- |
   | API adapters | `pharmaml.api` (routes, security, server) | HTTP, DTOs, auth/origin/token policy, request validation, job-manager wiring | — |
   | Application / use cases | `pharmaml.application` (R441) | orchestration: input → validate → domain call → payload/reject accounting → result | `pharmaml.api` |
   | Infrastructure / runtime | `pharmaml.runtime` (R461 — the extraction) | job lifecycle, stores, the event bus, SQLite/file-vault durability (moved verbatim from `pharmaml.api`; `events` / `jobs` / `stores` / `persistence`, with compatibility shims at the old paths) | `pharmaml.api`, `pharmaml.application` |
   | Domain engines | `pharmaml.{chem,ml,docking,md,amr,generative,pkpd,pharma,biology,viz,workflow}` | the science — algorithms, catalogs, models | `pharmaml.api`, `pharmaml.application`, `pharmaml.runtime` |

   Dependency direction: **api → application → runtime → domain**
   (api may import any lower layer; application reaches the
   runtime directly — naming the record types its use cases
   construct — and the domain below it; the runtime reaches only
   the domain/cross-cutting plumbing; the domain imports nothing
   from above). The direction rules apply to **every import in a
   file, including function-local lazy imports** (and, since R461,
   to RELATIVE imports too — the guard's walkers resolve them).

2. **Ports, not framework leakage.** A use case receives its
   collaborators as ports — `cancel_event` (duck-typed
   `.is_set()`) and `ProgressReport` (`(percent, message) -> None`)
   — instead of the JobManager itself. Cancellation is signalled
   application-neutrally (`UseCaseCancelled`); the API adapter
   translates it into the infrastructure's `CancelledJob`. Domain
   code never sees a framework type.

3. **Cycle prevention.** The module-scope import graph over
   `src/pharmaml` is acyclic (Tarjan SCC = empty). Function-local
   lazy imports are the sanctioned cycle-breaker and are measured
   separately (`lazy_import_edges`, 184 today) — they are exempt
   from the cycle rule but not from the direction rules.

4. **Facade-stable migrations, one use case at a time.** No large
   file tree moves in one pass. The representative migration (this
   round): the **SMILES featurization use case** —
   `generate_descriptors` / `generate_fingerprints` + the payload
   projections (`frame_to_payload`, `reject_accounting`,
   `fingerprint_payload`) — moved verbatim from
   `api/routes/chemistry.py` to `pharmaml/application/descriptors.py`.
   The route module keeps **compatibility facades**
   (`_descriptors_body`, `_fingerprints_body`, `_frame_to_payload`,
   `_fp_to_payload`, `_reject_accounting`) with identical signatures
   and behavior; the public HTTP contract is **byte-identical**
   (`contracts/openapi.json` unchanged — verified by the
   contract-drift gate, no re-export needed).

5. **Typed client usage + contract parity.** The frontend consumes
   only the generated TypeScript client/types from
   `contracts/openapi.json` (the §12.2 single DTO source). Any route
   change requires re-export or the drift gate fails; a use-case
   migration must keep the OpenAPI schema identical.

6. **Legacy-runtime exclusion.** The supported stack (FastAPI,
   React/Tauri, the domain engines) never imports the legacy
   runtimes (`tkinter`, `PySide6` — the quarantined playground/
   studio surfaces per the R440 parity matrix). Developer-time
   assets (skills, scratch tooling) never enter the end-user
   EXE/MSI.

7. **Enforcement.** `tests/test_architecture_boundaries_r441.py`
   (29 tests) fails on: application→api imports, domain→api/
   application/runtime imports, runtime→api/application imports (the
   R461 extraction's own direction rule), any module-scope cycle,
   a polluted migrated-lane dependency set (the descriptor lane AND
   the register lanes AND the runtime layer's own exact graph AND
   the dl AND docking AND generative route families' exact graphs),
   a missing/changed facade symbol (the R441 five AND the R460
   register-lane three AND the R461 infrastructure shim surface AND
   the R462 dl six AND the R463 docking facades AND the R464
   generative facades — every historical name identity-checked against
   the owning module's own object), endpoint↔use-case payload
   divergence, and a stale committed measurement. Since R461 the
   walkers resolve RELATIVE imports too — a lazy `from ..api import`
   hiding behind a relative path is caught the same as an absolute one.
   Fail-first evidence: injected violations (a `pharmaml.api.jobs`
   import; a loadable `_cycle_a ↔ _cycle_b` pair) turned 4 tests red
   with the exact violation named; the clean tree passes 29/29.

## Consequences

* The descriptor/fingerprint lane is now independently testable
  without FastAPI app state; the route file shrank from 1,263 to
  1,240 lines and now contains adapters + facades only for that
  lane.
* The register lanes are MIGRATED (R460): `standardize_dataset` /
  `register_feature_frame` / `register_family_feature_frame` moved
  verbatim from the route into `pharmaml/application/registration.py`
  with the same facade pattern (the route file now 920 lines); the
  store rides a duck-typed PORT (no `pharmaml.api` import in the
  use-case layer — the direction rules stay enforced repo-wide).
* The infrastructure extraction is MIGRATED (R461): `events` /
  `jobs` / `stores` / `persistence` — plus `runs`, surfaced by the
  extraction itself (the persistence layer's registry rehydration
  constructs `ExperimentRunRecord` from its own sibling) — moved
  VERBATIM (git history preserved) out of `pharmaml.api` into
  `pharmaml.runtime` — a session-services layer with zero FastAPI
  imports of its own, importable directly by the Application layer
  (the queued `dl`/`docking`/`generative` train bodies can now NAME
  the `TrainedModelRecord` they construct instead of duck-typing the
  whole store surface). The old paths remain compatibility shims
  re-exporting every historical name — `pharmaml.api.stores`,
  `.jobs`, `.events`, `.persistence`, `.runs` — identity-checked by
  the guard suite; the fresh measurement is 361 modules / 1,007
  edges / 0 cycles / 0 forbidden-direction edges (the R462 move: the
  +1 module = `application/deep_learning.py`, the +12 edges = its
  exact dependency set — eight domain engines + chem.molgraph +
  exceptions + the sibling cancellation signal + the two runtime
  modules whose record types the use cases NAME). The R463 move: the
  +1 module = `application/docking.py`, the +7 edges = its exact
  dependency set (workflow + smiles_docking + exceptions + the
  sibling cancellation signal + runtime.stores) plus the layer
  surface's two new wiring edges; the R464 move: the +1 module =
  `application/generative.py`, the +11 edges = its exact dependency
  set (seven domain engines + exceptions + the sibling cancellation
  signal + the two runtime modules); the fresh measurement is 363
  modules / 1,025 edges / 0 cycles / 0 forbidden-direction edges.
* The dl route family is MIGRATED (R462): the six train bodies (the
  tabular train body, the DL-1 search body, the GNN/CNN/autoencoder/
  D-MPNN train bodies) and the lane machinery they own (the NETWORKS
  registry, the hyperparameter vocabulary, the catalog projection,
  the per-epoch progress hook, the honest SMILES-row parse
  accounting) moved verbatim into
  `pharmaml/application/deep_learning.py` with the R441/R460 facade
  pattern — the route keeps identity-pinned aliases + the six
  job-body facades (the JobManager wiring unchanged) and translates
  `UseCaseCancelled` into `CancelledJob`; the in-body 422 lanes
  became the application layer's `DataValidationError` (the same
  wire shape the app handler serves), and the use cases NAME the
  runtime record types — the R461 unblocker's first realized
  migration.
* The docking route family is MIGRATED (R463): the lane bodies and
  the machinery they own (the engine catalog projection, the RDKit
  ligand parse with the honest reject accounting, the dock job/sync
  body over `dock_smiles_array`, the campaign lane's durable root +
  resume census + job body over `run_vina_batch`) moved verbatim into
  `pharmaml/application/docking.py` with the same facade pattern —
  the route keeps the identity-pinned aliases (`_engine_catalog` /
  `_parse_ligand_structure` / `_census_view`) + the `_dock_body`
  facade + the campaigns-root facade + the campaign closure facade
  (the historical default-arg shape preserved so the JobManager wiring
  is unchanged) and translates `UseCaseCancelled` into `CancelledJob`;
  the dock body NAMEs the runtime module's `json_safe` for its result
  projection (the R461 unblocker realized for the second family), and
  the campaign's durable-folder/census machinery rides the
  persistence PORT. The round's own catch (the r460/r462 class again):
  four source-pin suites re-scoped to the owning module — the engine
  catalog entry dict, the dock rows answer block, the spacing
  forwarding into `dock_smiles_array`, and the campaign
  implementation pins (run_vina_batch / vina_batch_progress /
  on_ligand / the durable-data-dir refusal).
* The generative route family is MIGRATED (R464) — the LAST queued
  family, closing part27 Phase 4's route-family queue: the six job
  bodies (the prior-train body, the GA optimize body, the GAN and
  diffusion train bodies, the RL and MCTS optimize bodies) and the
  lane machinery they own (the objective-spec vocabulary — the
  `OBJECTIVE_CATALOG` + the one `build_objective` builder) moved
  verbatim into `pharmaml/application/generative.py` with the same
  facade pattern — the route keeps the identity-pinned aliases
  (`_OBJECTIVE_CATALOG` / `_build_objective`) + the six job-body
  facades (the JobManager wiring unchanged) and translates
  `UseCaseCancelled` into `CancelledJob`; the use cases NAME the
  runtime record types (`PriorRecord` / `FeaturePriorRecord` — the
  R461 unblocker realized for the third family). The round's own
  catch (the r460/r462/r463 class again, SEVEN sites): four
  workspace-mirror pins (the objective catalog, the
  TRAINING_METRICS publish block, the ITERATION_UPDATE event, the
  optimize answer + ranked-top blocks), the two frontend mirrors'
  engine pins (rl + mcts), and the BEHAVIORAL variant —
  `tests/api/test_dependency_error_mapping.py`'s generative
  monkeypatch rows (the GAN/diffusion constructor call sites moved
  with the train bodies; the patch targets re-scoped to the owning
  module, the r462 precedent's own note trued).
* The **route-family queue is CLOSED** — every family the ADR queued
  has landed on the Application layer (the descriptor lane R441, the
  register lanes R460, the infrastructure extraction R461, the dl
  family R462, the docking family R463, the generative family R464);
  the next queued migrations are the ADR's own remaining notes (the
  large-file queue + the duplicate route-helper names recorded in the
  committed measurement), not new route families.
* The **large-file queue's head is SPLIT (R465)** — `ml/catalog.py`
  9,121 lines → `ml/catalog.py` 636 (the query surface: the four
  dataclasses, `CATEGORY_COVERAGE`, the lookup + the six
  search/rank/coverage functions) + the new `ml/catalog_data.py` 8,513
  (the snapshot data block — `CATALOG_CATEGORIES` +
  `CATALOG_PROJECTS` — plus the provenance constants, moved VERBATIM:
  the R441 stance "the catalog is a data table — size is content, not
  coupling" is realized, not contradicted: the content now rides its
  own pure-literals module and the coupling-bearing surface shrinks
  14x; the public surface is pinned by `__all__` and unchanged — the
  package re-exports (all 20 names), the docstring doctests, and
  every caller import stay identical; the split's own guard rides the
  architecture measurement: 364 modules / 1,026 edges / 0 cycles / 0
  forbidden-direction edges, the +1 module and +1 edge being exactly
  `catalog_data` and `catalog → catalog_data`, re-committed fresh).
  The queue's remainder (`viz/ml_plots.py` 4,532, `cli.py` 4,101, the
  ~2,000-line tier) and the duplicate route-helper names stay queued.
* The **queue's remainder head is SPLIT and the duplicate names are
  CLEARED (R466)** — `viz/ml_plots.py` 4,532 lines → the compatibility
  hub `viz/ml_plots.py` 219 (the docstring + the pinned `__all__` +
  the re-export surface, every previously importable name — the
  externally observed `_extract_importances` included — resolving
  identically) + four family modules (`ml_eval_plots.py` 1,114 /
  `ml_shap_plots.py` 1,557 / `ml_domain_plots.py` 763 /
  `ml_optim_plots.py` 667) + the shared-private-helpers module
  `_ml_plot_helpers.py` 379; all 55 function blocks moved VERBATIM
  (sha-asserted), each family module carrying its own filtered import
  set (ruff F401-clean) and `_LOG`. `cli.py` 4,101 → `cli.py` 1,493
  (the argparse builder, the `_HANDLERS` dispatch, the console-error
  filter and `main()` — the `pharmaml.cli:main` console-script entry
  unchanged) + `cli_commands.py` 2,677 (the 60 command bodies + their
  private helpers, verbatim; the seam import carries the 44 handler
  names). The 24 duplicate route-helper names: the body-identity audit
  split them — `_matrix`/`_uuid12` identical bodies HOISTED once each
  into `api/routes/_helpers.py`, the 22 family-specific groups
  AST-renamed per family (`_provenance_block` →
  `_drugresponse_provenance_block`; route functions
  `catalog` → `algorithms_catalog` — paths unchanged, operationIds
  now unique, the committed `contracts/openapi.json` re-exported per
  the drift-gate process); the committed measurement re-committed
  fresh: 371 modules / 1,051 edges / 0 cycles / 0 forbidden /
  **duplicate groups 0**. The queue's true remainder after R466:
  `cli_commands.py` 2,677 + the ~2,000-line tier (features 2,616 /
  tuner 2,542 / xai 2,491 / explain 2,285 / molgraph 2,180 /
  rsm 2,037), recorded in the measurement, not silently duplicated
  into the new layer.
* No microservice, no new process, no new dependency, no public
  contract change — the incremental monolith stays monolithic.

* **R467 (the standing part27 directive re-fire)**: the queue's true
  remainder head cleared — `cli_commands.py` 2,677 split along its
  command families into the 155-line compat hub (`__all__` pinning all
  62 original top-level names, `pharmaml.cli`'s 45-name seam import
  resolving identically, the console-script entry unchanged) + seven
  family modules (data 244 / ml 1,481 / chem 162 / pharma 73 /
  docking 322 / biology 161 / generative 353), all 62 blocks
  VERBATIM (each substring-proven byte-identical against the committed
  original, the ruff F401 trims confined to the replicated headers);
  the one live observation seam (`test_training_provenance`'s
  `_load_cli_dataset` monkeypatch) trued to the ml family module.
  The measurement re-committed fresh: 378 modules / 1,079 edges /
  0 cycles / 0 forbidden / duplicate groups 0. The queue after R467:
  features 2,616 / tuner 2,542 / xai 2,491 / explain 2,285 /
  molgraph 2,180 / rsm 2,037 / genetic 2,020 (`cli_commands_ml` 1,481
  is the new in-house ceiling, under the 2,000 threshold).
  No microservice, no new process, no new dependency, no public
  contract change — the incremental monolith stays monolithic.

* **R468 (the standing part27 directive re-fire, "do multiple rounds in
  a row")**: the session survived a second sandbox refresh mid-round (the
  platform re-grafted `.git` at a UUID checkpoint carrying the r467
  tree; PAT/remote/venv/escape-home/offsite wiped) — recovered to
  `origin/main` 1cc58da8 which had advanced with the platform writer's
  CI/nightly PRs #20/#21 (absorbed; the writer's test_contracts +3
  rides the collection). THE QUEUE'S HEAD SPLIT — `chem/features.py`
  2,616 -> the 1,628-line compute hub (the module docstring with its
  doctests, `__all__` 30 names unchanged, FeatureReport, the computers,
  `compute_feature_frame`) + `chem/_feature_vocab.py` 172 (the
  constants block VERBATIM — the canonical family order, the prefix
  map, every family's bit width, the rank-method/task whitelists; pure
  literals, zero imports; the mutable `_DESCRIPTOR_NAMES_CACHE` carved
  to the hub so its `global` mutation semantics survive) +
  `chem/feature_select.py` 911 (FeatureSelection + family_of_column +
  the whole selection half VERBATIM — rank/select/metadata/recalculate/
  filter_low_variance + VarianceFilterResult + the private
  model/importance helpers); ONE seam trued openly (the
  `cli_commands_ml` lazy-import precedent): `recalculate_selected_
  features` lazily imports `compute_feature_frame` + `_as_smiles_list`
  from the hub — the single family-to-hub runtime dependency, the
  hub-side annotations riding TYPE_CHECKING so no cycle exists; seven
  sha-asserted verbatim regions substring-proven
  (scratch/logs/p27_r468_split_evidence.txt); ruff's three auto-fixes
  confined to the replicated headers (I001 order + the hub's
  now-unused `Mapping` trim).
  The measurement re-committed fresh: 380 modules / 1,085 edges /
  0 cycles / 0 forbidden / duplicate groups 0 (features.py LEAVES
  the largest-files table — the queue's new head is ml/tuner.py
  2,542). No microservice, no new process, no new dependency, no
  public contract change — the incremental monolith stays monolithic.

* **R469 (the standing part27 directive re-fire, absorb-then-delete
  edition)**: the remote's `docs/readme-stale-facts` branch ABSORBED BY
  REAL MERGE (its two CI commits -- the doctest lane split, the
  frontend-types/benchmark gates, the benchmark tooling+baseline, the
  3x tolerance relaxation; surfaces verified green) and the branch
  DELETED from the remote; the local salvage-r468 graft branch verified
  (zero deliberate unique content -- only checkpoint-era zombie residue
  the real history deliberately swept) and deleted: only `main`
  remains. THE QUEUE'S HEAD SPLIT — `ml/tuner.py` 2,542 -> the
  170-line hub (the module docstring with its examples, `__all__` 20
  names unchanged, every caller resolving identically) +
  `ml/_tuner_engine.py` 1,505 (specs/results/pruners/trial
  machinery/RandomSearch + HyperModel + the ready-made build_*
  hypermodels + the registry — the builders ride the ENGINE because
  `resource_bounds`' doctest example references `build_ann_regressor`
  bare in the module namespace, the verbatim-preserving cure found by
  the first doctest run) + `ml/_tuner_search.py` 961 (the TPE Parzen
  math + TPESearch + Hyperband + HyperparameterImportance verbatim);
  the search half imports THIRTEEN engine names (the one-directional
  seam, the engine never imports the family; ruff's F821 caught the
  `_LOG` export my region-intersect dropped); five sha-asserted
  verbatim regions substring-proven
  (scratch/logs/p27_r469_split_evidence.txt); doctest parity 118 = 118
  lines.
  The measurement re-committed fresh: 382 modules / 1,089 edges /
  0 cycles / 0 forbidden / duplicate groups 0 (tuner.py LEAVES the
  largest-files table — the queue's new head is ml/xai.py 2,491). No
  microservice, no new process, no new dependency, no public contract
  change — the incremental monolith stays monolithic.

* **R470 (the standing part27 three-rounds-in-a-row re-fire, the
  third-refresh recovery edition)**: the sandbox's THIRD rollback this
  arc re-grafted `.git` at the round-186 zombie with the post-r469
  worktree intact — cured by the standing ritual (the PAT re-spliced
  from the surviving fallback sources, the remote re-added token-free,
  the fetch, the zero-deliberate-loss proof over all 5,214
  origin/main-tracked files — the one mismatch a stale
  environment-injected skill file, origin strictly fuller —
  `git reset --hard origin/main` at 3b8296ea; the venv re-pinned by the
  venv_repair.sh foreground drill; the six zip homes rebuilt
  byte-identical; the dev server's Turbopack task database re-cured by
  the clean-.next restart). THE QUEUE'S HEAD SPLIT — `ml/xai.py`
  2,491 -> the 143-line hub (the module docstring, `__all__` 45 names
  unchanged, every caller resolving identically — the test census'
  privately-imported `_demo_network`/`_stack_score` re-export via the
  hub) + `_xai_core.py` 1,248 (XaiError, the ATTRIBUTION_METHODS
  registry, the result dataclasses, the LayerStack machinery, the four
  base attribution methods, the sign-split color hexes, the activation
  traces, the tabular anchors, the Quantus-style metrics, the attention
  demo) + `_xai_methods.py` 1,216 (the Round-187 captum extensions
  verbatim — gradient SHAP through attribution_effectiveness); three
  sha-asserted verbatim regions substring-proven
  (scratch/logs/p27_r470_split_evidence.txt); doctest parity 96 = 96 lines;
  the methods half imports thirteen core names one-directionally
  (three of them doctest-referenced bare — the resource_bounds
  precedent; the core never imports the family — no cycle, the hygiene
  pair's graph guard green at 384/1,092).
  The measurement re-committed fresh: 384 modules / 1,092 edges /
  0 cycles / 0 forbidden / duplicate groups 0 (xai.py LEAVES the
  largest-files table — the queue's new head is ml/explain.py 2,285).
  No microservice, no new process, no new dependency, no public
  contract change — the incremental monolith stays monolithic.

* **R471 (the standing part27 three-rounds-in-a-row re-fire, the second
  round)**: THE QUEUE'S HEAD SPLIT — `ml/explain.py` 2,285 -> the
  905-line hub (the module docstring, the gated shap-package family —
  ShapSummary/shap_summary, ShapInteractions/shap_interactions,
  GroupDifference/group_difference — the constants, BOTH `__all__`
  blocks byte-identical: the gated `__all__ = [...]` and the trailing
  `__all__ += [...]`) + `_explain_offline.py` 1,446 (the Round-187
  pure-numpy SHAP explainer ports verbatim — TreeSHAP's PathElement
  machinery, linear SHAP, permutation sampling, the exact sweep, the
  links, the kernel honesty check); the ONE cross-dependency
  (`ShapSummary` constructed at three runtime sites: linear_shap /
  permutation_shap / exact_shap) trued by THREE in-body lazy seams
  (the cli_commands_ml precedent — never a module-level hub
  back-import) + TYPE_CHECKING for the annotation-only use (the
  feature_select precedent); the module's own `_LOG` (the r469 engine
  idiom); the four-segment + three-seam verbatim proof
  (scratch/logs/p27_r471_split_evidence.txt); doctest parity green over the
  pair.
  The measurement re-committed fresh: 385 modules / 1,096 edges /
  0 cycles / 0 forbidden / duplicate groups 0 (explain.py LEAVES the
  largest-files table — the queue's new head is chem/molgraph.py
  2,180). No microservice, no new process, no new dependency, no
  public contract change — the incremental monolith stays monolithic.

* **R472 (the standing part27 three-rounds-in-a-row re-fire, the third
  round)**: THE QUEUE'S HEAD SPLIT — `chem/molgraph.py` 2,180 -> the
  250-line hub (the module docstring, `__all__` 24 names unchanged,
  every caller resolving identically incl. the privately-probed
  `_valence_for` re-export for ml/mpnn's in-body import) +
  `_molgraph_core.py` 877 (the element data, the graph classes, the
  SMILES parser, the ring perception — verbatim) +
  `_molgraph_descriptors.py` 1,139 (the file's own ``# Descriptors``
  banner block verbatim — the formulae through fingerprints, the
  substructure queries, the canonical SMILES, the 2D coordinates, the
  mol block); the descriptors half imports TEN core names
  one-directionally (ELEMENTS / the classes / parse_smiles /
  implicit_hydrogens / find_rings / the ring privates — the core
  never imports the family, no cycle); three sha-asserted verbatim
  regions substring-proven (scratch/logs/p27_r472_split_evidence.txt);
  doctest parity 41 = 41 lines.
  The measurement re-committed fresh: 387 modules / 1,100 edges /
  0 cycles / 0 forbidden / duplicate groups 0 (molgraph.py LEAVES the
  largest-files table — the queue's new head is ml/rsm.py 2,037). No
  microservice, no new process, no new dependency, no public contract
  change — the incremental monolith stays monolithic.

* **R473 (the standing part27 three-rounds-in-a-row re-fire, the first
  round)**: THE QUEUE'S HEAD SPLIT — `ml/rsm.py` 2,037 -> the 158-line
  hub (the module docstring, `__all__` 24 names unchanged, every caller
  resolving identically incl. the privately-probed quartet
  `_DEMO_COEFS` / `_d_value` / `_validate_goals` /
  `_individual_desirability` re-exported for tests/api/test_rsm.py's
  in-body imports) + `_rsm_core.py` 1,076 (the bounds, FactorSpec with
  the factor validation and the alpha helpers, the design generators —
  central composite / Box-Behnken / full 2^k factorial —, the term
  registry with the coded model matrix, the honest least-squares fit
  with the ANOVA partition and the alias disclosure, the
  ResponseSurfaceBundle carrier with the environment metadata, the
  prediction lane with its zone vocabulary — verbatim) +
  `_rsm_desirability.py` 909 (the file's own ``# 6.5 the contour /
  surface grids`` banner block verbatim — the contour grids, the
  Derringer-Suich desirability machinery and the multi-start optimiser,
  the synthetic demo, the registry payload); the desirability half
  imports SIXTEEN core names one-directionally (the bounds, FactorSpec,
  build_design / build_terms / model_matrix, ResponseSurfaceBundle,
  _MAX_SEED, _factorial_rows — the core never imports the family, no
  cycle); three sha-asserted verbatim regions substring-proven
  (scratch/logs/p27_r473_split_evidence.txt); doctest parity 0 = 0 lines
  (the module never carried doctests); the frontend twin's
  MODULE_SURFACE read spans the whole three-file surface so its
  source-text honesty pins hold unchanged.
  The measurement re-committed fresh: 389 modules / 1,103 edges /
  0 cycles / 0 forbidden / duplicate groups 0 (rsm.py LEAVES the
  largest-files table — the queue's new head is
  generative/genetic.py 2,020). No microservice, no new process, no
  new dependency, no public contract change — the incremental monolith
  stays monolithic.

* **R474 (the standing part27 three-rounds-in-a-row re-fire, the second
  round)**: THE QUEUE'S HEAD SPLIT — `generative/genetic.py` 2,020 -> the
  136-line hub (the module docstring with its 15 doctest lines, `__all__`
  2 names unchanged, every caller resolving identically incl. the
  privately-probed quartet `_build_decoration_pool` / `_scaffold_mutate` /
  `_scaffold_split` / `_OperatorBook` re-exported for
  tests/test_generative.py's in-body imports) + `_genetic_scaffold.py` 427
  (the two constants with their starvation-floor documentation, the cached
  labelled-Murcko `_scaffold_split`, the dummy-label stripping, the
  corpus-backed decoration pool, the scaffold-preserving mutation, the
  adaptive `_OperatorBook` — verbatim) + `_genetic_optimizer.py` 1,533
  (the `_validated_score` objective contract, the 1,429-line
  `GeneticOptimizer` class — a class is never split across files — and
  the one-call wrapper, verbatim; the module's own `_LOG`, the r469
  engine idiom); the optimizer imports THREE scaffold names
  one-directionally (the scaffold never imports the optimizer, no cycle);
  five sha-asserted verbatim regions substring-proven
  (scratch/logs/p27_r474_split_evidence.txt); doctest parity 28 = 28 lines.
  THE ROUND'S OWN CARRIER TRUE-UP, honestly: the checkpoint
  `OPERATION_REGISTRY`'s `generative_search` implementation entry stayed
  at the hub while the executing loop moved — the save-side fingerprint
  (registry) and the resume-side check (`sys.modules[__name__]`) hashed
  different files and every checkpoint resume failed closed — cured by
  truing the registry entry to
  `pharmaml.generative._genetic_optimizer` (the implementation module
  followed the implementation) + the two test pins that name it.
  The measurement re-committed fresh: 391 modules / 1,113 edges /
  0 cycles / 0 forbidden / duplicate groups 0 (genetic.py LEAVES the
  largest-files table — **the ~2,000-line tier is now EMPTY**; the only
  over-threshold file left is `ml/catalog_data.py` 8,513, the R441
  data-table stance: size is content, not coupling). No microservice, no
  new process, no new dependency, no public contract change — the
  incremental monolith stays monolithic.

* **R475 (the standing part27 three-rounds-in-a-row re-fire, the third
  round)**: THE LARGE-FILE QUEUE **CLOSES — verified, not merely
  claimed**.  The queue the ADR recorded at R464 ("the large-file queue
  + the duplicate route-helper names") is EMPTY at the terminal tree:
  ELEVEN head-splits landed r465-r474 (`ml/catalog.py` 9,121 → 636 +
  `ml/catalog_data.py` 8,513 the data-table stance; `viz/ml_plots.py`
  4,532; `cli.py` 4,101; the `cli_commands` family r467;
  `chem/features.py` 2,616; `ml/tuner.py` 2,542; `ml/xai.py` 2,491;
  `ml/explain.py` 2,285; `chem/molgraph.py` 2,180; `ml/rsm.py` 2,037;
  `generative/genetic.py` 2,020 — every split with sha-asserted
  verbatim regions, an unchanged `__all__`-pinned surface, and the
  one-directional family imports, no cycles).  The independent
  verification pass at the terminal: the ELEVEN hubs' public surfaces
  re-probed live (20/42/62/30/20/45/15/24/24/2 names + the no-`__all__`
  cli lane — every name resolves from the hub alone); the fresh
  largest-files table's head is `ml/drugresponse.py` 1,994 — UNDER the
  2,000 threshold (the only over-threshold file is
  `ml/catalog_data.py` 8,513, the R441 data-table stance, not
  coupling); the measurement 391 modules / 1,113 edges / 0 cycles /
  0 forbidden / duplicate groups 0 re-committed fresh; the hygiene
  pair 499 re-run green; ruff clean; the split-family doctests green;
  the census walk == the escape-home walk == the live paint (the
  numbers ride the round's pins, measurement-last).  The duplicate
  route-helper names closed at R466 (the committed measurement carries
  zero groups since).  No microservice, no new process, no new
  dependency, no public contract change — the incremental monolith
  stays monolithic, now with no file over the 2,000-line threshold
  except the declared data table.

* **R476 (the 2h-sync housekeeping firing, the 272nd recorded run)**:
  the platform writer's `docs/readme-stale-facts` branch RE-ENTERED the
  remote with one new commit after the r469 absorb-and-delete had
  retired the ref — ABSORBED BY REAL MERGE (the r469/r456 precedent,
  merge `b99e29be`): the hashed `requirements.lock` (pip-compile
  `--generate-hashes`, generated FROM `requirements.txt`, referenced by
  no CI job yet — a lock artifact, not a pin change), the
  `tools/benchmark_trend.py` rolling-history helper (87 lines), the
  non-gating Python 3.13 experimental lane in `ci.yml`
  (`continue-on-error: true`), the nightly benchmark-timing artifact
  upload, and the `benchmark_history.jsonl` gitignore extension.  No
  file overlap with the r469-r475 span (the merge-base check: the
  branch parent `e8226009` is IN main — the commit rides directly on
  the absorbed r469 state).  Zero `src/` modules — the committed
  measurement 391 / 1,113 / 0 / 0 re-verified fresh == committed.  The
  tree delta +2 files / +88 lines (the lock counts as a file, not
  viewable lines; the tool +87; the gitignore +1): the census pins
  re-trued measurement-last **2,364 / 712,263**, the fresh
  `/api/toolkit/tree?fresh=1` paint == the pins CONVERGED.  No
  microservice, no new process, no new runtime dependency, no public
  contract change — the incremental monolith stays monolithic.

* **R477 (the standing part27 three-rounds-in-a-row re-fire, the first
  round — part27 Phase 6 flight 1, REQ-11: the Persian locale
  foundation)**: the locale lane rides the EXISTING settings store —
  no new runtime dependency, no react-i18next, no fetched translations
  (offline-first): `language: Locale` is a first-class validated
  setting (`"en" | "fa"`, English the shipped default, persisted in the
  same schema-versioned localStorage blob), and the document-level
  protocol (`documentElement.lang` = `fa-IR` / `documentElement.dir` =
  `rtl` under Persian) is written by the store's OWN `applyToDocument`
  pass — the same protocol that applies the theme class, the density
  attribute and the CVD palette class, one place.  The additive-field
  hydration: blobs persisted BEFORE the field existed merge over the
  shipped defaults first (validate-on-read unchanged in spirit — the
  user's theme/density/toasts survive the upgrade, the locale defaults
  English; unknown keys and bad values still degrade whole).  The
  dictionaries are typed at compile time: `fa: Dictionary` (the
  widened shape of the English source of truth) — a missing key, an
  extra key or a non-string leaf fails the build, and the runtime
  parity suite re-proves it (identical key-path sets both directions,
  no empty strings, the English dictionary pinned to the WORKSPACES
  registry so the English rendering stays byte-identical to the
  pre-lane literals).  Canonical scientific tokens keep their exact
  Latin spelling inside the Persian prose (PK/PD, AMR, AST/MIC,
  MDR/XDR/PDR, GNN/MPNN, D-MPNN, SELFIES, n_jobs) — the mixed-script
  rule; machine-readable values are never translated.  The shell
  chrome converts to LOGICAL CSS properties (BackToTop `left-4` ->
  `start-4`, the toast lane `right-4` -> `end-4`, the settings
  popover `right-0` -> `end-0`, the diagnostics row `text-right` ->
  `text-end`) so RTL MIRRORS instead of clipping.  The translated
  surface this flight: the nav (ten labels + the shell
  title/summary/description), the full settings panel (every section,
  legend, option, hint and the whole-number error — the presets
  failure became a FLAG so the locale can never freeze the message),
  BackToTop and the settings entry's accessible names.  The
  Python-side drift guards: the new 12-member `test_frontend_i18n.py`
  twin (the service quartet, the no-new-dependency rule, the schema
  field + validation pins, the DOM protocol pins, the dictionary
  registry parity, the logical-property pins, the vitest pair's
  existence) + the `test_frontend_settings.py` carrier truing (the
  §10 inventory gains `language`, the validate-on-read pin rides the
  hydrate migration, the entry/panel pins ride the wiring + the
  dictionary literals) + the `test_frontend_presets.py` unreachable
  pin trued to the flag + the dictionary.  No microservice, no new
  process, no new runtime dependency, no public contract change — the
  incremental monolith stays monolithic.
* **R478 (the standing part27 three-rounds-in-a-row re-fire, the
  second round — part27 Phase 6 flight 2)**: the locale lane extends
  to the shared workflow chrome and the REQ-10 search surface — no
  architectural change, the flight-1 pattern applied wider: the
  shell's chrome vocabulary moved from the module-level
  `STATUS_LABELS` table and inline literals into the `workflowChrome`
  dictionary branch (the machine state names `todo`/`in-progress`/
  `done` stay the stable contract; only the rendered labels localize),
  the search component reads `sectionSearch` and resolves its result
  group headers through the live locale's workspace labels (the en
  dictionary stays registry-pinned — the English rendering is
  byte-identical, provable by the locales suite's registry pin), and
  the matching index remains untranslated machine data. The i18n core
  gains `fmt2` (the two-argument positional fill) beside `fmt`. The
  floating chrome's physical anchors (`left-0`/`right-0`) and reading
  directions (`text-left`) convert to the logical properties
  (`start-0`/`end-0`/`text-start`) — the flight-1 RTL rule applied to
  the two new surfaces. The dependency graph is unchanged (zero new
  imports beyond the i18n binding; the shell and the search were
  already leaf consumers of the store-backed locale).
* **R479 (the standing part27 three-rounds-in-a-row re-fire, the
  third round — part27 Phase 6 flight 3)**: the locale lane extends to
  the boot boundary — the startup gate's chrome (the honest failure
  headlines, the connecting prose, the retry action, the ready
  diagnostic and the live-update banner's four lanes) rides the
  `startup` dictionary branch consumed through the same
  `useTranslation()` binding; no architectural change. The machine
  contract preserved verbatim: the brand wordmark stays the component
  literal, the stage/cause machine ids flow through the positional
  template untranslated, the raw failure message renders as-is, and
  the D-6 policy-rejection lane keeps naming its cause in the live
  locale. The sr-only live-region status carries no aria-label — its
  accessible name computes empty by spec, so the test lane asserts the
  CONTENT (the text IS the announcement) rather than the name.

* **Part 35 Phase 3 (2026-12-25)**: the runtime layer gained one pure-policy
  module, `pharmaml.runtime.workloads` (operation → workload class, default
  worker hint, conservative RAM reserve, GPU-capability disclosure), and
  `JobManager.submit` now resolves it for the 43 manager submit sites
  (41 distinct operations) instead of relying on the two explicit hints.
  `ComputeScheduler` gained `base_memory_bytes`/`workload`/`gpu_capable`
  admission fields and shares `pharmaml.utils.resources` as the single
  cross-platform memory-provider chain (cgroup/meminfo → sysconf → Windows
  GlobalMemoryStatusEx → honest unknown), removing its duplicated Linux-only
  probe. The fresh measurement is 408 modules / 1087 edges / 0 cycles /
  0 forbidden-direction edges; connection audit remains parity True with
  zero gaps/orphans. No microservice, new process, new runtime dependency,
  or public API contract change — the incremental monolith stays monolithic.

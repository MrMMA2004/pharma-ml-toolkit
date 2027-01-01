# R441 evidence — part27 Phase 4 (Modular Monolith ADR + the representative migration)

Round: R441 — the 237th recorded run
Directive: "Continue MASTER_PROMPT part27 / Answer in English / Push" (trace 1a250088e42b6725)
Lane: part27 Phase 4 — Modular Monolith architecture and ADRs

## 1. Fresh measurement (no stale claims)

Tool: tools/architecture_metrics.py (new, committed)
Baseline (pre-migration, scratch/r441_metrics_baseline.json):
  files=351 modules=351 edges=975 cycles=0 forbidden=0 lazy_edges=184
Post-migration (committed docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json):
  files=353 modules=353 edges=980 cycles=0 forbidden=0 lazy_edges=184
  (+2 modules = pharmaml.application/__init__ + descriptors;
   +5 edges = route→application lane wiring; re-check identical)

Largest route files (pre): dl.py 2334/12ep, docking.py 1818/18,
  generative.py 1744/13, md.py 1519/11, ml.py 1412/10, system.py 1363/5,
  pkpd.py 1355/17, chemistry.py 1263/9
Largest files: ml/catalog.py 9121 (data table — no move claimed),
  viz/ml_plots.py 4532, cli.py 4101
Duplicate route-helper names: 24 (the duplicate-responsibility queue)

## 2. The representative migration (SMILES featurization)

Moved verbatim from api/routes/chemistry.py (1263 -> 1240 lines) to
pharmaml/application/descriptors.py:
  - generate_descriptors (was _descriptors_body logic)
  - generate_fingerprints (was _fingerprints_body logic)
  - frame_to_payload / reject_accounting / fingerprint_payload
Ports: cancel_event (duck-typed) + ProgressReport; UseCaseCancelled
-> adapter translates to CancelledJob (message-preserving).
Facades kept in the route module: _descriptors_body,
_fingerprints_body, _frame_to_payload, _fp_to_payload,
_reject_accounting (identical signatures).

## 3. Parity gates (all green)

- Behavior: mixed batch CCO/not-a-smiles/c1ccccc1 ->
  rejected=[{row:1,input:not-a-smiles,reason:unparseable}];
  fingerprints invalid=[1]; cancel_event set ->
  CancelledJob("Cancelled before descriptor stage.")  [run 2026-12-07]
- OpenAPI: live schema == contracts/openapi.json BYTE-IDENTICAL
  (no re-export; the contract-drift suite confirms)
- tests/api/test_chemistry_compute_rejects.py +
  test_chemistry_catalog.py + test_contracts.py +
  test_chemistry_sa_score.py: 36 passed, rc=0
- tests/test_architecture_boundaries_r441.py: 11 passed, rc=0
  (fresh-run measurement-stability check included)

## 4. Fail-first proof (both violation modes)

Injection A: `from pharmaml.api.jobs import JobManager` (module level,
  application/descriptors.py) ->
  FAILED ...::test_the_application_layer_never_imports_the_api_package
  AssertionError: application -> api imports violate the dependency
  direction (api -> application -> domain): [...descriptors.py,
  'pharmaml.api.jobs' + '...JobManager']
  FAILED ...::test_the_descriptor_use_case_depends_only_on_the_domain_layer
  (polluted set {'pharmaml.chem.descriptor_catalog',
  'pharmaml.api.jobs', 'pharmaml.chem.descriptors'})
Injection B: _cycle_a <-> _cycle_b (plain module-scope imports,
  loadable) ->
  FAILED ...::test_the_module_scope_import_graph_is_acyclic
  AssertionError: module-scope import cycles ... [['pharmaml.application._cycle_a',
  'pharmaml.application._cycle_b']]
Red state: 4 failures, rc=1. Revert verified (diff clean); green:
  11 passed, rc=0.

## 5. Committed artifacts

- docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md (the ADR: four
  boundaries, direction rules, cycle policy, facade rule, typed
  client + contract parity, legacy-runtime exclusion, enforcement,
  queued lanes)
- docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json (the current graph)
- tools/architecture_metrics.py (re-runnable measurer)
- tests/test_architecture_boundaries_r441.py (the guards)
- src/pharmaml/application/{__init__,descriptors}.py (the layer)
- docs/ARCHITECTURE/REPOSITORY_STRUCTURE.md trued (application/ row)

## 6. Honest ledger

- The register lanes (standardize, frames/register,
  feature-frames/register) still orchestrate in the route module —
  the NEXT queued migrations (same pattern), then the other route
  families, then the infrastructure extraction (jobs/stores out of
  pharmaml.api).
- Infrastructure (JobManager, stores) still lives under
  pharmaml.api — extraction queued, not claimed.
- No React page split this round (Phase 4's frontend leg queues with
  the workflow-shell work of Phase 5+; the toolkit frontend is
  untouched).
- ml/catalog.py 9,121 lines is a data table; no move claimed.
- Phases 5-17 of part27 queue after Phase 4.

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
   | Application / use cases | `pharmaml.application` (new) | orchestration: input → validate → domain call → payload/reject accounting → result | `pharmaml.api` |
   | Domain engines | `pharmaml.{chem,ml,docking,md,amr,generative,pkpd,pharma,biology,viz,workflow}` | the science — algorithms, catalogs, models | `pharmaml.api`, `pharmaml.application` |
   | Infrastructure | today resident under `pharmaml.api` (`jobs`, `stores`, `events`, `persistence`) — extraction is a queued later lane, not this ADR | job lifecycle, dataset/artifact persistence | (as today) |

   Dependency direction: **api → application → domain**;
   infrastructure is reached only from the api/adapter side. The
   direction rules apply to **every import in a file, including
   function-local lazy imports**.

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
   (14 tests) fails on: application→api imports, domain→api/
   application imports, any module-scope cycle, a polluted migrated-
   lane dependency set (the descriptor lane AND the register lanes),
   a missing/changed facade symbol (the R441 five AND the R460
   register-lane three), endpoint↔use-case payload divergence, and a
   stale committed measurement. Fail-first evidence: injected
   violations (a `pharmaml.api.jobs` import; a loadable `_cycle_a ↔
   _cycle_b` pair) turned 4 tests red with the exact violation named;
   the clean tree passes 14/14.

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
* The **next queued migrations** (same pattern): the other route
  families (`dl`, `docking`, `generative`, …) and the infrastructure
  extraction (`jobs`/`stores` out of `pharmaml.api`).
* The 24 duplicate route-helper names and the large-file queue are
  recorded in the committed measurement, not silently duplicated
  into the new layer.
* No microservice, no new process, no new dependency, no public
  contract change — the incremental monolith stays monolithic.

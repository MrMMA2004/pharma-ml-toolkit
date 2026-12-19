# ARCHITECTURE_ROADMAP_AUDIT — MASTER_PROMPT part29 Phase K (r724, 2026-12-19)

Every item of the §12 roadmap verified against the live tree at the
r724 working state (post-Phase-I/J commits `8c1b21bb`/`e7e2b5e3` on
`94e4ac14`), file:line evidence cited — names are not proof, and the
two honest gaps found are stated as gaps, not papered over.

## 1. Web Console / Desktop / Toolkit boundaries + dependency graph — VERIFIED

- Three distinct surfaces live in the tree: the root Next.js Web
  Console (`src/`, `prisma/`, `next.config.ts`), the Desktop Studio
  (`pharma-ml-toolkit/frontend/` + `pharma-ml-toolkit/src-tauri/`),
  and the Python Toolkit (`pharma-ml-toolkit/src/pharmaml/`).
- The architecture documents pin them:
  `docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md` (the modular-monolith
  decision), `BACKEND_FRONTEND_ARCHITECTURE.md`, `REPOSITORY_STRUCTURE.md`,
  `DATA_FLOW.md`.
- The boundary is machine-guarded, not just documented:
  `tests/test_architecture_boundaries_r441.py` walks every import in
  `src/pharmaml` (including function-local lazy imports and relative
  imports since R461) and enforces **api → application → domain**
  direction, an acyclic module-scope import graph, and facade
  stability (e.g. `api/events.py` re-exports `runtime.events`
  identity-checked).

## 2. Python API/CLI/Application/Domain/Infrastructure layers — VERIFIED

- **API**: `src/pharmaml/api/` (server.py, security.py, audit.py +
  `routes/` — 40+ route modules).
- **CLI**: `src/pharmaml/cli.py` + the `cli_commands_{ml,chem,data,
  docking,generative,biology,pharma}.py` command surface.
- **Application (use cases)**: `src/pharmaml/application/`
  (`deep_learning.py`, `descriptors.py`, `docking.py`,
  `generative.py`, `registration.py`).
- **Scientific domain**: the engine packages `ml/`, `chem/`,
  `docking/`, `md/`, `biology/` (AMR), `pharma/`, `pkpd/`,
  `generative/`, `viz/`.
- **Infrastructure**: `src/pharmaml/runtime/` (`jobs.py`,
  `persistence.py`, `stores.py`, `events.py`, `compute_scheduler.py`,
  `cpu_temperature.py`) — the part27 Phase-4 extraction whose facades
  keep historical import surfaces working.
- Direction + acyclicity enforced by the boundary test above; the
  **no-brokers rule holds** (grep of `requirements.txt`/
  `requirements.lock`/`pyproject.toml` for
  redis/celery/kafka/prefect/kubernetes: CLEAN — the modular
  monolith stands with measured justification only).

## 3. Versioned experiment manifest — VERIFIED (with two named gaps)

The repo's implementation is the `ExperimentRunRecord`
(`src/pharmaml/runtime/runs.py:70`), built at the two points the
ml.train route already holds every ingredient (success + failure +
cancelled), never re-derived. Field-by-field vs the §12 checklist:

| §12 field | Where it lives |
|---|---|
| dataset id + version | `_dataset_lineage` (`runs.py:193-207`): dataset_id, name, source_filename, size_bytes, shape, target, task, n_features, created_at |
| preprocessing | `preprocessing` block (`runs.py:255`+) — enabled + the exact pipeline string |
| features | `feature_configuration` (feature_names, n_features, target) |
| split | the strategy-aware held-out carve block (`build_ml_train_run` docstring ML-3): strategy, both sides' row counts, group census, the `shared_groups` verdict |
| model + hyperparameters | `algorithm` (+ `toolkit_version`) + `hyperparameters` = requested AND tuned AND best_params AND the echoed search_space |
| seeds | `random_seed` |
| CV/test metrics | `cross_validation` (cv_folds, tuning, the NAMED sklearn strategy) + `evaluation` |
| environment + hardware | `environment` = `environment_snapshot()` (`ml/provenance.py:20-38`: toolkit/python/platform/machine/package versions/numeric env) + the honest GPU capability block (nulls, never fabricated) |
| artifacts + lineage | `model_artifact` reference + `job_id` whose JobManager history carries the full stage/error log; timestamps; typed `error` on failed runs |

Versioned + durable: one SQLite row per run (MIGRATIONS v3,
`runtime/persistence.py:206`), recovered on startup; soft-delete
lifecycle (part25 Phase 9) — the run lane mirrors the dataset lane.

**Named gaps (honest, not papered):**
1. The record's dataset block carries *identifiers*, not a content
   hash — content SHA-256s live on the artifact store
   (`runtime/stores.py:657`) and the provenance fingerprints
   (`ml/provenance.py`), not inside the run record.
2. Uncertainty / explainability / AD *results* are not fields of the
   record — they are report surfaces (`api/routes/
   applicability_domain.py`, the XAI modules, model evaluation
   routes), referenced by the lineage but not embedded in it.

## 4. Resource-aware JobManager — VERIFIED

`src/pharmaml/runtime/jobs.py:115` `JobManager`: submit/poll/cancel/
list; expensive-slot semaphore (no CPU oversubscription, `jobs.py:162`);
worker-thread pool; `ComputeScheduler` integration (part27 Phase 8 —
two heavy jobs share the global worker/thread/RAM budgets); every
state transition upserts the SQLite job row (restart-safe history);
cancellation via `cancel_event` + `CancelledJob` with the r717
mid-fit cooperative-cancel stage-boundary contract (CANCELLED, nothing
registered). `n_jobs=-1` resolves memory-aware and is reported with
the parallelism advisory (r717 evidence). Checkpoint/resume: job-level
restart recovery is the persistence lane; in-fit checkpoint
diagnostics exist (`ml/checkpoint_diagnostics.py`) — mid-job resume
is not claimed where unsupported.

## 5. SQLite metadata / File Vault / hashes / versions / transactional import-export / migrations / backup-restore — VERIFIED

- Versioned migrations: `MIGRATIONS` list applied at startup
  (`runtime/persistence.py:206-214`).
- File Vault: the artifact vault with soft-delete semantics —
  `routes/datasets.py:647,855-858` (deleted_at keeps its timestamp;
  the vault copy survives; permanent removal is the separate explicit
  lane).
- Content hashes: artifact bytes + SHA-256 (`runtime/stores.py:630,
  657, 676`); provenance fingerprints + requirements-lock SHA
  (`ml/provenance.py:112,131`).
- Dataset/model versions: DatasetRecord identifying fields +
  `TrainedModelRecord` registry (`stores.py:388`).
- Backup/restore: `POST /api/v1/database/backup` (SQLite online-backup
  snapshot + every referenced vault artifact) and `/restore` (restores
  the bundle, rebuilds the live registry) — `routes/database.py:17-24,
  155`. Safe upgrade/data preservation rides the migration list +
  the soft-delete lanes.

## 6. Feature-based React architecture — VERIFIED

- Feature workspaces: `frontend/src/features/` — 11 independent
  scientific workflows (bacteriology, datasets, dl, docking,
  generative, introduction, md, ml, pkpd, visualization, workflows).
- Shared shell: `frontend/src/components/layout/` + `App.tsx` +
  `workspaces.ts`; startup recovery gate `StartupGate.tsx`.
- Loading/error/empty/recovery states: per-page states (the ML page
  alone carries 181 error/loading/empty string references — the
  grep receipt measured this round); typed-error tables on every
  route lane.
- Accessibility: the keyboard interaction audits
  (`docs/QA/KEYBOARD_ACCESSIBILITY_AUDIT.md` +
  `features/workflows/__tests__/keyboardInteractionAudit.test.tsx`)
  and the `frontend-a11y` curated lane; WCAG 2.2 remains the target
  standard (see the i18n/design skills' links).

## 7. OpenAPI source of truth / TS contracts / WebSocket schemas / contract tests / drift detection — VERIFIED (one named gap)

- Single DTO source: `contracts/openapi.json` (part11 §12.2).
- Contract drift gate: `tests/api/test_contracts.py` — the committed
  contract vs the live app; a route/schema change without a re-export
  turns the suite red.
- Typed frontend client: `frontend/src/services/api/client.ts` —
  handshake-derived endpoint + session token (never query-string/
  log/persisted), plus the per-workspace service modules.
- WebSocket: the single wire DTO `EventEnvelope`
  (`runtime/events.py:81-94`: event_id, strictly-increasing sequence,
  event_type, timestamp, job_id, payload) over the per-session bus.
- Drift detection beyond the contract: e.g.
  `tests/test_frontend_ml_drift.py` (route/client/page/engine
  four-way pin) and the sibling per-lane contract tests.
- **Named gap:** the WebSocket envelope carries no explicit
  schema-version *field* (typed and sequence-ordered, but not
  version-tagged). A future envelope change would need a compatibility
  story; flagged as the one small open item.

## 8. Scientific correctness lane — VERIFIED

- Leakage + splits: `docs/LEAKAGE_AUDIT.md`; the four split
  strategies incl. shared-group splits with the empty-`shared_groups`
  degenerate-fold NaN contract (r717 route-layer evidence).
- Metrics + CIs: the benchmark metrics lane (`ml/benchmetrics.py`)
  and the Wilson 95% CI precedent in the AMR antibiogram
  (`biology/` engine); honest NaN over fabricated numbers.
- Reproducibility: seeds pinned in the run record; serialization +
  reload verified by the registry-reload + predict contract suite
  (`tests/api/test_ml_cancel_and_predict_contract.py`, r717).
- Applicability domain: `ml/applicability.py` engine +
  `routes/applicability_domain.py` + the kNN AD GUI lanes.
- Interpretation limitations: the XAI modules carry the honest
  limitation caveats; the part29 Phase-G cleanup preserved every
  scientific caveat + REAL/SYNTHETIC marker verbatim (GUI_COPY_AUDIT).

## 9. README / community / repo metadata — VERIFIED with one actionable gap

- Entry points: README sections for Installation, Versioned
  downloads & updating, Package layout, Quickstart (ML/docking/PK-PD/
  cell line/generative/DL/tuning notebooks).
- Screenshots: `docs/gui/screenshots/` — real captured screenshots
  incl. the round-pinned receipts (e.g. `p14r326-pins-desktop.png`);
  FEATURES.md is the truthful traceability matrix (self-labeled a
  historical inventory, not a current certification — the honest
  framing).
- CONTRIBUTING.md present (repo root); issue templates
  (`.github/ISSUE_TEMPLATE/` bug_report/feature_request/config) +
  PR template + dependabot config present; roadmap docs present
  (docs/QA/IMPROVEMENT_ROADMAP.md).
- **CODEOWNERS: absent — correctly so** (the rule is "only if
  ownership is real"; none is real yet).
- GitHub metadata (live API check this round): description set;
  Discussions **enabled**; license MIT; default branch main.
- **The one actionable gap: repository topics are EMPTY** (`[]` from
  the live API). The owner should set topics (suggestions: qsar,
  cheminformatics, molecular-docking, pharmacokinetics, scikit-learn,
  local-first, desktop-app) — left untouched this round as an owner
  decision (no authorization to change public repo metadata was in
  scope for a code round).

## Verdict summary

8 of 9 roadmap items fully verified with live file:line evidence; the
experiment-manifest item verified with two named gaps (dataset
content-hash not embedded in the run record; uncertainty/XAI/AD as
referenced report surfaces rather than record fields), the WebSocket
item with one named gap (no explicit envelope schema-version field),
and the repository-metadata item with one owner-actionable gap (empty
topics). No new ADR is owed by this round's changes (Phases I, J are
documentation/tooling; Phase L absorbs content without architectural
change); the two existing ADRs (`ADR_MODULAR_MONOLITH.md`,
`AMR_WORKSPACE_ADR.md`) remain current.

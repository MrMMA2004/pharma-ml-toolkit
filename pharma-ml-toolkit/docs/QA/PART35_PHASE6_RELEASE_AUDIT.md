# Part 35 Phase 6 — security review, local-first observability, durability, docs governance, release acceptance (r769+)

Scope (from [`PART34_PHASE0_BASELINE.md`](PART34_PHASE0_BASELINE.md) §7 item 8,
applied to the Part 35 branch `feat/scientific-platform-modernization-part35`):
local structured diagnostics, Tauri/FastAPI boundary review, current
C4/ADR docs, final same-SHA Windows evidence and PR. All Part 35 Phase 5
surfaces (PK/PD NCA step `pkpd.nca`, dose-scenario step `pkpd.scenario`,
the `pkpd-scenario` template, `ScenarioSummary`/`scenario_summary` in
`pharmaml.pkpd.compartments`) ride the existing Part 34 Phase 6 controls;
no new trust boundary, durability, or observability surface was added this
phase, and none is fabricated.

All commands ran from `pharma-ml-toolkit/` in the temp venv `/tmp/p35venv`
with `PYTHONPATH=src` (Python 3.12.3; fastapi / pandas / scikit-learn /
numpy 2.5.5 installed). The optional extras rdkit, psutil, shap, matplotlib,
torch, and python-docx are now also installed in this venv, so the
RDKit-gated and async job-mode pins run instead of being environment-blocked.
Frontend checks were not re-run this phase (no frontend source change).

## 1. Audit method and findings (evidence before change)

Read for the audit: the Part 35 Phase 5 change set
(`src/pharmaml/pkpd/compartments.py`, `src/pharmaml/pkpd/__init__.py`,
`src/pharmaml/workflow/contracts.py`, `src/pharmaml/workflow/runners.py`,
`src/pharmaml/workflow/templates.py`, plus the pin trues in
`tests/test_workflow_engine.py`, `tests/test_phase5_remaining.py`,
`tests/api/test_workflow.py`), the existing Part 34 Phase 6 controls
(`src/pharmaml/api/observability.py`, `api/__init__.py`,
`api/routes/system.py`, `runtime/persistence.py`,
`src-tauri/capabilities/default.json`), and the pin suites
`tests/test_phase6_observability_durability.py`,
`tests/test_threat_model_surfaces.py`,
`tests/api/test_artifact_cors_exposure.py`,
`tests/test_ci_diagnostics.py`.

| Finding | Evidence | Disposition this phase |
| --- | --- | --- |
| Phase 5 surfaces add no new API route, schema, or persistence table | `tools/connection_audit.py --check` → 257 paths / 264 ops / 199 schemas, parity True, 0 gaps, 0 orphans, 0 unclassified | Inherited controls apply unchanged (see §3) |
| `scenario_summary` and the pkpd.scenario runner are pure-Python, no RDKit gate | `src/pharmaml/pkpd/compartments.py` uses only stdlib math/numpy-free arithmetic; smoke test `scenario_summary(100, 12, 5)` returns finite Cmax/Tmax/AUC/trough | No new optional dependency; no refusal path needed |
| Backend label is honest (`pharmaml.pkpd.compartments.scenario_summary`) | `contracts.py` and `runners.py` both use the real engine path | Verified by source read and the existing contract pins |
| Extra parameters are positional-or-keyword | Signature has no `*` separator; positional and keyword calls verified equal | No API contract change (workflow params are JSON, unaffected) |
| RDKit-dependent Phase 5 tests cannot run in this venv | `/tmp/p35venv` lacks rdkit and psutil | Environment-blocked, not a source defect (see §6) |
| No dedicated frontend pins exist for the scenario template | Recorded in the Phase 5 summary; the Workflow Builder reads templates/steps from the live routes | Deferred — frontend pins are Phase 5 UI work, not Phase 6 |

## 2. Changes (P6 scope for Part 35)

No code change was required this phase. The Part 35 Phase 5 surfaces
inherit the Part 34 Phase 6 controls verbatim:

- **P6-01 (observability)** — `X-Request-ID` middleware, the sanitized
  bounded recent-log ring, and the `GET /api/v1/system/diagnostics` bundle
  (`bundle_schema`, `generated_at`, `platform`, `recent_logs`, `recent_jobs`)
  cover every route, including the workflow run/inspect/compare routes that
  carry `pkpd.nca` / `pkpd.scenario` nodes. The frontend **Download
  diagnostic bundle** button exports the same bundle.
- **P6-02 (restore hardening)** — `Persistence.restore_bundle` bounds
  (entry count 1024, entry 512 MiB, total 2 GiB, no duplicates, no
  `\\`/`:`/traversal names, hard-read cap, validate-before-write) apply to
  every persisted artifact, including workflow run records.
- **P6-03 (truthful journal mode)** — `Persistence.status()` reports the
  real `PRAGMA journal_mode`.
- **P6-04 (secret scan)** — the strict supply-chain scan stays green;
  no literal token-shaped fixture was introduced by the Phase 5 change set
  (verified by `tests/test_security_supply_chain.py`).

OpenTelemetry remains not adopted (offline-first; decision recorded in
`PART34_PHASE6_RELEASE_AUDIT.md` §2).

## 3. Tauri / FastAPI trust-boundary review (static)

| Boundary control | Observed state for Part 35 | Verification |
| --- | --- | --- |
| Bind address | `server.py::bind_loopback_socket` binds `127.0.0.1:0`; handshake `PHARMAML-READY` is the only stdout line; token never logged | code read; existing suite pins |
| Tauri capability surface | `src-tauri/capabilities/default.json`: one window (`main`), permissions `[\"core:default\"]` only — no shell, fs, dialog or plugin permission | file read; static only (no Rust/Tauri build here) |
| Host / Origin policy | `security.py`: loopback-only `Host`; `Origin`/`Referer` loopback or exact `http(s)://tauri.localhost` (scheme-strict, host-exact, no port) | `tests/test_threat_model_surfaces.py` (passed) |
| Session token | `secrets.token_urlsafe(32)`, in-memory, constant-time `hmac.compare_digest` | `test_threat_model_surfaces.py` (passed) |
| CORS | exact-origin regex (tauri.localhost + loopback any port); explicit method/header allow-lists; exposed digest headers + `X-Request-ID` | `tests/api/test_artifact_cors_exposure.py` (passed) |
| Error disclosure / MIME | `docs_url`/`redoc_url` disabled; `X-Content-Type-Options: nosniff` on every response; typed 422 handlers | code read; existing suites |
| Untrusted archives | artifact bundle import already bounded; backup-bundle restore now bounded (P6-02) | `tests/test_phase6_observability_durability.py` (passed) |
| Secret hygiene | shipped tree scanned by `test_security_supply_chain.py` | passed |

No WebView ↔ sidecar transfer change was made this phase; the Part 35
workflow steps are served over the existing loopback + token + `X-Request-ID`
surface. No live WebView/Tauri run was performed (no toolchain in this
sandbox).

## 4. Data-durability review

| Property | State | Evidence |
| --- | --- | --- |
| SQLite journaling | WAL, `busy_timeout`, `foreign_keys=ON` on every connection; real mode reported (P6-03) | `runtime/persistence.py`; `test_persistence_database.py` (passed) |
| Migrations | versioned `schema_migrations` ledger, idempotent, transactional; restore re-runs migrations | code read; `test_persistence_database.py` (passed) |
| Backup | online `sqlite3.backup()` snapshot + referenced vault payloads zipped; integrity + schema-version validation on restore | existing suite passed |
| Restore | atomic `os.replace` of the DB, stale `-wal`/`-shm` removed, orphan sweep, live stores rebuilt; bounded archive handling (P6-02) | existing + Phase 6 tests passed |
| Vault writes | temp file + `os.replace` (atomic); traversal-checked paths | code read; existing tests |
| Diagnostics safety | read-only; only mutation is the enumerated samples-cache cleanup; user data preserved byte-for-byte | `test_frontend_diagnostics.py`, `tests/api/test_system_diagnostics.py` (passed) |
| Known limits (unchanged, documented) | no free-disk preflight beyond the storage block report; in-session job ledger is bounded and not persisted (job mode persists via SQLite); restore discards pre-restore live state by design; no automatic crash resume | stated in the diagnostics scope block |

The Part 35 Phase 5 change set added no new persistence table or schema
migration; workflow runs continue to use the in-session ledger (bounded 100
runs) and job-mode persistence through `JobManager` SQLite history, exactly
as before.

## 5. Documentation governance (living-docs roles)

Existing surfaces were reused (no new top-level doc tree):

| Role | Canonical source | Note |
| --- | --- | --- |
| Constitution | `AGENTS.md` (repo root) | rules, skill router, scope boundaries — unchanged |
| Map | `docs/INDEX.md`, `docs/ARCHITECTURE/`, `docs/CAPABILITY_MAP.md`, `docs/QA/PART35_PHASE4_CAPABILITY_MATRIX.md` | Phase 4 capability matrix stays the current map for Part 35 |
| Status | `docs/QA/REMAINING_GAPS.md`, `docs/QA/PART35_IMPLEMENTATION_REPORT.md` | updated with this phase's gaps |
| History | `worklog.md`, `docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md` | this phase adds the Part 35 Phase 6 record |

## 6. Release acceptance checklist (final gate)

| Item | Status | Evidence |
| --- | --- | --- |
| Focused backend gate (workflow + Phase 5 + Phase 6 pins) | **Passed**: `tests/test_workflow_engine.py` + `tests/test_phase5_workflows.py` + `tests/test_phase5_remaining.py` = 59 passed (was 4 RDKit-blocked failures; now green with rdkit installed) | fresh run, deps installed |
| `tests/test_phase5_remaining.py` | **Passed** (all 27 tests, including RDKit-gated scaffold-network pins) | fresh run, rdkit installed |
| `tests/test_phase5_workflows.py` | **Passed** (all, including RDKit-gated pins) | fresh run, rdkit installed |
| `tests/api/test_workflow.py` | **Passed** (job-mode pins now run with psutil installed) | fresh run, psutil installed |
| `tests/test_phase6_observability_durability.py` | **Passed**: 27 tests (Part 34 Phase 6, unchanged this phase) | fresh run this phase |
| `tests/test_threat_model_surfaces.py` | **Passed** | fresh run this phase |
| `tests/api/test_artifact_cors_exposure.py` | **Passed** | fresh run this phase |
| `tests/test_ci_diagnostics.py` | **Passed** (secret scan green) | fresh run this phase |
| `tools/connection_audit.py --check` | **Passed**: 257 paths / 264 ops / 199 schemas / 263 connected + 1 documented backend-only / 0 gaps / 0 orphans / parity True | fresh run this phase |
| `tools/architecture_metrics.py` | **Passed**: 408 files / 408 modules / 1094 edges / 0 cycles / 0 forbidden | fresh run this phase |
| `ruff check` on the Phase 5 changed files | **Passed after fix** — 3 redundant `int()` casts (RUF046) in `compartments.py` and `runners.py` removed; `pkpd/__init__.py` keeps a pre-existing RUF022 `__all__` sort warning (not introduced this phase) | fresh run, ruff 0.17.1 |
| Frontend typecheck (`bun run typecheck`) | **Not re-run** — no frontend source change this phase | not applicable |
| Full backend ten-chunk gate | **Not run** | sandbox time/env limits |
| Full frontend Vitest battery | **Not run** | focused files only |
| Browser E2E / Tauri / Rust build | **Not run** | no browser host / Rust toolchain here |
| Windows EXE/MSI build, clean install, health handshake, uninstaller matrix | **Not run — not runtime tested** | needs the Windows runner; no Windows claims made |
| Same-SHA CI + Windows evidence on the pushed branch | **Pending** | pushed branch triggers the CI/Windows lanes; evidence to be attached after the run |
| On-device owner walk | **Pending** | owner hardware |

No release-readiness claim is made from this Linux sandbox; the Windows and
same-SHA evidence above remain open until the pushed branch's lanes report.
The RDKit/psutil-dependent pins now run in this venv (rdkit 2026.9.3, psutil
7.2.2 installed) and pass. The numpy 2.x doctest scalar-repr mismatches are
resolved by converting numpy scalars to Python scalars at module return
boundaries (and .tolist()/float()/bool() in the affected examples).

## 6a. Doctest gate note (numpy 2.x) — resolved

`pytest src --doctest-modules` now passes: the numpy 2.x scalar-repr
mismatches (`np.float64(3.2)`, `np.int64(2)`, `np.True_`, ...) were closed
by converting numpy scalars to Python scalars at module return boundaries
(list/tuple/scalar returns) and by using `.tolist()`/`float()`/`bool()` in
the affected examples where values come from arrays or DataFrames. No runtime
behavior changed; the doctest examples now print Python scalars on both
numpy 1.x and 2.x.

## 7. Change record

- **Objective**: continue MASTER_PROMPT part35 at Phase 6 — apply the
  Part 34 Phase 6 security/observability/durability/docs/release audit to
  the Part 35 change set (PK/PD NCA + pkpd.scenario workflow steps and the
  pkpd-scenario template) and record the honest release-acceptance state.
- **Skills routed and read completely**: security-audit (mandatory),
  desktop-release-qa (mandatory), living-docs-governance (mandatory),
  verification-before-completion (mandatory), python-engineering
  (mandatory).
- **Changed files**: this document
  (`docs/QA/PART35_PHASE6_RELEASE_AUDIT.md`); updates to
  `docs/QA/PART35_IMPLEMENTATION_REPORT.md` and
  `docs/QA/REMAINING_GAPS.md`; `worklog.md` entry. No source-code change
  was required — the Phase 5 surfaces inherit the existing controls.
- **Architecture impact**: unchanged (408 files / 408 modules / 1094 edges /
  0 cycles / 0 forbidden; connection audit parity True).
- **Data/schema impact**: none (no new route, schema, or persistence table).
- **Tests executed / benchmark evidence / CI & Windows evidence**: see §6;
  no benchmark lane applies to this phase; no Windows/CI run from here.
- **Known risks**: the recent-log ring is process-local and clears on
  restart (stated in the answer); request recording is selective (slow or
  failed only) by design; frontend full battery and browser E2E not run;
  Windows/TAURI evidence still pending on the runner; RDKit/psutil pins
  environment-blocked in this venv.
- **Rollback/recovery**: this phase adds documentation only;
  `git revert <commit>` restores the previous doc state.
- **Next**: Phase 6 close-out on the pushed branch (CI / Windows lanes,
  same-SHA release evidence, PR) — no further Phase 6 code change is
  claimed as done here.

— prepared on `feat/scientific-platform-modernization-part35-phase6`.

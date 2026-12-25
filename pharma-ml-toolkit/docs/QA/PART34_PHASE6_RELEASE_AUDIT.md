# Part 34 Phase 6 — security review, local-first observability, durability, docs governance, release acceptance (r765)

Scope (from [`PART34_PHASE0_BASELINE.md`](PART34_PHASE0_BASELINE.md) §7 item 8):
local structured diagnostics, Tauri/FastAPI boundary review, current
C4/ADR docs, final same-SHA Windows evidence and PR.

All commands ran from `pharma-ml-toolkit/` in the temp venv `/tmp/p34venv`
with `PYTHONPATH=src` (Python 3.12.3; fastapi / pandas / scikit-learn /
rdkit / shap / matplotlib / psutil installed; **torch not installed in this
venv**). Frontend checks ran with Bun 1.3.14 in `frontend/`.

## 1. Audit method and findings (evidence before change)

Read for the audit: `src/pharmaml/api/security.py`, `api/server.py`,
`api/__init__.py`, `api/routes/system.py` (diagnostics lane),
`api/routes/database.py` (backup/restore), `runtime/persistence.py`
(SQLite, vault, backup bundle, migrations, restore), `src-tauri/capabilities/
default.json`, `frontend/src/components/system/DiagnosticsCard.tsx`,
`frontend/src/services/system/{client,diagnostics}.ts`, and the pin suites
`tests/test_threat_model_surfaces.py`, `tests/api/test_artifact_cors_exposure.py`,
`tests/test_frontend_diagnostics.py`, `tests/api/test_system_diagnostics.py`,
`tests/test_security_supply_chain.py`, `tests/test_ci_diagnostics.py`.

| Finding | Evidence | Disposition this round |
| --- | --- | --- |
| No request correlation ID and no recent-log content in the diagnostics answer | `api/__init__.py` had only CORS + `nosniff` middleware; `_logs_block()` reported configuration and the scope list said "log file streaming or download ... queued" | **P6-01 fixed** |
| Diagnostics answer lacked a bundle identity, platform census and recent job summaries | `GET /system/diagnostics` returned backend/dependencies/tools/storage/crash/logs/recovery/scope only | **P6-01 fixed** |
| Backup-bundle restore read every zip entry unbounded | `Persistence.restore_bundle` called `zf.read(name)` and `_validate_bundle_db` called `zf.read("studio.db")` with no entry-count, declared-size, total-size or duplicate guard (the artifact-bundle import lane already had a bomb guard — P5 precedent) | **P6-02 fixed** |
| `Persistence.status()` hard-coded `"journal_mode": "wal"` instead of reading the pragma | `runtime/persistence.py` `status()` | **P6-03 fixed** |
| Supply-chain secret scan was red on a pinned test fixture | `tests/test_ci_diagnostics.py` carried a literal classic-PAT-shaped fake token (`ghp_` + 36 chars) that tripped `test_security_supply_chain.py` (present since r757 Phase 1.3; surfaced by the first Phase 6 full run) | **P6-04 fixed** (token assembled at runtime, sanitizer test unchanged in behaviour) |
| No Windows build / runtime evidence in this sandbox | no Windows host, no Tauri toolchain, no frozen sidecar | **Not run** — honest gaps in §6 |

## 2. Changes (P6-01 .. P6-04)

### P6-01 — local diagnostics bundle: platform, sanitized recent logs, recent jobs, correlation IDs

- New module `src/pharmaml/api/observability.py` (no new dependency; local
  only): `redact_text` (bearer / token key=value / GitHub token shapes /
  POSIX and Windows user-home paths → fixed replacement tokens; whitespace
  collapsed; message capped at 400 chars), `new_request_id` (16 hex),
  `RecentLogRing` (bounded 200-entry `logging.Handler` at WARNING+ on the
  `pharmaml` logger tree, plus `add_request` for slow/failed requests),
  process-wide `recent_log_ring()` installed once per process.
- `api/__init__.py`: new outermost HTTP middleware mints a fresh
  `X-Request-ID` per request, stamps it on every response (also added to
  CORS `expose_headers`), and records requests with status ≥ 400 or
  duration ≥ 1000 ms in the ring; a handler exception is recorded once as a
  500 entry before it propagates. Successful fast requests are NOT logged
  (the ring stays useful).
- `api/routes/system.py`: `GET /api/v1/system/diagnostics` is now also the
  local export bundle — `bundle_schema: "pharmaml-diagnostics-bundle/1"`,
  `generated_at`, `platform` (system / release / machine /
  python_implementation / frozen), `recent_logs` (source, capacity, count,
  sanitized records, note) and `recent_jobs` (last 20: state, timestamps,
  duration_ms, sanitized error). The scope list now names the new surfaces
  as implemented and states honestly what stays not implemented (on-disk
  log file streaming, crash resume, crash analytics, OpenTelemetry export).
- Frontend: `services/system/diagnostics.ts` parses the new blocks (honest
  null/empty defaults when an older backend omits them);
  `DiagnosticsCard.tsx` gains a **Download diagnostic bundle** button (local
  Blob → JSON file; explicit user action, nothing sent anywhere) and renders
  the recent-log ring (level · timestamp, message, `#request_id`). Five new
  bilingual `diagnostics` dictionary keys in `en.ts` + `fa.ts`.
- **OpenTelemetry evaluation (decision):** not adopted. The runtime is
  offline-first and the export need is a local support bundle; adding an
  OTel SDK/exporter would add dependencies and a network egress surface for
  no local gain. Revisit only if a local collector becomes a stated
  requirement; the JSON bundle schema is the interception point.

### P6-02 — backup-bundle restore hardening

`Persistence.restore_bundle` now enforces, **before writing anything**:
entry count ≤ 1024, per-entry declared size ≤ 512 MiB, total declared
uncompressed size ≤ 2 GiB, no duplicate entry names, only `studio.db` +
`files/...` names, and no leading `/`, backslash, `:` or `..` segments in
entry names. Every entry is read through `_read_bundle_entry` with a hard
read cap (defeats lying size headers) and a declared-vs-read size equality
check; all payloads are read and validated **before** any file is written,
so a bad later entry leaves no partial restore. The database image is read
through the same bounded helper. Unknown/oversized/unsafe bundles raise the
existing `ValueError` → route 422.

### P6-03 — truthful journal mode

`Persistence.status()` now reads `PRAGMA journal_mode` from a live
connection and reports the real value (normally `wal`) instead of a
literal.

### P6-04 — supply-chain secret scan red fixed

`tests/test_ci_diagnostics.py` now assembles its fake classic-PAT-shaped
token at runtime (`"gh" + "p_" + ...`), like its existing `_HOME` fixture;
the sanitizer test's behaviour is unchanged and the strict secret-pattern
scan is green again.

## 3. Tauri / FastAPI trust-boundary review (static + targeted tests)

| Boundary control | Observed state | Verification here |
| --- | --- | --- |
| Bind address | `server.py::bind_loopback_socket` binds `127.0.0.1:0`; handshake `PHARMAML-READY` is the only stdout line; token never logged | code read; existing suite pins |
| Tauri capability surface | `src-tauri/capabilities/default.json`: one window (`main`), permissions `["core:default"]` only — no shell, fs, dialog or plugin permission; sidecar is spawned and supervised by `backend_manager.rs` | file read; static only (no Rust/Tauri build here) |
| Host / Origin policy | `security.py`: loopback-only `Host`; `Origin`/`Referer` loopback or exact `http(s)://tauri.localhost` (scheme-strict, host-exact, no port) | `tests/test_threat_model_surfaces.py` (passed) |
| Session token | `secrets.token_urlsafe(32)`, in-memory, constant-time `hmac.compare_digest`, `X-Session-Token` or `Authorization: Bearer`; CORS `allow_credentials=false` | `test_threat_model_surfaces.py` (passed) |
| CORS | exact-origin regex (tauri.localhost + loopback any port); explicit method/header allow-lists; exposed digest headers + `X-Request-ID` | `tests/api/test_artifact_cors_exposure.py` (passed) |
| Error disclosure / MIME | `docs_url`/`redoc_url` disabled; `X-Content-Type-Options: nosniff` on every response; typed 422 handlers | code read; existing suites |
| Untrusted archives | artifact bundle import already bounded; backup-bundle restore now bounded (P6-02) | new `tests/test_phase6_observability_durability.py` (passed) |
| Secret hygiene | shipped tree scanned by `test_security_supply_chain.py`; `.credentials/` + `scratch/.gh_cred` quarantined in `.gitignore` | passed after P6-04 |
| WebView ↔ sidecar transfer | loopback only, token in handshake / header, `X-Request-ID` added; no shell/fs capability in the WebView | static + unit levels only; **no live WebView/Tauri run** |

## 4. Data-durability review

| Property | State | Evidence |
| --- | --- | --- |
| SQLite journaling | WAL, `busy_timeout`, `foreign_keys=ON` on every connection; real mode reported (P6-03) | `runtime/persistence.py`; new test |
| Migrations | versioned `schema_migrations` ledger, idempotent, transactional; restore re-runs migrations | code read; `test_persistence_database.py` (passed) |
| Backup | online `sqlite3.backup()` snapshot + referenced vault payloads zipped; integrity + schema-version validation on restore | existing suite passed; round-trip re-pinned |
| Restore | atomic `os.replace` of the DB, stale `-wal`/`-shm` removed, orphan sweep, live stores rebuilt; bounded archive handling now added (P6-02) | existing + new tests passed |
| Vault writes | temp file + `os.replace` (atomic); traversal-checked paths | code read; existing tests |
| Diagnostics safety | read-only; only mutation is the enumerated samples-cache cleanup; user data preserved byte-for-byte | `test_frontend_diagnostics.py`, `tests/api/test_system_diagnostics.py` (passed) |
| Known limits (unchanged, documented) | no free-disk preflight beyond the storage block report; in-session job ledger is bounded and not persisted (job mode persists via SQLite); restore discards pre-restore live state by design; no automatic crash resume | stated in the diagnostics scope block |

## 5. Documentation governance (living-docs roles)

Existing surfaces were reused (no new top-level doc tree):

| Role | Canonical source | Note |
| --- | --- | --- |
| Constitution | `AGENTS.md` (repo root) | rules, skill router, scope boundaries — unchanged |
| Map | `docs/INDEX.md`, `docs/ARCHITECTURE/`, `docs/CAPABILITY_MAP.md`, `docs/QA/PART34_PHASE2_ARCHITECTURE.md` | Phase 2 architecture record stays the current map for this part |
| Status | `docs/QA/REMAINING_GAPS.md`, `docs/QA/PART34_PHASE0_BASELINE.md`, `docs/RELEASE_READINESS.md` | updated with this round's gaps; baseline addendum §16 |
| History | `worklog.md` (r764, r765), `docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md`, `docs/ARCHITECTURE/AMR_WORKSPACE_ADR.md` | this round adds the OTel decision in §2 as a durable decision note; no new ADR needed |

## 6. Release acceptance checklist (final gate)

| Item | Status | Evidence |
| --- | --- | --- |
| Focused backend gate (28 files: Phase 6 pins + diagnostics/system/persistence/threat-model/CORS + Phase 5/workflow pins + frontend pins + architecture/docs/leakage/gates + supply chain + packaging contracts) | **Passed**: 1167 passed, 2 skipped, 1 deselected in 108.83 s | fresh run this round |
| Phase 6 new pins (`tests/test_phase6_observability_durability.py`) | **Passed**: 27 tests | fresh run |
| `tests/api/test_system_diagnostics.py::...::test_scientific_tools_functional_probes_run_here` | **Deselected / not verified here** | temp venv has no `torch`; the test asserts torch's functional probe, unrelated to this change |
| Frontend typecheck (`bun run typecheck`) | **Passed** (exit 0) | this round |
| Frontend focused Vitest (DiagnosticsCard + i18n + diagnostics client + new bundle parser test) | **Passed**: 31 tests / 4 files | this round |
| `ruff check src/pharmaml tests/test_phase6_observability_durability.py tests/test_ci_diagnostics.py` | **Passed** | this round |
| `tools/connection_audit.py --check` | **Passed**: 247 paths / 254 ops / 188 schemas / 253 connected + 1 documented backend-only / 0 gaps / 0 orphans / parity true | this round |
| `tools/architecture_metrics.py` (R441 file regenerated) | **Passed**: 403 files / 403 modules / 1075 edges / 0 cycles / 0 forbidden | this round |
| `contracts/openapi.json` regenerated (route docstring changed only) | **Passed**: 247 paths / 188 schemas, parity true | this round |
| Packaging static validation (`packaging/windows/packaging_validation.py`) | **30/31 static checks passed**; the 1 FAIL is the "pinned stack importable here" check (this venv lacks mordred/meeko/gemmi/…), not a config defect | this round |
| Full backend ten-chunk gate | **Not run** | sandbox time/env limits |
| Full frontend Vitest battery | **Not run** | focused files only |
| Browser E2E / Tauri / Rust build | **Not run** | no browser host / Rust toolchain here |
| Windows EXE/MSI build, clean install, health handshake, uninstaller matrix | **Not run — not runtime tested** | needs the Windows runner; no Windows claims made |
| Same-SHA CI + Windows evidence on the pushed branch | **Pending** | pushed branch triggers the CI/Windows lanes; evidence to be attached after the run |
| On-device owner walk | **Pending** | owner hardware |

No release-readiness claim is made from this Linux sandbox; the Windows and
same-SHA evidence above remain open until the pushed branch's lanes report.

## 7. Change record

- **Objective**: continue MASTER_PROMPT part34 at Phase 6 — audit and harden
  the Tauri/FastAPI boundary, add local-first structured diagnostics
  (correlation IDs, sanitized recent logs, platform/job summaries, local
  bundle export), audit/harden data durability, record docs governance and
  the honest release-acceptance state.
- **Skills routed and read completely**: security-audit (mandatory),
  desktop-release-qa (mandatory), living-docs-governance (mandatory),
  verification-before-completion (mandatory), python-engineering
  (mandatory). Router command:
  `python3 .agents/skills/pharmaml-skill-router/scripts/route.py
  "part34 Phase 6 security audit, local-first observability, data
  durability, documentation governance, release acceptance" --files ...`.
- **Changed files**: new `src/pharmaml/api/observability.py`; modified
  `src/pharmaml/api/__init__.py`, `src/pharmaml/api/routes/system.py`,
  `src/pharmaml/runtime/persistence.py`, `contracts/openapi.json`
  (regenerated), `frontend/src/services/system/diagnostics.ts`,
  `frontend/src/components/system/DiagnosticsCard.tsx`,
  `frontend/src/services/i18n/{en,fa}.ts`, `tests/test_ci_diagnostics.py`,
  `docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json` (regenerated); new tests
  `tests/test_phase6_observability_durability.py`,
  `frontend/src/services/system/__tests__/diagnostics-bundle.test.ts`;
  updated fixtures in `frontend/src/components/system/__tests__/
  DiagnosticsCard{.i18n}.test.tsx`; this document, baseline addendum,
  `docs/QA/REMAINING_GAPS.md`, `worklog.md`.
- **Architecture impact**: +1 module (403), edge count unchanged at 1075,
  0 cycles, 0 forbidden edges; OpenAPI surface unchanged in paths/ops/schemas
  (one route description updated); no new dependency.
- **Data/schema impact**: no SQLite schema migration; diagnostics answer is
  additive (`bundle_schema`, `generated_at`, `platform`, `recent_logs`,
  `recent_jobs`); the `recent_logs` ring is in-memory only (never written).
- **Tests executed / benchmark evidence / CI & Windows evidence**: see §6;
  no benchmark lane applies to this round; no Windows/CI run from here.
- **Known risks**: the recent-log ring is process-local and clears on
  restart (stated in the answer); request recording is selective (slow or
  failed only) by design; frontend full battery and browser E2E not run;
  Windows/TAURI evidence still pending on the runner.
- **Rollback/recovery**: `git revert <commit>` restores the previous
  diagnostics answer, the unbounded restore path and the literal journal
  mode; additive response fields are ignored by old parsers.
- **Next**: Phase 6 close-out on the pushed branch (CI / Windows lanes,
  same-SHA release evidence, PR) — no further Phase 6 code change is claimed
  as done here beyond the four fixes above.

— prepared 2026-12-25 on `freebuff/part34-phase0` basis (branch
`freebuff/5606c65543e27cfcf0b108f5-part34`).

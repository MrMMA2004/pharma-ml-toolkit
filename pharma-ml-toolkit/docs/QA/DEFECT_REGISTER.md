# DEFECT REGISTER — part14 §13.2

The part14-era defect register, seeded from the Phase-1 audit
(`PART14_PHASE1_AUDIT.md` — the D-1…D-5 opening rows) and maintained
per round. Every row names its evidence; a fix without evidence is not
a fix. Severity per part14 §3.1's impact classes.

| ID | Severity | Title | Status | Fixed (round) | Evidence |
| --- | --- | --- | --- | --- | --- |
| D-1 | Critical | `LOOPBACK_HOSTS` lacked `tauri.localhost` — every packaged-app REST request 403-rejected even with a valid token (dev worked via the loopback Vite origin; production WebView2 origin differs) | **FIXED** | 327 | `src/pharmaml/api/security.py` `TRUSTED_APP_ORIGINS` (scheme-strict, host-exact: `http(s)://tauri.localhost`, no port); regression `tests/api/test_trusted_origins.py` (P1/P2 legs 403→200; lookalikes/subdomains/ports stay 403); probe re-run `scratch/logs/p14_r327_origin_probe_postfix.txt` |
| D-2 | Critical | No CORS lane — OPTIONS preflight answered 405 from ANY origin, so the browser blocked the actual request and `fetch` rejected (dev survived only via the Vite same-origin proxy) | **FIXED** | 327 | `src/pharmaml/api/__init__.py` `create_app()` — scoped `CORSMiddleware` (anchored regex: the two Tauri origins + loopback-any-port; exact-origin echo; `allow_credentials=False`; token headers allowlisted); preflight 405→200 for trusted origins (P3/P4), NO ACAO for arbitrary/lookalike origins, the 401/403 auth lanes unchanged (the lane never authenticates) |
| D-3 | High | `startup.ts` wrapped every health-probe failure as "the backend health probe failed" → the gate rendered "The backend did not start / stage: health / Failed to fetch" — mislabeling CORS/403 chains as startup crashes (§3.1 item 12) | **FIXED** | 327 | `frontend/src/services/api/startup.ts` `StartupFailureCause` (auth/network/http/protocol/handshake) + `classifyHealthFailure`; `StartupGate.tsx` cause-aware headline; 9-test suite `frontend/src/services/api/__tests__/startup.test.ts` (vitest 119/119 incl. the 6 gate tests; tsc clean) |
| D-4 | Medium | Rust handshake parse-failure path formatted the RAW `PHARMAML-READY` line (session token inside) into the error surface — a §3.3 redaction violation if reached by a log/UI message | **FIXED (source; compile-blocked)** | 327 | `src-tauri/src/backend_manager.rs` `redacted_parse_failure()` — the raw line NEVER appears (serde error + byte length only); `#[cfg(test)]` redaction test written; **no Rust toolchain in this sandbox — `cargo test` BLOCKED, rides the first cargo-enabled environment** (never marked passed) |
| D-5 | Medium | No handshake field validation in the Rust host (port bounds, pid sanity, token presence/format, version shape — §3.3's list unenforced) | **FIXED (source; compile-blocked)** | 327 | `src-tauri/src/backend_manager.rs` `validate_handshake()` (port ≠ 0; token 16..=128 bytes urlsafe-alphabet; pid ≠ 0; version short numeric-semver) with redacted rejection reasons; 10 `#[cfg(test)]` cases written; **compile/run BLOCKED as D-4** |
| D-6 | Low (candidate) → Medium (part15) | The WS handshake (`routes/events.py`) enforced the session token (close 4401) but not the Origin header — the trusted-origin policy guarded REST only; with a token leaked through a future XSS or a hostile browser extension, an evil page could have subscribed to the full event stream (job progress, dataset names, result payloads) cross-origin to `127.0.0.1` | **FIXED** | 339 | `src/pharmaml/api/routes/events.py` — the pre-accept handshake guard (a present Origin/Referer held to the exact REST-lane policy via `security.origin_is_trusted`, untrusted → close 4403 BEFORE accept, valid token included; absent Origin = the non-browser lane, unchanged); `security.py` exported `origin_is_trusted` (the REST predicate, zero policy change); regression `tests/api/test_ws_origin.py` (12 tests: 5 acceptance lanes — packaged http/https, loopback dev any-port, absent-Origin non-browser; 7 refusal lanes — evil origin WITH a valid token, no-token, lookalike subdomain/suffix, port-bearing trusted host, Referer dodge, `file://` scheme), FAIL-FIRST witnessed (6 red pre-fix, 12/12 post); unchanged lanes re-pinned (the full `tests/api` suite exit 0, ruff + mypy clean, vitest 119/119, tsc clean) |
| D-7 | Medium | The ledger-agreement guard's entry regex was ordinal-suffix-blind — `\*\*R(\d+) — the (\d+)th recorded run` matched only `-th` ordinals, so the R339 entry ("the 131**st** recorded run") was silently DROPPED and the guard compared the stale R338 against the counter (every 1st/2nd/3rd-ending run number — 131st, 132nd, 133rd, 141st… — would be skipped the same way, letting a stale ledger pair masquerade as agreement) | **FIXED** | 340 | `tests/test_documentation_consistency.py` `TestLedgerAgreement` — the failing guard WAS the reproduction (worklog newest R338 vs counter round 339); minimal fix: the ordinal suffix alternation `(\d+)(?:st\|nd\|rd\|th)`; post-fix the suite **13/13 green** with R339 correctly the newest entry (round 339 / run 131 agreeing with the counter); found during the r340 rollback recovery's gate re-pin |
| D-8 | Medium | The WS client treated every close as a transient drop — after r339's D-6 backend guard added the pre-accept policy closes, a 4403 (untrusted Origin) or 4401 (refused token) close ran the client's full reconnect ladder: maxReconnectAttempts futile dials (the browser's Origin and the same memory-only token cannot change between attempts, so every retry re-met the refusal — a guaranteed reconnect storm), then a silent terminal `closed` with no surfaced cause (the operator had no way to know the origin policy refused the stream) | **FIXED** | 341 | `frontend/src/services/websocket/client.ts` — `onclose` reads the close code; `POLICY_CLOSE_REASONS` maps 4401/4403 to terminal with the named cause surfaced on `status.terminalReason` (null everywhere else; an explicit `connect()` clears the stale reason — an operator retry, never an automatic storm); the wire-contract doc extended. The surfacing: `StartupGate.tsx` `ConnectionBanner` names the terminal cause beside the REST-fallback notice. Regression: 6 fail-first vitest legs in `client.test.ts` (the 4403/4401 handshake refusals terminal with zero retries after 200 ms of fake-timer sweep; the mid-stream 4403; the explicit-reconnect reason clearing; the user-close cause-free pin; the token+cursor retry-URL pin — 6 red witnessed against the un-edited client) + the banner test in `StartupGate.test.tsx` + the Python drift guard `test_ws_client_treats_policy_close_codes_as_terminal` (the 4401/4403 pair pinned on BOTH sides of the wire); vitest **126/126** post (was 119) |
| D-9 | Medium (P2) — a red CI lane on main | `tests/test_docking_prep.py::TestLigandStructureGeneration::test_mol2_graceful_without_openbabel` (line 1109) asserted `"OpenBabel" in error` while the backend's valid skip message uses the tool's official spelling "Open Babel" (`src/pharmaml/docking/ligands.py:932`) — the assertion was whitespace-strict, so the CI "Chemistry and docking preparation" lane failed at main HEAD bd53f7b3 (run 46016289515: 1 failed, 498 passed), exactly part20's Known-Finding A | **FIXED** | 370 | part20 §"Known Findings A" prescribed the minimal fix: the assertion now accepts either spelling (`"Open Babel" in error_text or "OpenBabel" in error_text`) — the semantic check (the skip reason names the missing optional dependency) is preserved, the backend message untouched. Regression: the full `tests/test_docking_prep.py` **84 passed** + the whole CI lane's test set re-run locally **499 passed, exit 0** (tests/test_descriptors + docking_prep + engine_discovery_part5 + campaign x5 + docking + docking_contacts + pose_rmsd); the remote lane turns green on the r370 push |
| D-10 | Low (P3) — version-carrier inconsistency | `src-tauri/Cargo.toml` still declared `version = "1.2.229"` while every other carrier (VERSION, pyproject.toml, tauri.conf.json — the one that actually drives the installer version) shipped 1.2.243; the crate version had drifted unnoticed across the r229→r243 releases (part20 §7.1 "version metadata consistent across all application components") | **FIXED** | 370 | metadata-only alignment in Cargo.toml (no committed Cargo.lock exists — generated on the runner); no code logic touched; all four carriers now read 1.2.243; the change compiles trivially on the next `cargo tauri build` (the release workflow regenerates the lock) |
| D-11 | Medium (P2) — orphaned sidecar on host crash | The Rust host terminated the backend child only on `RunEvent::Exit` (src-tauri/src/lib.rs); there was no Windows Job Object `KILL_ON_JOB_CLOSE` — if the host itself crashed or was force-killed, the pharmaml-backend sidecar was orphaned (loopback port + process leak until manual kill) | **FIXED (source; compile rides next release fire)** — part22 §7.3 | 370 (found) / 395 (fixed) | part20 §6 full-read found it; the r395 fix (part22 Stage B): `src-tauri/src/backend_manager.rs` gains the `job_object` module — the child is assigned to a fresh `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` job immediately after spawn (before the handshake wait), via local ABI-stable kernel32 FFI (CreateJobObjectW/SetInformationJobObject/AssignProcessToJobObject/CloseHandle — no new dependency, the part11 §5.2 minimal-host rule); the owned `JobHandle` drops on terminate OR the OS reaps it on host death (the close IS the kernel's kill order); an assignment failure is a loud stderr diagnostic, never a startup refusal. Source-verified only in this sandbox (no cargo — the D-4/D-5 precedent); **compile verification rides the next windows-release fire; behavioral acceptance (kill-the-host → sidecar dies) rides the owner's Windows checklist** — never marked verified without that evidence |
| D-12 | Medium (P2) — Retry cannot recover a dead backend | `StartupGate.tsx` Retry re-acquired the stale endpoint over IPC; the Rust child was never respawned (no restart IPC command existed — commands.rs had exactly one, `backend_endpoint`), so after a post-startup backend crash every retry just re-probed the dead port and the only real recovery was an app relaunch | **FIXED (source; compile rides next release fire)** — part22 §7.3 | 370 (found) / 395 (fixed) | part20 §6 full-read found it; the r395 fix (part22 Stage B), end to end: (1) Rust — the new `backend_restart` IPC command (commands.rs) over `backend_manager::restart` (terminate-then-spawn UNDER the supervisor lock: no instant with two sidecars, a failed respawn leaves the slot empty for the next retry — never a duplicate; single attempt per call, every restart traces to a user click — no auto-restart loops, §14.2's policy); `SharedBackend` became `Arc<Mutex<Option<BackendHandle>>>`; (2) TS — `restartBackend` (services/api/startup.ts) invokes the bridge and re-runs the §14.1 steps 10-12 tail (`wireAndVerify`, shared with `initializeBackend`) against the FRESH handshake; the gate's Retry runs it (StartupGate.tsx). Regression: 5 new vitest legs (the respawn-lane pin, the never-stale-reacquire pin, the honest failed-restart card, the bridge success/failure/dead-respawned-backend trio) + the Python drift guard `tests/test_frontend_startup.py::test_the_d12_restart_lane_is_wired` + the two-bridge surface pin in `test_windows_pipeline.py` — vitest 674/674, tsc 0. The Rust side is source-verified only (no cargo here — the D-4/D-5 precedent); **compile verification rides the next windows-release fire; behavioral acceptance (crash the backend post-startup → Retry recovers) rides the owner's Windows checklist** |
| D-13 | Low (P3) — dead frontend service methods | Four typed service methods are exported but never called by any page/component/test: `unsupervisedApi.methods` (services/ml/unsupervised.ts:335), `reinforceApi.methods` (:384), `reinforceApi.evaluate` (:417), `generativeApi.priorView` (services/generative/client.ts:271) — part20 §4's "unused frontend functionality" class | **DOCUMENTED (kept)** | 370 | BACKEND_FRONTEND_TRACEABILITY.md §2: decision per part20 §12 minimal-change — kept as typed-surface parity for the API-only lanes (thin wrappers, no runtime consumer, no test consumer); removal buys nothing; revisit if the corresponding GUI lanes are built |
| D-14 | Low (P3) — traceability-matrix census drift | The ROUND368 matrix reports 148 operations and prose "nine" GUI-unconsumed routes while its own table enumerates 10; the true census is **149 operations / 142 paths** (148 + the uncounted `HEAD /api/v1/artifacts/{artifact_id}/download`, routes/artifacts.py:328) | **FIXED (doc)** | 370 | BACKEND_FRONTEND_TRACEABILITY.md §1 carries the corrected census (re-derived from contracts/openapi.json this round: 54 GET / 89 POST / 4 DELETE / 1 PUT / 1 HEAD); the ROUND368 matrix stands as the historical 148-row artifact |
| D-15 | Medium (P2) — shipped installers lag main (finding B) | Release v1.2.243 was built from tag 902dd89b while main is now 16 commits / 172 files ahead (38 backend, 3 frontend — the r368 F-1/F-3 UI fixes — plus the r370 test/metadata fixes): the shipped EXE/MSI do not contain those fixes (part20 §7.1's "source changes made after the installer was built") | **CLOSED (r371)** | 370 (revalidated) → 372 (row conversion) | WINDOWS_EXE_MSI_AUDIT.md §2: internally consistent (manifest==tag==VERSION) but stale; the r371 release cycle closed the gap — **v1.2.244 published 2026-11-27T18:23:04Z from the r371 build ladder (attempt 4, run 46043111328, commit 5a48d6cf) with the install-smoke run 46049348450 green (15/15 incl. the 1.2.243→1.2.244 upgrade leg)** — the D-15 CLOSE was triple-recorded in the CHANGELOG/RELEASE_READINESS/TEST_EXECUTION_REPORT of r371 but this standing register row was never converted; the r372 revalidation (ROUND372_PREVIOUS_TASK_REVALIDATION.md, row 14) caught the stale row and this is that conversion |

## Register conventions

- **FIXED** requires: the source change + the focused regression
  tests executed green + the unchanged lanes re-pinned (no auth
  bypass, no Host-policy weakening, lookalikes still rejected).
- **FIXED (source; compile-blocked)** means the change is in the
  tree with its tests written but the toolchain to compile/run them
  does not exist in this sandbox — the row converts to plain FIXED
  only after the first real `cargo test` pass. Never marked passed
  before then (§16.14).
- **OPEN** rows carry their next action; nothing silently closes.
- New findings append as D-N+1 with the discovery round named.

— seeded round 327 (the 119th recorded run); supersedes the
D-1…D-5 table inside `PART14_PHASE1_AUDIT.md` (which stands as the
Phase-1 historical record per the §2.4 historical-records rule).
D-6 closed round 339 (the 131st recorded run — part15 §4.2's
headline recheck; the register's first part15-era row conversion).
D-7 closed round 340 (the 132nd recorded run — the rollback-recovery
gate re-pin caught the ordinal-blind ledger guard; the register's
first r340-era row).
D-8 closed round 341 (the 133rd recorded run — the IMPROVEMENT_ROADMAP's
own #2 sandbox lane: the D-6 frontend client half, found by the
fail-first lane the roadmap named; 6 red pre-fix, 126/126 post).
D-9..D-15 seeded round 370 (the 162nd recorded run — MASTER_PROMPT
part20's full repository audit): D-9 (the failing CI chemistry lane —
part20 Known-Finding A — fixed with the lane re-run 499 green) and
D-10 (the Cargo.toml version-carrier skew — fixed) closed in-round;
D-11/D-12 (the two Tauri lifecycle findings from the part20 §6 full-read:
orphan-on-host-crash + retry-without-respawn) stay OPEN compile-blocked
per the D-4/D-5 precedent (no cargo in this sandbox — never marked fixed);
D-13/D-14 are the documented P3 rows (dead service methods kept as
typed-surface parity; the corrected 149-operation census in
BACKEND_FRONTEND_TRACEABILITY.md); D-15 (part20 Known-Finding B: the
shipped installers lag main by the post-tag delta) stays OPEN
release-gated — no release published or asset overwritten without the
owner's authorization.

Round 372 (the 166th recorded run — MASTER_PROMPT part21): **no new
defects seeded** — the part21 implementation round closed green on
every gate (the shared ML/DL evaluation layer, its 19 new tests, the
full regressions). One register transition + one lane state recorded:

- **D-15 CLOSED (row conversion, evidence above)** — the r371 cycle
  had closed the defect; the standing row said OPEN (release-gated)
  until this round's revalidation caught it. The post-v1.2.244 main
  delta (r372 housekeeping + the part21 work) is the normal
  between-release drift, NOT a D-15 regression: D-15's finding was
  the STALE installers vs main at audit time; the next release cycle
  (the standing owner-gated ladder) carries the delta as before.
- **The ZAP penetration lane (run 46038496882) is STILL in-limbo**:
  `in_progress` / no conclusion, last API update 2026-11-27T17:01:51Z
  (~12h stale at the r372 revalidation's reading; the ephemeral target
  expired mid-scan). NOT counted green, NOT closed — the local 67-test
  penetration API suite stays the in-sandbox green lane; the remote
  ZAP re-run rides the standing Monday 2026-11-30 deep-scan slot.
- D-11/D-12 unchanged (compile-blocked, cargo absent); signing
  certificate-gated; clean-machine validation owner-side.

Round 395 (the 188th recorded run — MASTER_PROMPT part22 opens, Stage
A + Stage B): the part22 §2 investigation targets re-verified against
the live tree before any fix — D-11/D-12 confirmed exactly as the
part20 §6 full-read left them (the exit-only termination; the
single-command IPC surface), then **both fixed in-round** (the rows
above carry the full evidence; the honest intermediate status —
source + frontend regression + drift guards green, the Rust compile
rides the next windows-release fire, behavioral acceptance rides the
owner's Windows checklist). D-13 re-verified UNCHANGED: the four
typed service methods (`unsupervisedApi.methods`,
`reinforceApi.methods`, `reinforceApi.evaluate`,
`generativeApi.priorView`) remain uncalled outside their definition
files — the DOCUMENTED (kept) classification holds. No new defects
seeded this round.

## Round 406 addendum — the lint disposition (the r405 carry-over) + Stage E

**D-14 (carried from r405, dispositioned):** the root `eslint` flags 17
`react-hooks/set-state-in-effect` errors — 7 in the evaluation/training
chart family (verified UNTOUCHED by Stage D: empty diff vs `06ae2973`)
+ 10 in the page files' long-standing async-load effects (the house
pattern since part11). Root cause: the reaper's lockfile damage forced
the `bun install` to re-resolve `eslint-plugin-react-hooks` within its
range, activating the newer compiler-era rule; the r404 "root eslint
clean" ran under the pre-reaper resolution. NOT Stage-D/E regressions.
Disposition this round: the plugin pinned to the pre-reaper resolution
in the root `package.json` so the rule set is stable; the refactor of
the 17 sites queues as a future improvement (P3). The Stage-E files'
own gates: tsc 0 + vitest 796/796 (no frontend changes this round).

No new defects seeded by Stage E (the ECC manifest + routing suites
green at import; the census classes all dispositioned).

---

> **r411 reconciliation note (2026-12-02, part25 Phase 0):** D-4/D-5's
> "compile-blocked" status is superseded — the release ladder compiled
> and tested the Rust host green on windows-2022 (runs `46811710943` /
> `46819855953`; the RELEASE_BLOCKERS r408 B-1 clearing). No open defect
> rows remain in this register; new defects register per part25's phase
> program with fail-first evidence.

> **r424 reconciliation note (2026-12-06, part25 Phase 19):** no open
> defect rows remain (the r411 state holds). The part25 program
> (Phases 0–19, rounds r411–r424) seeded zero new register rows — every
> phase landed with fail-first tests and its own results doc. The
> r424 connection audit (`BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md`)
> swept all 230 live operations one by one: zero contract gaps, zero
> frontend orphans, 13 classified backend-only lanes (no defects —
> each carries its honest reason). Current truth: this register + the
> R01–R25 matrix in `ROUND_411_FINAL_AUDIT_SUMMARY.md`.

> **r714 addendum (2026-12-18, part24 residue record):** two part24
> follow-up lanes stay OPEN and queued — recorded here so the QA ledger
> carries them beside the defect rows:
>
> | Lane | Status | Evidence | Next action |
> | --- | --- | --- | --- |
> | part24 taxonomy/AWaRe verification sync | **OPEN (queued)** | `src/pharmaml/amr/__init__.py` (`taxonomy`: "seed catalog with AWaRe provenance; sync lane queued"), `amr/antibiotics.py` | owner-managed sync lane with checksummed provenance; no fabricated data |
> | part24 AMR PDF report lane | **OPEN (queued)** | `src/pharmaml/amr/__init__.py` (`reports_export`: "manifest + sha256 exports; PDF report lane queued (rides the artifact pipeline)") | rides the artifact pipeline |
>
> Both were named in `PART24_BASELINE_AND_BATCH_REPORT.md` (honest
> residue) and remain unshipped as of this record. No defect row is
> seeded: the licensed breakpoint tables, CARD/RGI and FASTQ lanes
> keep their documented NOT-SHIPPED/queued status.

> **r722 addendum (2026-12-19, parts 1–28 gap closure):** the two
> part24 lanes above are **CLOSED**: `amr/aware_sync.py` ships the
> offline WHO AWaRe verification sync (seed immutable, conflicts
> reported, `apply_aware_sync` returns a new catalog with the source
> version recorded), and `amr/report.py` + the export route ship the
> artifact-registered AMR PDF report with the Reports-stage download
> action. The G-8 full-app keyboard audit is closed at source with
> the guard test `keyboardAccessibilityAudit.test.ts` and the record
> `KEYBOARD_ACCESSIBILITY_AUDIT.md`; G-7/G-9 were already connected at
> r426. Part27 REQ-16 ships the scoped `viz/paper.mplstyle` + helper.
> See `PART24_RESIDUE_CLOSURE_R722.md`. Remaining items are owner-side
> or by-design (licensed tables, CARD/RGI, FASTQ, signing, GPU, Figma,
> packaged-Windows checks, live browser keyboard walk) — never claimed
> as passed here.

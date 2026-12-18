# COMPREHENSIVE REPOSITORY AUDIT — part15 §13 deliverable #1

The part15 Phase-One verification matrix and reconciliation record.
Audited commit: **`0132d409`** (main == origin/main, the r339 evidence
terminal), audited round **r340** (the 132nd recorded run); the state
rows re-established live and the matrix evidence re-dated through
**r345** (the 137th recorded run — the part16 second round over the
clean-arrival `969f7926` tree: the Phase-5 demo-data lane delivered,
no rollback wave this round; the part16 layer is
`docs/QA/COMPREHENSIVE_CURRENT_STATE_AUDIT.md`, this document stays
the part15 §13 record). Statuses use
the part15 §3.2 vocabulary; a source-only implementation is never marked
VERIFIED COMPLETE without executed evidence.

## 1. Repository state (§3.1, re-established live this round — r346)

| Item | Value | Evidence |
| --- | --- | --- |
| Default branch | `main` (public repo) | live API poll, authenticated |
| HEAD | `0e92d790` == origin/main (the r345 evidence terminal; the r346 payload rides this round) | fetch via the askpass credential lane |
| Recent commits | r345 payload `d31a469a` → the CI-fix rider `13d19ca8` → the r345 evidence `0e92d790` | git log |
| CI at HEAD | 19/19 check-runs all `completed/success` (closed GREEN at r345; re-verified r346 pre-push) | authenticated API, check-runs endpoint |
| Release tag | `v1.2.240`, published (draft:false), five assets intact | r337 live verification + standing ruling |
| Version declarations | 1.2.240 across all nine carriers + the new frontend `lib/version.ts` (the r346 diagnostics carrier, drift-guarded into the lockstep) | `test_documentation_consistency.py` 12/12 green + `test_frontend_settings.py` 13/13 (the lockstep row) |
| Uncommitted changes | none at the audited SHA (the r346 payload = the ledger's own committed set) | `git status` clean post-reset |
| Rollback recovered | **the EIGHTH wave** — the deepest class again (the r343/r344 precedent): the history at the r186 machinery checkpoint `2eb0ede` + an unlogged UUID commit on top, origin detached, the PAT credential gone, the venv gutted, BOTH node_modules trees hit, ECC wiped at BOTH legs (the clone + the harness), both zip mirrors (root dist-archive + the offsite) gone; the counter SURVIVED at 137/r345 — the r322 playbook in full (the recovery-snap `8524245e` captured pre-reset, 20 ghosts swept, the strays restored, the venv repaired foreground, ECC reinstalled GREEN, the mirrors re-seeded 18/18 at the `0fadb6e5` six-home parity) | worklog R346 |

## 2. Previous-work verification matrix (§3.2)

| Task | Previously reported | Current source status | Test evidence | Actual status |
| --- | --- | --- | --- | --- |
| Backend implementation (FastAPI sidecar) | complete | 27 route modules, 114 path operations, factory + lifecycle + middleware present | `tests/api` full suite exit 0 (r342: 461+1 skip of 462, 117.495 s); quick chunk 108/108 + collection 8,602/472 re-pinned fresh (r343); the backend perf lanes measured through the app's own instruments (r342 — see PERFORMANCE_BASELINES) | VERIFIED COMPLETE |
| Frontend implementation (React/Tauri) | complete | React 19 + TS + Vite + Tailwind + Radix stack per §2 constraints | tsc clean, vitest 126/126 (re-run fresh at r343 — the node_modules rebuilt after the rollback wipe); browser-E2E lanes r337–r343 | VERIFIED COMPLETE (source+test surface; packaged-app legs below) |
| Tauri integration | complete (source) | `src-tauri/` conf + backend_manager.rs | D-4/D-5 unit tests written; cargo compile/test BLOCKED in sandbox | SOURCE IMPLEMENTED — EXECUTION BLOCKED |
| REST API | complete | contract 109 paths / 71 schemas (r324 export, CI-guarded) | contract drift guards + full `tests/api` exit 0 | VERIFIED COMPLETE |
| WebSocket (events route) | token-auth only (D-6 open) | pre-accept Origin/Referer guard (close 4403 untrusted, valid token included); the client lane now terminal-codes 4401/4403 (D-8, r341) | `tests/api/test_ws_origin.py` 12/12 (r339, FAIL-FIRST) + the client D-6 lane 6 vitest legs + the banner surfacing (r341, FAIL-FIRST: 6 red pre-fix) | VERIFIED COMPLETE (backend + client lanes) |
| SQLite | complete | schema + migrations + WAL handling in `persistence/` | persistence suites green in the api lane (isolated-temp-DB discipline) | VERIFIED COMPLETE |
| FileVault | complete | artifact registry + integrity validation | persistence/api lanes | VERIFIED COMPLETE |
| Scientific workspaces (9) | complete | the 20-stage §11.2 chain across the nine workspaces | 8,602-test collection; scientific suites in the ten-chunk gate (r325 pin, 8,555 at ship) | VERIFIED COMPLETE |
| Rust handshake | D-4/D-5 fixed (source) | `validate_handshake` + `redacted_parse_failure` with 11 `#[cfg(test)]` cases | cargo fmt/clippy/test BLOCKED (no Rust toolchain); `scripts/windows/test-rust.ps1` delivered | SOURCE IMPLEMENTED — EXECUTION BLOCKED |
| Security (origin/token/CORS/FS) | D-1..D-3 fixed | trusted-origin policy + scoped CORS + startup classification + WS origin guard | `test_trusted_origins.py` 34 legs (r335 pin), `test_ws_origin.py` 12/12, security suites in CI | VERIFIED COMPLETE |
| Automated tests | 8,555 shipped | live collection 8,602 / 0 errors / 472 files (r343, fresh) | collection + quick chunk re-pinned this round | VERIFIED COMPLETE (the shipped pin 8,555 = the frozen v1.2.240 release; live tree honestly exceeds it by 47 — see §4) |
| Browser E2E | web-console lanes green | agent-browser passes r337–r343 | zero page/console errors, pins + footer geometry (3967 desktop / 7882 mobile, zero 390×844 overflow; the live walk re-trued 1,752/570,433/8,555 at r343) | VERIFIED COMPLETE (console surface; desktop-app E2E rides Windows) |
| Windows installers | v1.2.240 shipped | EXE 558,022,042 B + MSI 710,553,078 B + SHA256SUMS + manifest + SBOM | ninth smoke dispatch 45086526069 green end-to-end (16 steps, r336/r337 verified) | VERIFIED COMPLETE (published artifacts; the E/F clean-machine gates below) |
| Offline operation | local-first | no network deps in the shipped app; the scientific stack offline | CI offline lanes; local-first audit (part13 §8) | VERIFIED COMPLETE |
| Documentation | §21 twelve-deliverable set | docs/QA set now completed by the SS13 additions + the r341–r342 truthing | `test_documentation_consistency.py` **12/12** (the r341 record correction applied here: the r340-era "13/13" was a ledger-sentence overcount, not a lost test — the suite has carried 12 test methods since its r324 creation) | VERIFIED COMPLETE |

## 3. Stale/contradictory documentation reconciliation (§3.3)

- **Version numbers agree**: the nine-carrier lockstep (VERSION, pyproject,
  `pharmaml.__version__`, frontend package.json, tauri.conf.json, windows
  version_info, CHANGELOG lead, FEATURES freeze stamp, web TS carrier) is
  machine-checked green at 1.2.240.
- **Test counts agree with collection**: the live collection is
  **8,602 / 0 errors / 472 files**; the shipped footer pin 8,555 describes
  the frozen v1.2.240 release archive, not the live tree — the two-lane
  convention is documented at `src/lib/toolkit-stats.ts` (SHIPPED_* pins)
  and this audit. No contradiction: the live number is stated here.
- **Workspace counts agree**: nine workspaces; the §11.2 stage chain is 20
  stages (the stage count is a within-workspace property, not a
  workspace-count drift).
- **API route counts agree**: 114 path operations across 27 route modules;
  the exported OpenAPI contract carries 109 unique paths / 71 schemas
  (multiple methods share paths) — CI-guarded against drift.
- **Release documentation reflects the actual artifacts**: v1.2.240's five
  assets verified byte-level in r337 (digests in SHA256SUMS + manifest);
  the byte-frozen ruling (r334) stands — no re-ship without approval.
- **Known-defect statuses accurate**: DEFECT_REGISTER rows D-1..D-8 all
  FIXED with named evidence (D-4/D-5 carry their compile-blocked class
  honestly; D-7 found r340, D-8 found r341 — see the register).
- **Historical vs current reports distinguished**: PART14_PHASE1_AUDIT.md
  and the part14-era checklist sections stand as historical records; this
  part15 set is the current-state layer.

## 4. Findings this audit

1. **D-7 (found + fixed r340)**: the ledger-agreement guard's entry regex
   was ordinal-suffix-blind (`\d+th`), silently skipping the R339 entry
   ("the 131**st** recorded run") and comparing stale R338 against the
   counter. Minimal fix: the `(?:st|nd|rd|th)` suffix alternation; the
   failing guard was its own reproduction; suite 12/12 green post-fix
   (the "13/13" in the r340-era sentence was an overcount — the r341
   record correction).
2. The sandbox reaper now wipes `node_modules` between tool-call windows
   (root web + nested frontend) — a documented environmental class, not a
   repo defect; the per-call restore drill is recorded in the worklog.
3. No other new defects: the reconciliation read PROJECT_STATUS,
  DEFECT_REGISTER, SECURITY_TEST_REPORT, PART14_PHASE1_AUDIT, the worklog
  R340 entry and the counter before any work; every r340 claim re-verified
  true (CI 19/19 at `8a14c06b`, the gates re-run live).
4. **The r342 full-tree lint sweep (found + fixed, no functional bug
   class)**: `ruff check .` beyond the CI scope (`src/pharmaml` was clean
   throughout) surfaced the r340 permission-bit class recurring (15 files,
   realigned to the git index modes) + 7 pre-existing code findings in
   two out-of-scope dev scripts (`packaging/windows/packaging_validation.py`,
   `scripts/build_capability_map.py`) — all fixed minimally with no
   semantic change; py_compile both; ruff clean over the full tree AND
   the CI scope post-fix. The root console's own lint gate caught the
   round's first CJS cut (`no-require-imports`) — re-landed ESM, clean.
5. **The r342 perf-baseline refresh** (roadmap #4): the release-era rows
   re-measured + the new backend lanes (startup/health-latency/idle-RSS/
   graceful-shutdown) measured through the app's own instruments — see
   PERFORMANCE_BASELINES.md; wall-clock drift vs the r331 pins honestly
   load-labeled.

— audited round 342 (the 134th recorded run; trued r341);
the SS13 companion docs: BACKEND_AUDIT, FRONTEND_AUDIT, SECURITY_AUDIT,
TEST_EXECUTION_REPORT (the r344 executed table), MANUAL_TEST_CHECKLIST (part15 extension),
WINDOWS_VALIDATION_GUIDE, RELEASE_BLOCKERS, IMPROVEMENT_ROADMAP
(the part16 campaign queue), PERFORMANCE_BASELINES (the r342 refresh),
COMPREHENSIVE_CURRENT_STATE_AUDIT (the part16 Phase-0 layer, r344).

---

## 5. The part22 continuation — round 395 (the persistent execution ledger)

**MASTER_PROMPT part22** (uploaded `upload/MASTER_PROMPT part22.txt`,
2026-11-30): the comprehensive audit + backend-frontend traceability +
defect remediation + repository reorganization directive. The part15
§13 record above stands as history; this section is part22's execution
ledger, maintained per part22's Final Instruction ("a persistent
execution ledger so work can resume without repeating completed
phases"). Round 395 = the 188th recorded run.

### 5.1 Phase 1 verified state (Stage A — read-only, revalidated live)

| Item | Value | Evidence |
| --- | --- | --- |
| HEAD at round open | `fb429a70` == origin/main (the r394 release close-out; matches part22 §2's "previously observed HEAD") | fetch + rev-parse via the askpass credential lane |
| Rollback recovered | the local store sat at the r186-era tip `2eb0ede` (682 commits behind), origin refs + remote config wiped — the standing reset-to-durable-tip recovery (worklog R395) | git log / fetch |
| Latest release | `v1.2.265` published 2026-11-30T03:42:49Z, all five assets live: EXE 559,156,848 B (sha256 687364a4…), MSI 711,724,534 B (sha256 f482a743…), RELEASE_MANIFEST.json, sbom.cdx.json, SHA256SUMS.txt | live GitHub API poll, authenticated |
| Roadmap | WORKFLOW_ENHANCEMENT_ROADMAP complete — 42/42 rows Implemented (r394) | roadmap doc + worklog R394 |
| The five-fire release sequence (part22 Phase 11 target) | verified against the worklog record: (1) r392-era guard staleness, (2) the engines' first Windows exercise (the bash-shim vina + the Linux-only 422), (3) the contract-description drift, (4) the tauri 2.13 MSRV wall, (5) the 25-step green | worklog R394 close-out; CI runs 46331307144 / 46334951780 / 46338787831 / 46343121941 |
| Recurrence analysis (part22 §14: "can the same failures recur?") | fires 1-3 were caught BY the pipeline (the gates did their job — root causes fixed: the cross-platform shim pair, the host-aware boundary, the contract re-export discipline); fire 4 CAN recur: **no Cargo.lock is committed, so every release resolves fresh — a new tauri/tao/muda release with a higher MSRV breaks the pinned rustc again** (r394 trued RUST_TOOLCHAIN to 1.92.0; the durable fix is a committed Cargo.lock or an exact tauri version pin — recorded as the standing recommendation, not implemented this round: generating a trustworthy lockfile needs a cargo environment this sandbox lacks) | Cargo.toml + the release workflow's resolution step |
| CI at HEAD | the component-test lane flakiness stands as the recorded honest remainer (rotating timeouts on loaded shared runners, full suite green locally 669→674 this round); the release workflow runs its own frontend gates and is unaffected | worklog R394 + this round's local gates |

### 5.2 Stage B executed this round (the D-11/D-12 remediation)

The part22 §2 investigation targets re-verified against the live tree
before any fix, then both confirmed defects fixed end to end:

* **D-11 (orphaned sidecar on host crash)** — FIXED at source: the
  `job_object` module in `src-tauri/src/backend_manager.rs`
  (`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` assigned immediately after
  spawn, local ABI-stable kernel32 FFI, no new dependency). Rust
  compile verification rides the next windows-release fire (no cargo
  in this sandbox — the D-4/D-5 precedent, honestly recorded);
  behavioral acceptance rides the owner's Windows checklist.
* **D-12 (Retry cannot recover a dead backend)** — FIXED end to end:
  the `backend_restart` IPC command (terminate-then-spawn under the
  supervisor lock — never a duplicate, never an auto-restart loop) +
  the `restartBackend` frontend bridge + the StartupGate Retry
  running it. Frontend regression green: **vitest 674/674 over 98
  files** (5 new D-12 legs), **tsc 0 errors**; the Python drift
  guards green (`test_frontend_startup.py` 9/9 with the new lane pin,
  `test_windows_pipeline.py` with the two-bridge surface).
* **D-13 (dead frontend service methods)** — re-verified UNCHANGED
  (the four methods remain uncalled outside their definition files);
  the DOCUMENTED (kept) classification holds.

### 5.3 Phases completed vs pending (the resume map)

| Phase | Status |
| --- | --- |
| Phase 1 (state + historical verification) | **DONE this round** (§5.1; the v1.2.265 release + roadmap + five-fire sequence verified live) |
| Phase 2 (backend source audit) | **PARTIALLY INHERITED** — the part20 §6 full-read and the part15 §13 matrix stand as the layer records; part22's function-by-function pass rides the next rounds |
| Phase 3 (traceability) | **PARTIALLY INHERITED** — BACKEND_FRONTEND_TRACEABILITY.md (the corrected 149-operation census) + CAPABILITY_INTEGRATION_MATRIX.md; the part22 re-derivation rides the next rounds |
| Phase 4 (defect discovery/remediation) | **Stage B DONE for the named targets** (D-11/D-12/D-13, §5.2); the full Python/React/Rust/security sweep rides the next rounds |
| Phase 5 (repository organization) | **THE INVENTORY DELIVERED (r396) + STAGE D BATCHES 1-2 LANDED (r398-r399)** — `docs/ARCHITECTURE/REPOSITORY_FILE_INVENTORY.md` (§8.1 per-file census, regenerated per batch; r399 post-batch: 3,481 tracked files, §8.5 census = 13 intentional + 50 reviewable groups with named dispositions, §8.7 gate checklist; generator `scratch/scripts/build_file_inventory_r399.py`, reproducible). `REPOSITORY_STRUCTURE.md` (r395) is the navigation layer. **Batch 1 (r398): the G-5 mirror removal** — the 118-file `scratch/ml-codes-extract/` dev-time mirror (batch record + pins in place). **Batch 2 (r399): the WIP-snapshot removal** — the 95-file `scratch/r315-wip/` superseded r315 pre-reset backup removed after the §8.4 sweep + the git-history recoverability preflight (every file a tracked blob at the pre-removal commit `ed6b3bbd`, byte-for-byte restorable; batch record in `docs/QA/REPOSITORY_REORGANIZATION_REPORT.md`; the hygiene pins extended to 4 guards). **Batch 3 (r400): the evidence-screenshot consolidation** — the 8-group class resolved (10 byte-identical round-artifact twins retired, one canonical copy per group; census 3,459 tracked / 42 reviewable, the class at 0 groups; batch record + pins in place). The remaining batches (reference PDFs, residual scratch content) ride future rounds |
| Phase 6 (documentation reconciliation) | **STARTED** — PROJECT_AUDIT_PROGRESS.md labeled historical with current-doc pointers; the CAPABILITY_INTEGRATION_MATRIX r395 addendum; DEFECT_REGISTER r395 rows; full metric recomputation rides the ship ritual each round |
| Phase 7 (feature-gap report) | **DONE (r396)** — `docs/QA/FEATURE_GAP_AND_IMPROVEMENT_REPORT.md`: the covered-ground table (evidence-pointed) + the nine-gap register (G-1..G-9, P0–P3, blocked items named as such; no open P0 code defects). **G-4 (the top implementable item) IMPLEMENTED r397** — see §5.6 |
| Phases 8-12 | PENDING in part (references ride per-adoption; the test strategy + Windows verification + workflow-maintenance layers continue riding the standing gates/rituals; **Phase 11's CI-reliability layer: the G-4 fix landed r397 AND the hosted proof landed** — the r397-addendum push `ecf6df5d` verified live r398: CI run 46442980081 success, all 19 check-runs green including the Studio frontend lane under the new headroom + the GitHub page job post carrier-fix; Stage D's remaining move batches + the reorganization/final reports ride future rounds) |

### 5.4 Environmental blockers (recorded honestly, part22 §Final)

No cargo/rustc in this sandbox (the Rust fixes are source-verified
only — compile rides the windows-release runner); no Windows machine
(clean-machine acceptance stays owner-side, the standing blocker);
installer signing stays certificate-gated; the ZAP deep scan stays on
its Monday slot. No release fired in r395 through r399 (part22 §Stage F:
"Do not create a new release unless separately authorized").

### 5.5 Round 396 record (the 189th run — Phase 5 inventory + Phase 7 report)

Opened on the standing rollback recovery (the local store at the
r186-era tip again, 683 behind; the PAT re-recovered + validated, the
remote re-added, the fetch clean, the lossless mixed reset — the
worktree measured ZERO tracked modifications vs the r395 terminal
`43d0a716` — the 23 resurrection ghosts swept, the offsite rebuilt at
13, the venv repaired foreground, the dev daemon standing). Delivered:
the §8.1 inventory + the §8.5 duplicate census + the §8.7 checklist
(`REPOSITORY_FILE_INVENTORY.md` — 3,674 files, generated, reproducible
via `scratch/scripts/build_file_inventory_r396.py`) and the Phase-7 gap report
(`FEATURE_GAP_AND_IMPROVEMENT_REPORT.md` — the covered-ground table +
the nine-gap register G-1..G-9). No file moves performed (the §8.4
ordering: classification precedes batches). The full round narrative
lives in the worklog R396 entry.

### 5.6 Round 397 record (the 190th run — the G-4 CI-reliability fix, Phase 11)

Opened on the standing rollback recovery again (the local store at the
r186-era tip `2eb0ede`, 683 behind the durable `origin/main` = the r396
terminal `1acf9aff`; the PAT re-recovered + validated via
`scratch/scripts/pat_recover_r365.py` — never printed, 600-mode; the token-free
remote re-added; the fetch clean; the lossless mixed reset — the
worktree ZERO tracked modifications; the 26 resurrection ghosts swept
— the straggler zips across the homes + the corrupted nested
`.github/workflows/ci.yml` husk + the round-304-retired playground
pair; one mid-sweep slip — an over-broad glob caught five TRACKED
zips in `download/`, restored losslessly from the index in the same
call, zero data loss; the offsite rebuilt at 14 zips — the union of
the tracked set + the untracked v1.2.266 preserved into its
offsite-backup role, sha `5383f678` matching the r395 ship record;
the venv repaired foreground, pharmaml 1.2.267 editable; the frontend
`npm ci` re-run). Delivered: **the G-4 fix** — the queued reviewed
change the r396 report named. (1) The CI component-lane invocation
carries the hosted-runner headroom
(`npm --prefix frontend test -- --testTimeout=30000
--hookTimeout=30000`) — only the hosted environment gets the slower
bound; the local lane keeps vitest's 5 s fast-fail default (the
policy documented in `frontend/vitest.config.ts`). (2) The
studio-frontend job gained its missing `timeout-minutes: 20` bound
(part22 Phase 11's timeouts checklist — the other jobs carried
bounds). (3) The static pins:
two new `checkout_only` guards in `tests/test_frontend_foundation.py`
— the lane-invocation flags with a 20,000 ms floor and the job's
10-30-minute honest band. Verification: the exact CI invocation
rehearsed locally — **674/674 green in 128 s** with the flags (the
r395/r396 baseline); the two pins green (the foundation suite 8/8);
tsc --noEmit clean; the guard suites green. **Honest limit**: the
false-red class can only be proven absent on the hosted runners — the
proof rides the next live CI runs on `main`; nothing weakened, no
test skipped, no local behavior changed. The gap report's G-4 row and
P0 assessment trued to IMPLEMENTED. The full round narrative lives in
the worklog R397 entry.

### 5.7 Round 398 record (the 191st run — the G-5 consolidation, Stage D batch 1)

Opened CLEAN (no rollback recovery this round: local main == the
durable origin/main `ecf6df5d`, the worktree zero-modification). The
G-4 hosted proof verified live first (via the API, the token in
headers only): the r397-addendum push's CI run 46442980081 —
**conclusion success, all 19 check-runs green** including the Studio
frontend lane under the new timeout headroom and the GitHub page job
(the README carrier fix verified by the live workflow). Then the
round's main work — **the G-5 batch**: the §8.4 reference sweep
(zero imports/tests/CI/build references to the mirror; scratch/ is
zip-excluded and web-walk-excluded by design) + the §8.5
content-safety preflight (`scratch/scripts/g5_preflight_r398.py`: every one
of the 118 mirror files sha256-identical to a canonical copy under
extracted/ or upload/ — zero unique content) → the removal
(`git rm -r -- scratch/ml-codes-extract`, pre-removal commit
`ecf6df5d` recorded as the lossless restore point) → the census
regenerated measurement-last (`build_file_inventory_r398.py`: 3,567
post-batch / 3,573 final-tree tracked files; reviewable groups
179 → 91; the mirror class row now
RESOLVED with the revert-warning disposition) → the batch record
(`docs/QA/REPOSITORY_REORGANIZATION_REPORT.md`, the part22 §16
deliverable, with the queued-batches map) → the regression pins
(`tests/test_repository_hygiene.py`: the mirror stays removed + the
canonical owner homes stay intact). The gap report's G-5 row and P0
assessment trued. Shipped-surface-neutral by proof: the release zips
and the web tree walk never included the mirror. The full round
narrative lives in the worklog R398 entry.

### 5.8 Round 399 record (the 192nd run — the Stage D batch-2 WIP-snapshot removal)

Opened CLEAN (local main == the durable origin/main `ed6b3bbd`, the
worktree zero-modification). The r398 push's hosted CI verdict
verified live first (via the API, the token in headers only): CI run
46456423403 — **conclusion success, all 14 workflow jobs green**
including the Studio frontend lane (the third consecutive hosted
green under the G-4 headroom) and the GitHub page job; the
penetration-test workflow verified at round close. Then the round's
main work — **Stage D batch 2, exactly as the r398 report queued
it**: the §8.4 reference sweep (zero
imports/tests/CI/build references; the only mentions are the six
historical/documentary homes, preserved verbatim) + the §8.5
git-history recoverability preflight
(`scratch/scripts/r399_preflight_batch2.py`: every one of the 95
`scratch/r315-wip/` files a tracked blob at the pre-removal commit
— index == HEAD == working tree, 0 mismatches; the batch-1
content-duplication argument honestly does not apply to a
point-in-time snapshot: 54 files still byte-identical to live
counterparts, 41 carrying r315-era content) → the removal
(`git rm -r -- scratch/r315-wip`, 95 files / 94,546 lines,
pre-removal commit `ed6b3bbd` recorded as the lossless restore
point) → the census regenerated measurement-last
(`build_file_inventory_r399.py`: 3,576 r398-terminal → 3,481
post-batch; reviewable groups 91 → 50, the "other" class 60 → 19;
the r398 narrative's "3,573" companion figure corrected — it
omitted the round's three verify screenshots) → the batch record
(`docs/QA/REPOSITORY_REORGANIZATION_REPORT.md` batch 2 + the
queued-batches map trued) → the regression pins extended
(`tests/test_repository_hygiene.py`: the snapshot stays removed +
the subject tree intact — 4 guards total). The gap report's G-5 row
→ **IMPLEMENTED (r398 + r399)** and the P0 assessment trued.
Shipped-surface-neutral by proof: the release zips and the web tree
walk never included the snapshot. The full round narrative lives in
the worklog R399 entry.


### 5.9 Round 400 record (the 193rd run — the Stage D batch-3 evidence-screenshot consolidation)

Opened on the standing rollback recovery: the local store at the
r186-era tip `2eb0ede` again (682 commits behind), the PAT
re-recovered from `upload/MASTER_PROMPT.pdf` (the 93-char two-line
splice, 600-mode credential file, never printed), the remote
re-added, the fetch clean, the lossless mixed reset (the worktree
measured ZERO tracked modifications vs the r399-addendum terminal
`62bd6136`), no arena/* refs to absorb, the venv repaired foreground
(full pinned stack verified: numpy 1.26.4 / rdkit 2026.9.1 / torch
2.14.1+cpu / pharmaml 1.2.270 / the FastAPI + Studio GUI stacks),
the dev daemon standing (GET / 200 twice in the one-call
install+start+probe window — the node_modules reaper re-ridden at
sub-minute cadence, the r398/r399 class), the zip homes restored
(root `dist-archive/` re-created with the tracked v1.2.270; the
offsite rebuilt at **24 zips** — a superset of the pre-recycle 17:
the union of the surviving homes plus the git-restorable
85/209/210/227). CI at round open: the r399-addendum push green
(run 46479769728 success); the Monday penetration-test workflow
(46456735469) still in_progress — the standing Monday slot,
recorded honestly, not blocking.

The main work — **Stage D batch 3, exactly as the queued map
classed it**: the 8-group evidence-screenshot duplicate class (the
r399 census) resolved. 16 files enumerated live by re-running the
class rule; the §8.4 reference sweep (current builders, tests, CI,
docs markdown — zero live references; the historical mentions
named); the §8.5 preflight (`scratch/scripts/r400_preflight_batch3.py`:
each of the 10 retired files sha-identical to its keep-side twin +
tracked + a tracked blob at the pre-removal commit `62bd6136`);
the removal (10 `git rm`s across 8 groups — the docs-asset
keep-side where one exists, the sibling-consistent home / base
name / terminal round otherwise; the owner's `upload/` screenshot
pair explicitly out of scope); the census regenerated
measurement-last (`build_file_inventory_r400.py`, re-run at the r400
terminal: 3,459 tracked files, 47 groups = 5 intentional + 42
reviewable, the class at 0
— and the r399 terminal honestly reconciled: the true count was
3,462, the close-out's "3,481" a mid-round index reading); the
batch record in REPOSITORY_REORGANIZATION_REPORT.md; the hygiene
pins extended to 6 guards (both directions). The v1.2.271 ship +
the pins truing ride this round's close (the worklog R400 entry
carries the full gate evidence).

## Round 406 addendum — part23 Stage E (the ECC + maintainability round)

The standing owner directive (`upload/skill.txt`: the ECC collection
stays installed, verified each round, used via routing) and part23
§8/§9 executed: the complete upstream ECC skills collection imported
verbatim at `skills/ecc/` (328 skills / 660 files, MIT, upstream-pinned
`4adeee67`, manifest-hash-guarded by `tests/test_ecc_manifest.py`);
the repository-level `AGENTS.md` (scopes, the mandatory skill workflow,
the routing table, the honest enforcement model); the curated 26-skill
Codex integration at `.agents/skills/` (real files, Windows-compatible,
hash-parity guarded) + the tested router `scripts/skill_router.py`
(`tests/test_skill_routing.py`); the census regenerated at 4,288 tracked
files with all 87 duplicate groups classed and dispositioned; and the
ten §9.3 documents trued or created (this addendum's round). No
application code touched; no file moves (the import lands in new
dedicated locations). The r405 lint disposition (17 pre-existing
`react-hooks/set-state-in-effect` findings) is recorded in the defect
register. Evidence: the worklog R406 entry + the two Stage E suites.

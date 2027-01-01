# COMPREHENSIVE CURRENT STATE AUDIT — R438 (part27 Phase 0)

The part27 ("Round 438 Engineering & UI Modernization") Phase-Zero
evidence report. Audited baseline: **main @ `5a28cfe6`** (verified
identical to `origin/main` at audit time — the r437b close-out
terminal), source version **1.2.296**, latest published release
**v1.2.296**. This round's own changes (the r438 deltas below) land
on top of that baseline; the terminal commit SHA and its Actions
verdicts are recorded in the round's worklog entry and commit
message — a report cannot carry the SHA of the commit it ships in.

## 1. Session context — the fifteenth rollback recovery

The sandbox rolled `.git` back to the round-186 snapshot (`2eb0ede`,
v1.2.106 era) while the working tree stayed at the r437b state, with
the remote unconfigured and the credential home wiped. Recovery
executed per the standing runbook: the PAT re-established to the
disk-only credential home (mode 600 + askpass shim; never printed,
never in any URL/log/commit — `upload/GitHub_token.txt` stays
`.gitignore`-quarantined, line 103), `origin` re-added clean,
fetch + mixed-reset reconciliation to `5a28cfe6`, and the rollback
debris swept: the stale pre-part25§16 `skills/microbiology-amr/
SKILL.md` restored from origin, and the round-186-era `pharma-ml-
toolkit/playground.py` + `tests/test_playground.py` + the nested
`pharma-ml-toolkit/.github/` re-retired (all three byte-identical to
the round-186 commit, which is an ancestor of main — history keeps
them; part27 Phase 1's "retired roots absent" rule holds). No
`arena/*` refs existed (remote: `main` + two dependabot branches).
The offsite zip home (`~/pharma-ml-toolkit-zips/`) was also wiped
and is rebuilt by this round's ship ritual.

## 2. Verified live GitHub evidence (queried this round, unrounded)

| Item | Evidence | Verdict |
| --- | --- | --- |
| origin/main | `5a28cfe6` == the part27 spec's named baseline; clean worktree after recovery | PASS |
| Release v1.2.296 | published 2026-12-06T23:39:24Z; assets EXE 564,788,800 B / MSI 717,318,573 B / RELEASE_MANIFEST.json 510 B / sbom.cdx.json 24,103 B / SHA256SUMS.txt 368 B | PASS |
| Tag v1.2.296 | annotated tag `ea02809e` → commit `edd4f8cf` (ancestor of main; the release run's head) | PASS |
| CI | run 47725566473 completed/success at `5a28cfe6` (2026-12-07T00:55Z) | PASS at that commit |
| Windows Release | #70 (47712877079) success at `edd4f8cf` — the v1.2.296 build | PASS |
| Windows Install Smoke | #17 (47569012037) success at `af04d44f` | PASS for the tested release path |
| Uninstaller Matrix | #19 (47590656963) success at `cdf92e6d` (the #18/#13 leg failures resolved) | PASS |
| security-scan | #5 (47648881992) success | PASS |
| penetration-test | #22 (47719590885) and #23 (47721939376) completed/**failure BY the severity gate** — `High=5 Informational=9 Low=46 suppressed=0 -> FAIL` (the honest ride-23 verdict; 30 reports archived across 10 stages over the 229-path contract) | **PARTIAL — the P1 remediation lane** |
| Pen-test ledger history | 46921860735 cancelled (at `345e82db`), 47176803009 cancelled (at `15460205`) — both NOT TESTED, superseded by rides 17–23 | recorded |
| Signing / owner desktop / real GPU | external prerequisites unchanged | BLOCKED |

## 3. Stale-document reconciliation (part27 REQ-01)

| Document | Was | Now |
| --- | --- | --- |
| `docs/QA/FINAL_AUDIT_SUMMARY.md` | Round 406 snapshot read as current | bannered **HISTORICAL/SUPERSEDED**, pointer here |
| `docs/QA/COMPREHENSIVE_CURRENT_STATE_AUDIT.md` | Round 344 snapshot (audits `8940bd42`) | bannered **HISTORICAL/SUPERSEDED**, pointer here |
| `docs/PROJECT_STATUS.md` | already self-declares historical (Round 307) | unchanged (correct) |
| `docs/QA/SECURITY_REMEDIATION_REGISTER.md` | Round 356 deliverable only | the Round 356 section preserved as history; the **Round 437b findings appended** (F-437b-01..07, every High dispositioned) |

## 4. The r438 deltas (this round's executed work)

1. **part27 Phase 3 — the Superpowers import (COMPLETE at source)**:
   all 15 upstream skill directories from `obra/superpowers` at the
   pinned commit `22f0b463e7a5e579904dd6211a520321035526f7` (v7.0.2,
   MIT) imported verbatim under `skills/superpowers/` (82 files:
   15 dirs + LICENSE + README), the deterministic
   `skills/superpowers/MANIFEST.json` (ECC convention + upstream
   pinning: URL, commit, date, per-file SHA-256), `AGENTS.md` +
   `scripts/skill_router.py` integration (all 15 skills routed
   across the ten lanes; ECC/project sets untouched), and 12 new +
   3 extended tests (52 green incl. the pre-existing ECC/zip-safety
   suites). Packaging exclusion pinned: skills never enter the
   EXE/MSI (all packaging inputs live under `pharma-ml-toolkit/`;
   the skills tree sits at the repo root outside every walk root).
2. **part27 Phase 2 (the P1 lane) — the r437b ride-23 triage,
   executed to source**: every High dispositioned with runtime
   proofs (see the register's Round 437b section): the four
   plugin-40018 SQL-injection candidates on `/chemistry/sa-score`
   are evidenced false positives (no SQL in the call graph — pinned
   by a poisoned-sqlite proof on the durable app — and the boolean
   payloads are response-equivalent); the plugin-6 path-traversal
   candidate on `/database/preferences/*` is an evidenced false
   positive (parameterized lookup only, no filesystem API —
   statically pinned) whose reflection feed (`{key!r}` echo) is
   removed; the **80 error-disclosure Lows traced to a real root
   cause** — the `zap_target.py` launcher served a shut-down
   JobManager (every job-mode request = a bare 500), fixed by the
   one-lifespan live-socket rewrite + the app-level revival lane;
   the 47 missing-nosniff Lows fixed by response middleware; the
   gate's suppression channel extended with the `uri_regex` narrow
   scoping (mixed-location alerts are never blanket-suppressed);
   two narrow, owned, expiry-bearing (2027-03-07) suppressions
   shipped. **The authenticated re-scan is NOT yet run** — the gate
   is not re-proven until its own terminal verdict; part26's R18
   lane stays PARTIAL.
3. **part26 remainder (carried)**: R18's executed dimension now has
   every High dispositioned at source (this round); the
   installed-app dimensions of R05/R06/R13/R22 remain NOT TESTED
   until reproduced on a real Windows machine (the sandbox cannot),
   and signing stays BLOCKED on the owner's certificate — exactly
   the ledger's standing honest state.

## 5. Open lanes (the defect/gap register the campaign inherits)

| Lane | State | Next |
| --- | --- | --- |
| REQ-02 severity-gate re-proof | suppressions + fixes at source; re-scan not run | the dispatched authenticated staged scan's terminal verdict (never counted green in flight) |
| REQ-15 SVG themes / REQ-16 paper style | `upload/Design System.svg` untracked and absent | **BLOCKED** on the exact source asset; no invented palettes |
| REQ-04/05/06/08..14 (workflow shell, ordering pins, intros, search, i18n, plot interaction, Performance Monitoring, settings labels) | not started this round | part27 Phases 5–7 |
| REQ-17..21 (descriptor Top-K, parallel stability, device selection, ML/DL UX) | source-level lanes from part26 R14/R15/R16 remain partial | part27 Phases 8–10 |
| REQ-24..30 (docking/MD/PK-PD depth) | R09/R13 lanes remain as part26 left them | part27 Phases 11–13 |
| REQ-31..42 (AMR depth, ownership, export, uninstall policy, shell, packaging) | R10/R12/R19/R20/R23 at source per r436/r437; installed-app dimensions NOT TESTED | part27 Phases 14–18 |
| F-356-02 CI trigger filter | RESOLVED (phantom) | part28 byte-level audit: the durable `.github/workflows/ci.yml` always read `branches: [main]`; guard `tests/test_ci_trigger_contract.py` |

## 6. Skills used this round (the router's mandatory record)

Router lanes matched: security + docs-repository. ECC skills read
and followed: `security-review`, `repo-scan`, `codebase-onboarding`,
`living-docs-governance`, `architecture-decision-records`
(`.agents/skills/` copies). Superpowers skills now routed (Phase 3):
`systematic-debugging`, `verification-before-completion` were the
operative ones for the root-cause decode and the evidence gates
above.

## 7. Verdict

Baseline reconciliation **PASS** (every claim above verified
against live GitHub API responses this round); the rollback recovery
**complete**; part27 Phase 3 **PASS at source**; part27 Phase 2
**PARTIAL at source** (all Highs dispositioned; the re-scan terminal
pending); everything else **as the register states** — no claim
here is PASS without its named evidence.

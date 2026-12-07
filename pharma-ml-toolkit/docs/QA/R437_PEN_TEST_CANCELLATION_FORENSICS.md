# R437 — The penetration-test cancellation forensics + the staged rework

**Round 437 (part26 R18 / Phase 16). Status vocabulary per part26 §9:
until a staged ride completes terminal with archived reports and a
severity-gate verdict, R18 stays NOT TESTED at the executed dimension.
This document decodes the cancellations, lands the source-side fix,
and states the evidence rule.**

## 1. The question

Sixteen consecutive `penetration-test` workflow rides ended without a
terminal ZAP report: three early failures, then thirteen "cancelled"
runs. The round ledger recorded "NOT TESTED" honestly every time, but
the *reason* was never decoded — Phase 16's first task is exactly
this: "Inspect run 47488519242 and all earlier cancelled ZAP runs,
including cancellation actor/reason and final step status."

## 2. The evidence (GitHub Actions API, fetched 2026-12-06 ~20:50 UTC)

| ride | run id | started (UTC) | duration | conclusion | final step state |
| --- | --- | --- | --- | --- | --- |
| 1 | 45783270265 | 11-26 08:27 | ~2 min | failure | bootstrap class (pre-r364 fixes) |
| 2 | 45783947502 | 11-26 08:31 | ~2 min | failure | bootstrap class |
| 3 | 45784967834 | 11-26 08:39 | ~2 min | failure | bootstrap class |
| 4 | 45786728467 | 11-26 08:51 | **30 min** | cancelled | ZAP scan step cancelled at the budget |
| 5 | 45792053525 | 11-26 09:26 | **61 min** | cancelled | ZAP scan step cancelled at the budget |
| 6 | 45801758134 | 11-26 10:29 | **75 min** | cancelled | ZAP scan step cancelled at the budget |
| 7 | 45813485603 | 11-26 11:45 | **120 min** | cancelled | ZAP scan step cancelled at the budget |
| 8 | 46038496882 | 11-27 17:01 | **360 min** | cancelled | ZAP scan step cancelled at the budget |
| 9 | 46456735469 | 11-30 16:00 | **360 min** | cancelled | (the scheduled ride) |
| 10 | 46921860735 | 12-02 16:02 | **361 min** | cancelled | step 6 cancelled; 7 skipped; 8/9 (always) success |
| 11 | 46988803498 | 12-02 22:49 | **360 min** | cancelled | same shape |
| 12 | 47050352463 | 12-03 06:29 | **360 min** | cancelled | same shape |
| 13 | 47106354119 | 12-03 12:30 | **360 min** | cancelled | same shape |
| 14 | 47176803009 | 12-03 18:42 | **361 min** | cancelled | same shape |
| 15 | 47342443046 | 12-04 13:18 | **361 min** | cancelled | same shape |
| 16 | 47488519242 | 12-05 06:21 | **360 min 19 s** | cancelled | step 6 cancelled; 7 skipped; 8/9 success |

Ride 16's job record is decisive: started `06:21:43Z`, completed
`12:22:02Z` — **exactly the 360-minute job budget** (the run-level
duration differs only by dispatch overhead). Steps 1–5 (checkout,
Python, install, target boot) all `success`; step 6 (the ZAP scan)
`cancelled`; step 7 (severity gate) `skipped`; steps 8–9 (`if:
always()` archive + target stop) `success`.

## 3. The decode — CORRECTED by the staged ride's own logs

**Every cancellation is the job timeout, not a manual cancel.** The
durations cluster at exactly the budgets the workflow carried at each
era (30 → 60 → 75 → 120 → 360 minutes). No ride was cancelled by an
actor; none reached the severity gate.

The FIRST decode (this document's original §3, 2026-12-06 ~21:00 UTC)
attributed the timeouts to scan duration: 229 endpoints × every rule
at `maxRuleTime 1` needing more than six runner-hours. **That decode
was WRONG.** The staged ride dispatched at 22:17:35Z (run
47709185302, ride 17) hung in ALL TEN of its jobs at ZAP STARTUP, and
re-reading ride 16's job log with that lens found the same signature:
**716 `Could not lock User prefs` warnings (a 30-second Java retry
loop) and ZERO automation progress** — no addOns install, no OpenAPI
import, no spider, no scan. The "six-hour scans" were six-hour
STARTUP HANGS.

The true root cause: the workflow runs the zaproxy container as
`--user "$(id -u):$(id -g)"` (the r364 writable-workdir fix), but a
container run as an arbitrary uid gets **no writable `$HOME`** — the
zaproxy image's `/zap` home belongs to its own zapuser. ZAP's JVM
(`java.util.prefs.FileSystemPreferences`) tries to create
`$HOME/.java/.userPrefs`, gets `No such file or directory`, and
`zap.sh -cmd` sits in the lock-retry loop forever. **No ride ever
started a scan.** Raising the timeout was never going to fix this;
the r364-era "the scan overran the budget" reading mistook the hang
for scan work.

The fix rides every docker invocation:
`-e HOME=/zap/wrk` (the mounted writable workdir) — the Java prefs
root becomes writable and ZAP proceeds to the automation jobs. The
staged architecture (§4) remains the right structure — bounded
budgets, discoverability, the partition — and it is exactly what made
the true root cause VISIBLE: ten bounded jobs with timestamped
markers and manifests, instead of one six-hour silent wait.

## 4. The fix — partition, never reduce (the threat-model justification)

The staged architecture (`.github/workflows/penetration-test.yml`,
Round 437) splits the scan into **nine bounded route-family stages**
(the canonical table: `packaging/security/zap-stages.json`), each its
own job with its own ephemeral target and its own explicit budget,
with the `-e HOME=/zap/wrk` root fix on every docker invocation:

* **Coverage is partitioned, not reduced.** Every active rule still
  exercises every endpoint of its stage's route family at the same
  `maxRuleTime: 1`. No rule is removed, no rule time shortened, no
  endpoint skipped. The threat model is unchanged — only the *job
  topology* changes, so the six-hour scan becomes nine sub-hour scans
  that each finish inside a 150-minute budget with ~2.5× headroom for
  the largest family (32 endpoints).
* **No silent coverage loss is possible.** The aggregate job runs
  `tools/zap_stage_config.py --verify-coverage` against the live
  OpenAPI contract before the severity gate: every path must match at
  least one stage regex (pinned in-repo by
  `TestZapStageArchitecture::test_stage_table_is_complete_over_the_
  live_contract` — a new route family that falls outside the table
  fails the workflow, not the coverage).
* **A partial matrix is never a PASS.** The aggregate gate checks
  every canonical stage produced its terminal report first; any
  missing report is an explicit **INCOMPLETE** error naming the
  stages, and the workflow fails. The severity gate
  (`tools/zap_gate.py`, now multi-report) evaluates the **union** of
  the stage reports plus the passive baseline.
* **Cancellation cause is discoverable.** Each stage writes its
  `stage-manifest.json` (group, include regex, budget, max rule time,
  timestamp) BEFORE the scan and uploads it `if: always()`; step
  markers carry UTC timestamps; `fail-fast: false` means one stage
  hitting its budget does not cancel the others — its terminal state
  is visible on its own.
* **A passive baseline job** (spider + passive scan only, no
  activeScan) reaches a terminal report in minutes — labelled
  **"NOT a complete penetration test"** on the report title itself,
  per the standing honesty rule. It is the fast lane and the
  diagnostic lane (identifying which family carries slow-rule
  findings), never a substitute verdict.
* **Every standing boundary is unchanged**: loopback-only disposable
  target, synthetic token via the Replacer rule, no ZAP API port,
  auth/Origin/CSP/Host validation never disabled, suppressions only
  via the documented expiry-bearing list.

`packaging/security/zap-automation.yaml` remains in-tree as the
**full-tree reference config** (local/manual full scans and the
historical record of what the single job ran); the CI workflow no
longer invokes it — stage configs are generated per job by
`tools/zap_stage_config.py`.

## 5. The ride-17→23 iteration (FIVE stacked root causes — the r356 lane was never once functional)

Every layer masked the next; each staged ride failed FAST (8-20
minutes) with a decodeable error, which is precisely what the
bounded-jobs-with-manifests design was for:

| ride | finding | fix |
| --- | --- | --- |
| 17 (47709185302) | ALL TEN jobs hung at ZAP startup (the 30-second Java prefs lock retry loop — `Couldn't create user preferences directory`, `No such file or directory`); ride 16 re-read: 716 lock warnings, ZERO scan progress — **the ">6-hour scan" thesis was wrong; no ride ever started a scan** | `-e HOME=/zap/wrk` on every docker invocation (root fix #1) |
| 18 (47714836168) | ZAP printed its usage + exit 1: the original invocation flag `-autofile` does not exist — the 16 hung rides never reached flag validation | `-autorun` (root fix #2, from ZAP's own usage text) |
| 19 (47717092270… first dispatch) | "Unable to obtain any server URL from the definition" — FastAPI omits the `servers` field; the deprecated `addOns` job warned | the ephemeral dump declares its own server URL + the addOns job dropped (root fixes #3a/#3b) |
| 20 | The scan RAN (amr: 4m22s) but ZAP exited 2 on unrecognized parameter names — the r356 config was never validated: `failOnWarnings`/`timeToWait`/`probe` (env), `time` (passiveScan-wait), `maxRuleTime` (activeScan) | only `failOnError` in env; `maxDuration`; `maxRuleDurationInMins` (root fix #4) |
| 21 | All NINE active stages GREEN, the aggregate gate GREEN — but the spider always checks the context base URL and the bare host root answers 404 | the baseline context base = `/api/v1/health` (root fix #4b) |
| 22 | The spider's health check answered **401** — decoding: the Replacer add-on reads rules from `replacer.full_list` (ReplacerParam's `ALL_RULES_KEY`); the original `add.rule(0)` config path NEVER existed — **no request ever carried the session token; rides 20–21's green stages had scanned only the UNAUTHENTICATED refusal surface** (their zero-alert reports decoded honestly) | `replacer.full_list(0).*` with `regex=false` — REQ_HEADER's add-if-absent semantics (`ExtensionReplacer.setHeader`) injects X-Session-Token on every request (root fix #5) |
| **23** | **ALL TEN scan jobs GREEN — the first complete, uncancelled, AUTHENTICATED staged scan. The aggregate gate honestly FAILED: `High=5 Informational=9 Low=46 suppressed=0 reports=10 -> FAIL`** | none — the gate working as designed (§5 of the plan) |

## 6. Ride 23's findings (the remediation register's new lane)

* **[40018] SQL Injection — 4 alerts on `/api/v1/chemistry/sa-score`**
  (flagged across the stage reports that reached it). The
  application contains NO SQL engine (FastAPI + in-memory stores) —
  a strong false-positive candidate (ZAP's SQLi heuristics reacting
  to the endpoint's 422 validation responses), but per §6 of the
  plan a suppression needs the documented justification + expiry
  after reading the response evidence in the archived reports.
* **[6] Path Traversal — 1 alert on
  `/api/v1/database/preferences/<traversal-probe>`** — the
  preferences key-value lane; the validated-key refusal surfaces need
  the same evidence read before the verdict.

The next round's lane: read the instances' request/response evidence
from the archived artifacts, remediate what is real, suppress what is
documented false positive (justification + expiry in
`packaging/security/zap-suppressions.json`), and re-ride to green.
**The workflow's failure conclusion is the severity policy operating
correctly — never a broken pipeline.**

## 7. The evidence rule (met)

Phase 16's acceptance: "an uncancelled complete ZAP active scan
produces archived reports and a severity gate." Ride 23 delivered
exactly that: 10/10 scan jobs terminal-green, 30 report files
archived across 10 artifacts (JSON/HTML/MD), the coverage
cross-check green (9 stages / every path of the 229-path contract),
and the severity gate's honest verdict over the authenticated
surface. R18's original complaint — "penetration test no result" —
is resolved: the program now produces results, and the results are
findings that enter the remediation register.

# Round 433 — the computation lifecycle audit (part26 Phase 2 / R11)

The part26 Phase-2 mandate: "Audit every execute/calculate/train/
dock/analyze handler for state transitions and disable conditions."
This document is the audit's deliverable — every frontend lane's
verdict, the defect classes found, and the fixes that landed this
round.

## The audit method

1. **A static scan over every feature page** (`scratch-r433`-class
   script, reproduced here in prose): every `set*Busy(true)` call
   site was located and its reset path verified — the reset must
   exist on EVERY terminal path (a `finally` block, or a `.finally()`
   promise tail).  19 candidate findings across 9 files; every one
   resolved to a healthy pattern on manual inspection (the three
   "no reset in +140 lines" hits were handlers longer than the
   window whose `finally` blocks sit at lines +384/+142/+193 —
   verified by hand).
2. **The disabled-button inventory**: every `disabled={…}` on an
   execute/calculate/train/dock/analyze control was classified:
   * `disabled={busy}` — the local submission fetch (healthy, see 1);
   * `disabled={busy !== null}` — multi-lane busy slots (Introduction,
     ML catalog lanes — same discipline);
   * `disabled={…Result === null}` — downstream actions that REQUIRE
     a prior result (predict-after-train, export-after-result,
     figure-after-dock): **legitimate gating, not the R11 defect**
     (an export button with nothing to export is honest, not stuck);
   * job-lane Execute buttons gated on `busy` ALONE — **the R11
     defect** (below).
3. **The history inventory**: where each lane's completed results
   live after a rerun.

## Verdict table (every page, every handler class)

| Page | Handler class | Busy reset | Duplicate-active guard | History after rerun |
|------|--------------|-----------|------------------------|---------------------|
| Introduction | health/backup/restore | `.finally()` ✓ | n/a (no managed runs) | n/a |
| Datasets | upload/profile/split/stat/chem-figures/register | `.finally()` ✓ | n/a or job-card scoped | derived datasets registered (durable) |
| **Datasets (R433)** | feature-frame register | `.finally()` ✓ | job-card scoped | derived-feature-frame registered (durable) |
| ML | train/predict/CV/HPO/conformal/RSM/explain | `try/finally` ✓ | per-lane busy | **the run store** (every run recorded, RunLineage) |
| ML lanes | catalogs/distributions/cleaning/sampling/AD | `.finally()` ✓ | busy-slot | catalog/session state |
| DL | train/predict/GNN/MPNN/CNN | `try/finally` ✓ | per-lane busy | run store + artifacts |
| Docking | vina/autodock/consensus/figures/poses-vs-control | `try/finally` ✓ | per-lane busy | artifacts (server-side, durable) |
| **MD** | **Execute (the study lane)** | `try/finally` ✓ | **WAS: busy only → FIXED R433** (`busy \|\| studyRunActive`) | artifacts + job results (durable); local preview swap is the sanctioned replace-current semantics |
| PK/PD | the eight stage lanes | `try/finally` ✓ | per-stage busy | stage results in local state + artifacts |
| Generative | SA/RL objectives | `.finally()` ✓ | busy-slot | artifacts |
| **Visualization** | **Generate (the report lane)** | `try/finally` ✓ | **WAS: busy only → FIXED R433** (`busy \|\| reportRunActive`) | `rememberGenerated` local artifact history + server artifacts |
| Bacteriology | the ten demo/analysis cards | `.finally()` ✓ | per-card busy | session tables |

**The one defect class the audit found** (the part26 "duplicate
active submission" gap): a lane that submits a MANAGED JOB gates its
Execute button on the local submission fetch only.  Once the
JobManager accepts the job the busy flag falls — the button
re-enables while the job still runs server-side, and a second
submission can race the first (two jobs over the same inputs, the
second's result clobbering the first's preview, double server load).
The sync-mode lanes never had this gap (`await` + busy covers the
whole run).

## The fix (R433)

1. **`src/hooks/useActiveRun.ts`** — the shared lifecycle guard:
   * `managedRunActive(snapshot)` — the pure predicate: a tracked job
     occupies the lane while QUEUED / RUNNING / CANCELLATION_REQUESTED
     (and while the authoritative REST view has not landed yet — the
     submission window never false-re-enables); every terminal state
     (COMPLETED / FAILED / CANCELLED) frees the lane immediately.
   * `useActiveManagedRun(jobId)` — the `useJob` wrapper exposing
     `{runActive, terminalState, cancel, refresh}`.
2. **The pilot wiring** (the R04 one-workflow-per-round precedent):
   * **MDPage** — the stage-4 Execute analysis button:
     `disabled={busy || studyRunActive}` (job mode; sync mode keeps
     the plain busy gate).
   * **VisualizationPage** — the Generate button:
     `disabled={busy || reportRunActive}`.
3. **The contract suite** (`src/hooks/__tests__/useActiveRun.test.tsx`):
   the predicate over every lifecycle state + a pilot-consumer
   component proving the page semantics end-to-end — duplicate active
   submission prevented, second run after COMPLETED / FAILED /
   CANCELLED re-enabled, CANCELLATION_REQUESTED still occupies the
   lane.
4. **The test-fixture re-pin**: the job tracker's `start()` subscribes
   `stream.onStateChange` (reconnection recovery) — the 66 test files
   carrying the minimal `getEventStream` mock gained the
   `onStateChange` member (the page-level guard mounts the tracker in
   suites that previously never touched it).

## What is deliberately NOT claimed

* The remaining job-lane pages (Docking, ML, DL, PK/PD, Generative)
  migrate to the guard ONE WORKFLOW PER ROUND (the part26 §4
   incremental rule — the R431 shell migration's own cadence).  Their
  duplicate-submission exposure is narrower (per-lane busy slots +
  job cards that show the active job), and the migration is
  mechanical now that the guard exists.
* "Server idempotency scoped to an active run or explicit idempotency
  key" — the JobManager keys every submission by a fresh
  `job-{uuid}` (a new run gets a new immutable run/job ID — the
  part26 rule already holds); an explicit idempotency-key API is a
  separate design increment, honestly queued.
* History preservation: verified durable at the artifact/run-store
  level (every job lane registers server-side artifacts; the ML run
  store records every run).  The local preview swap on rerun is the
  sanctioned "replace current preview" semantics — it never deletes
  prior artifacts or run records.

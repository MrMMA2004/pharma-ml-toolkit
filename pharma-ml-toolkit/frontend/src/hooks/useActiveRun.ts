/**
 * R433 (part26 Phase 2 / R11) — the computation-lifecycle guard.
 *
 * The audited defect class: a lane that submits a MANAGED JOB gates
 * its Execute button on the local submission busy-flag only.  Once
 * the JobManager accepts the job, `busy` returns to false while the
 * job itself still runs server-side — so the button re-enables and a
 * SECOND run can be submitted while the first is active (the part26
 * §"duplicate active submission" gap).  The history side of the rule
 * ("prior completed results remain in history") is carried by the
 * durable surfaces: every job-based lane registers its artifacts
 * server-side (the artifact store), and the ML lane records every
 * run in the run store — a local preview swap is the sanctioned
 * "replace current preview" semantics, never a deletion.
 *
 * This module separates `isRunning` (the local submission fetch) from
 * the tracked job's own liveness (`managedRunActive`), so a caller
 * arms its button with BOTH:
 *
 * ```tsx
 * const { snapshot, runActive } = useActiveManagedRun(studyJobId);
 * <Button disabled={busy || runActive}>…</Button>
 * ```
 *
 * A terminal state (COMPLETED / FAILED / CANCELLED) re-enables a
 * valid new run immediately — the part26 rule "a terminal state must
 * re-enable a valid new run".  `CANCELLATION_REQUESTED` still counts
 * as active (the job has not stopped yet; a resubmission during the
 * stop window would race the cancel).
 */

import { useJob, type UseJobResult } from "@/hooks/useJobTracking";
import { isTerminalJobState } from "@/services/jobs/types";
import type { TrackedJob } from "@/services/jobs/tracker";

export type { TrackedJob };

/**
 * Pure liveness predicate over a tracked-job snapshot (testable
 * without React): a job is actively occupying the lane while it is
 * queued, running, or stopping — i.e. NOT yet in a terminal state.
 * `null` (no tracked job, e.g. a sync-mode lane) is never active.
 */
export function managedRunActive(
  snapshot: TrackedJob | null,
): boolean {
  if (snapshot === null) {
    return false;
  }
  const view = snapshot.view;
  if (view === null) {
    // the authoritative REST view has not landed yet — the job was
    // submitted and is being tracked, so the lane is busy until the
    // first read proves otherwise (never a false re-enable window)
    return true;
  }
  return !isTerminalJobState(view.state);
}

/** The minimal tracked-job shape `managedRunActive` reads. */
export interface ActiveRunResult {
  /** The tracked view (null until the tracker entry exists). */
  readonly snapshot: UseJobResult["snapshot"];
  /** True while the managed run occupies the lane (see above). */
  readonly runActive: boolean;
  /** The terminal state, once reached (null while active/absent). */
  readonly terminalState: string | null;
  /** The tracked job's cancel action (delegated to useJob). */
  readonly cancel: () => Promise<void>;
  /** Force the authoritative REST read (delegated to useJob). */
  readonly refresh: () => Promise<void>;
}

/**
 * Track one managed run and expose its lifecycle-guard view.  A thin
 * extension of `useJob` — the tracker, the WS events, and the REST
 * reconciliation all ride the existing singletons; this hook adds
 * only the liveness/terminal derivations the lifecycle rule needs.
 */
export function useActiveManagedRun(jobId: string | null): ActiveRunResult {
  const { snapshot, cancel, refresh } = useJob(jobId);
  const view = snapshot?.view ?? null;
  const terminalState =
    view !== null && isTerminalJobState(view.state) ? view.state : null;
  return {
    snapshot,
    runActive: managedRunActive(snapshot),
    terminalState,
    cancel,
    refresh,
  };
}

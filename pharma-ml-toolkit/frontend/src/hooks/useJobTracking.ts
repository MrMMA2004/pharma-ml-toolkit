/**
 * The React binding for the service layer — part11 §8.2/§5.2
 * (Phase Three services, part two).
 *
 * Two hooks over the framework-free singletons, both through
 * `useSyncExternalStore` (no extra state-management dependency —
 * §8.2's "appropriate state management without unnecessary
 * abstraction"):
 *
 * * `useEventStreamState()` — the WS connection state for the shell
 *   (a reconnect banner, the offline badge, …);
 * * `useJob(jobId)` — one tracked job: the WS-driven view with the
 *   REST reconciliation the JobTracker owns (§13: REST stays the
 *   authoritative recovery path), plus its `cancel`/`refresh`
 *   actions.
 *
 * Both hooks assume the startup handshake completed (the Tauri host
 * wires `configureBackend` before the workspaces mount — §14.1);
 * before that, `getEventStream()` throws the documented configure
 * error, loudly, instead of rendering a silent fake.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { jobsApi } from "@/services/jobs/client";
import {
  getJobTracker,
  type TrackedJob,
} from "@/services/jobs/tracker";
import {
  getEventStream,
  type EventStreamStatus,
} from "@/services/websocket/client";

/** The live WS connection state (idle/connecting/open/…/closed). */
export function useEventStreamState(): EventStreamStatus {
  const stream = getEventStream();
  // The snapshot cache must be a ref: `EventStreamStatus` is an object
  // (a fresh literal per state transition), so `getSnapshot` needs a
  // stable reference between notifications — and a ref is the one
  // render-scope slot React sanctions for reassignment after render.
  const cache = useRef(stream.status);
  const [subscribe, getSnapshot] = useMemo(() => {
    const get = () => cache.current;
    const sub = (cb: () => void) => {
      const unsubscribe = stream.onStateChange((status) => {
        cache.current = status;
        cb();
      });
      // Resync from the live store on (re)subscribe — a transition that
      // lands before the passive effect attaches (the interleaving window
      // the CI flake in run 45056299925 exposed) is not lost: React's
      // post-subscribe snapshot consistency check sees the fresh value
      // and re-renders the banner to the store's true state.
      cache.current = stream.status;
      return unsubscribe;
    };
    return [sub, get] as const;
  }, [stream]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export interface UseJobResult {
  /** The tracked view (null until the tracker entry exists). */
  readonly snapshot: TrackedJob | null;
  /** POST the cooperative cancellation; the tracker follows the event. */
  readonly cancel: () => Promise<void>;
  /** Force the authoritative REST read now (§13's recovery path). */
  readonly refresh: () => Promise<void>;
}

interface TrackedJobState {
  readonly jobId: string;
  readonly snapshot: TrackedJob | null;
}

/** Track one job through its whole lifecycle (QUEUED → terminal). */
export function useJob(jobId: string | null): UseJobResult {
  // Tracker acquisition and subscription happen after commit, never while
  // rendering. A null job therefore remains safe before the Tauri startup
  // handshake, and no render-phase ref read is needed to cache the singleton.
  const [trackedState, setTrackedState] = useState<TrackedJobState | null>(
    null,
  );

  useEffect(() => {
    if (jobId === null) {
      return;
    }

    const tracker = getJobTracker();
    tracker.start();

    // track() seeds the tracker entry (and starts the authoritative REST
    // read) before subscribe() registers this callback. Subscribe before
    // publishing the initial snapshot so a fast read cannot be missed.
    const untrack = tracker.track(jobId);
    const unsubscribe = tracker.subscribe(jobId, () => {
      setTrackedState({ jobId, snapshot: tracker.snapshot(jobId) });
    });

    setTrackedState({ jobId, snapshot: tracker.snapshot(jobId) });

    return () => {
      unsubscribe();
      untrack();
    };
  }, [jobId]);

  // Do not display a previous job's snapshot for one render after jobId
  // changes; the effect will publish the new job's initial tracker state.
  const snapshot =
    jobId !== null && trackedState?.jobId === jobId
      ? trackedState.snapshot
      : null;

  const cancel = useCallback(async () => {
    if (jobId === null) {
      return;
    }
    await jobsApi.cancel(jobId);
    await getJobTracker().refresh(jobId);
  }, [jobId]);

  const refresh = useCallback(async () => {
    if (jobId === null) {
      return;
    }
    await getJobTracker().refresh(jobId);
  }, [jobId]);

  return { snapshot, cancel, refresh };
}

import { afterEach, describe, expect, it, vi } from "vitest";

import { JobTracker } from "../tracker";
import { jobsApi } from "../client";
import type { EventStreamClient } from "../../websocket/client";
import type { EventEnvelope } from "../../websocket/events";
import type { JobStatusView } from "../types";

function makeJob(): JobStatusView {
  return {
    job_id: "job-1",
    operation: "train",
    workspace: "ml",
    state: "RUNNING",
    created_at: "2026-12-27T00:00:00Z",
    started_at: "2026-12-27T00:00:01Z",
    completed_at: null,
    progress: 10,
    stage: "fit",
    configuration: {},
    cancellation: "none",
    partial_result_ready: false,
    error: null,
    result_ready: false,
  };
}

function event(
  sequence: number,
  event_type: EventEnvelope["event_type"],
  payload: Record<string, unknown> = {},
): EventEnvelope {
  return {
    event_id: `event-${sequence}`,
    sequence,
    job_id: "job-1",
    event_type,
    timestamp: "2026-12-27T00:00:02Z",
    payload,
  };
}

describe("JobTracker subscriber notifications", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not re-render job cards for high-volume telemetry or unchanged status", async () => {
    const listeners = new Set<(envelope: EventEnvelope) => void>();
    const stream = {
      subscribe: (listener: (envelope: EventEnvelope) => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      onStateChange: () => () => undefined,
    } as unknown as EventStreamClient;

    vi.spyOn(jobsApi, "status").mockResolvedValue(makeJob());
    const tracker = new JobTracker(stream, { pollMs: 60_000 });
    tracker.start();
    const untrack = tracker.track("job-1");
    const notify = vi.fn();
    const unsubscribe = tracker.subscribe("job-1", notify);

    await new Promise((resolve) => setTimeout(resolve, 0));
    notify.mockClear();

    const emit = (envelope: EventEnvelope) => {
      for (const listener of listeners) listener(envelope);
    };

    emit(event(1, "training.metrics", { epoch: 1, train_loss: 0.4 }));
    expect(notify).not.toHaveBeenCalled();
    expect(tracker.snapshot("job-1")?.lastEvent?.event_type).toBe("training.metrics");

    // Same visible progress/stage is diagnostic traffic, not a React update.
    emit(event(2, "job.progress", { progress: 10, stage: "fit" }));
    expect(notify).not.toHaveBeenCalled();

    emit(event(3, "job.progress", { progress: 25, stage: "fit" }));
    expect(notify).toHaveBeenCalledTimes(1);
    expect(tracker.snapshot("job-1")?.view?.progress).toBe(25);

    emit(event(4, "training.metrics", { epoch: 2, train_loss: 0.2 }));
    expect(notify).toHaveBeenCalledTimes(1);
    expect(tracker.snapshot("job-1")?.lastEvent?.event_type).toBe("training.metrics");

    emit(event(5, "job.completed", {}));
    expect(notify).toHaveBeenCalledTimes(2);
    expect(tracker.snapshot("job-1")?.view?.state).toBe("COMPLETED");

    tracker.stop();
    unsubscribe();
    untrack();
  });
});

describe("JobTracker poll timer lifecycle", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("starts no poll timer until a job is tracked, and stops it when the last job leaves", async () => {
    vi.useFakeTimers();
    const listeners = new Set<(envelope: EventEnvelope) => void>();
    const stream = {
      subscribe: (listener: (envelope: EventEnvelope) => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      onStateChange: () => () => undefined,
    } as unknown as EventStreamClient;
    vi.spyOn(jobsApi, "status").mockResolvedValue(makeJob());
    const tracker = new JobTracker(stream, { pollMs: 60_000 });
    const timers = tracker as unknown as { pollTimer: unknown };
    tracker.start();
    expect(timers.pollTimer).toBeNull();
    const untrack = tracker.track("job-1");
    await Promise.resolve();
    expect(timers.pollTimer).not.toBeNull();
    untrack();
    expect(timers.pollTimer).toBeNull();
    tracker.stop();
  });
});

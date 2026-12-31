import { act, renderHook } from "@testing-library/react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useJob } from "../useJobTracking";

const trackerMocks = vi.hoisted(() => {
  let latestSnapshot: unknown = null;
  const callbacks = new Set<() => void>();
  const tracker = {
    start: vi.fn(),
    track: vi.fn(() => vi.fn()),
    subscribe: vi.fn((_jobId: string, callback: () => void) => {
      callbacks.add(callback);
      return () => callbacks.delete(callback);
    }),
    snapshot: vi.fn(() => latestSnapshot),
    refresh: vi.fn(async () => undefined),
  };

  return {
    callbacks,
    tracker,
    getJobTracker: vi.fn(() => tracker),
    setSnapshot: (snapshot: unknown) => {
      latestSnapshot = snapshot;
    },
  };
});

vi.mock("@/services/jobs/tracker", () => ({
  getJobTracker: trackerMocks.getJobTracker,
}));

function JobProbe() {
  useJob("job-1");
  return null;
}

describe("useJob tracker lifecycle", () => {
  beforeEach(() => {
    trackerMocks.callbacks.clear();
    trackerMocks.setSnapshot(null);
    trackerMocks.getJobTracker.mockClear();
    trackerMocks.tracker.start.mockClear();
    trackerMocks.tracker.track.mockClear();
    trackerMocks.tracker.subscribe.mockClear();
    trackerMocks.tracker.snapshot.mockClear();
    trackerMocks.tracker.refresh.mockClear();
  });

  it("does not acquire the tracker during render", () => {
    expect(() => renderToString(createElement(JobProbe))).not.toThrow();
    expect(trackerMocks.getJobTracker).not.toHaveBeenCalled();
  });

  it("keeps null-job renders inert and subscribes after a job is assigned", () => {
    const { result, rerender } = renderHook<
      ReturnType<typeof useJob>,
      { jobId: string | null }
    >(({ jobId }) => useJob(jobId),
      { initialProps: { jobId: null } },
    );

    expect(result.current.snapshot).toBeNull();
    expect(trackerMocks.getJobTracker).not.toHaveBeenCalled();

    rerender({ jobId: "job-1" });

    expect(trackerMocks.getJobTracker).toHaveBeenCalledTimes(1);
    expect(trackerMocks.tracker.start).toHaveBeenCalledTimes(1);
    expect(trackerMocks.tracker.track).toHaveBeenCalledWith("job-1");
    expect(trackerMocks.tracker.subscribe).toHaveBeenCalledWith(
      "job-1",
      expect.any(Function),
    );

    const nextSnapshot = {
      job_id: "job-1",
      view: null,
      lastEvent: null,
      lastError: "status read failed",
    };
    trackerMocks.setSnapshot(nextSnapshot);
    act(() => {
      for (const callback of trackerMocks.callbacks) callback();
    });

    expect(result.current.snapshot).toEqual(nextSnapshot);
  });
});

/**
 * R433 (part26 Phase 2 / R11) — the computation-lifecycle guard's
 * own contract suite.
 *
 * The pure predicate over every tracked-job shape (the part26
 * lifecycle vocabulary), plus a pilot-consumer component proving the
 * page-level wiring semantics end-to-end: the button is disabled
 * while the managed run occupies the lane (busy OR runActive), a
 * second click during the active window is inert, and a terminal
 * state re-enables a valid new run immediately (the "second run
 * after success" clause).
 */

import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  managedRunActive,
  useActiveManagedRun,
} from "@/hooks/useActiveRun";
import type { TrackedJob } from "@/services/jobs/tracker";
import type { JobState } from "@/services/jobs/types";

// -- the useJob mock (the DatasetsPage pattern) ---------------------------

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: { state: JobState } | null } | null>;
  } = { snapshots: {} };
  return state;
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

// -- the pure predicate ------------------------------------------------------

function trackedWith(state: JobState | null): TrackedJob | null {
  if (state === null) {
    return { job_id: "job-x", view: null, lastEvent: null, lastError: null };
  }
  return {
    job_id: "job-x",
    view: { state } as TrackedJob["view"],
    lastEvent: null,
    lastError: null,
  };
}

describe("managedRunActive — the pure liveness predicate", () => {
  it("no tracked job is never active (the sync lanes)", () => {
    expect(managedRunActive(null)).toBe(false);
  });

  it("a tracked job whose REST view has not landed yet IS active (the submission window never false-re-enables)", () => {
    expect(managedRunActive(trackedWith(null))).toBe(true);
  });

  it.each(["QUEUED", "RUNNING", "CANCELLATION_REQUESTED"] as const)(
    "%s occupies the lane",
    (state) => {
      expect(managedRunActive(trackedWith(state))).toBe(true);
    },
  );

  it.each(["COMPLETED", "FAILED", "CANCELLED"] as const)(
    "%s is terminal — the lane frees immediately (a valid new run re-enables)",
    (state) => {
      expect(managedRunActive(trackedWith(state))).toBe(false);
    },
  );
});

// -- the pilot consumer (the page wiring semantics) --------------------------

function PilotLane() {
  const [jobId, setJobId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submissions, setSubmissions] = useState(0);
  const { runActive } = useActiveManagedRun(jobId);
  return (
    <div>
      <button
        onClick={() => {
          setSubmissions((n) => n + 1);
          setBusy(true);
          // the submission resolves; the JobManager accepted job-1
          setJobId("job-1");
          setBusy(false);
        }}
        disabled={busy || runActive}
      >
        {busy || runActive ? "running…" : "Execute"}
      </button>
      <span data-testid="submissions">{submissions}</span>
    </div>
  );
}

describe("the pilot consumer — the part26 lifecycle clauses", () => {
  afterEach(() => {
    cleanup();
    jobState.snapshots = {};
  });

  it("duplicate active submission is prevented while the managed run occupies the lane; a terminal state re-enables the second run", async () => {
    // the job is accepted and running server-side
    jobState.snapshots["job-1"] = { view: { state: "RUNNING" } };
    const view = render(<PilotLane />);
    const button = screen.getByRole("button", { name: "Execute" });
    await userEvent.click(button);
    // the submission happened; the tracked job is RUNNING → the
    // button flipped to its disabled running state
    expect(screen.getByTestId("submissions").textContent).toBe("1");
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "running…" }),
      ).toBeDisabled();
    });

    // the job reaches its terminal state (the tracker's notification
    // drives the re-render — the mock needs the explicit rerender)
    jobState.snapshots["job-1"] = { view: { state: "COMPLETED" } };
    view.rerender(<PilotLane />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Execute" })).toBeEnabled();
    });
    await userEvent.click(screen.getByRole("button", { name: "Execute" }));
    expect(screen.getByTestId("submissions").textContent).toBe("2");
  });

  it("a FAILED terminal state re-enables the lane exactly like COMPLETED (the second-run-after-failure clause)", async () => {
    jobState.snapshots["job-1"] = { view: { state: "FAILED" } };
    render(<PilotLane />);
    await userEvent.click(screen.getByRole("button", { name: "Execute" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Execute" })).toBeEnabled();
    });
  });

  it("a CANCELLED terminal state re-enables the lane (the retry-after-cancellation clause)", async () => {
    jobState.snapshots["job-1"] = { view: { state: "CANCELLED" } };
    render(<PilotLane />);
    await userEvent.click(screen.getByRole("button", { name: "Execute" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Execute" })).toBeEnabled();
    });
  });

  it("CANCELLATION_REQUESTED still occupies the lane (no resubmission race during the stop window)", async () => {
    jobState.snapshots["job-1"] = { view: { state: "CANCELLATION_REQUESTED" } };
    render(<PilotLane />);
    await userEvent.click(screen.getByRole("button", { name: "Execute" }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "running…" }),
      ).toBeDisabled();
    });
  });
});

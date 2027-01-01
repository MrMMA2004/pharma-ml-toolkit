import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./genStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PriorView } from "@/services/generative/client";
import { en } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * r762 (task 3-f2) — the GA optimize lane's iteration cap, pinned at
 * the component level.
 *
 * The `iteration.update` envelopes accumulate into the lane's state
 * array; the render reads only the latest payload (the progress line's
 * envelope count + the last stage), so the UNCAPPED append was pure
 * O(iterations) growth with a full-lane re-render per envelope — the
 * freeze class after a long evolution. The r762 fix caps the array to
 * the last 200 envelopes: 220 envelopes must present as 200 while the
 * LAST iteration stays live in the line (the tail, never the head).
 *
 * Services are mocked at the network boundary only; the page, the
 * REAL payload parser, the state machine, and the DOM are the real
 * ones. The WS bus is the captured-listener pattern (the PkpdFit
 * suite's own harness).
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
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

const generativeMocks = vi.hoisted(() => ({
  objectives: vi.fn(),
  priors: vi.fn(),
  trainPrior: vi.fn(),
  sample: vi.fn(),
  rlOptimize: vi.fn(),
  mctsOptimize: vi.fn(),
  optimize: vi.fn(),
}));
vi.mock("@/services/generative/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/generative/client")>();
  return {
    ...actual,
    generativeApi: {
      ...actual.generativeApi,
      objectives: generativeMocks.objectives,
      priors: generativeMocks.priors,
      trainPrior: generativeMocks.trainPrior,
      sample: generativeMocks.sample,
      rlOptimize: generativeMocks.rlOptimize,
      mctsOptimize: generativeMocks.mctsOptimize,
      optimize: generativeMocks.optimize,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

// the captured-listener WS bus: the optimize effect registers its
// telemetry listener here and the test emits envelopes onto it
const streamState = vi.hoisted(() => ({
  listeners: [] as ((envelope: unknown) => void)[],
}));
vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: (listener: (envelope: unknown) => void) => {
      streamState.listeners.push(listener);
      return () => undefined;
    },
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly Record<string, unknown>[];
    readonly ariaLabel: string;
  }) => <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />,
}));

vi.mock("@/components/demo/DemoDataSection", () => ({
  DemoDataSection: () => <section aria-label="demo data stub" />,
}));

/** The backend's own prior registry row (the session prior the RL /
 *  MCTS selects list verbatim). */
const REGISTRY_PRIOR: PriorView = {
  prior_id: "prior-000762",
  name: "smiles-prior",
  kind: "SmilesRnn",
  params: {},
  n_train_smiles: 10,
  n_epochs: 8,
  final_loss: 0.7391,
  losses: [0.9, 0.5],
  corpus_source: { source: "inline", n: 10 },
  representation: "smiles",
  created_at: "2026-12-02T00:00:00Z",
  sample_url: "/api/v1/generative/priors/prior-000762/sample",
};

/** The GA optimize answer in job mode — the page arms its iteration
 *  telemetry subscription on this id. */
const OPTIMIZE_JOB_ID = "job-r762-ga-cap";

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  generativeMocks.objectives.mockReset().mockResolvedValue({
    objectives: [
      { kind: "qed", class: "QedObjective", params: {}, description: "quantified drug-likeness (0..1, higher better)" },
    ],
  });
  generativeMocks.priors.mockReset().mockResolvedValue({
    priors: [REGISTRY_PRIOR],
  });
  generativeMocks.optimize.mockReset().mockResolvedValue({
    mode: "job",
    job: {
      job_id: OPTIMIZE_JOB_ID,
      operation: "generative.optimize",
      category: "generative-ai",
      state: "RUNNING",
      progress: 0,
      stage: "queued",
      error: null,
      created_at: "2026-12-02T00:00:00Z",
      started_at: "2026-12-02T00:00:01Z",
      finished_at: null,
      configuration: {},
      result_ready: false,
    },
  });
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockReset().mockResolvedValue(null);
  jobsMocks.result.mockReset();
  streamState.listeners = [];
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the GA optimize lane's r762 iteration cap", () => {
  it("caps the iterations at the last 200 — 220 iteration.update envelopes present as 200 with the last stage live", async () => {
    // open the GA lane exactly the way a user does: the method card,
    // then the Generate stage (the objectives catalog resolves first)
    await renderAtStage("Select Generation Method");
    const card = await screen.findByRole("heading", {
      name: "Genetic optimization",
    });
    await userEvent.click(card.closest("div")!);
    await gotoStage("Generate");
    await waitFor(() => {
      expect(generativeMocks.objectives).toHaveBeenCalled();
    });

    await userEvent.click(
      screen.getByRole("button", { name: en.generativeGenerate.runEvolutionButton }),
    );
    await waitFor(() => {
      expect(generativeMocks.optimize).toHaveBeenCalledTimes(1);
    });
    // the iteration subscription is armed on the job id (the effect
    // registers once the id lands in state)
    await waitFor(() => {
      expect(streamState.listeners.length).toBeGreaterThan(0);
    });
    // the pending note stands before any envelope lands
    expect(
      await screen.findByText(en.generativeGenerate.gaProgressPendingNote),
    ).toBeInTheDocument();

    // 220 real iteration.update envelopes arrive over the bus — 20
    // past the 200-envelope window the line reads
    await act(async () => {
      for (let i = 1; i <= 220; i += 1) {
        for (const listener of [...streamState.listeners]) {
          listener({
            job_id: OPTIMIZE_JOB_ID,
            event_type: "iteration.update",
            payload: { progress: 50, stage: `cycle-${i}` },
          });
        }
      }
    });

    // the count line reads the CAPPED window (200, never 220) while
    // the LAST iteration stays live in the slots — the head (cycle-1)
    // fell out of the window silently
    const line = await screen.findByText(/iteration\.update envelopes/);
    const text = (line.textContent ?? "").replace(/\s+/g, " ").trim();
    expect(text).toBe(
      "200 iteration.update envelopes · last: 50% · cycle-220",
    );
  });
});

import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./vizStageNav";
import type { ArtifactView } from "@/services/artifacts/client";
import { getSettingsStore } from "@/services/settings/store";

/**
 * r762 (task 3-f2) — the freeze-after-several-calculations fixes on
 * the Visualization page, pinned at the component level:
 *
 *   the report telemetry cap — the per-section `file.progress`
 *                    envelopes accumulate into a state array that the
 *                    render reads as "count · latest stage"; the
 *                    uncapped append was O(events) memory growth with
 *                    a full-page re-render per envelope (the freeze
 *                    class after a long report job). The append is
 *                    capped to the last 50 envelopes — 60 envelopes
 *                    must present as 50 with the LATEST stage still
 *                    live (the tail, never the head);
 *   the select lane  — selecting a registry row used to fire the
 *                    full verifiedDownload lane on EVERY click: a
 *                    complete bytes fetch PLUS a save-to-disk through
 *                    saveDownloadedBlob, none of it asked for. The
 *                    r762 fix makes selection view-only state: no
 *                    bytes fetch, no disk write — the explicit
 *                    Download button stays the only lane that fetches
 *                    bytes and writes to disk.
 *
 * Services are mocked at the network boundary only; the page, its
 * state machines, and the DOM are the real ones. The WS bus is the
 * captured-listener pattern (the PkpdFit suite's own harness): the
 * page's own subscribe effects register on it and the test emits
 * envelopes the way the live stream would.
 */

vi.mock("@/components/demo/DemoDataSection", () => ({
  DemoDataSection: () => <section aria-label="demo data stub" />,
}));

const artifactsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  delete: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      list: artifactsMocks.list,
      view: artifactsMocks.view,
      delete: artifactsMocks.delete,
      download: artifactsMocks.download,
    },
  };
});

// the disk-write half of the verifiedDownload lane — spied so the
// select test can pin that NO save fires on a mere row select
const downloadMocks = vi.hoisted(() => ({ saveDownloadedBlob: vi.fn() }));
vi.mock("@/services/artifacts/download", () => ({
  saveDownloadedBlob: downloadMocks.saveDownloadedBlob,
}));

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    column: datasetsMocks.column,
  },
}));

const vizMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  stat: vi.fn(),
  interactive: vi.fn(),
  exportTable: vi.fn(),
  report: vi.fn(),
}));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: {
      ...actual.vizApi,
      catalog: vizMocks.catalog,
      stat: vizMocks.stat,
      interactive: vizMocks.interactive,
      exportTable: vizMocks.exportTable,
      report: vizMocks.report,
    },
  };
});

// the captured-listener WS bus: the page's report-telemetry effect
// registers its listener here and the test emits envelopes onto it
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

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({ snapshot: null, cancel: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
}));

// the raw REST client — stubbed so no accidental fetch ever leaves
vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } };
});

const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: ["box", "histogram"],
      formats: ["PNG", "SVG"],
      backend: "pharmaml.viz.statplots",
    },
    {
      family: "interactive",
      kinds: ["traces (scatter|bar|heatmap)"],
      formats: ["html"],
      backend: "pharmaml.viz.interactive",
    },
    {
      family: "table",
      kinds: ["csv", "tsv", "md"],
      formats: ["csv", "tsv", "md"],
      backend: "pharmaml.viz.tables",
    },
    {
      family: "report",
      kinds: ["metrics", "tables", "stat"],
      formats: ["html"],
      backend: "pharmaml.viz.reports",
    },
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto"],
};

const artifact = (overrides: Partial<ArtifactView> = {}): ArtifactView => ({
  artifact_id: "art-0001",
  kind: "figure",
  filename: "solubility-histogram.png",
  content_type: "image/png",
  size_bytes: 2048,
  sha256: "a".repeat(64),
  created_at: "2026-11-25T09:00:00Z",
  meta: { engine: "matplotlib" },
  provenance: {},
  download_url: "/api/v1/artifacts/art-0001/download",
  ...overrides,
});

const ROWS: readonly ArtifactView[] = [
  artifact(),
  artifact({
    artifact_id: "art-0002",
    kind: "table",
    filename: "prediction-table.csv",
    content_type: "text/csv",
    sha256: "b".repeat(64),
  }),
];

/** The report job the Generate lane accepts in job mode — the page
 *  arms its telemetry subscription on this id. */
const REPORT_JOB_ID = "job-r762-viz-cap";

beforeEach(() => {
  vi.clearAllMocks();
  artifactsMocks.list.mockReset().mockResolvedValue(ROWS);
  artifactsMocks.view.mockReset();
  artifactsMocks.delete.mockReset();
  artifactsMocks.download.mockReset();
  downloadMocks.saveDownloadedBlob.mockReset();
  vizMocks.catalog.mockReset().mockResolvedValue(CATALOG);
  vizMocks.stat.mockReset();
  vizMocks.interactive.mockReset();
  vizMocks.exportTable.mockReset();
  vizMocks.report.mockReset().mockResolvedValue({
    mode: "job",
    job: { job_id: REPORT_JOB_ID },
  });
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockReset();
  datasetsMocks.column.mockReset();
  streamState.listeners = [];
  window.localStorage.clear();
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Fire one envelope onto every listener the page registered (the
 *  live bus delivers to every subscriber the same way). */
async function emit(envelope: {
  job_id: string;
  event_type: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  await act(async () => {
    for (const listener of [...streamState.listeners]) {
      listener(envelope);
    }
  });
}

describe("the r762 freeze fixes on the Visualization page", () => {
  it("caps the report telemetry at the last 50 file.progress envelopes — 60 events present as 50 with the latest stage live", async () => {
    // open the report family exactly the way a user does: the family
    // chip, then the Generate stage's button (the default mode is the
    // managed job — the lane that carries the live telemetry)
    await renderAtStage("Choose Visualization");
    await userEvent.click(
      screen.getByRole("button", { name: /HTML report \(managed job\)/ }),
    );
    await gotoStage("Generate");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(vizMocks.report).toHaveBeenCalledTimes(1);
    });
    // the telemetry subscription is armed on the job id (the effect
    // registers its listener once the job id lands in state)
    await waitFor(() => {
      expect(streamState.listeners.length).toBeGreaterThan(0);
    });

    // 60 real file.progress envelopes arrive over the bus — more
    // than the 50-envelope window the render reads
    for (let i = 1; i <= 60; i += 1) {
      await emit({
        job_id: REPORT_JOB_ID,
        event_type: "file.progress",
        payload: { progress: i, stage: `section-${i}` },
      });
    }

    // the count line reads the CAPPED window (50, never 60) while
    // the latest stage stays the live tail (section-60) — the head
    // (section-1..10) fell out of the window silently
    const line = await screen.findByText(/`file\.progress` envelopes · latest:/);
    const text = (line.textContent ?? "").replace(/\s+/g, " ").trim();
    expect(text).toBe("50 `file.progress` envelopes · latest: section-60 (60%)");
  });

  it("selecting a registry row is view-only state — no bytes fetch, no disk write, the export lane still carries the row", async () => {
    await renderAtStage("Select Dataset/Analysis Result");
    await screen.findByText("solubility-histogram.png");

    // the row's Select action (the first row of the registry grid)
    await userEvent.click(
      screen.getAllByRole("button", { name: "Select" })[0]!,
    );

    // the silent re-download class is gone: a mere select fires
    // NEITHER the artifact bytes fetch NOR the save-to-disk (the old
    // lane ran both on every click)
    expect(artifactsMocks.download).not.toHaveBeenCalled();
    expect(downloadMocks.saveDownloadedBlob).not.toHaveBeenCalled();

    // the selection state itself still armed: the Export stage
    // renders the chosen row with its OWN Download button (the one
    // lane that may fetch bytes and write to disk) — and still no
    // save-to-disk fired by the selection itself (the stage-level
    // Visualization block's image preview may fetch the bytes by
    // design — that lane renders a view, it never writes to disk)
    await gotoStage("Export");
    expect(await screen.findByText("solubility-histogram.png")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Download" }),
    ).toBeInTheDocument();
    expect(downloadMocks.saveDownloadedBlob).not.toHaveBeenCalled();
  });
});

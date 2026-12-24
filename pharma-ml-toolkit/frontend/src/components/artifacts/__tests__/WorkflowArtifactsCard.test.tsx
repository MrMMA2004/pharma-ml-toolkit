import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { WorkflowArtifactsCard } from "@/components/artifacts/WorkflowArtifactsCard";

/**
 * part25 Phase 8 — the workflow result card: the artifacts under
 * their producing calculation, the metadata contract (filename, kind,
 * MIME, size, sha256, timestamp, the run/job + dataset/model
 * provenance), the REAL download lane wiring, and the honest empty
 * state.
 */

const artifact = {
  artifact_id: "art-ml001",
  kind: "report",
  filename: "ridge-report.pdf",
  content_type: "application/pdf",
  size_bytes: 4096,
  sha256: "f".repeat(64),
  created_at: "2026-12-05T10:00:00Z",
  meta: { model_name: "ridge" },
  provenance: {
    workflow: "ml",
    run_id: "run-77",
    dataset_id: "ds-1",
    model_id: "mdl-1",
  },
  download_url: "/api/v1/artifacts/art-ml001/download",
};

const apiMock = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  download: vi.fn(),
  exportBundle: vi.fn(),
  importBundle: vi.fn(),
  workflowSummary: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/artifacts/client")
  >();
  return { ...actual, artifactsApi: apiMock };
});

const saveMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/artifacts/download", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/artifacts/download")
  >();
  return {
    ...actual,
    saveArtifact: saveMock,
    // keep the real sanitizer (the metadata disclosure uses it)
    sanitizeArtifactFilename: actual.sanitizeArtifactFilename,
  };
});

/**
 * R436 (part26 Phase 10 / R10) — the event-stream mock: the card's
 * refresh-after-success subscription rides `getEventStream().subscribe`;
 * `available: false` reproduces the guarded degradation (the startup
 * handshake incomplete — the card must survive it with the manual
 * Refresh only).
 */
const streamMock = vi.hoisted(() => ({
  available: true,
  subscribe: vi.fn(),
}));
vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => {
    if (!streamMock.available) {
      throw new Error(
        "the backend endpoint is not configured yet (the startup handshake has not completed)",
      );
    }
    return { subscribe: streamMock.subscribe };
  },
}));

beforeEach(() => {
  apiMock.list.mockReset();
  apiMock.exportBundle.mockReset();
  apiMock.importBundle.mockReset();
  saveMock.mockReset();
  streamMock.available = true;
  streamMock.subscribe.mockReset();
  streamMock.subscribe.mockReturnValue(() => undefined);
});

describe("the workflow result card", () => {
  it("queries the registry with the workflow filter", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    render(<WorkflowArtifactsCard workflow="ml" />);
    await waitFor(() =>
      expect(screen.getByText("ridge-report.pdf")).toBeInTheDocument(),
    );
    expect(apiMock.list).toHaveBeenCalledWith({ workflow: "ml" });
  });

  it("renders the full metadata contract per row", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    render(<WorkflowArtifactsCard workflow="ml" />);
    await waitFor(() =>
      expect(screen.getByText("ridge-report.pdf")).toBeInTheDocument(),
    );
    expect(screen.getByText("report")).toBeInTheDocument();
    expect(screen.getByText("application/pdf")).toBeInTheDocument();
    expect(screen.getByText("4.0 KiB")).toBeInTheDocument();
    expect(screen.getByText(/run run-77/)).toBeInTheDocument();
    expect(screen.getByText(/dataset ds-1/)).toBeInTheDocument();
    expect(screen.getByText(/model mdl-1/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Download ridge-report.pdf" }),
    ).toBeInTheDocument();
  });

  it("the Download button rides the REAL save lane and reports the result", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    saveMock.mockResolvedValue({
      saved: true,
      channel: "browser-anchor",
      filename: "ridge-report.pdf",
      path: null,
      size_bytes: 4096,
      sha256: artifact.sha256,
      actual_sha256: artifact.sha256,
      digest_verified: true,
      cancelled: false,
    });
    render(<WorkflowArtifactsCard workflow="ml" />);
    const download = await screen.findByRole("button", {
      name: "Download ridge-report.pdf",
    });
    await userEvent.click(download);
    await waitFor(() =>
      expect(saveMock).toHaveBeenCalledWith({
        artifact_id: "art-ml001",
        filename: "ridge-report.pdf",
        sha256: artifact.sha256,
      }),
    );
    await waitFor(() =>
      expect(
        screen.getByText(/downloaded ridge-report\.pdf/),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText(/digest verified/)).toBeInTheDocument();
  });

  it("a digest mismatch is surfaced as the honest refusal", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    saveMock.mockRejectedValue(
      new (await import("@/services/artifacts/download"))
        .ArtifactDigestMismatchError("a".repeat(64), "b".repeat(64)),
    );
    render(<WorkflowArtifactsCard workflow="ml" />);
    const download = await screen.findByRole("button", {
      name: "Download ridge-report.pdf",
    });
    await userEvent.click(download);
    await waitFor(() =>
      expect(screen.getByText(/DIGEST MISMATCH/)).toBeInTheDocument(),
    );
  });

  it("the Export all button POSTs the bundle endpoint and saves the zip", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    const bundleArtifact = {
      artifact_id: "art-bundle1",
      kind: "export-bundle",
      filename: "ml-results.zip",
      content_type: "application/zip",
      size_bytes: 2048,
      sha256: "e".repeat(64),
      created_at: "2026-12-05T10:05:00Z",
      meta: { format: "zip", artifact_count: 1 },
      provenance: { workflow: "ml" },
      download_url: "/api/v1/artifacts/art-bundle1/download",
    };
    apiMock.exportBundle.mockResolvedValue({
      artifact: bundleArtifact,
      artifact_count: 1,
    });
    saveMock.mockResolvedValue({
      saved: true,
      channel: "browser-anchor",
      filename: "ml-results.zip",
      path: null,
      size_bytes: 2048,
      sha256: bundleArtifact.sha256,
      actual_sha256: bundleArtifact.sha256,
      digest_verified: true,
      read_back_verified: null,
      cancelled: false,
    });
    render(<WorkflowArtifactsCard workflow="ml" runId="run-77" />);
    await screen.findByText("ridge-report.pdf");
    await userEvent.click(
      screen.getByRole("button", {
        name: "Export all workflow artifacts as a zip bundle",
      }),
    );
    await waitFor(() =>
      expect(apiMock.exportBundle).toHaveBeenCalledWith({
        workflow: "ml",
        run_id: "run-77",
        filename: "ml-results",
      }),
    );
    await waitFor(() =>
      expect(saveMock).toHaveBeenCalledWith({
        artifact_id: "art-bundle1",
        filename: "ml-results.zip",
        sha256: bundleArtifact.sha256,
      }),
    );
    expect(
      await screen.findByText(/downloaded ml-results\.zip/),
    ).toBeInTheDocument();
  });

  it("the Import bundle control uploads the zip and reloads the registry", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    apiMock.importBundle.mockResolvedValue({ imported: [artifact], count: 1 });
    render(<WorkflowArtifactsCard workflow="ml" />);
    await screen.findByText("ridge-report.pdf");
    const file = new File(["zip-bytes"], "ml-results.zip", {
      type: "application/zip",
    });
    await userEvent.upload(
      screen.getByLabelText("Import a results zip bundle"),
      file,
    );
    await waitFor(() =>
      expect(apiMock.importBundle).toHaveBeenCalledWith(file),
    );
    expect(
      await screen.findByText(/imported 1 artifact\(s\) from the bundle/),
    ).toBeInTheDocument();
    await waitFor(() => expect(apiMock.list).toHaveBeenCalledTimes(2));
  });

  it("a failed import surfaces the error message", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    apiMock.importBundle.mockRejectedValue(
      new Error("artifact x failed its sha256 check"),
    );
    render(<WorkflowArtifactsCard workflow="ml" />);
    await screen.findByText("ridge-report.pdf");
    const file = new File(["zip-bytes"], "ml-results.zip", {
      type: "application/zip",
    });
    await userEvent.upload(
      screen.getByLabelText("Import a results zip bundle"),
      file,
    );
    expect(
      await screen.findByText(/the bundle import failed: artifact x failed its sha256 check/),
    ).toBeInTheDocument();
  });

  it("the honest empty state when the workflow produced nothing", async () => {
    apiMock.list.mockResolvedValue([]);
    render(<WorkflowArtifactsCard workflow="pkpd" />);
    await waitFor(() =>
      expect(
        screen.getByText(/no artifacts recorded under this workflow yet/),
      ).toBeInTheDocument(),
    );
  });

  it("the reference filters ride the query (the producing calculation)", async () => {
    apiMock.list.mockResolvedValue([]);
    render(
      <WorkflowArtifactsCard workflow="ml" runId="run-77" datasetId="ds-1" />,
    );
    await waitFor(() => expect(apiMock.list).toHaveBeenCalled());
    expect(apiMock.list).toHaveBeenCalledWith({
      workflow: "ml",
      run_id: "run-77",
      dataset_id: "ds-1",
    });
  });

  // R436 (part26 Phase 10 / R10) — the refresh-after-success rule

  it("the Refresh button re-queries the registry (multiple runs stay visible)", async () => {
    apiMock.list.mockResolvedValue([artifact]);
    render(<WorkflowArtifactsCard workflow="ml" />);
    await waitFor(() =>
      expect(screen.getByText("ridge-report.pdf")).toBeInTheDocument(),
    );
    expect(apiMock.list).toHaveBeenCalledTimes(1);
    await userEvent.click(
      screen.getByRole("button", { name: "Refresh the workflow artifacts" }),
    );
    await waitFor(() => expect(apiMock.list).toHaveBeenCalledTimes(2));
    expect(apiMock.list).toHaveBeenLastCalledWith({ workflow: "ml" });
  });

  it("a finished job's terminal events refresh the card (the debounced reload)", async () => {
    const holder: { listener: ((envelope: unknown) => void) | null } = {
      listener: null,
    };
    streamMock.subscribe.mockImplementation((fn: (envelope: unknown) => void) => {
      holder.listener = fn;
      return () => undefined;
    });
    const emit = (envelope: unknown) => {
      holder.listener?.(envelope);
    };
    apiMock.list.mockResolvedValue([artifact]);
    render(<WorkflowArtifactsCard workflow="ml" />);
    await waitFor(() =>
      expect(screen.getByText("ridge-report.pdf")).toBeInTheDocument(),
    );
    expect(apiMock.list).toHaveBeenCalledTimes(1);
    expect(holder.listener).not.toBeNull();

    // the pair one finished job emits — the debounce coalesces both
    // into ONE reload
    emit({
      event_id: "e-1",
      sequence: 7,
      job_id: "job-9",
      event_type: "job.completed",
      timestamp: "2026-12-06T12:00:00Z",
      payload: { progress: 100 },
    });
    emit({
      event_id: "e-2",
      sequence: 8,
      job_id: "job-9",
      event_type: "result.ready",
      timestamp: "2026-12-06T12:00:01Z",
      payload: {},
    });
    await waitFor(
      () => expect(apiMock.list).toHaveBeenCalledTimes(2),
      { timeout: 2500 },
    );

    // a non-terminal event never triggers a reload
    emit({
      event_id: "e-3",
      sequence: 9,
      job_id: "job-10",
      event_type: "job.progress",
      timestamp: "2026-12-06T12:00:02Z",
      payload: { progress: 40 },
    });
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(apiMock.list).toHaveBeenCalledTimes(2);
  });

  it("an unavailable event stream degrades honestly — the card survives with the manual Refresh", async () => {
    streamMock.available = false;
    apiMock.list.mockResolvedValue([artifact]);
    render(<WorkflowArtifactsCard workflow="ml" />);
    // the initial query fired and the row rendered — no crash
    await waitFor(() =>
      expect(screen.getByText("ridge-report.pdf")).toBeInTheDocument(),
    );
    expect(apiMock.list).toHaveBeenCalledTimes(1);
    // and the manual Refresh still works
    await userEvent.click(
      screen.getByRole("button", { name: "Refresh the workflow artifacts" }),
    );
    await waitFor(() => expect(apiMock.list).toHaveBeenCalledTimes(2));
  });
});

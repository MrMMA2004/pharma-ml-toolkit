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

beforeEach(() => {
  apiMock.list.mockReset();
  saveMock.mockReset();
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
});

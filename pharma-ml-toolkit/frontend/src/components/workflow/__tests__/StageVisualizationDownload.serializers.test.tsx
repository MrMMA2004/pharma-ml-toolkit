import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { StageVisualizationDownload } from "@/components/workflow/StageVisualizationDownload";
import { WorkflowShell } from "@/components/workflow/WorkflowShell";
import type { ArtifactView } from "@/services/artifacts/client";

/**
 * Serializer and lifecycle contract for the shared stage
 * Visualization + Download block.
 *
 * These tests pin the producer-operation contract at the shared
 * serializer boundary: every table export format, the HTML report,
 * registered artifact downloads with cancellation/retry/failure,
 * workflow-artifact fallback, and the DOM order (stage content, then
 * Visualization, then Download).
 */

const saveArtifactMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/artifacts/download", () => ({
  saveArtifact: saveArtifactMock,
}));

const artifactsApiMock = vi.hoisted(() => ({
  download: vi.fn(),
  list: vi.fn(),
}));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: artifactsApiMock,
}));

const vizApiMock = vi.hoisted(() => ({
  exportTable: vi.fn(),
  report: vi.fn(),
  stat: vi.fn(),
}));
vi.mock("@/services/visualization/client", () => ({
  vizApi: vizApiMock,
}));

const ROWS = [
  { name: "alpha", score: 1.5 },
  { name: "beta", score: 2.5 },
] as const;

const EXPORT_FORMATS = [
  ["csv", "CSV"],
  ["tsv", "TSV"],
  ["xlsx", "XLSX"],
  ["md", "Markdown"],
  ["json", "JSON"],
  ["html", "HTML"],
] as const;

function savedArtifact(filename: string, cancelled = false) {
  return {
    saved: !cancelled,
    channel: "browser-anchor" as const,
    filename,
    path: null,
    size_bytes: 12,
    sha256: "a".repeat(64),
    actual_sha256: cancelled ? null : "a".repeat(64),
    digest_verified: cancelled ? null : true,
    read_back_verified: null,
    cancelled,
  };
}

function artifact(overrides: Partial<ArtifactView> = {}): ArtifactView {
  return {
    artifact_id: "art-1",
    kind: "figure",
    filename: "plot.png",
    content_type: "image/png",
    size_bytes: 4096,
    sha256: "b".repeat(64),
    created_at: "2026-01-01T00:00:00Z",
    meta: {},
    provenance: {},
    download_url: "/api/v1/artifacts/art-1/download",
    ...overrides,
  };
}

beforeEach(() => {
  saveArtifactMock.mockReset();
  artifactsApiMock.download.mockReset().mockResolvedValue({
    blob: new Blob(["png"], { type: "image/png" }),
    filename: "plot.png",
    sha256: "b".repeat(64),
    actual_sha256: "b".repeat(64),
    digest_verified: true,
  });
  artifactsApiMock.list.mockReset().mockResolvedValue([]);
  vizApiMock.exportTable.mockReset();
  vizApiMock.report.mockReset();
  vizApiMock.stat.mockReset();
  saveArtifactMock.mockImplementation(async (request: { filename: string }) =>
    savedArtifact(request.filename),
  );
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

describe("StageVisualizationDownload serializer contract", () => {
  it("exports rows through all six backend table formats and saves each artifact", async () => {
    const user = userEvent.setup();
    vizApiMock.exportTable.mockImplementation(
      async (options: { format: string; filename: string }) => ({
        artifact: {
          artifact_id: `art-${options.format}`,
          kind: "table",
          filename: `${options.filename}.${options.format}`,
          content_type: "text/plain",
          size_bytes: 12,
          sha256: "c".repeat(64),
        },
      }),
    );

    render(
      <StageVisualizationDownload
        title="Stage Result"
        stageLabel="Inspect"
        rows={ROWS}
        workflow="datasets"
      />,
    );

    for (const [format, label] of EXPORT_FORMATS) {
      vizApiMock.exportTable.mockClear();
      saveArtifactMock.mockClear();
      await user.click(screen.getByRole("button", { name: label }));
      await waitFor(() => {
        expect(vizApiMock.exportTable).toHaveBeenCalledWith({
          rows: ROWS,
          format,
          filename: "stage-result",
          workflow: "datasets",
        });
      });
      await waitFor(() => {
        expect(saveArtifactMock).toHaveBeenCalledWith({
          artifact_id: `art-${format}`,
          filename: `stage-result.${format}`,
          sha256: "c".repeat(64),
        });
      });
    }
    expect(
      await screen.findByText("Saved stage-result.html (12 bytes)."),
    ).toBeInTheDocument();
  });

  it("treats a cancelled table save as neutral and reports export errors", async () => {
    const user = userEvent.setup();
    vizApiMock.exportTable.mockResolvedValueOnce({
      artifact: {
        artifact_id: "art-csv",
        filename: "stage-result.csv",
        size_bytes: 12,
        sha256: "c".repeat(64),
      },
    });
    saveArtifactMock.mockResolvedValueOnce(savedArtifact("stage-result.csv", true));

    render(
      <StageVisualizationDownload title="Stage Result" rows={ROWS} />,
    );
    await user.click(screen.getByRole("button", { name: "CSV" }));
    expect(await screen.findByText("Save cancelled.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    vizApiMock.exportTable.mockRejectedValueOnce(new Error("export route offline"));
    await user.click(screen.getByRole("button", { name: "CSV" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "export route offline",
    );
  });

  it("serializes the HTML report payload and rejects a job-mode report honestly", async () => {
    const user = userEvent.setup();
    vizApiMock.report.mockResolvedValueOnce({
      mode: "sync",
      artifact: {
        artifact_id: "art-report",
        filename: "report.html",
        size_bytes: 42,
        sha256: "d".repeat(64),
      },
    });

    render(
      <StageVisualizationDownload
        title="Stage Result"
        stageLabel="Inspect"
        rows={ROWS}
      />,
    );
    await user.click(screen.getByRole("button", { name: "HTML report" }));
    await waitFor(() => {
      expect(vizApiMock.report).toHaveBeenCalledWith({
        title: "Stage Result",
        subtitle: "Inspect",
        theme: "auto",
        metrics: null,
        tables: [{ title: "Stage Result", rows: ROWS }],
        concentrationProfile: null,
        doseAccumulation: null,
        stat: null,
        mode: "sync",
      });
    });
    expect(saveArtifactMock).toHaveBeenCalledWith({
      artifact_id: "art-report",
      filename: "report.html",
      sha256: "d".repeat(64),
    });
    expect(
      await screen.findByText("Saved report.html (12 bytes)."),
    ).toBeInTheDocument();

    vizApiMock.report.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-1", status: "queued" },
    });
    await user.click(screen.getByRole("button", { name: "HTML report" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The report lane returned a job instead of a ready report.",
    );
  });

  it("handles registered artifact download, neutral cancellation, retry, and failure", async () => {
    const user = userEvent.setup();
    saveArtifactMock
      .mockResolvedValueOnce(savedArtifact("plot.png", true))
      .mockResolvedValueOnce(savedArtifact("plot.png"))
      .mockRejectedValueOnce(new Error("digest mismatch"));

    render(
      <StageVisualizationDownload
        title="Stage Result"
        artifacts={[artifact()]}
      />,
    );
    const download = screen.getByRole("button", {
      name: "Download registered artifact 1",
    });

    await user.click(download);
    expect(await screen.findByText("Save cancelled.")).toBeInTheDocument();
    expect(download).toBeEnabled();

    await user.click(download);
    expect(
      await screen.findByText("Saved plot.png (12 bytes)."),
    ).toBeInTheDocument();

    await user.click(download);
    expect(
      await screen.findByText("Download failed: digest mismatch"),
    ).toBeInTheDocument();
    expect(saveArtifactMock).toHaveBeenCalledTimes(3);
  });

  it("does not list workflow artifacts by default when the stage produced no result", async () => {
    render(
      <StageVisualizationDownload title="Empty Stage" workflow="datasets" />,
    );

    // part32 §2.1: no workflow-wide fallback — the stage must not
    // silently claim unrelated workflow artifacts as its own result.
    expect(await screen.findByText(
      "No result data yet. Run this stage to see its visualization.",
    )).toBeInTheDocument();
    expect(artifactsApiMock.list).not.toHaveBeenCalled();
    expect(
      await screen.findByText("No downloadable result yet. Run this stage first."),
    ).toBeInTheDocument();
  });

  it("renders artifacts without a content type honestly and loads only run-scoped fallback artifacts", async () => {
    artifactsApiMock.list.mockResolvedValueOnce([
      artifact({ artifact_id: "art-fallback", content_type: undefined as unknown as string }),
    ]);

    render(
      <StageVisualizationDownload
        title="Empty Stage"
        workflow="datasets"
        fallbackToWorkflowArtifacts
        fallbackRunId="run-42"
      />,
    );

    await waitFor(() => {
      expect(artifactsApiMock.list).toHaveBeenCalledWith({
        workflow: "datasets",
        run_id: "run-42",
        limit: 50,
      });
    });
    expect(
      await screen.findByText("Registered file 1 · type unspecified"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Download registered artifact 1" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("No downloadable result yet. Run this stage first."))
      .not.toBeInTheDocument();
  });

  it("ignores the fallback opt-in when no run identity is declared", async () => {
    render(
      <StageVisualizationDownload
        title="Empty Stage"
        workflow="datasets"
        fallbackToWorkflowArtifacts
      />,
    );

    expect(await screen.findByText(
      "No result data yet. Run this stage to see its visualization.",
    )).toBeInTheDocument();
    expect(artifactsApiMock.list).not.toHaveBeenCalled();
  });

  it("surfaces a fallback artifact lookup failure instead of showing an empty result", async () => {
    artifactsApiMock.list.mockRejectedValueOnce(new Error("artifact registry down"));
    render(
      <StageVisualizationDownload
        title="Empty Stage"
        workflow="datasets"
        fallbackToWorkflowArtifacts
        fallbackRunId="run-42"
      />,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load stage artifacts: artifact registry down",
    );
  });

  it("orders producer content, Visualization, and Download in the rendered DOM", () => {
    render(
      <WorkflowShell
        workflowId="stage-serializer-test"
        title="Serializer Test"
        purpose="Stage DOM order contract"
        stages={[
          { id: "inspect", label: "Inspect", description: "inspect stage" },
        ]}
        activeStage="inspect"
        onStageChange={() => undefined}
        stageResult={{ title: "Inspect result", rows: ROWS }}
      >
        <section data-testid="producer-section">
          <p>producer-owned controls and result</p>
        </section>
      </WorkflowShell>,
    );

    const producer = screen.getByTestId("producer-section");
    const shared = document.querySelector("[data-stage-visualization-download]");
    const visualization = document.querySelector("[data-stage-visualization]");
    const download = document.querySelector("[data-stage-download]");
    expect(visualization).not.toBeNull();
    expect(download).not.toBeNull();
    expect(shared?.getAttribute("data-producer-id")).toBe(
      "stage-serializer-test:inspect",
    );
    expect(
      producer.compareDocumentPosition(visualization as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      (visualization as Node).compareDocumentPosition(download as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(download as HTMLElement).getByRole("button", { name: "CSV" }))
      .toBeInTheDocument();
    expect(within(visualization as HTMLElement).getByText("Visualization — Inspect result"))
      .toBeInTheDocument();
    expect(within(download as HTMLElement).getByText("Download — Inspect result"))
      .toBeInTheDocument();
  });
});

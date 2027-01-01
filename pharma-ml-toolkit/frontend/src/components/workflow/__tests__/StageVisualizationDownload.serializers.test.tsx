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
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: vizApiMock,
  };
});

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

describe("StageVisualizationDownload applicability guards", () => {
  function statAnswer(kind: string) {
    return {
      kind,
      n_points: 4,
      stats: {},
      artifact: null,
      data: {
        values: null,
        x: null,
        y: null,
        matrix: null,
        row_labels: null,
        col_labels: null,
      },
    };
  }

  it("caps the backend matrix at 9 columns, keeps one row per result row, and discloses the clamp", async () => {
    const user = userEvent.setup();
    vizApiMock.stat.mockResolvedValue(statAnswer("pairgrid"));
    const wideRows = Array.from({ length: 3 }, (_, rowIndex) => {
      const row: Record<string, number> = {};
      for (let column = 0; column < 12; column += 1) {
        row[`c${column}`] = rowIndex + column + 1;
      }
      return row;
    });

    render(<StageVisualizationDownload title="Wide Stage" rows={wideRows} />);
    await user.click(screen.getByRole("button", { name: "Pair grid" }));
    await waitFor(() => {
      expect(vizApiMock.stat).toHaveBeenCalledTimes(1);
    });
    const payload = vizApiMock.stat.mock.calls[0]?.[0] as {
      kind: string;
      matrix: number[][];
      rowLabels: string[] | null;
      colLabels: string[] | null;
    };
    expect(payload.kind).toBe("pairgrid");
    expect(payload.matrix).toHaveLength(3);
    expect(payload.matrix.every((row) => row.length === 9)).toBe(true);
    expect(payload.matrix[0]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(payload.rowLabels).toEqual(["1", "2", "3"]);
    expect(payload.colLabels).toEqual([
      "c0",
      "c1",
      "c2",
      "c3",
      "c4",
      "c5",
      "c6",
      "c7",
      "c8",
    ]);
    expect(
      await screen.findByText(/first 9 of 12 complete numeric columns/),
    ).toBeInTheDocument();
  });

  it("caps the backend matrix at 200 rows and discloses the clamp", async () => {
    const user = userEvent.setup();
    vizApiMock.stat.mockResolvedValue(statAnswer("clustermap"));
    const longRows = Array.from({ length: 205 }, (_, rowIndex) => ({
      a: rowIndex + 1,
      b: rowIndex * 2 + 1,
    }));

    render(<StageVisualizationDownload title="Long Stage" rows={longRows} />);
    await user.click(screen.getByRole("button", { name: "Clustermap" }));
    await waitFor(() => {
      expect(vizApiMock.stat).toHaveBeenCalledTimes(1);
    });
    const payload = vizApiMock.stat.mock.calls[0]?.[0] as {
      matrix: number[][];
      rowLabels: string[] | null;
      colLabels: string[] | null;
    };
    expect(payload.matrix).toHaveLength(200);
    expect(payload.matrix.every((row) => row.length === 2)).toBe(true);
    expect(payload.rowLabels).toHaveLength(200);
    expect(payload.colLabels).toEqual(["a", "b"]);
    expect(
      await screen.findByText(/first 200 of 205 rows/),
    ).toBeInTheDocument();
  });

  it("offers regression only with two distinct numeric columns and excludes unpaired rows", async () => {
    const user = userEvent.setup();
    vizApiMock.stat.mockResolvedValue(statAnswer("regression"));
    const pairedRows = [
      { name: "a", x: 1, y: 2 },
      { name: "b", x: 2, y: null },
      { name: "c", x: 3, y: 6 },
      { name: "d", x: 4, y: 8 },
      { name: "e", x: 5, y: 10 },
    ];

    render(<StageVisualizationDownload title="Paired Stage" rows={pairedRows} />);
    await user.click(screen.getByRole("button", { name: "Regression" }));
    const combos = screen.getAllByRole("combobox") as HTMLSelectElement[];
    expect(combos).toHaveLength(3);
    expect(combos[0]?.value).toBe("x");
    expect(combos[1]?.value).toBe("y");
    await waitFor(() => {
      expect(vizApiMock.stat).toHaveBeenCalledTimes(1);
    });
    const payload = vizApiMock.stat.mock.calls[0]?.[0] as {
      x: number[];
      y: number[];
      values: number[] | null;
    };
    // X column is y, Y column is x; the row with y=null is excluded from both
    expect(payload.x).toEqual([2, 6, 8, 10]);
    expect(payload.y).toEqual([1, 3, 4, 5]);
    expect(payload.values).toBeNull();
  });

  it("blocks backend stat charts for selection/catalog/configuration producers but not observation producers", () => {
    const registryRows = Array.from({ length: 5 }, (_, index) => ({
      dataset_id: `ds-${index}`,
      name: `dataset ${index}`,
      rows: 100 + index * 10,
      columns: 4 + index,
    }));

    const { rerender } = render(
      <StageVisualizationDownload
        title="Dataset registry"
        producerId="machine-learning:select-dataset"
        rows={registryRows}
      />,
    );
    expect(screen.getByRole("button", { name: "Table" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Line" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Scatter" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Histogram" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Regression" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pair grid" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clustermap" })).not.toBeInTheDocument();

    rerender(
      <StageVisualizationDownload
        title="Training result"
        producerId="machine-learning:train"
        rows={registryRows}
      />,
    );
    expect(screen.getByRole("button", { name: "Histogram" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Regression" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pair grid" })).toBeInTheDocument();
  });

  it("hides inapplicable backend charts and explains a view that becomes inapplicable", async () => {
    const user = userEvent.setup();
    vizApiMock.stat.mockResolvedValue(statAnswer("histogram"));
    const { rerender } = render(
      <StageVisualizationDownload
        title="Narrow Stage"
        rows={[
          { name: "a", score: 1 },
          { name: "b", score: 2 },
        ]}
      />,
    );
    expect(screen.queryByRole("button", { name: "Regression" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pair grid" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clustermap" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Histogram" })).not.toBeInTheDocument();

    rerender(
      <StageVisualizationDownload
        title="Narrow Stage"
        rows={[
          { name: "a", score: 1 },
          { name: "b", score: 2 },
          { name: "c", score: 3 },
          { name: "d", score: 4 },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Histogram" }));
    await waitFor(() => {
      expect(vizApiMock.stat).toHaveBeenCalledTimes(1);
    });

    rerender(
      <StageVisualizationDownload
        title="Narrow Stage"
        rows={[
          { name: "a", score: 1 },
          { name: "b", score: 2 },
        ]}
      />,
    );
    expect(
      await screen.findByText(
        "This view needs at least 4 finite numeric values in a numeric column.",
      ),
    ).toBeInTheDocument();
  });
});

describe("StageVisualizationDownload producer-schema disclosure (part35 P2)", () => {
  it("discloses a registered producer's emission shape and pre-selects its own numeric column", async () => {
    const user = userEvent.setup();
    vizApiMock.stat.mockResolvedValue({
      kind: "histogram",
      n_points: 5,
      stats: {},
      artifact: null,
      data: {
        values: null,
        x: null,
        y: null,
        matrix: null,
        row_labels: null,
        col_labels: null,
      },
    });
    render(
      <StageVisualizationDownload
        title="Training result"
        producerId="machine-learning:train"
        rows={[
          { model_id: "m1", cv_mean: 0.71, cv_std: 0.02 },
          { model_id: "m2", cv_mean: 0.74, cv_std: 0.03 },
          { model_id: "m3", cv_mean: 0.69, cv_std: 0.04 },
          { model_id: "m4", cv_mean: 0.72, cv_std: 0.02 },
          { model_id: "m5", cv_mean: 0.70, cv_std: 0.05 },
        ]}
      />,
    );
    // The disclosure line states the per-model emission shape honestly.
    const disclosure = screen.getByText(/Producer schema — One row per trained model/);
    expect(disclosure).toBeInTheDocument();
    expect(
      disclosure.closest("[data-producer-schema]")?.getAttribute("data-producer-schema"),
    ).toBe("per-model");
    // The Y column is pre-selected to the producer's own cv_mean field
    // (not the first column in map order) once a chart is active.
    await user.click(screen.getByRole("button", { name: "Scatter" }));
    const select = await screen.findByLabelText("Y column");
    await waitFor(
      () => {
        expect((select as HTMLSelectElement).value).toBe("cv_mean");
      },
      { timeout: 3000 },
    );
  });

  it("pre-selects nothing when the registered producer's columns are absent from the rows", async () => {
    const user = userEvent.setup();
    render(
      <StageVisualizationDownload
        title="Training result"
        producerId="machine-learning:train"
        rows={[
          { model_id: "m1", score: 0.9, other: 1.1 },
          { model_id: "m2", score: 0.8, other: 1.2 },
        ]}
      />,
    );
    expect(screen.getByText(/Producer schema — One row per trained model/)).toBeInTheDocument();
    // cv_mean absent: no pre-selection, the select stays on the first
    // numeric column (score) as before.
    await user.click(screen.getByRole("button", { name: "Scatter" }));
    const select = await screen.findByLabelText("Y column");
    await waitFor(
      () => {
        expect((select as HTMLSelectElement).value).toBe("score");
      },
      { timeout: 3000 },
    );
  });

  it("does not disclose a schema for an unregistered producer", () => {
    render(
      <StageVisualizationDownload
        title="Some Stage"
        producerId="machine-learning:evaluate-predictions"
        rows={[
          { name: "a", score: 1 },
          { name: "b", score: 2 },
        ]}
      />,
    );
    expect(screen.queryByText(/Producer schema —/)).not.toBeInTheDocument();
  });
});

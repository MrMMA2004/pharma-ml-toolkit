/**
 * The ModelRegistry's PDF-report action — the r426 connect-up (POST
 * /api/v1/ml/report's first SPA consumer).
 *
 * The user flow under test (the ml + artifacts services mocked at the
 * network boundary only; the registry, its rows and the DOM are
 * real): the per-row report button rides the part23 §2.4 lane in sync
 * mode with the model's own dataset bound, the registered
 * application/pdf artifact is downloaded through the token-header
 * lane, and the status line carries the digest verdict. A typed
 * backend refusal (an unknown model_id) surfaces verbatim.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mlMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  trained: vi.fn(),
  trainedView: vi.fn(),
  evictTrained: vi.fn(),
  exportTrained: vi.fn(),
  modelReport: vi.fn(),
}));
// the shared save lane (the absorbed freebuff followups): jsdom has no
// createObjectURL/Tauri host, so the real saveDownloadedBlob would throw
// before the status line renders — mock it resolved with the real
// SavedBlobOutcome shape (part30 Phase 5: the status now reads
// outcome.filename — the trusted name the lane resolved)
const saveLaneMocks = vi.hoisted(() => ({ saveDownloadedBlob: vi.fn() }));
vi.mock("@/services/artifacts/download", () => ({
  saveDownloadedBlob: saveLaneMocks.saveDownloadedBlob,
}));

vi.mock("@/services/ml/client", () => ({
  mlApi: {
    catalog: mlMocks.catalog,
    trained: mlMocks.trained,
    trainedView: mlMocks.trainedView,
    evictTrained: mlMocks.evictTrained,
    exportTrained: mlMocks.exportTrained,
    modelReport: mlMocks.modelReport,
  },
}));
const downloadMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: downloadMock, list: vi.fn(async () => []) },
}));
// r762 — the registry card's apply lane fetches the dataset listing
// through the real datasets client; mocked at the module boundary so
// the render never depends on the live endpoint
const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

import { ModelRegistry } from "@/components/registry/ModelRegistry";
import type { TrainedModelView } from "@/services/ml/client";

const TRAINED: TrainedModelView[] = [
  {
    model_id: "mdl-20250601-0001",
    name: "logistic_regression",
    task: "classification",
    dataset_id: "ds-20250601-0001",
    target: "activity",
    features: ["molwt", "logp", "tpsa"],
    n_train_rows: 96,
    best_params: { C: 1.0 },
    cv_scores: [0.9, 0.89],
    cv_mean: 0.895,
    cv_std: 0.02,
    fit_seconds: 0.19,
    created_at: "2025-06-01T10:00:03+00:00",
  },
];

const REPORT_ARTIFACT = {
  artifact_id: "art-20250601-0042",
  kind: "report",
  filename: "logistic_regression-report.pdf",
  content_type: "application/pdf",
  size_bytes: 48310,
  sha256: "1f1f1f1f1f1f1f1f",
  created_at: "2025-06-01T10:05:00+00:00",
  meta: {},
  provenance: {},
  download_url: "/api/v1/artifacts/art-20250601-0042/download",
};

beforeEach(() => {
  saveLaneMocks.saveDownloadedBlob.mockReset().mockResolvedValue({
    saved: true,
    channel: "browser-anchor",
    filename: "logistic_regression-report.pdf",
    path: null,
    cancelled: false,
    read_back_verified: null,
  });
  mlMocks.catalog.mockResolvedValue({
    models: [
      {
        name: "logistic_regression",
        task: "classification",
        available: true,
        requires: null,
        notes: "",
        probability: "native",
      },
    ],
  });
  mlMocks.trained.mockResolvedValue({ models: [...TRAINED] });
  mlMocks.modelReport.mockReset();
  downloadMock.mockReset();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
});

describe("the per-model PDF report action (POST /ml/report)", () => {
  it("generates the report in sync mode with the model's own dataset, then downloads it digest-verified", async () => {
    mlMocks.modelReport.mockResolvedValue({
      mode: "sync",
      artifact: REPORT_ARTIFACT,
      modelId: "mdl-20250601-0001",
    });
    downloadMock.mockResolvedValue({
      blob: new Blob(["%PDF-1.4"], { type: "application/pdf" }),
      filename: "logistic_regression-report.pdf",
      digest_verified: true,
      actual_sha256: "1f1f1f1f1f1f1f1f",
    });
    render(<ModelRegistry />);

    const row = await screen.findByRole("row", {
      name: /trained model mdl-20250601-0001/,
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: "generate the PDF report for logistic_regression",
      }),
    );

    await waitFor(() => {
      expect(mlMocks.modelReport).toHaveBeenCalledWith({
        modelId: "mdl-20250601-0001",
        datasetId: "ds-20250601-0001",
        mode: "sync",
      });
    });
    await waitFor(() => {
      expect(downloadMock).toHaveBeenCalledWith("art-20250601-0042");
    });
    await waitFor(() => {
      expect(screen.getByText(/report logistic_regression-report.pdf/)).toBeInTheDocument();
    });
    expect(screen.getByText(/digest verified/)).toBeInTheDocument();
    expect(row).toBeInTheDocument();
  });

  it("surfaces the honest 404 (an evicted model_id) verbatim", async () => {
    mlMocks.modelReport.mockRejectedValue(
      new Error("API 404: Unknown model_id."),
    );
    render(<ModelRegistry />);

    await screen.findByRole("row", {
      name: /trained model mdl-20250601-0001/,
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: "generate the PDF report for logistic_regression",
      }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Unknown model_id/);
    });
    expect(downloadMock).not.toHaveBeenCalled();
  });
});

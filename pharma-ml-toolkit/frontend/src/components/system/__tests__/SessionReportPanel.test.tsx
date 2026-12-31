import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  runsList: vi.fn(),
  runsDetail: vi.fn(),
  jobsList: vi.fn(),
  artifactsList: vi.fn(),
  report: vi.fn(),
  saveArtifact: vi.fn(),
}));

vi.mock("@/services/runs/client", () => ({
  runsApi: { list: mocks.runsList, detail: mocks.runsDetail },
}));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { list: mocks.jobsList },
}));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { list: mocks.artifactsList },
}));
vi.mock("@/services/visualization/client", () => ({
  vizApi: { report: mocks.report },
}));
vi.mock("@/services/artifacts/download", () => ({
  saveArtifact: mocks.saveArtifact,
}));

import { SessionReportPanel } from "@/components/system/SessionReportPanel";

const RUN = {
  run_id: "run-001",
  family: "ml.train",
  mode: "sync",
  status: "completed",
  job_id: "job-001",
  dataset_id: "ds-001",
  dataset_name: "qsar.csv",
  model_name: "Ridge",
  task: "regression",
  metric: 0.81,
  cv_folds: 5,
  selection_score: 0.83,
  score_role: "hyperparameter_selection",
  random_seed: 42,
  created_at: "2026-12-30T00:00:00Z",
  started_at: "2026-12-30T00:00:01Z",
  completed_at: "2026-12-30T00:00:03Z",
  error: null,
};

const JOB = {
  job_id: "job-001",
  operation: "ml.train",
  workspace: "machine-learning",
  state: "COMPLETED",
  created_at: "2026-12-30T00:00:00Z",
  started_at: "2026-12-30T00:00:01Z",
  completed_at: "2026-12-30T00:00:03Z",
  progress: 100,
  stage: "completed",
  configuration: { model: "Ridge" },
  cancellation: "not_requested",
  error: null,
};

const ARTIFACT = {
  artifact_id: "artifact-session-report",
  kind: "report",
  filename: "PharmaML-Studio-Session-Report.html",
  content_type: "text/html; charset=utf-8",
  size_bytes: 8192,
  sha256: "a".repeat(64),
  created_at: "2026-12-30T00:00:04Z",
  meta: { title: "PharmaML Studio — Session Report" },
  provenance: { workflow: "imagelab" },
  download_url: "/api/v1/artifacts/artifact-session-report/download",
};

const RUN_DETAIL = {
  ...RUN,
  dataset: {
    dataset_id: "ds-001",
    name: "qsar.csv",
    source_filename: "qsar.csv",
    size_bytes: 1000,
    shape: [100, 8],
    target: "pIC50",
    task: "regression",
    n_features: 7,
    created_at: "2026-12-29T00:00:00Z",
  },
  feature_configuration: { feature_names: ["MolWt", "LogP"], n_features: 2, target: "pIC50" },
  preprocessing: { enabled: true, pipeline: "median + standard scaler" },
  algorithm: { name: "Ridge", task: "regression", toolkit_version: "1.2.314" },
  hyperparameters: { requested: { alpha: 1 }, tuned: false, best_params: null },
  cross_validation: { cv_folds: 5, tuning: false, n_jobs_requested: 1, n_jobs_effective: 1, parallelism_advisory: null },
  evaluation: { cv_scores: [0.8, 0.82], cv_mean: 0.81, cv_std: 0.01, primary_metric: "r2" },
  model_artifact: null,
  environment: { toolkit: "1.2.314", python: "3.12", platform: "Windows", machine: "x86_64", packages: {}, numeric_environment: {} },
  logs: { job_id: "job-001", stage: "completed", history: "" },
  schema: "pharmaml-experiment-run/1",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.runsList.mockResolvedValue({ runs: [RUN], count: 1 });
  mocks.runsDetail.mockResolvedValue(RUN_DETAIL);
  mocks.jobsList.mockResolvedValue({ jobs: [JOB] });
  mocks.artifactsList.mockResolvedValue([ARTIFACT]);
  mocks.report.mockResolvedValue({ mode: "sync", title: "Session Report", stages: ["metrics", "tables"], figures: 0, artifact: ARTIFACT });
  mocks.saveArtifact.mockResolvedValue({
    saved: true,
    channel: "tauri-save-dialog",
    filename: ARTIFACT.filename,
    path: "C:\\Reports\\PharmaML-Studio-Session-Report.html",
    size_bytes: ARTIFACT.size_bytes,
    sha256: ARTIFACT.sha256,
    actual_sha256: ARTIFACT.sha256,
    digest_verified: true,
    read_back_verified: true,
    cancelled: false,
  });
});

describe("SessionReportPanel", () => {
  it("builds a report from persisted runs, jobs, artifacts and environment snapshots", async () => {
    const user = userEvent.setup();
    render(<SessionReportPanel />);

    await user.click(screen.getByRole("button", { name: "Generate HTML report" }));

    await waitFor(() => {
      expect(mocks.runsList).toHaveBeenCalledWith({ limit: 100 });
      expect(mocks.jobsList).toHaveBeenCalled();
      expect(mocks.artifactsList).toHaveBeenCalledWith({ limit: 200 });
      expect(mocks.runsDetail).toHaveBeenCalledWith("run-001");
    });
    expect(mocks.report).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "PharmaML Studio — Session Report",
        theme: "auto",
        mode: "sync",
        metrics: expect.objectContaining({
          runs_total: 1,
          runs_completed: 1,
          jobs_total: 1,
          artifacts_total: 1,
        }),
        tables: expect.arrayContaining([
          expect.objectContaining({
            heading: "Persisted experiment runs",
            rows: expect.arrayContaining([
              expect.objectContaining({
                primary_metric: 0.81,
                cv_folds: 5,
                selection_score: 0.83,
                score_role: "hyperparameter_selection",
              }),
            ]),
          }),
        ]),
        tables: expect.arrayContaining([
          expect.objectContaining({ heading: "Persisted experiment runs" }),
          expect.objectContaining({ heading: "Recent jobs" }),
          expect.objectContaining({ heading: "Managed artifacts" }),
          expect.objectContaining({ heading: "Run configuration and environment snapshots" }),
        ]),
      }),
    );
    expect(await screen.findByText(ARTIFACT.filename)).toBeInTheDocument();
  });

  it("downloads the generated HTML through the verified artifact save service", async () => {
    const user = userEvent.setup();
    render(<SessionReportPanel />);

    await user.click(screen.getByRole("button", { name: "Generate HTML report" }));
    await screen.findByText(ARTIFACT.filename);
    await user.click(screen.getByRole("button", { name: "Download verified report" }));

    await waitFor(() => {
      expect(mocks.saveArtifact).toHaveBeenCalledWith({
        artifact_id: ARTIFACT.artifact_id,
        filename: ARTIFACT.filename,
        sha256: ARTIFACT.sha256,
      });
    });
    expect(await screen.findByText(/Digest verified: local SHA-256 matches/i)).toBeInTheDocument();
  });

  it("allows a smaller report without environment detail tables", async () => {
    const user = userEvent.setup();
    render(<SessionReportPanel />);

    await user.click(screen.getByLabelText(/Include configuration and environment details/i));
    await user.click(screen.getByRole("button", { name: "Generate HTML report" }));

    await waitFor(() => expect(mocks.report).toHaveBeenCalled());
    const request = mocks.report.mock.calls[0]?.[0] as { tables: readonly { heading: string }[] };
    expect(request.tables.map((table) => table.heading)).not.toContain(
      "Run configuration and environment snapshots",
    );
  });
});

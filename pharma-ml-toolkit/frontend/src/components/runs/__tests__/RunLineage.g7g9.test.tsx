/**
 * The RunLineage G-7/G-9 connect-up lanes — the r426 consumers of the
 * two part24 backend-only operations:
 *
 *   the G-7 comparison — the bulk checkboxes feed POST
 *                        /api/v1/runs/compare (2..8 selected): the
 *                        compatibility-gated answer renders the rows
 *                        with the best-cv-mean chip + the descriptive
 *                        notice; the backend's typed refusal (the
 *                        incomparable dimension named) surfaces
 *                        verbatim, never coerced;
 *   the G-9 environment — the expanded row's "read the card" action
 *     card              rides GET /api/v1/runs/{run_id}/environment-
 *                        card: provenance FROM the stored record with
 *                        the honest nulls named, cached per run_id.
 *
 * The runs service is mocked at the module boundary only; the
 * component, its state machine and the DOM are the real ones.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const runsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  detail: vi.fn(),
  trash: vi.fn(),
  compare: vi.fn(),
  environmentCard: vi.fn(),
}));
const downloadMocks = vi.hoisted(() => ({
  downloadJson: vi.fn(),
}));
vi.mock("@/services/runs/client", () => ({
  runsApi: {
    list: runsMocks.list,
    detail: runsMocks.detail,
    trash: runsMocks.trash,
    compare: runsMocks.compare,
    environmentCard: runsMocks.environmentCard,
  },
}));
vi.mock("@/services/downloadJson", () => ({
  downloadJson: downloadMocks.downloadJson,
}));

import { RunLineage } from "@/components/runs/RunLineage";
import type { ExperimentRun, RunSummary } from "@/services/runs/types";

const SUMMARY: RunSummary = {
  run_id: "run-4f0a9c21b7d3",
  family: "ml.train",
  mode: "sync",
  status: "completed",
  job_id: null,
  dataset_id: "ds-20250601-0001",
  dataset_name: "Walkthrough classification",
  model_name: "logistic_regression",
  task: "classification",
  metric: 0.9123,
  cv_folds: 5,
  selection_score: null,
  score_role: null,
  random_seed: 42,
  created_at: "2025-06-01T10:00:00+00:00",
  started_at: "2025-06-01T10:00:01+00:00",
  completed_at: "2025-06-01T10:00:03+00:00",
  error: null,
};

const FULL_RUN: ExperimentRun = {
  ...SUMMARY,
  schema: "pharmaml-experiment-run/1",
  dataset: {
    dataset_id: "ds-20250601-0001",
    name: "Walkthrough classification",
    source_filename: "walkthrough_classification.csv",
    size_bytes: 43883,
    shape: [120, 9],
    target: "activity",
    task: "classification",
    n_features: 8,
    created_at: "2025-06-01T09:00:00+00:00",
  },
  feature_configuration: {
    feature_names: ["molwt", "logp", "tpsa"],
    n_features: 8,
    target: "activity",
  },
  preprocessing: {
    enabled: true,
    pipeline: "median imputation -> StandardScaler",
  },
  algorithm: {
    name: "logistic_regression",
    task: "classification",
    toolkit_version: "1.2.291",
  },
  hyperparameters: {
    requested: { C: 0.5 },
    tuned: true,
    best_params: { C: 0.5 },
    hpo_report: null,
  },
  cross_validation: {
    cv_folds: 5,
    tuning: true,
    n_jobs_requested: 1,
    n_jobs_effective: 1,
    parallelism_advisory: null,
  },
  evaluation: {
    cv_scores: [0.91, 0.92],
    cv_mean: 0.9123,
    cv_std: 0.0141,
    primary_metric: "roc_auc_ovo (balanced_accuracy without predict_proba)",
    selection_score: null,
    score_role: null,
    metric_name: null,
    metric_direction: null,
  },
  model_artifact: null,
  environment: {
    toolkit: "1.2.291",
    python: "3.12.3",
    platform: "Linux-6.8.0-x86_64",
    machine: "x86_64",
    packages: { numpy: "2.2.0", rdkit: null },
    numeric_environment: { OMP_NUM_THREADS: "4" },
  },
  logs: { job_id: null, stage: "completed", history: "sync mode (no job history)" },
  error: null,
};

const ENV_CARD = {
  run_id: "run-4f0a9c21b7d3",
  card: {
    schema: "pharmaml-environment-card/1",
    app_version: "1.2.291",
    git_revision: null,
    python_version: "3.12.3",
    platform_string: "Linux-6.8.0-x86_64",
    machine: "x86_64",
    packages: { numpy: "2.2.0", rdkit: null },
    requirements_sha256: null,
    seed: 42,
    config_hash: "sha256:abcdef0123456789",
    numeric_environment: { OMP_NUM_THREADS: "4" },
    collected_at: "2025-06-01T10:00:03+00:00",
    source: "stored run record (not re-sampled)",
    derived_nulls:
      "cpu/gpu/requirements_sha256/frontend_version are null because the stored environment snapshot predates the card schema; the live builder carries them",
  },
};

const COMPARISON = {
  schema: "pharmaml-run-comparison/1",
  task: "classification",
  primary_metric: "roc_auc_ovo (balanced_accuracy without predict_proba)",
  metric_semantics: "higher is better (stored cv convention)",
  dataset_id: "ds-20250601-0001",
  dataset_shape: [120, 9],
  dataset_target: "activity",
  runs: [
    {
      run_id: "run-4f0a9c21b7d3",
      model_name: "logistic_regression",
      mode: "sync",
      random_seed: 42,
      cv_mean: 0.9123,
      cv_std: 0.0141,
      cv_scores: [0.91, 0.92],
      tuned: true,
      best_params: { C: 0.5 },
      preprocessing: "median imputation -> StandardScaler",
      created_at: "2025-06-01T10:00:03+00:00",
    },
    {
      run_id: "run-2",
      model_name: "random_forest",
      mode: "sync",
      random_seed: 7,
      cv_mean: 0.88,
      cv_std: 0.03,
      cv_scores: [0.85, 0.91],
      tuned: false,
      best_params: null,
      preprocessing: null,
      created_at: "2025-06-01T11:00:03+00:00",
    },
  ],
  best_run_id: "run-4f0a9c21b7d3",
  notice:
    "descriptive comparison only — identical metric names do not prove scientific superiority",
};

beforeEach(() => {
  runsMocks.list.mockReset();
  runsMocks.detail.mockReset();
  runsMocks.trash.mockReset();
  runsMocks.compare.mockReset();
  runsMocks.environmentCard.mockReset();
  downloadMocks.downloadJson.mockReset();
  runsMocks.trash.mockResolvedValue([]);
});

describe("the G-9 environment card lane", () => {
  it("reads the card from the stored record on demand and renders it with the honest nulls", async () => {
    runsMocks.list.mockResolvedValue({ runs: [SUMMARY], count: 1 });
    runsMocks.detail.mockResolvedValue(FULL_RUN);
    runsMocks.environmentCard.mockResolvedValue(ENV_CARD);
    render(<RunLineage />);

    await userEvent.click(await screen.findByRole("row", { name: "run run-4f0a9c21b7d3" }));

    // the card action rides the expanded detail area
    await userEvent.click(
      screen.getByRole("button", {
        name: "Read the environment card for run run-4f0a9c21b7d3",
      }),
    );

    await waitFor(() => {
      expect(runsMocks.environmentCard).toHaveBeenCalledWith("run-4f0a9c21b7d3");
    });
    await waitFor(() => {
      expect(screen.getByText("pharmaml-environment-card/1")).toBeInTheDocument();
    });
    // the card's app_version + python join the lineage block's own pins
    expect(screen.getAllByText("1.2.291").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("3.12.3").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/stored environment snapshot predates/)).toBeInTheDocument();
    expect(screen.getByText(/OMP_NUM_THREADS=4/)).toBeInTheDocument();
  });

  it("caches the card per run_id — a re-read never refetches", async () => {
    runsMocks.list.mockResolvedValue({ runs: [SUMMARY], count: 1 });
    runsMocks.detail.mockResolvedValue(FULL_RUN);
    runsMocks.environmentCard.mockResolvedValue(ENV_CARD);
    render(<RunLineage />);

    await userEvent.click(await screen.findByRole("row", { name: "run run-4f0a9c21b7d3" }));
    await userEvent.click(
      screen.getByRole("button", {
        name: "Read the environment card for run run-4f0a9c21b7d3",
      }),
    );
    await waitFor(() => {
      expect(screen.getByText("pharmaml-environment-card/1")).toBeInTheDocument();
    });

    // the button is disabled once the card is cached
    expect(
      screen.getByRole("button", {
        name: "Read the environment card for run run-4f0a9c21b7d3",
      }),
    ).toBeDisabled();
    expect(runsMocks.environmentCard).toHaveBeenCalledTimes(1);
  });
});

describe("the G-7 comparison lane", () => {
  it("compares the checked rows and renders the compatibility-gated answer", async () => {
    runsMocks.list.mockResolvedValue({
      runs: [SUMMARY, { ...SUMMARY, run_id: "run-2", model_name: "random_forest" }],
      count: 2,
    });
    runsMocks.compare.mockResolvedValue(COMPARISON);
    render(<RunLineage />);

    await screen.findByRole("row", { name: "run run-4f0a9c21b7d3" });
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: "Select run run-4f0a9c21b7d3 for bulk actions",
      }),
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Select run run-2 for bulk actions" }),
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Compare the selected runs through the G-7 lane" }),
    );

    await waitFor(() => {
      expect(runsMocks.compare).toHaveBeenCalledWith([
        "run-4f0a9c21b7d3",
        "run-2",
      ]);
    });
    await waitFor(() => {
      expect(screen.getByText(/2 runs · task classification/)).toBeInTheDocument();
    });
    expect(screen.getByText("best cv mean")).toBeInTheDocument();
    expect(
      screen.getByText(/descriptive comparison only/),
    ).toBeInTheDocument();
    const downloadButton = screen.getByRole("button", {
      name: "Download JSON",
    });
    await userEvent.click(downloadButton);
    expect(downloadMocks.downloadJson).toHaveBeenCalledWith(
      "cross-workflow-comparison.json",
      COMPARISON,
    );
  });

  it("keeps the compare button disabled until two rows are checked", async () => {
    runsMocks.list.mockResolvedValue({ runs: [SUMMARY], count: 1 });
    render(<RunLineage />);

    await screen.findByRole("row", { name: "run run-4f0a9c21b7d3" });
    expect(
      screen.getByRole("button", { name: "Compare the selected runs through the G-7 lane" }),
    ).toBeDisabled();

    await userEvent.click(
      screen.getByRole("checkbox", {
        name: "Select run run-4f0a9c21b7d3 for bulk actions",
      }),
    );
    expect(
      screen.getByRole("button", { name: "Compare the selected runs through the G-7 lane" }),
    ).toBeDisabled();
  });

  it("surfaces the incomparability refusal with the dimension named, never coerced", async () => {
    runsMocks.list.mockResolvedValue({
      runs: [SUMMARY, { ...SUMMARY, run_id: "run-2", task: "regression" }],
      count: 2,
    });
    runsMocks.compare.mockRejectedValue(
      new Error(
        "API 422: incomparable task types: 'classification' vs 'regression' (run run-2) — classification and regression metrics are not commensurable",
      ),
    );
    render(<RunLineage />);

    await screen.findByRole("row", { name: "run run-4f0a9c21b7d3" });
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: "Select run run-4f0a9c21b7d3 for bulk actions",
      }),
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Select run run-2 for bulk actions" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Compare the selected runs through the G-7 lane" }),
    );

    await waitFor(() => {
      expect(screen.getByText(/incomparable task types/)).toBeInTheDocument();
    });
  });
});

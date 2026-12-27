import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ActiveLearningPanel } from "@/features/datasets/ActiveLearningPanel";
import { ApiError, api } from "@/services/api/client";
import type { DatasetView } from "@/services/datasets/client";
import { en, fmt3, fmtN } from "@/services/i18n";

/**
 * part35 Phase 4 — the active-learning panel contract: the real
 * request body to the active-learning route, rendered candidate counts
 * and retention rows, and the engine's typed validation error shown
 * verbatim in the alert.
 */

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, post: vi.fn() } };
});

const LABELED: DatasetView = {
  dataset_id: "ds-lab",
  name: "labeled.csv",
  source_filename: "labeled.csv",
  size_bytes: 1024,
  shape: [24, 4],
  columns: ["x1", "x2", "smiles", "y"],
  target: "y",
  task: "classification",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: [0, 1],
  class_counts: { "0": 12, "1": 12 },
  dropped_columns: ["smiles"],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-27T00:00:00Z",
};

const POOL: DatasetView = {
  ...LABELED,
  dataset_id: "ds-pool",
  name: "pool.csv",
  source_filename: "pool.csv",
  shape: [20, 5],
  columns: ["x1", "x2", "smiles", "cid", "y"],
};

const ANSWER = {
  run_id: "al-run-1",
  labeled_dataset_id: "ds-lab",
  pool_dataset_id: "ds-pool",
  feature_columns: ["x1", "x2"],
  target_column: "y",
  smiles_column: "smiles",
  id_column: "cid",
  settings: { strategy: "uncertainty", n_query: 10, random_state: 0 },
  counts: { n_labeled: 24, n_pool: 20, n_selected: 5 },
  columns: [
    "id",
    "smiles",
    "predicted",
    "predicted_class",
    "max_probability",
    "uncertainty",
    "rationale",
    "strategy",
    "round",
  ],
  candidates: [
    {
      id: "pool-01",
      smiles: "CCCO",
      predicted: 0,
      predicted_class: "0",
      max_probability: 0.55,
      uncertainty: 0.45,
      rationale: "least confident: max P=0.550 for class 0",
      strategy: "uncertainty",
      round: 0,
    },
  ],
  exported_ids: ["pool-01"],
  strategies: [
    "uncertainty",
    "margin",
    "entropy",
    "committee",
    "diversity",
    "representative",
  ],
  engine: "pharmaml.ml.active_learning",
};

const IMPORT_ANSWER = {
  run_id: "al-run-1",
  labeled_dataset_id: "ds-lab",
  pool_dataset_id: "ds-pool",
  imported: 1,
  skipped: 1,
  counts: { n_labeled: 25, n_pool: 19, n_exported: 5, n_imported_total: 1 },
  imported_ids: ["pool-01"],
  skipped_ids: ["pool-02"],
  exported_ids: ["pool-01", "pool-02", "pool-03", "pool-04", "pool-05"],
  engine: "pharmaml.ml.active_learning",
};

const RETRAIN_ANSWER = {
  run_id: "al-run-1",
  round: 1,
  model_class: "RandomForestClassifier",
  counts: { n_labeled: 25, n_pool: 19, n_exported: 5, n_imported_total: 1 },
  engine: "pharmaml.ml.active_learning",
};

function fillForm() {
  fireEvent.change(
    screen.getByLabelText(en.datasetsActiveLearning.poolDatasetLabel),
    { target: { value: "ds-pool" } },
  );
  fireEvent.click(screen.getByRole("checkbox", { name: "x1" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "x2" }));
  fireEvent.change(
    screen.getByLabelText(en.datasetsActiveLearning.smilesColumnLabel),
    { target: { value: "smiles" } },
  );
  fireEvent.change(
    screen.getByLabelText(en.datasetsActiveLearning.idColumnLabel),
    { target: { value: "cid" } },
  );
}

describe("ActiveLearningPanel (part35 Phase 4)", () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset();
  });

  it("sends the real query body and renders ranked candidates", async () => {
    vi.mocked(api.post).mockResolvedValue(ANSWER);
    render(
      <ActiveLearningPanel
        datasets={[LABELED, POOL]}
        selectedId="ds-lab"
      />,
    );
    fillForm();
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.runButton,
      }),
    );
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        fmt3(en.datasetsActiveLearning.summaryTemplate, "5", "24", "20"),
      );
    });
    expect(api.post).toHaveBeenCalledWith(
      "/api/v1/ml/active-learning/query",
      {
        labeled_dataset_id: "ds-lab",
        pool_dataset_id: "ds-pool",
        feature_columns: ["x1", "x2"],
        target_column: "y",
        smiles_column: "smiles",
        id_column: "cid",
        strategy: "uncertainty",
        n_query: 10,
        random_state: 0,
      },
    );
    expect(screen.getByText("pool-01")).toBeTruthy();
    expect(screen.getByText("CCCO")).toBeTruthy();
    expect(
      screen.getByText("least confident: max P=0.550 for class 0"),
    ).toBeTruthy();
  });

  it("surfaces the engine's typed validation error verbatim", async () => {
    vi.mocked(api.post).mockRejectedValue(
      new ApiError(422, "target column 'y' not in labeled"),
    );
    render(
      <ActiveLearningPanel
        datasets={[LABELED, POOL]}
        selectedId="ds-lab"
      />,
    );
    fillForm();
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.runButton,
      }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("API 422");
    expect(alert.textContent).toContain("target column 'y' not in labeled");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("imports measured labels for the exported IDs through the import route", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce(ANSWER)
      .mockResolvedValueOnce(IMPORT_ANSWER);
    render(
      <ActiveLearningPanel
        datasets={[LABELED, POOL]}
        selectedId="ds-lab"
      />,
    );
    fillForm();
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.runButton,
      }),
    );
    await screen.findByText("al-run-1");
    fireEvent.change(
      screen.getByLabelText(en.datasetsActiveLearning.importLabelsLabel),
      { target: { value: "pool-01,1\npool-02,\n" } },
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.importButton,
      }),
    );
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/ml/active-learning/import-labels",
        {
          run_id: "al-run-1",
          labels: [
            { id: "pool-01", experimental_label: 1 },
            { id: "pool-02", experimental_label: null },
          ],
        },
      );
    });
    await waitFor(() => {
      expect(
        screen.getByText(
          fmtN(en.datasetsActiveLearning.importSummaryTemplate, [
            "1",
            "1",
            "25",
            "19",
          ]),
        ),
      ).toBeTruthy();
    });
  });

  it("shows the server's typed refusal for an unexported label ID", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce(ANSWER)
      .mockRejectedValueOnce(
        new ApiError(
          422,
          "id 'row-99' was never exported by query() — refusing",
        ),
      );
    render(
      <ActiveLearningPanel
        datasets={[LABELED, POOL]}
        selectedId="ds-lab"
      />,
    );
    fillForm();
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.runButton,
      }),
    );
    await screen.findByText("al-run-1");
    fireEvent.change(
      screen.getByLabelText(en.datasetsActiveLearning.importLabelsLabel),
      { target: { value: "row-99,1" } },
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.importButton,
      }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("API 422");
    expect(alert.textContent).toContain(
      "id 'row-99' was never exported by query() — refusing",
    );
  });

  it("retrains the stored run after labels are imported", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce(ANSWER)
      .mockResolvedValueOnce(IMPORT_ANSWER)
      .mockResolvedValueOnce(RETRAIN_ANSWER);
    render(
      <ActiveLearningPanel
        datasets={[LABELED, POOL]}
        selectedId="ds-lab"
      />,
    );
    fillForm();
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.runButton,
      }),
    );
    await screen.findByText("al-run-1");
    fireEvent.change(
      screen.getByLabelText(en.datasetsActiveLearning.importLabelsLabel),
      { target: { value: "pool-01,1" } },
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.importButton,
      }),
    );
    await screen.findByText(
      fmtN(en.datasetsActiveLearning.importSummaryTemplate, [
        "1",
        "1",
        "25",
        "19",
      ]),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.retrainButton,
      }),
    );
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/ml/active-learning/retrain",
        { run_id: "al-run-1" },
      );
    });
    await waitFor(() => {
      expect(
        screen.getByText(
          fmtN(en.datasetsActiveLearning.retrainSummaryTemplate, [
            "1",
            "25",
            "19",
            "RandomForestClassifier",
          ]),
        ),
      ).toBeTruthy();
    });
  });

  it("shows the server's typed refusal for a retrain without imported labels", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce(ANSWER)
      .mockRejectedValueOnce(
        new ApiError(
          422,
          "run 'al-run-1' has no imported labels yet — import labels before retraining",
        ),
      );
    render(
      <ActiveLearningPanel
        datasets={[LABELED, POOL]}
        selectedId="ds-lab"
      />,
    );
    fillForm();
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.runButton,
      }),
    );
    await screen.findByText("al-run-1");
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsActiveLearning.retrainButton,
      }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("API 422");
    expect(alert.textContent).toContain("has no imported labels yet");
  });

  it("shows the empty-registry note when no dataset exists", () => {
    render(<ActiveLearningPanel datasets={[]} selectedId={null} />);
    expect(
      screen.getByText(en.datasetsActiveLearning.needDatasets),
    ).toBeTruthy();
  });
});

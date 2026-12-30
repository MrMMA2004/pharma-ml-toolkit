import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const reshapeMock = vi.hoisted(() => ({ reshape: vi.fn() }));

vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { reshape: reshapeMock.reshape },
}));

import { DatasetTableToolsPanel } from "@/features/datasets/DatasetTableToolsPanel";
import type {
  DatasetView,
  TableReshapePreview,
  TableReshapeRegistered,
} from "@/services/datasets/client";

const SOURCE: DatasetView = {
  dataset_id: "ds-source",
  name: "potency.csv",
  source_filename: "potency.csv",
  size_bytes: 4096,
  shape: [4, 3],
  columns: ["SMILES", "pIC50", "batch"],
  target: "pIC50",
  task: "regression",
  n_features: 2,
  feature_names: ["SMILES", "batch"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["batch"],
  summary: {},
  created_at: "2026-12-30T00:00:00Z",
};

const PREVIEW: TableReshapePreview = {
  mode: "preview",
  source_dataset_id: SOURCE.dataset_id,
  second_dataset_id: null,
  shape: [3, 3],
  preview: {
    columns: ["SMILES", "pIC50", "batch"],
    rows: [
      ["CCO", 6.1, "b1"],
      ["CC", 5.2, "b1"],
      ["CCC", 7.3, "b2"],
    ],
    n_rows: 3,
    returned: 3,
    truncated: false,
  },
  suggested_target: "pIC50",
  report: {
    operation: "filter",
    rows_in: 4,
    rows_out: 3,
    columns_in: 3,
    columns_out: 3,
    detail: "kept 3 of 4 rows",
    dropped: [],
    summary: "Filter: kept 3 of 4 rows.",
  },
};

const DERIVED: DatasetView = {
  ...SOURCE,
  dataset_id: "ds-derived",
  name: "potency.csv (filter)",
  source_filename: "potency-filter.csv",
  shape: [3, 3],
};

const REGISTERED: TableReshapeRegistered = {
  mode: "registered",
  source_dataset_id: SOURCE.dataset_id,
  dataset: DERIVED,
  report: PREVIEW.report,
};

function renderPanel(onRegistered = vi.fn()) {
  return render(
    <DatasetTableToolsPanel
      datasets={[SOURCE]}
      selected={SOURCE}
      onRegistered={onRegistered}
    />,
  );
}

beforeEach(() => {
  // Clear queued mock implementations as well as call history. A previous
  // assertion failure must not leak a pending one-time response into the
  // next test and make it look like the API returned the wrong mode.
  reshapeMock.reshape.mockReset();
});

describe("DatasetTableToolsPanel", () => {
  it("previews a safe filter, requires the matching preview, and registers a derived dataset", async () => {
    const user = userEvent.setup();
    const onRegistered = vi.fn();
    reshapeMock.reshape
      .mockResolvedValueOnce(PREVIEW)
      .mockResolvedValueOnce(REGISTERED);

    renderPanel(onRegistered);
    await user.selectOptions(screen.getByLabelText("Operation"), "filter");

    const filterExpression = screen.getByLabelText("Safe filter expression");
    const helpText = screen.getByText(/Supports column comparisons/);
    expect(filterExpression).toHaveAttribute("aria-describedby");
    expect(helpText).toHaveAttribute(
      "id",
      filterExpression.getAttribute("aria-describedby"),
    );
    await user.type(filterExpression, "pIC50 > 5");
    await user.click(screen.getByRole("button", { name: "Preview result" }));

    await waitFor(() => {
      expect(reshapeMock.reshape).toHaveBeenNthCalledWith(
        1,
        SOURCE.dataset_id,
        expect.objectContaining({
          operation: "filter",
          action: "preview",
          expression: "pIC50 > 5",
        }),
      );
    });

    expect(await screen.findByRole("heading", { name: "Result preview" })).toBeInTheDocument();
    expect(screen.getByText(/Filter: kept 3 of 4 rows\./)).toBeInTheDocument();
    expect(screen.getByLabelText("Target column for the derived dataset")).toHaveValue("pIC50");

    const register = screen.getByRole("button", { name: "Register derived dataset" });
    expect(register).toBeEnabled();
    await user.click(register);

    await waitFor(() => {
      expect(reshapeMock.reshape).toHaveBeenNthCalledWith(
        2,
        SOURCE.dataset_id,
        expect.objectContaining({
          operation: "filter",
          action: "register",
          expression: "pIC50 > 5",
          target: "pIC50",
        }),
      );
      expect(onRegistered).toHaveBeenCalledWith(DERIVED.dataset_id);
    });
  });

  it("refuses registration after the operation settings change without a fresh preview", async () => {
    const user = userEvent.setup();
    reshapeMock.reshape.mockResolvedValueOnce(PREVIEW);
    renderPanel();
    await user.selectOptions(screen.getByLabelText("Operation"), "filter");

    const expression = screen.getByLabelText("Safe filter expression");
    await user.type(expression, "pIC50 > 5");
    await user.click(screen.getByRole("button", { name: "Preview result" }));
    expect(await screen.findByRole("heading", { name: "Result preview" })).toBeInTheDocument();

    await user.clear(expression);
    await user.type(expression, "pIC50 > 6");

    expect(screen.getByText(/Settings changed after this preview/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Register derived dataset" })).toBeDisabled();
    expect(reshapeMock.reshape).toHaveBeenCalledTimes(1);
  });

  it("does not submit an empty filter expression", async () => {
    const onRegistered = vi.fn();
    renderPanel(onRegistered);

    fireEvent.click(screen.getByRole("button", { name: "Preview result" }));

    expect(await screen.findByText(/Filter requires an expression/i)).toBeInTheDocument();
    expect(reshapeMock.reshape).not.toHaveBeenCalled();
    expect(onRegistered).not.toHaveBeenCalled();
  });
});

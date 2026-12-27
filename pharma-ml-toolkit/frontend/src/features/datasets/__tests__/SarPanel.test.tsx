import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SarPanel } from "@/features/datasets/SarPanel";
import { ApiError, api } from "@/services/api/client";
import { en, fmt2, fmt3 } from "@/services/i18n";

/**
 * part35 Phase 4 — the SAR panel contract: real request bodies to the
 * two SAR routes, rendered MMP/cliff/transformation counts, and the
 * R-group engine's typed RDKit refusal shown verbatim in the alert.
 */

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, post: vi.fn() } };
});

const MMP_ANSWER = {
  dataset_id: "ds-1",
  smiles_column: "smiles",
  activity_column: "y",
  settings: { min_shared: 0, min_delta: 1, min_pairs: 1 },
  counts: { n_rows: 3, n_pairs: 3, n_cliffs: 2, n_transformations: 3 },
  pairs: [
    {
      context: "c1ccccc1",
      left_sub: "O",
      right_sub: "N",
      left_smiles: "c1ccccc1O",
      right_smiles: "c1ccccc1N",
      left_activity: 5.0,
      right_activity: 6.5,
      delta: 1.5,
    },
  ],
  cliffs: [
    {
      context: "c1ccccc1",
      left_sub: "O",
      right_sub: "N",
      left_smiles: "c1ccccc1O",
      right_smiles: "c1ccccc1N",
      left_activity: 5.0,
      right_activity: 6.5,
      delta: 1.5,
    },
  ],
  deltas: [
    {
      context: "c1ccccc1",
      left_sub: "O",
      right_sub: "N",
      n_pairs: 1,
      mean_delta: 1.5,
      std_delta: 0,
      mean_activity: 5.75,
    },
  ],
  summary: "2 activity cliff(s) at |delta| >= 1, out of 3 matched pair(s)",
  engine: "pharmaml.ml.sar",
};

function selectColumns() {
  fireEvent.change(screen.getByLabelText(en.datasetsSar.smilesColumnLabel), {
    target: { value: "smiles" },
  });
  fireEvent.change(screen.getByLabelText(en.datasetsSar.activityColumnLabel), {
    target: { value: "y" },
  });
}

describe("SarPanel (part35 Phase 4)", () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset();
  });

  it("sends the real MMP request body and renders the engine counts", async () => {
    vi.mocked(api.post).mockResolvedValue(MMP_ANSWER);
    render(<SarPanel datasetId="ds-1" columns={["smiles", "y"]} />);
    selectColumns();
    fireEvent.click(screen.getByRole("button", { name: en.datasetsSar.runMmpButton }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        fmt3(en.datasetsSar.mmpSummaryTemplate, "3", "2", "3"),
      );
    });
    expect(api.post).toHaveBeenCalledWith("/api/v1/chemistry/sar/mmp", {
      dataset_id: "ds-1",
      smiles_column: "smiles",
      activity_column: "y",
      min_shared: 0,
      min_delta: 1,
      min_pairs: 1,
    });
    expect(screen.getByText("c1ccccc1")).toBeTruthy();
  });

  it("surfaces the R-group RDKit refusal verbatim, not an empty table", async () => {
    vi.mocked(api.post).mockRejectedValue(
      new ApiError(
        422,
        "R-group decomposition requires RDKit — from the toolkit package root run python -m pip install -e '.[chem]'",
      ),
    );
    render(<SarPanel datasetId="ds-1" columns={["smiles", "y"]} />);
    fireEvent.change(screen.getByLabelText(en.datasetsSar.smilesColumnLabel), {
      target: { value: "smiles" },
    });
    fireEvent.change(screen.getByLabelText(en.datasetsSar.coreLabel), {
      target: { value: "c1ccccc1[*:1]" },
    });
    fireEvent.click(screen.getByRole("button", { name: en.datasetsSar.runRgroupsButton }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("API 422");
    expect(alert.textContent).toContain("R-group decomposition requires RDKit");
    expect(api.post).toHaveBeenCalledWith("/api/v1/chemistry/sar/rgroups", {
      dataset_id: "ds-1",
      smiles_column: "smiles",
      core: "c1ccccc1[*:1]",
    });
  });

  it("renders the R-group table when the engine answers", async () => {
    vi.mocked(api.post).mockResolvedValue({
      dataset_id: "ds-1",
      smiles_column: "smiles",
      activity_column: null,
      core: "c1ccccc1[*:1]",
      columns: ["smiles", "R1", "valid"],
      counts: { n_rows: 3, n_valid: 2 },
      rows: [
        { smiles: "c1ccccc1O", R1: "O", valid: true },
        { smiles: "c1ccccc1N", R1: "N", valid: true },
        { smiles: "CCO", R1: null, valid: false },
      ],
      engine: "pharmaml.ml.sar",
    });
    render(<SarPanel datasetId="ds-1" columns={["smiles", "y"]} />);
    fireEvent.change(screen.getByLabelText(en.datasetsSar.smilesColumnLabel), {
      target: { value: "smiles" },
    });
    fireEvent.change(screen.getByLabelText(en.datasetsSar.coreLabel), {
      target: { value: "c1ccccc1[*:1]" },
    });
    fireEvent.click(screen.getByRole("button", { name: en.datasetsSar.runRgroupsButton }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        fmt2(en.datasetsSar.rgroupsSummaryTemplate, "3", "2"),
      );
    });
    expect(screen.getByText("c1ccccc1O")).toBeTruthy();
    expect(screen.getByText("R1")).toBeTruthy();
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CellLineAnalysisLane } from "@/features/ml/CellLineAnalysisLane";
import type { DatasetView } from "@/services/datasets/client";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

const biologyMocks = vi.hoisted(() => ({ analyze: vi.fn() }));
vi.mock("@/services/biology/client", () => ({
  biologyApi: { analyze: biologyMocks.analyze },
}));

const SCREEN_DATASET = {
  dataset_id: "screen-1",
  name: "GDSC response screen",
  columns: ["cell_line", "compound", "tissue", "LN_IC50", "AUC"],
} as unknown as DatasetView;

const AUDIT_RESPONSE = {
  operation: "screen-audit",
  screen: {
    n_rows: 8,
    n_cell_lines: 4,
    n_compounds: 2,
    n_pairs: 8,
    metrics: ["LN_IC50", "AUC"],
    compounds: ["Drug A", "Drug B"],
    summary: "4 cell lines x 2 compounds",
  },
  audit: {
    columns: ["issue", "detail", "count"],
    rows: [{ issue: "duplicate pairs", detail: "A / Drug A", count: 2 }],
    total_rows: 1,
    truncated: false,
  },
  replicate_variability: {
    columns: ["cell_line", "compound", "metric", "cv_pct"],
    rows: [{ cell_line: "A", compound: "Drug A", metric: "LN_IC50", cv_pct: 12.5 }],
    total_rows: 1,
    truncated: false,
  },
  compound_summary: null,
  note: "Read-only audit.",
};

describe("CellLineAnalysisLane", () => {
  beforeEach(() => biologyMocks.analyze.mockReset());

  it("audits a registered screen, discovers metrics and compounds, and forwards real result rows", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn<(payload: StageResultPayload | null) => void>();
    biologyMocks.analyze.mockResolvedValue(AUDIT_RESPONSE);

    render(<CellLineAnalysisLane datasets={[SCREEN_DATASET]} onResult={onResult} />);

    const combos = screen.getAllByRole("combobox");
    const datasetSelect = combos[1];
    if (!datasetSelect) throw new Error("Response dataset selector was not rendered.");
    await user.selectOptions(datasetSelect, "screen-1");

    await user.click(screen.getByRole("button", { name: "Audit response screen" }));

    await waitFor(() => expect(biologyMocks.analyze).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "screen-audit",
        screen_dataset_id: "screen-1",
        cell_column: "cell_line",
        compound_column: "compound",
        tissue_column: "tissue",
      }),
    ));

    expect(await screen.findByText("Cell lines:")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("duplicate pairs")).toBeInTheDocument();
    expect(onResult).toHaveBeenCalledWith(expect.objectContaining({
      title: expect.stringContaining("Cell-line Biology"),
      rows: expect.arrayContaining([
        expect.objectContaining({ section: "audit", issue: "duplicate pairs" }),
      ]),
    }));
  });

  it("does not call the API until a registered screen is selected", async () => {
    render(<CellLineAnalysisLane datasets={[]} />);
    expect(screen.getByRole("button", { name: "Audit response screen" })).toBeDisabled();
    expect(biologyMocks.analyze).not.toHaveBeenCalled();
  });
});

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

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly Record<string, unknown>[];
    readonly ariaLabel: string;
  }) => (
    <div
      data-testid="cell-line-sensitivity-heatmap"
      data-label={props.ariaLabel}
      data-x={JSON.stringify(props.data[0]?.["x"] ?? [])}
      data-y={JSON.stringify(props.data[0]?.["y"] ?? [])}
      data-z={JSON.stringify(props.data[0]?.["z"] ?? [])}
    />
  ),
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

  it("renders and exports the real sensitivity matrix without filling untested pairs", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn<(payload: StageResultPayload | null) => void>();
    const sensitivityResponse = {
      operation: "sensitivity-matrix",
      metric: "LN_IC50",
      n_cell_lines: 3,
      n_compounds: 2,
      matrix: {
        index_name: "cell_line",
        columns: ["Drug A", "Drug B"],
        rows: [
          { cell_line: "A", "Drug A": 1.2, "Drug B": 3.4 },
          { cell_line: "B", "Drug A": 2.1, "Drug B": null },
          { cell_line: "C", "Drug A": 4.5, "Drug B": 5.6 },
        ],
        truncated_rows: false,
        truncated_columns: false,
      },
      sensitivity_calls: [],
      direction: "lower values indicate greater sensitivity",
      note: "Replicate pairs are collapsed by median; untested pairs remain missing.",
    };
    biologyMocks.analyze.mockResolvedValueOnce(AUDIT_RESPONSE).mockResolvedValueOnce(sensitivityResponse);
    render(<CellLineAnalysisLane datasets={[SCREEN_DATASET]} onResult={onResult} />);

    const combos = screen.getAllByRole("combobox");
    const operationSelect = combos[0];
    const datasetSelect = combos[1];
    if (!operationSelect || !datasetSelect) throw new Error("Expected analysis and dataset selectors.");
    await user.selectOptions(datasetSelect, "screen-1");
    await user.click(screen.getByRole("button", { name: "Audit response screen" }));
    await waitFor(() => expect(biologyMocks.analyze).toHaveBeenCalledTimes(1));

    await user.selectOptions(operationSelect, "sensitivity-matrix");
    await user.click(screen.getByRole("button", { name: "Run cell-line analysis" }));
    await waitFor(() => expect(biologyMocks.analyze).toHaveBeenCalledTimes(2));

    const heatmap = await screen.findByTestId("cell-line-sensitivity-heatmap");
    expect(JSON.parse(heatmap.getAttribute("data-x") ?? "[]")).toEqual(["Drug A", "Drug B"]);
    expect(JSON.parse(heatmap.getAttribute("data-y") ?? "[]")).toEqual(["A", "B", "C"]);
    expect(JSON.parse(heatmap.getAttribute("data-z") ?? "[]")).toEqual([
      [1.2, 3.4],
      [2.1, null],
      [4.5, 5.6],
    ]);
    expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({
      title: expect.stringContaining("Sensitivity matrix"),
      rows: expect.arrayContaining([expect.objectContaining({ cell_line: "B", "Drug B": null })]),
      figures: [expect.objectContaining({
        id: "cell-line-sensitivity-matrix",
        label: "Cell-line sensitivity matrix",
        plotly: expect.objectContaining({
          data: [expect.objectContaining({
            type: "heatmap",
            x: ["Drug A", "Drug B"],
            y: ["A", "B", "C"],
            z: [[1.2, 3.4], [2.1, null], [4.5, 5.6]],
          })],
        }),
      })],
    }));
  });

});
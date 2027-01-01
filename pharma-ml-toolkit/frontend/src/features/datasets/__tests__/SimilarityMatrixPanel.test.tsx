import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import { SimilarityMatrixPanel } from "@/features/datasets/SimilarityMatrixPanel";
import { api } from "@/services/api/client";
import type { DatasetView } from "@/services/datasets/client";

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, post: vi.fn() } };
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: ({ ariaLabel }: { readonly ariaLabel: string }) => (
    <div role="img" aria-label={ariaLabel}>heatmap</div>
  ),
}));

const ANSWER = {
  dataset_id: "ds-1",
  smiles_column: "smiles",
  settings: { threshold: 0.7, fingerprint: "morgan", n_bits: 2048, radius: 2 },
  counts: { n_input_rows: 3, n_valid_molecules: 2, n_invalid_rows: 1, n_pairs: 1 },
  source_row_indices: [0, 2],
  smiles: ["CCO", "CCC"],
  matrix: [[1, 0.8], [0.8, 1]],
  pairs: [{
    row_a_index: 0,
    row_b_index: 2,
    smiles_a: "CCO",
    smiles_b: "CCC",
    similarity: 0.8,
  }],
  invalid_rows: [{
    row_index: 1,
    input: "not-a-smiles",
    reason: "Blank or invalid SMILES rejected by RDKit.",
  }],
  stats: { min: 0.8, mean: 0.8, max: 0.8 },
  engine: "pharmaml.chem.similarity.tanimoto_matrix",
};

const DATASET = {
  dataset_id: "ds-1",
  name: "similarity-demo",
  source_filename: "similarity-demo.csv",
  size_bytes: 256,
  shape: [3, 2] as const,
  columns: ["smiles", "y"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["smiles"],
  classes: null,
  class_counts: {},
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
} as DatasetView;

describe("SimilarityMatrixPanel", () => {
  // trued r785: the shared mockReset hook is REDUNDANT (each test
  // configures the mock it needs -- mockResolvedValue/mockRejectedValue
  // replace the implementation wholesale) and its interaction with the
  // awaited rejection left an unhandled-rejection report under vitest 5;
  // per-test configuration is the honest form
  it("computes the bounded matrix, renders pairs and publishes stage downloads", async () => {
    vi.mocked(api.post).mockResolvedValue(ANSWER);
    const onResult = vi.fn<(result: StageResultPayload | null) => void>();
    render(<SimilarityMatrixPanel selected={DATASET} onResult={onResult} />);

    await waitFor(() => {
      expect((screen.getByLabelText("SMILES column") as HTMLSelectElement).value).toBe("smiles");
    });
    fireEvent.click(screen.getByRole("button", { name: "Compute similarity matrix" }));

    await waitFor(() => {
      expect(screen.getByText("Pairs above threshold: 1")).toBeTruthy();
      expect(screen.getByRole("img", { name: "All-vs-all molecular Tanimoto similarity heatmap" })).toBeTruthy();
    });
    expect(api.post).toHaveBeenCalledWith("/api/v1/chemistry/similarity/matrix", {
      dataset_id: "ds-1",
      smiles_column: "smiles",
      threshold: 0.7,
      fingerprint: "morgan",
      n_bits: 2048,
      radius: 2,
    });
    expect(screen.getByText("not-a-smiles")).toBeTruthy();
    expect(screen.getByText("0.8000")).toBeTruthy();
    expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({
      title: "Dataset-wide molecular similarity",
      rows: expect.arrayContaining([
        expect.objectContaining({
          section: "similarity pair",
          source_row_a: 1,
          source_row_b: 3,
          tanimoto_similarity: 0.8,
        }),
        expect.objectContaining({ section: "invalid SMILES row", source_row: 2 }),
      ]),
      figures: [expect.objectContaining({
        id: "dataset-tanimoto-similarity-matrix",
        plotly: expect.objectContaining({
          data: [expect.objectContaining({ type: "heatmap", z: [[1, 0.8], [0.8, 1]] })],
        }),
      })],
    }));
  });

  it("blocks datasets above the documented 64-row bound", () => {
    const oversized = { ...DATASET, shape: [65, 2] as const } as DatasetView;
    render(<SimilarityMatrixPanel selected={oversized} onResult={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Compute similarity matrix" })).toBeDisabled();
    expect(screen.getByRole("alert").textContent).toContain("at most 64");
  });

  it("surfaces backend errors without publishing a result", async () => {
    vi.mocked(api.post).mockRejectedValue(new Error("RDKit is not installed"));
    const onResult = vi.fn();
    render(<SimilarityMatrixPanel selected={DATASET} onResult={onResult} />);
    await waitFor(() => {
      expect((screen.getByLabelText("SMILES column") as HTMLSelectElement).value).toBe("smiles");
    });
    // trued r785: the async continuation (reject -> catch -> setError)
    // must settle inside the act envelope or the rejection surfaces as
    // an unhandled one -- the awaited act flush is the repo's pattern
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Compute similarity matrix" }),
      );
    });
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("RDKit is not installed");
    });
    expect(onResult).toHaveBeenLastCalledWith(null);
  });
});

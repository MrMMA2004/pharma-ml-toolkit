import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SimilarityPanel } from "@/features/datasets/SimilarityPanel";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import { ApiError, api } from "@/services/api/client";
import { en, fmt3 } from "@/services/i18n";

/**
 * part35 Phase 4 — the similarity panel contract: the real request
 * body to the similarity route (scan and campaign modes), rendered
 * pair counts and rows, and the engine's typed RDKit refusal shown
 * verbatim in the alert.
 */

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, post: vi.fn() } };
});

const ANSWER = {
  mode: "scan",
  target_kind: "dataset",
  dataset_id: "ds-1",
  smiles_column: "smiles",
  settings: { threshold: 0.9, fingerprint: "rdkit", n_bits: 2048, radius: 2 },
  counts: { n_reference: 2, n_target: 3, n_pairs: 2 },
  pairs: [
    {
      reference: "CCO",
      target: "CCO",
      reference_index: 0,
      target_index: 0,
      similarity: 1.0,
    },
    {
      reference: "CCC",
      target: "CCO",
      reference_index: 1,
      target_index: 0,
      similarity: 0.5,
    },
  ],
  engine: "pharmaml.chem.similarity",
};

function fillQuery() {
  fireEvent.change(screen.getByLabelText(en.datasetsSimilarity.queryLabel), {
    target: { value: "CCO\nCCC" },
  });
  fireEvent.change(
    screen.getByLabelText(en.datasetsSimilarity.smilesColumnLabel),
    { target: { value: "smiles" } },
  );
}

describe("SimilarityPanel (part35 Phase 4)", () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset();
  });

  it("sends the real scan request body and renders counts and pairs", async () => {
    vi.mocked(api.post).mockResolvedValue(ANSWER);
    render(<SimilarityPanel datasetId="ds-1" columns={["smiles", "y"]} />);
    fillQuery();
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsSimilarity.runButton }),
    );
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        fmt3(en.datasetsSimilarity.summaryTemplate, "2", "2", "3"),
      );
    });
    expect(api.post).toHaveBeenCalledWith(
      "/api/v1/chemistry/similarity/scan",
      {
        reference_smiles: ["CCO", "CCC"],
        target_dataset_id: "ds-1",
        target_smiles_column: "smiles",
        threshold: 0.9,
        fingerprint: "rdkit",
        n_bits: 2048,
        radius: 2,
        mode: "scan",
      },
    );
    expect(screen.getAllByText("CCO").length).toBeGreaterThan(0);
    expect(screen.getByText("CCC")).toBeTruthy();
    expect(screen.getByText("0.500")).toBeTruthy();
  });

  it("publishes backend pair rows and a top-match figure to the Clean stage", async () => {
    vi.mocked(api.post).mockResolvedValue(ANSWER);
    const onResult = vi.fn<(result: StageResultPayload | null) => void>();
    render(
      <SimilarityPanel
        datasetId="ds-1"
        columns={["smiles", "y"]}
        onResult={onResult}
      />,
    );
    fillQuery();
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsSimilarity.runButton }),
    );
    await waitFor(() => {
      expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({
        title: "Molecular similarity scan",
        rows: expect.arrayContaining([
          expect.objectContaining({
            section: "similarity pair",
            reference_smiles: "CCO",
            target_smiles: "CCO",
            tanimoto_similarity: 1,
          }),
        ]),
        figures: [expect.objectContaining({
          id: "similarity-scan-top-pairs",
          label: "Top 2 Tanimoto matches",
          plotly: expect.objectContaining({
            data: [expect.objectContaining({
              type: "bar",
              orientation: "h",
              x: [1, 0.5],
              y: ["Ref 1 → target 1", "Ref 2 → target 1"],
            })],
          }),
        })],
      }));
    });
  });

  it("sends the campaign mode to the same route", async () => {
    vi.mocked(api.post).mockResolvedValue({ ...ANSWER, mode: "campaign" });
    render(<SimilarityPanel datasetId="ds-1" columns={["smiles", "y"]} />);
    fillQuery();
    fireEvent.change(screen.getByLabelText(en.datasetsSimilarity.modeLabel), {
      target: { value: "campaign" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsSimilarity.runButton }),
    );
    await waitFor(() => {
      expect(api.post).toHaveBeenCalled();
    });
    expect(api.post).toHaveBeenCalledWith(
      "/api/v1/chemistry/similarity/scan",
      expect.objectContaining({ mode: "campaign" }),
    );
  });

  it("surfaces the RDKit refusal verbatim, not an empty table", async () => {
    vi.mocked(api.post).mockRejectedValue(
      new ApiError(
        422,
        "RDKit is required for the SMILES-based similarity scan. From the toolkit package root, run:  python -m pip install -e '.[chem]'",
      ),
    );
    render(<SimilarityPanel datasetId="ds-1" columns={["smiles", "y"]} />);
    fillQuery();
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsSimilarity.runButton }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("API 422");
    expect(alert.textContent).toContain(
      "RDKit is required for the SMILES-based similarity scan",
    );
    expect(screen.queryByRole("status")).toBeNull();
  });
});

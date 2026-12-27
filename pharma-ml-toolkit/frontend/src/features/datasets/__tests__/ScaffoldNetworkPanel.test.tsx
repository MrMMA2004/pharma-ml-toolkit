import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ScaffoldNetworkPanel } from "@/features/datasets/ScaffoldNetworkPanel";
import { ApiError, api } from "@/services/api/client";
import { en, fmt2, fmt3 } from "@/services/i18n";

/**
 * part35 Phase 4 — the scaffold-network panel contract: the real
 * request body to the scaffold-network route, rendered node/edge
 * counts and invalid-row accounting, and the engine's typed RDKit
 * refusal shown verbatim in the alert.
 */

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, post: vi.fn() } };
});

const ANSWER = {
  dataset_id: "ds-1",
  smiles_column: "smiles",
  counts: {
    n_input: 4,
    n_valid: 3,
    n_acyclic: 1,
    n_invalid: 1,
    n_murcko_nodes: 1,
    n_generic_nodes: 1,
    n_edges: 1,
  },
  nodes: [
    { node_id: "C1CCCCC1", tier: "generic", n_molecules: 2 },
    { node_id: "c1ccccc1", tier: "murcko", n_molecules: 2 },
  ],
  edges: [{ parent: "C1CCCCC1", child: "c1ccccc1", n_molecules: 2 }],
  invalid_rows: [
    { row: 3, smiles: "not-a-smiles", reason: "unparsable SMILES" },
  ],
  summary: {
    schema: "pharmaml-scaffold-network/1",
    n_input: 4,
    n_valid: 3,
    n_acyclic: 1,
    n_invalid: 1,
    n_murcko_nodes: 1,
    n_generic_nodes: 1,
    n_edges: 1,
    top_scaffolds: [
      { node_id: "C1CCCCC1", tier: "generic", n_molecules: 2 },
    ],
    top_edges: [
      { parent: "C1CCCCC1", child: "c1ccccc1", n_molecules: 2 },
    ],
    invalid_rows: [
      { row: 3, smiles: "not-a-smiles", reason: "unparsable SMILES" },
    ],
    note: "exact scaffolds are canonical Bemis–Murcko frameworks",
  },
  engine: "pharmaml.ml.scaffold_network",
};

function selectSmiles() {
  fireEvent.change(screen.getByLabelText(en.datasetsScaffold.smilesColumnLabel), {
    target: { value: "smiles" },
  });
}

describe("ScaffoldNetworkPanel (part35 Phase 4)", () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset();
  });

  it("sends the real request body and renders counts, nodes and invalid rows", async () => {
    vi.mocked(api.post).mockResolvedValue(ANSWER);
    render(<ScaffoldNetworkPanel datasetId="ds-1" columns={["smiles", "y"]} />);
    selectSmiles();
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsScaffold.runButton }),
    );
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        fmt3(en.datasetsScaffold.summaryTemplate, "3", "1", "1"),
      );
    });
    expect(api.post).toHaveBeenCalledWith(
      "/api/v1/chemistry/scaffold-network",
      { dataset_id: "ds-1", smiles_column: "smiles" },
    );
    expect(
      screen.getByText(fmt2(en.datasetsScaffold.nodesTemplate, "2", "1")),
    ).toBeTruthy();
    // the generic parent appears in both the node table and the edge table
    expect(screen.getAllByText("C1CCCCC1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("c1ccccc1").length).toBeGreaterThan(0);
    expect(screen.getByText("unparsable SMILES")).toBeTruthy();
    expect(screen.getByText(en.datasetsScaffold.invalidTitle)).toBeTruthy();
  });

  it("surfaces the RDKit refusal verbatim, not an empty network", async () => {
    vi.mocked(api.post).mockRejectedValue(
      new ApiError(
        422,
        "scaffold networks require RDKit — from the toolkit package root run python -m pip install -e '.[chem]'",
      ),
    );
    render(<ScaffoldNetworkPanel datasetId="ds-1" columns={["smiles", "y"]} />);
    selectSmiles();
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsScaffold.runButton }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("API 422");
    expect(alert.textContent).toContain("scaffold networks require RDKit");
    expect(screen.queryByRole("status")).toBeNull();
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const surgeryMock = vi.hoisted(() => ({
  topology: vi.fn(),
  breed: vi.fn(),
}));

vi.mock("@/services/generative/surgery", () => ({
  moleculeSurgeryApi: surgeryMock,
}));

import { MoleculeSurgeryPanel } from "@/features/generative/MoleculeSurgeryPanel";

const ARTIFACT = {
  artifact_id: "artifact-molecule-surgery-grid",
  kind: "figure",
  filename: "molecule-surgery.png",
  content_type: "image/png",
  size_bytes: 4096,
  sha256: "b".repeat(64),
  created_at: "2026-12-30T00:00:00Z",
  meta: { format: "PNG", width: 900, height: 900 },
  provenance: { workflow: "generative", operation: "ring-topology" },
  download_url: "/api/v1/artifacts/artifact-molecule-surgery-grid/download",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("MoleculeSurgeryPanel", () => {
  it("runs ring topology and publishes mutant rows with its structure-grid artifact", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    surgeryMock.topology.mockResolvedValueOnce({
      mode: "topology",
      source: "C1CCNCC1",
      mutants: ["C1CCCC1", "C1CCCCCC1"],
      summary: "2 distinct one-step ring-size mutant(s).",
      grid_panels: 2,
      rdkit_version: "2026.03.1",
      artifact: ARTIFACT,
    });

    render(<MoleculeSurgeryPanel onResult={onResult} />);
    await user.click(screen.getByRole("button", { name: "Enumerate ring moves" }));

    await waitFor(() => {
      expect(surgeryMock.topology).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: "topology",
          smiles: "C1CCNCC1",
          min_ring_size: 5,
          max_ring_size: 8,
        }),
      );
    });
    expect(await screen.findByText(/2 distinct one-step ring-size mutant/)).toBeInTheDocument();
    expect(onResult).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Molecule surgery — ring topology",
        rows: expect.arrayContaining([
          expect.objectContaining({ smiles: "C1CCCC1" }),
          expect.objectContaining({ smiles: "C1CCCCCC1" }),
        ]),
        figures: expect.arrayContaining([
          expect.objectContaining({
            id: "molecule-surgery-topology-grid",
            artifact: ARTIFACT,
          }),
        ]),
      }),
    );
  });

  it("runs seeded scaffold-hop crossover and preserves non-viable children in the report", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    surgeryMock.breed.mockResolvedValueOnce({
      mode: "breed",
      parent_a: "CC(=O)Oc1ccccc1C(=O)O",
      parent_b: "NC(=O)c1ccccc1",
      children: 4,
      seed: 42,
      litter: ["CCOc1ccccc1", null, "CCNCC", null],
      viable: 2,
      summary: "2/4 viable scaffold-hop children (seed 42).",
      grid_panels: 4,
      rdkit_version: "2026.03.1",
      artifact: { ...ARTIFACT, artifact_id: "artifact-scaffold-hop", filename: "scaffold-hop.png" },
    });

    render(<MoleculeSurgeryPanel onResult={onResult} />);
    await user.selectOptions(screen.getByLabelText("Operation"), "breed");
    await user.click(screen.getByRole("button", { name: "Create scaffold-hop litter" }));

    await waitFor(() => {
      expect(surgeryMock.breed).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: "breed",
          parent_a: "CC(=O)Oc1ccccc1C(=O)O",
          parent_b: "NC(=O)c1ccccc1",
          children: 4,
          seed: 42,
          min_heavy_atoms: 3,
        }),
      );
    });
    expect(await screen.findByText(/2\/4 viable scaffold-hop children/)).toBeInTheDocument();
    expect(onResult).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Molecule surgery — scaffold-hop crossover",
        rows: expect.arrayContaining([
          expect.objectContaining({ role: "parent A" }),
          expect.objectContaining({ role: "child", child: 2, viable: false, smiles: null }),
        ]),
        figures: expect.arrayContaining([
          expect.objectContaining({ id: "molecule-surgery-scaffold-hop-grid" }),
        ]),
      }),
    );
  });

  it("clears stage results when the operation changes", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(<MoleculeSurgeryPanel onResult={onResult} />);

    await user.selectOptions(screen.getByLabelText("Operation"), "breed");

    expect(onResult).toHaveBeenLastCalledWith(null);
  });
});

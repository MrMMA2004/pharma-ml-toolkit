import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PocketExtractionLane } from "@/features/docking/PocketExtractionLane";

const mocks = vi.hoisted(() => ({ extractPocket: vi.fn() }));
vi.mock("@/services/docking/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/docking/client")>();
  return {
    ...actual,
    dockingApi: { ...actual.dockingApi, extractPocket: mocks.extractPocket },
  };
});

const ARTIFACT = {
  artifact_id: "artifact-pocket",
  kind: "docking-pocket-pdb",
  filename: "pocket.pdb",
  content_type: "chemical/x-pdb",
  size_bytes: 256,
  sha256: "a".repeat(64),
  created_at: "2026-12-29T12:00:00Z",
  meta: {},
  provenance: { workflow: "docking" },
  download_url: "/api/v1/artifacts/artifact-pocket/download",
};

const RESULT = {
  residues: [["A", "1", ""]] as const,
  chains: ["A"],
  n_atoms: 2,
  min_ligand_distance: 0.5,
  residue_cutoff: 5,
  pdb_text: "ATOM      1  N   ALA A   1 ...\n",
  artifact: ARTIFACT,
};

describe("PocketExtractionLane", () => {
  it("submits receptor coordinates and creates a downloadable stage artifact", async () => {
    const onResult = vi.fn();
    mocks.extractPocket.mockResolvedValue(RESULT);
    render(
      <PocketExtractionLane
        proteinPdbText={"ATOM      1  N   ALA A   1 ...\n"}
        onResult={onResult}
      />,
    );

    fireEvent.change(screen.getByLabelText("Pocket ligand coordinates"), {
      target: { value: "1 2 3\n4, 5, 6" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Extract pocket PDB" }));

    await waitFor(() => {
      expect(mocks.extractPocket).toHaveBeenCalledWith({
        proteinPdbText: "ATOM      1  N   ALA A   1 ...\n",
        ligandCoords: [[1, 2, 3], [4, 5, 6]],
        residueCutoff: 5,
        keepWholeChains: false,
        includeHetatm: false,
      });
    });
    expect(await screen.findByTestId("docking-pocket-result")).toBeInTheDocument();
    expect(screen.getByText("artifact-pocket")).not.toBeInTheDocument();
    expect(screen.getByText(/pocket.pdb/)).toBeInTheDocument();
    expect(screen.getByText(/SHA-256/)).toBeInTheDocument();
    expect(onResult).toHaveBeenLastCalledWith(RESULT);
  });

  it("refuses malformed coordinates before making an API request", async () => {
    const onResult = vi.fn();
    render(
      <PocketExtractionLane proteinPdbText="ATOM ...\n" onResult={onResult} />,
    );
    fireEvent.change(screen.getByLabelText("Pocket ligand coordinates"), {
      target: { value: "1 2\n3 4 5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Extract pocket PDB" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /row 1 must contain exactly three finite values/i,
    );
    expect(mocks.extractPocket).not.toHaveBeenCalled();
  });

  it("requires a receptor structure before extraction", async () => {
    render(<PocketExtractionLane proteinPdbText="" />);
    expect(
      screen.getByRole("button", { name: "Extract pocket PDB" }),
    ).toBeDisabled();
  });
});

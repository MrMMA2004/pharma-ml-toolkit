import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { demoTextTarget } from "@/features/docking/DockingPage";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * part36 follow-up — the docking run must use a genuine PDBQT receptor.
 *
 * The Docking results report showed all ligands failing at the
 * receptor-preparation preflight because Run Docking sent raw PDB text
 * under receptor.pdbqt. These tests pin the frontend handoff:
 *
 * * a PDB receptor is prepared through the Meeko lane first, and the
 *   cleaned artifact text (not the raw PDB) goes to the dock request;
 * * raw PDB text in the PDBQT passthrough lane is refused before any job
 *   starts, with the corrective action named.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  dock: vi.fn(),
  receptorPrepare: vi.fn(),
}));

const artifactsMocks = vi.hoisted(() => ({
  download: vi.fn(),
  list: vi.fn(async () => []),
}));

const samplesMocks = vi.hoisted(() => ({
  list: vi.fn(),
  preview: vi.fn(),
  load: vi.fn(),
}));

vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

vi.mock("@/services/docking/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/docking/client")>();
  return {
    ...actual,
    dockingApi: {
      ...actual.dockingApi,
      engines: dockingMocks.engines,
      dockstringTargets: dockingMocks.dockstringTargets,
      dock: dockingMocks.dock,
      receptorPrepare: dockingMocks.receptorPrepare,
    },
  };
});

vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: {
    download: artifactsMocks.download,
    list: artifactsMocks.list,
  },
}));

vi.mock("@/services/jobs/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/jobs/client")>();
  return {
    ...actual,
    jobsApi: {
      ...actual.jobsApi,
      status: vi.fn(async () => null),
      cancel: vi.fn(),
      list: vi.fn(async () => ({ jobs: [] })),
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

const RAW_PDB = [
  "HEADER    HYDROLASE                               01-JAN-00   TINY",
  "ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00  0.00           C",
].join("\n");

const CLEANED_PDBQT = [
  "REMARK  Name = meeko_prepared",
  "ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00  0.00    0.000 CG0",
  "ATOM      2  OA  ALA A   1       1.200   0.000   0.000  1.00  0.00   -0.500 OA",
].join("\n");

const CLEANED_ARTIFACT = {
  artifact_id: "art-meeko-clean",
  kind: "receptor-pdbqt",
  filename: "receptor-clean.pdbqt",
  size_bytes: CLEANED_PDBQT.length,
  sha256: "c".repeat(64),
  content_type: "text/plain; charset=utf-8",
  created_at: "2026-12-30T00:00:00Z",
  meta: { input_atoms: 2, output_atoms: 2, format: "pdb", mode: "meeko" },
};

const MEKKO_REPORT = {
  report: {
    source: "receptor.pdb",
    output_pdbqt: "receptor-clean.pdbqt",
    mode: "meeko",
    input_atoms: 2,
    input_hetatms: 0,
    waters_removed: 0,
    hetatm_removed: 0,
    altloc_removed: 0,
    hydrogens_removed: 0,
    bad_residues_removed: 0,
    chains: ["A"],
    residues: 1,
    output_atoms: 2,
    atom_types: { CG0: 1, OA: 1 },
    charge_min: -0.5,
    charge_max: 0.0,
    charge_mean: -0.25,
    notes: [],
  },
  artifact: CLEANED_ARTIFACT,
};

beforeEach(() => {
  vi.clearAllMocks();
  samplesMocks.list.mockResolvedValue({ samples: [] });
  dockingMocks.engines.mockResolvedValue({
    engines: [],
    platform: "test",
    dockstring: { n_targets: 0, objectives: [] },
  });
  dockingMocks.dockstringTargets.mockResolvedValue({ total: 0, targets: [] });
  dockingMocks.receptorPrepare.mockResolvedValue(MEKKO_REPORT);
  dockingMocks.dock.mockResolvedValue({
    mode: "sync",
    n_ligands: 1,
    n_ok: 1,
    n_failed: 0,
    rows: [{ ligand: "CCO", affinity: -6.1 }],
  });
  artifactsMocks.download.mockResolvedValue({
    blob: new Blob([CLEANED_PDBQT], { type: "text/plain" }),
    filename: "receptor-clean.pdbqt",
    sha256: "c".repeat(64),
    actual_sha256: "c".repeat(64),
    digest_verified: true,
  });
});

describe("docking receptor preparation handoff", () => {
  it("prepares a PDB receptor and sends the cleaned PDBQT artifact to dock", async () => {
    const user = userEvent.setup();
    await renderAtStage("Select Ligands");
    await user.type(screen.getByLabelText("the ligand SMILES list"), "CCO");
    await gotoStage("Prepare Receptor");
    await user.selectOptions(
      screen.getByLabelText("receptor format"),
      "pdb",
    );
    await user.type(screen.getByLabelText("the pasted receptor text"), RAW_PDB);
    await gotoStage("Run Docking");

    await user.selectOptions(
      screen.getByRole("combobox", { name: "mode" }),
      "sync",
    );
    await user.click(screen.getByRole("button", { name: "Dock ligands" }));

    await waitFor(() => {
      expect(dockingMocks.dock).toHaveBeenCalledTimes(1);
    });
    expect(dockingMocks.receptorPrepare).toHaveBeenCalledTimes(1);
    expect(dockingMocks.receptorPrepare.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ format: "pdb", pdbqtText: RAW_PDB }),
    );
    expect(artifactsMocks.download).toHaveBeenCalledWith("art-meeko-clean");
    expect(dockingMocks.dock.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ receptorPdbqt: CLEANED_PDBQT }),
    );
  });

  it("refuses raw PDB in the PDBQT passthrough lane before submitting a job", async () => {
    const user = userEvent.setup();
    await renderAtStage("Select Ligands");
    await user.type(screen.getByLabelText("the ligand SMILES list"), "CCO");
    await gotoStage("Prepare Receptor");
    await user.type(screen.getByLabelText("the pasted receptor text"), RAW_PDB);
    await gotoStage("Run Docking");

    await user.click(screen.getByRole("button", { name: "Dock ligands" }));

    expect(
      await screen.findByText(/receptor text is a PDB file, not a PDBQT structure/i),
    ).toBeInTheDocument();
    expect(dockingMocks.dock).not.toHaveBeenCalled();
    expect(dockingMocks.receptorPrepare).not.toHaveBeenCalled();
  });

  it("classifies demo text samples by their real lane", () => {
    expect(demoTextTarget({ sample_id: "aspirin-docking-log", file_type: "dlg" })).toBe("dlg");
    expect(demoTextTarget({ sample_id: "aspirin-ligand-pdbqt", file_type: "pdbqt" })).toBe("ligand3d");
    expect(demoTextTarget({ sample_id: "demo-ligand-pdbqt", file_type: "pdbqt" })).toBe("ligand3d");
    expect(demoTextTarget({ sample_id: "aspirin-docked-ligand-pdbqt", file_type: "pdbqt" })).toBe("ligand3d");
    expect(demoTextTarget({ sample_id: "lysozyme-receptor-clean", file_type: "pdb" })).toBe("receptor");
    expect(demoTextTarget({ sample_id: "lysozyme-receptor-pdbqt", file_type: "pdbqt" })).toBe("receptor");
    expect(demoTextTarget({ sample_id: "docking-campaign-overview", file_type: "md" })).toBe("copy");
    expect(demoTextTarget({ sample_id: "benzocaine-missing-readme", file_type: "md" })).toBe("copy");
  });

  it("loads a demo receptor PDB with the pdb format selected and its filename", async () => {
    const sample = {
      sample_id: "lysozyme-receptor-clean",
      title: "Lysozyme receptor — cleaned (PDB)",
      filename: "lysozyme_1aki_clean.pdb",
      kind: "text_file" as const,
      file_type: "pdb",
      series_columns: null,
      library_columns: null,
      description: "Protein-only chain A copy of PDB 1AKI.",
      scientific_context: "Clean protein receptor demo.",
      workflows: ["molecular-docking"],
      target: null,
      task: null,
      size_bytes: RAW_PDB.length,
      sha256: "d".repeat(64),
      available: true,
      cleanup: "nothing registered",
    };
    samplesMocks.list.mockResolvedValue({ samples: [sample] });
    samplesMocks.load.mockResolvedValue({
      mode: "sync",
      kind: "text_file",
      sample_id: sample.sample_id,
      filename: sample.filename,
      file_type: "pdb",
      size_bytes: RAW_PDB.length,
      sha256: sample.sha256,
      content: RAW_PDB,
      n_lines: 2,
      truncated: false,
    });

    const user = userEvent.setup();
    await renderAtStage();
    await user.click(await screen.findByRole("button", { name: "Load demo" }));
    await user.click(screen.getByRole("button", { name: "Confirm load" }));
    await screen.findByText(/delivered .* of pdb content/i);
    await gotoStage("Prepare Receptor");

    expect(screen.getByLabelText("receptor format")).toHaveValue("pdb");
    expect(screen.getByLabelText("filename")).toHaveValue("lysozyme_1aki_clean.pdb");
    expect(screen.getByLabelText("the pasted receptor text")).toHaveValue(RAW_PDB);
  });
});

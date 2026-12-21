import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";


/**
 * part23 §3.1 — the real structure file import lane of the Docking
 * workspace, as a component-level user flow over the real page mount:
 *
 *   the zones   — the Prepare Receptor stage carries the "Import
 *                 files" card: two dashed drop zones (the receptor
 *                 .pdb/.pdbqt/.cif/.mmcif whitelist, the ligand
 *                 .sdf/.mol/.smi/.smiles one), each with its hidden
 *                 file input, and the Import button disabled until a
 *                 file is staged;
 *   the receptor — a staged receptor file fires
 *                 `dockingApi.importStructures` with BOTH parts and
 *                 fills the paste lane's own state (the original text
 *                 → the textarea; the suffix → the format toggle), so
 *                 the existing prepare lane and its derived 3D preview
 *                 keep working unchanged;
 *   the ligand  — a staged ligand file appends the backend's canonical
 *                 SMILES to the stage-one list (the count badges state
 *                 the dedup) and surfaces the rejected rows in the
 *                 bounded expandable list;
 *   the refusal — a wrong suffix is the honest client-side error (the
 *                 route's own 415 stays the authority), never an
 *                 upload.
 *
 * Services are mocked at the network boundary only; the component, its
 * state machine, and the DOM are the real ones.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  importStructures: vi.fn(),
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
      importStructures: dockingMocks.importStructures,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: vi.fn(), list: vi.fn(async () => []) },
}));

/** One registered artifact view, as the artifact store shapes it. */
function artifactView(overrides: Record<string, unknown>) {
  return {
    artifact_id: "art-imp-1",
    kind: "structure",
    filename: "tiny.pdbqt",
    size_bytes: 286,
    sha256: "b".repeat(64),
    content_type: "chemical/x-pdb",
    created_at: "2026-11-29T00:00:00Z",
    meta: {},
    ...overrides,
  };
}

/** The import answer a pdbqt receptor ride returns (already parsed). */
const RECEPTOR_IMPORT_ANSWER = {
  receptor: {
    report: {
      source: "tiny.pdbqt",
      output_pdbqt: "receptor-clean.pdbqt",
      mode: "pdbqt",
      input_atoms: 5,
      input_hetatms: 0,
      waters_removed: 1,
      hetatm_removed: 0,
      altloc_removed: 0,
      hydrogens_removed: 0,
      bad_residues_removed: 0,
      chains: ["A"],
      residues: 1,
      output_atoms: 4,
      atom_types: { C: 1, N: 1, OA: 1, HD: 1 },
      charge_min: -0.3,
      charge_max: 0.1,
      charge_mean: 0.0,
      notes: [],
    },
    original_artifact_id: "art-imp-orig",
    original_artifact: artifactView({
      artifact_id: "art-imp-orig",
      meta: { role: "receptor", filename: "tiny.pdbqt", size_bytes: 286 },
    }),
    cleaned_artifact_id: "art-imp-clean",
    cleaned_artifact: artifactView({
      artifact_id: "art-imp-clean",
      kind: "receptor-pdbqt",
      filename: "receptor-clean.pdbqt",
      content_type: "text/plain; charset=utf-8",
      meta: { input_atoms: 5, output_atoms: 4, format: "pdbqt", mode: "pdbqt" },
    }),
  },
  ligand: null,
};

/** The import answer a two-good-one-bad SDF ride returns (already parsed). */
const LIGAND_IMPORT_ANSWER = {
  receptor: null,
  ligand: {
    smiles: ["CCO", "O=C(O)c1ccccc1"],
    names: ["ethanol", "benzoic acid"],
    rejected: [
      {
        row: 3,
        input: "broken_record",
        reason: "RDKit could not parse this MOL/SDF record (malformed CTAB)",
      },
    ],
    n_molecules: 2,
    n_rejected: 1,
    original_artifact_id: "art-imp-lig",
    original_artifact: artifactView({
      artifact_id: "art-imp-lig",
      filename: "library.sdf",
      content_type: "chemical/x-mdl-sdfile",
      meta: { role: "ligand", n_molecules: 2, n_rejected: 1 },
    }),
  },
};

/** The tiny passthrough receptor the backend suite itself pins. */
const TINY_RECEPTOR_PDBQT = [
  "REMARK  Name = tiny_receptor",
  "ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00  0.00    0.000 C",
  "ATOM      2  N   ALA A   1       1.200   0.000   0.000  1.00  0.00    0.000 N",
  "ATOM      3  O   ALA A   1       2.400   0.000   0.000  1.00  0.00    0.000 OA",
  "ATOM      4  HD  ALA A   1       0.600   1.000   0.000  1.00  0.00    0.000 HD",
  "ATOM      5  O   HOH A   2       9.000   9.000   9.000  1.00  0.00    0.000 OA",
].join("\n");

beforeEach(() => {
  vi.clearAllMocks();
  dockingMocks.engines.mockResolvedValue({
    engines: [
      {
        name: "vina",
        bundled: true,
        launchable: false,
        boundary_note: "engine resolves and launches on this host",
      },
    ],
    platform: "linux",
    dockstring: { n_targets: 58, objectives: ["qed"] },
  });
  dockingMocks.dockstringTargets.mockResolvedValue({
    total: 0,
    targets: [],
  });
});

describe("the part23 §3.1 structure import lane of the Docking workspace", () => {
  it("renders both drop zones with the Import button disabled until a file is staged", async () => {
    await renderAtStage("Prepare Receptor");

    expect(
      await screen.findByLabelText(
        "receptor structure drop zone (browse or drop a file)",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("ligand structures drop zone (browse or drop a file)"),
    ).toBeInTheDocument();
    // the staged-file input rides the zone (hidden, but labelled)
    expect(screen.getByLabelText("receptor structure file")).toBeInTheDocument();
    expect(screen.getByLabelText("ligand structures file")).toBeInTheDocument();
    // nothing staged: the upload button is honestly disabled
    expect(
      screen.getByRole("button", { name: /Import structures/ }),
    ).toBeDisabled();
  });

  it("a staged receptor file fires the import and fills the paste lane + preview state", async () => {
    const user = userEvent.setup();
    dockingMocks.importStructures.mockResolvedValue(RECEPTOR_IMPORT_ANSWER);
    await renderAtStage("Prepare Receptor");

    const input = (await screen.findByLabelText(
      "receptor structure file",
    )) as HTMLInputElement;
    const pdbqt = new File([TINY_RECEPTOR_PDBQT], "tiny.pdbqt", {
      type: "chemical/x-pdb",
    });
    await user.upload(input, pdbqt);

    await user.click(screen.getByRole("button", { name: /Import structures/ }));
    await waitFor(() => {
      expect(dockingMocks.importStructures).toHaveBeenCalledTimes(1);
    });
    const options = dockingMocks.importStructures.mock.calls[0]![0] as {
      receptor: File | null;
      ligand: File | null;
    };
    expect(options.receptor).toBe(pdbqt);
    expect(options.ligand).toBeNull();

    // the audit's own counts surface (the part23 §3.1 note)
    expect(
      await screen.findByText(/imported from file: tiny\.pdbqt/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/5 input atoms, 4 output atoms, mode pdbqt/),
    ).toBeInTheDocument();
    // the original text fills the paste lane's own state — the same
    // source the derived 3D preview reads (the paste lane keeps
    // working unchanged)
    const pastedArea = screen.getByLabelText(
      "the pasted receptor text",
    ) as HTMLTextAreaElement;
    expect(pastedArea.value).toBe(TINY_RECEPTOR_PDBQT);
    expect(pastedArea.value).toContain("ATOM");
    // the format toggle follows the imported suffix (the passthrough)
    expect(
      (screen.getByLabelText("receptor format") as HTMLSelectElement).value,
    ).toBe("pdbqt");
    // the filename field carries the imported name
    expect(
      (screen.getByDisplayValue("tiny.pdbqt") as HTMLInputElement).value,
    ).toBe("tiny.pdbqt");
  });

  it("a staged ligand file appends the parsed SMILES and surfaces the rejected rows", async () => {
    const user = userEvent.setup();
    dockingMocks.importStructures.mockResolvedValue(LIGAND_IMPORT_ANSWER);
    await renderAtStage("Prepare Receptor");

    const input = (await screen.findByLabelText(
      "ligand structures file",
    )) as HTMLInputElement;
    const sdf = new File(["(the SDF bytes)"], "library.sdf", {
      type: "chemical/x-mdl-sdfile",
    });
    await user.upload(input, sdf);

    await user.click(screen.getByRole("button", { name: /Import structures/ }));
    await waitFor(() => {
      expect(dockingMocks.importStructures).toHaveBeenCalledTimes(1);
    });
    const options = dockingMocks.importStructures.mock.calls[0]![0] as {
      receptor: File | null;
      ligand: File | null;
    };
    expect(options.ligand).toBe(sdf);
    expect(options.receptor).toBeNull();

    // the note: the molecule count, the filename, the rejected count
    expect(
      await screen.findByText(
        /imported 2 molecules from library\.sdf \(1 rejected\)/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/names: ethanol, benzoic acid/),
    ).toBeInTheDocument();
    // the canonical SMILES appended to the stage-one list: the page's
    // own badges state the dedup (5 rows before + 2 new = 7 rows,
    // 4 unique before + 1 new = 5 unique) — the r450 carry walk: the
    // ligand list rides the Select Ligands stage (stage 1), so the
    // badge pin walks there and back for the reject list (stage 3)
    await gotoStage("Select Ligands");
    expect(screen.getByText("7 rows")).toBeInTheDocument();
    expect(screen.getByText("5 unique")).toBeInTheDocument();
    await gotoStage("Prepare Receptor");
    // the bounded expandable reject list carries the row it serves
    const toggle = screen.getByRole("button", {
      name: /Show the 1 rejected row/,
    });
    await user.click(toggle);
    expect(screen.getByText(/row 3/)).toBeInTheDocument();
    expect(screen.getByText(/broken_record/)).toBeInTheDocument();
    expect(
      screen.getByText(/RDKit could not parse this MOL\/SDF record/),
    ).toBeInTheDocument();
  });

  it("a wrong suffix is the honest client-side refusal, never an upload", async () => {
    // applyAccept: false — the accept attribute only filters the browse
    // dialog; a real drop (the zone's other lane) bypasses it, which is
    // exactly what the client-side suffix check guards
    const user = userEvent.setup({ applyAccept: false });
    await renderAtStage("Prepare Receptor");

    const input = (await screen.findByLabelText(
      "receptor structure file",
    )) as HTMLInputElement;
    await user.upload(
      input,
      new File(["just text"], "notes.txt", { type: "text/plain" }),
    );

    expect(dockingMocks.importStructures).not.toHaveBeenCalled();
    expect(
      await screen.findByText(
        /receptor import: unsupported file type \.txt — allowed: \.pdb, \.pdbqt, \.cif, \.mmcif/,
      ),
    ).toBeInTheDocument();
    // nothing staged: the button stays disabled
    expect(
      screen.getByRole("button", { name: /Import structures/ }),
    ).toBeDisabled();
  });
});

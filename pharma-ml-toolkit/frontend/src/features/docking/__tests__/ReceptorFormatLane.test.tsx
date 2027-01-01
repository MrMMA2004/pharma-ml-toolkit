import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";


/**
 * DOCK-3 (the roadmap's row 26) — the receptor format toggle as a
 * component-level user flow over the real page mount:
 *
 *   the toggle    — the Prepare Receptor stage renders the format
 *                   select (the passthrough default, the Meeko lane
 *                   option, the aria-labelled control);
 *   the default   — an untouched stage submits `format: "pdbqt"` (the
 *                   legacy lane, the regression pin);
 *   the Meeko lane — switching to `pdb` and preparing submits
 *                   `format: "pdb"` and renders the report's own
 *                   `mode: "meeko"` answer (the UI's own signal which
 *                   engine branch ran).
 *
 * Services are mocked at the network boundary only; the component, its
 * state machine, and the DOM are the real ones.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  receptorPrepare: vi.fn(),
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
      receptorPrepare: dockingMocks.receptorPrepare,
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

const MEKKO_REPORT = {
  report: {
    source: "1crn.pdb",
    output_pdbqt: "receptor-clean.pdbqt",
    mode: "meeko",
    input_atoms: 327,
    input_hetatms: 0,
    waters_removed: 0,
    hetatm_removed: 0,
    altloc_removed: 0,
    hydrogens_removed: 0,
    bad_residues_removed: 0,
    bad_residue_ids: [],
    chains: ["A"],
    residues: 46,
    output_atoms: 394,
    atom_types: { A: 130, C: 100, HD: 67, N: 40, OA: 20, SA: 37 },
    charge_min: -0.5,
    charge_max: 0.5,
    charge_mean: 0.0,
    notes: [],
  },
  artifact: {
    artifact_id: "art-rec-1",
    kind: "receptor-pdbqt",
    filename: "receptor-clean.pdbqt",
    size_bytes: 28642,
    sha256: "deadbeef",
    content_type: "text/plain; charset=utf-8",
    created_at: "2026-11-29T00:00:00Z",
    meta: { input_atoms: 327, output_atoms: 394, format: "pdb", mode: "meeko" },
  },
};

const TINY_PDBQT = [
  "REMARK  Name = tiny_receptor",
  "ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00  0.00    0.000 C",
  "ATOM      2  N   ALA A   1       1.200   0.000   0.000  1.00  0.00    0.000 N",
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

describe("the DOCK-3 receptor format lane of the Docking workspace", () => {
  it("renders the format toggle with the passthrough default armed", async () => {
    await renderAtStage("Prepare Receptor");

    const toggle = await screen.findByLabelText("receptor format");
    expect(toggle).toBeInTheDocument();
    // the legacy lane is the default (the regression pin's own state)
    expect((toggle as HTMLSelectElement).value).toBe("pdbqt");
    expect(
      screen.getByRole("option", { name: /pdb — the Meeko lane/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: /pdbqt — passthrough re-filter/i }),
    ).toBeInTheDocument();
    // the stage's own note names the Meeko lane, never silent
    expect(screen.getByText(/Meeko pipeline runs/i)).toBeInTheDocument();
  });

  it("submits format pdbqt on the untouched stage (the legacy lane)", async () => {
    await renderAtStage("Prepare Receptor");

    await screen.findByLabelText("receptor format");
    dockingMocks.receptorPrepare.mockResolvedValue({
      report: {
        ...MEKKO_REPORT.report,
        source: "receptor.pdbqt",
        mode: "pdbqt",
        input_atoms: 2,
        output_atoms: 2,
        residues: 1,
      },
      artifact: {
        ...MEKKO_REPORT.artifact,
        meta: { input_atoms: 2, output_atoms: 2, format: "pdbqt", mode: "pdbqt" },
      },
    });
    await userEvent.type(
      screen.getByLabelText("the pasted receptor text"),
      TINY_PDBQT,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Prepare receptor/ }),
    );

    await waitFor(() => {
      expect(dockingMocks.receptorPrepare).toHaveBeenCalledTimes(1);
    });
    const options = dockingMocks.receptorPrepare.mock.calls[0]![0] as {
      format: "pdbqt" | "pdb";
      pdbqtText: string;
      filename: string;
    };
    expect(options.format).toBe("pdbqt");
    expect(options.filename).toBe("receptor.pdbqt");
    expect(options.pdbqtText).toContain("ATOM");
  });

  it("switching to pdb submits the Meeko lane and renders mode meeko", async () => {
    await renderAtStage("Prepare Receptor");

    await screen.findByLabelText("receptor format");
    await userEvent.selectOptions(
      screen.getByLabelText("receptor format"),
      "pdb",
    );
    dockingMocks.receptorPrepare.mockResolvedValue(MEKKO_REPORT);
    await userEvent.type(
      screen.getByLabelText("the pasted receptor text"),
      TINY_PDBQT,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Prepare receptor/ }),
    );

    await waitFor(() => {
      expect(dockingMocks.receptorPrepare).toHaveBeenCalledTimes(1);
    });
    const options = dockingMocks.receptorPrepare.mock.calls[0]![0] as {
      format: "pdbqt" | "pdb";
      filename: string;
    };
    // the toggle rides the request verbatim
    expect(options.format).toBe("pdb");
    // the report's own mode answer renders (the UI's engine-branch
    // signal — the roadmap's acceptance clause)
    await waitFor(() => {
      expect(screen.getByText(/mode meeko/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/327 input atoms/i)).toBeInTheDocument();
    expect(screen.getByText(/394 output atoms/i)).toBeInTheDocument();
    expect(screen.getByText(/source 1crn\.pdb/i)).toBeInTheDocument();
  });
});

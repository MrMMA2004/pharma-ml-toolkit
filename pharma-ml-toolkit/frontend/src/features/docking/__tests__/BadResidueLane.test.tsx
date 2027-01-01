import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/api/client";

/**
 * part25 Phase 5 — the bad-residue fallback as a component-level user
 * flow over the real page mount:
 *
 *   the opt-in   — the checkbox is OFF by default (the strict refusal
 *                  is the honest default), disabled on the pdbqt
 *                  passthrough lane, armed on the pdb (Meeko) lane;
 *   the request  — a pdb submit carries allowBadRes (false untouched,
 *                  true when ticked) plus the stage-4 grid center as
 *                  the binding site;
 *   the gate     — the backend's confirmation-required 422 (a removal
 *                  near the binding site) renders the confirm card
 *                  naming every residue + atom count; Confirm re-sends
 *                  with confirmBadRes true, Cancel dismisses;
 *   the audit    — a successful removal renders the removed-residue
 *                  list with per-residue atom counts and the near-site
 *                  badge.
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

const REMOVAL_REPORT = {
  source: "broken.pdb",
  output_pdbqt: "receptor-clean.pdbqt",
  mode: "meeko",
  input_atoms: 322,
  input_hetatms: 0,
  waters_removed: 0,
  hetatm_removed: 0,
  altloc_removed: 0,
  hydrogens_removed: 0,
  bad_residues_removed: 5,
  bad_residue_ids: ["A:972", "A:973", "A:976", "A:992", "A:1014"],
  bad_residue_atoms: { "A:972": 1, "A:973": 1, "A:976": 3, "A:992": 3, "A:1014": 3 },
  bad_residues_near_site: ["A:972"],
  chains: ["A"],
  residues: 41,
  output_atoms: 357,
  atom_types: { A: 120, C: 90, HD: 60, N: 40, OA: 20, SA: 27 },
  charge_min: -0.5,
  charge_max: 0.5,
  charge_mean: 0.0,
  notes: ["allow_bad_res: removed A:972 (1 atom records)"],
};

const ARTIFACT = {
  artifact_id: "art-rec-9",
  kind: "receptor-pdbqt",
  filename: "receptor-clean.pdbqt",
  size_bytes: 25104,
  sha256: "cafebabe",
  content_type: "text/plain; charset=utf-8",
  created_at: "2026-12-03T00:00:00Z",
  meta: { allow_bad_res: true, bad_residue_ids: ["A:972"] },
};

const TINY_PDB = [
  "ATOM      1  N   THR A 972       0.000   0.000   0.000  1.00  0.00           N",
  "ATOM      2  CA  ALA A  10       1.200   0.000   0.000  1.00  0.00           C",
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

async function armPdbLane() {
  await screen.findByLabelText("receptor format");
  await userEvent.selectOptions(screen.getByLabelText("receptor format"), "pdb");
  await userEvent.type(screen.getByLabelText("the pasted receptor text"), TINY_PDB);
}

describe("the part25 Phase 5 bad-residue lane of the Docking workspace", () => {
  it("renders the opt-in checkbox OFF by default, disabled on pdbqt", async () => {
    await renderAtStage("Prepare Receptor");

    const box = await screen.findByLabelText(
      /auto-remove bad residues/i,
    );
    expect((box as HTMLInputElement).checked).toBe(false);
    expect((box as HTMLInputElement).disabled).toBe(true); // pdbqt lane
    await userEvent.selectOptions(
      screen.getByLabelText("receptor format"),
      "pdb",
    );
    expect((box as HTMLInputElement).disabled).toBe(false);
  });

  it("submits allowBadRes false untouched and true when ticked", async () => {
    await renderAtStage("Prepare Receptor");
    await armPdbLane();

    dockingMocks.receptorPrepare.mockResolvedValue({
      report: { ...REMOVAL_REPORT, bad_residues_removed: 0, bad_residue_ids: [], bad_residue_atoms: {}, bad_residues_near_site: [] },
      artifact: ARTIFACT,
    });
    await userEvent.click(
      screen.getByRole("button", { name: /Prepare receptor/ }),
    );
    await waitFor(() => {
      expect(dockingMocks.receptorPrepare).toHaveBeenCalledTimes(1);
    });
    const first = dockingMocks.receptorPrepare.mock.calls[0]![0] as {
      allowBadRes: boolean;
      bindingSite: { center: number[]; radius: number };
    };
    expect(first.allowBadRes).toBe(false);
    expect(first.bindingSite.center).toEqual([0, 0, 0]);
    expect(first.bindingSite.radius).toBeGreaterThan(0);

    await userEvent.click(screen.getByLabelText(/auto-remove bad residues/i));
    await userEvent.click(
      screen.getByRole("button", { name: /Prepare receptor/ }),
    );
    await waitFor(() => {
      expect(dockingMocks.receptorPrepare).toHaveBeenCalledTimes(2);
    });
    const second = dockingMocks.receptorPrepare.mock.calls[1]![0] as {
      allowBadRes: boolean;
    };
    expect(second.allowBadRes).toBe(true);
  });

  it("renders the confirmation card on the near-site refusal; Confirm re-sends accepted", async () => {
    await renderAtStage("Prepare Receptor");
    await armPdbLane();
    await userEvent.click(screen.getByLabelText(/auto-remove bad residues/i));

    dockingMocks.receptorPrepare
      .mockRejectedValueOnce(
        new ApiError(422, {
          confirmation_required: true,
          message: "would remove residues near the binding site",
          near_residues: ["A:972"],
          removed_residues: ["A:972", "A:973", "A:976", "A:992", "A:1014"],
          removed_atom_counts: { "A:972": 1, "A:973": 1, "A:976": 3, "A:992": 3, "A:1014": 3 },
        }),
      )
      .mockResolvedValueOnce({ report: REMOVAL_REPORT, artifact: ARTIFACT });

    await userEvent.click(
      screen.getByRole("button", { name: /Prepare receptor/ }),
    );

    const heading = await screen.findByText(
      /Confirm removal near the binding site/i,
    );
    const alert = heading.closest('[role="alert"]') as HTMLElement;
    expect(alert).toHaveTextContent("A:972 (1 atoms)");

    await userEvent.click(
      within(alert).getByRole("button", { name: /Confirm removal and prepare/ }),
    );
    await waitFor(() => {
      expect(dockingMocks.receptorPrepare).toHaveBeenCalledTimes(2);
    });
    const confirmed = dockingMocks.receptorPrepare.mock.calls[1]![0] as {
      confirmBadRes: boolean;
    };
    expect(confirmed.confirmBadRes).toBe(true);
    // the audited result renders after the confirmed retry
    expect(
      await screen.findByText(/bad residue\(s\) removed \(audited\)/i),
    ).toBeInTheDocument();
  });

  it("Cancel dismisses the confirmation without a second request", async () => {
    await renderAtStage("Prepare Receptor");
    await armPdbLane();
    await userEvent.click(screen.getByLabelText(/auto-remove bad residues/i));

    dockingMocks.receptorPrepare.mockRejectedValueOnce(
      new ApiError(422, {
        confirmation_required: true,
        message: "would remove residues near the binding site",
        near_residues: ["A:972"],
        removed_residues: ["A:972"],
        removed_atom_counts: { "A:972": 1 },
      }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Prepare receptor/ }),
    );
    const heading = await screen.findByText(
      /Confirm removal near the binding site/i,
    );
    const alert = heading.closest('[role="alert"]') as HTMLElement;
    await userEvent.click(
      within(alert).getByRole("button", { name: "Cancel" }),
    );

    await waitFor(() => {
      expect(
        screen.queryByText(/Confirm removal near the binding site/i),
      ).not.toBeInTheDocument();
    });
    expect(dockingMocks.receptorPrepare).toHaveBeenCalledTimes(1);
  });

  it("renders the removed-residue audit with atom counts and the near-site badge", async () => {
    await renderAtStage("Prepare Receptor");
    await armPdbLane();
    await userEvent.click(screen.getByLabelText(/auto-remove bad residues/i));

    dockingMocks.receptorPrepare.mockResolvedValue({
      report: REMOVAL_REPORT,
      artifact: ARTIFACT,
    });
    await userEvent.click(
      screen.getByRole("button", { name: /Prepare receptor/ }),
    );

    expect(
      await screen.findByText(/bad residue\(s\) removed \(audited\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/A:976 — 3 atom records/i)).toBeInTheDocument();
    expect(screen.getByText(/A:972 — 1 atom records/i)).toBeInTheDocument();
    expect(screen.getByText(/A:972 — 1 atom records — NEAR the binding site/i)).toBeInTheDocument();
  });
});

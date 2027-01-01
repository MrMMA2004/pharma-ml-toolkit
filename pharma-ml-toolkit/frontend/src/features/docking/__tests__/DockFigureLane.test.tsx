import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";


/**
 * DOCK-4 (the roadmap's row 27) — the docking figure families as
 * registered artifacts, as a component-level user flow over the real
 * page mount:
 *
 *   the plot button — the Inspect Poses stage renders the
 *                    energy-distribution plot button (disabled until a
 *                    Vina log parses) + the page-level figure-format
 *                    select;
 *   the adapter    — the parsed poses ride the request as the scan
 *                    vocabulary the engine pins (folder = "mode N",
 *                    best_lowest_energy = the affinity the parser
 *                    actually read), only the finite affinities;
 *   the artifact   — the registered artifact card renders (the
 *                    filename + size + sha256 the artifact-row download
 *                    lane carries);
 *   the contact    — the Analyze Interactions stage's plot buttons
 *                    fire the contact-map family over the SAME parsed
 *                    atom rows the contacts lane rides.
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, the runtime CSV parsers (parseAtomRows — the REAL
 * one), and the DOM are the real ones.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  parseVina: vi.fn(),
  consensus: vi.fn(),
  receptorPrepare: vi.fn(),
  dockingFigure: vi.fn(),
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
      parseVina: dockingMocks.parseVina,
      consensus: dockingMocks.consensus,
      receptorPrepare: dockingMocks.receptorPrepare,
      dockingFigure: dockingMocks.dockingFigure,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

// part23 §5.2 — the poses/PLIF inline charts render through the shared
// PlotlyFigure; stubbed at the component boundary (the jsdom lane has
// no canvas — the trace-data assertions live in the dedicated chart
// suite over this same stub shape)
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: vi.fn(), list: vi.fn(async () => []) },
}));

const POSES = {
  n_poses: 3,
  poses: [
    { mode: 1, affinity: -10.3, rmsd_ub: 0.0, rmsd_lb: 0.0 },
    { mode: 2, affinity: -9.6, rmsd_ub: 1.842, rmsd_lb: 1.1 },
    { mode: 3, affinity: -9.4, rmsd_ub: 2.105, rmsd_lb: 1.7 },
  ],
};

const FIGURE_ARTIFACT = {
  artifact_id: "art-fig-1",
  kind: "figure",
  filename: "docking-energy-distribution.png",
  size_bytes: 28642,
  sha256: "a".repeat(64),
  content_type: "image/png",
  created_at: "2026-11-29T00:00:00Z",
  meta: { family: "energy-distribution", format: "PNG", dpi: 150 },
};

const VINA_LOG = [
  "Estimated Free Energy of Binding   = -10.3 kcal/mol",
  "Modes | Affinity | dist from best mode",
  "      |          | rmsd l.b. | rmsd u.b.",
  "------+----------+----------+----------",
  "   1      -10.3          0          0",
  "   2       -9.6      1.842      2.301",
  "   3       -9.4      2.105      2.777",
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

describe("the DOCK-4 figure lane of the Docking workspace", () => {
  it("renders the plot button disabled until a Vina log parses", async () => {
    await renderAtStage("Inspect Poses");

    const button = await screen.findByRole("button", {
      name: /Plot energy distribution/,
    });
    expect(button).toBeDisabled();
    expect(
      screen.getByLabelText("docking figures format"),
    ).toHaveValue("PNG");
    // the r450 carry walk: the contact-map + PLIF buttons ride the
    // Analyze Interactions stage (stage 8) — the disabled-state pin
    // walks the rail exactly the way a user would
    await gotoStage("Analyze Interactions");
    expect(
      screen.getByRole("button", { name: /Plot contact map/ }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /Plot PLIF heatmap/ }),
    ).toBeDisabled();
  });

  it("plots the energy distribution over the parsed poses (the scan adapter)", { timeout: 20000 }, async () => {
    await renderAtStage("Inspect Poses");

    await screen.findByRole("button", { name: /Plot energy distribution/ });
    dockingMocks.parseVina.mockResolvedValue(POSES);
    dockingMocks.dockingFigure.mockResolvedValue(FIGURE_ARTIFACT);
    await userEvent.type(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
      VINA_LOG,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Parse Vina log/ }),
    );
    await waitFor(() => {
      // the parsed table renders (one pose's affinity visible) and the
      // plot button arms on the parsed result
      expect(screen.getAllByText(/-10\.3/).length).toBeGreaterThan(0);
      expect(
        screen.getByRole("button", { name: /Plot energy distribution/ }),
      ).toBeEnabled();
    });
    await userEvent.click(
      screen.getByRole("button", { name: /Plot energy distribution/ }),
    );

    await waitFor(() => {
      expect(dockingMocks.dockingFigure).toHaveBeenCalledTimes(1);
    });
    const [family, options] = dockingMocks.dockingFigure.mock.calls[0] as [
      string,
      {
        rows: Record<string, unknown>[];
        format: "PNG" | "SVG" | "TIFF" | "JPEG";
      },
    ];
    expect(family).toBe("energy-distribution");
    // the scan vocabulary the engine pins: one row per pose, the
    // finite affinities only
    expect(options.rows).toEqual([
      { folder: "mode 1", best_lowest_energy: -10.3 },
      { folder: "mode 2", best_lowest_energy: -9.6 },
      { folder: "mode 3", best_lowest_energy: -9.4 },
    ]);
    expect(options.format).toBe("PNG");
    // the registered artifact card renders (the artifact-row lane)
    await waitFor(() => {
      expect(
        screen.getByText(/docking-energy-distribution\.png/),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/28642 B/)).toBeInTheDocument();
  });

  it("fires the contact-map family over the parsed atom rows", { timeout: 20000 }, async () => {
    await renderAtStage("Analyze Interactions");

    await screen.findByRole("button", { name: /Plot contact map/ });
    // the sample CSVs ride the default state; parse both lists
    await userEvent.click(
      screen.getByRole("button", { name: /Parse ligand rows/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Parse receptor rows/ }),
    );
    dockingMocks.dockingFigure.mockResolvedValue({
      ...FIGURE_ARTIFACT,
      filename: "docking-contact-map.png",
      meta: { family: "contact-map", format: "PNG", dpi: 150 },
    });
    await userEvent.click(
      screen.getByRole("button", { name: /Plot contact map/ }),
    );

    await waitFor(() => {
      expect(dockingMocks.dockingFigure).toHaveBeenCalledTimes(1);
    });
    const [family, options] = dockingMocks.dockingFigure.mock.calls[0] as [
      string,
      {
        ligand: { serial: string }[];
        receptor: { serial: string }[];
        cutoff: number;
        format: string;
      },
    ];
    expect(family).toBe("contact-map");
    expect(options.ligand).toHaveLength(2);
    expect(options.receptor).toHaveLength(3);
    expect(options.cutoff).toBe(5);
    expect(options.format).toBe("PNG");
    await waitFor(() => {
      // the shared section's registered-files line (exact string — the
      // page's own artifact span carries the sha suffix alongside it)
      expect(
        screen.getByText("docking-contact-map.png · 28642 B"),
      ).toBeInTheDocument();
    });
  });

  it("plots the top-ligands family over the parsed poses", { timeout: 20000 }, async () => {
    await renderAtStage("Inspect Poses");
    await screen.findByRole("button", { name: /Plot top ligands/ });
    expect(
      screen.getByRole("button", { name: /Plot top ligands/ }),
    ).toBeDisabled();
    dockingMocks.parseVina.mockResolvedValue(POSES);
    dockingMocks.dockingFigure.mockResolvedValue({
      ...FIGURE_ARTIFACT,
      filename: "docking-top-ligands.png",
      meta: { family: "top-ligands", format: "PNG", dpi: 150 },
    });
    await userEvent.type(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
      VINA_LOG,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Parse Vina log/ }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /Plot top ligands/ }),
      ).toBeEnabled(),
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Plot top ligands/ }),
    );
    await waitFor(() =>
      expect(dockingMocks.dockingFigure).toHaveBeenCalledTimes(1),
    );
    const [family, options] = dockingMocks.dockingFigure.mock.calls[0] as [
      string,
      { rows: Record<string, unknown>[]; format: string },
    ];
    expect(family).toBe("top-ligands");
    expect(options.rows).toEqual([
      { folder: "mode 1", best_lowest_energy: -10.3 },
      { folder: "mode 2", best_lowest_energy: -9.6 },
      { folder: "mode 3", best_lowest_energy: -9.4 },
    ]);
    expect(options.format).toBe("PNG");
    await waitFor(() =>
      expect(screen.getByText(/docking-top-ligands\.png/)).toBeInTheDocument(),
    );
  });

  it("plots the consensus-ranking family over the consensus rows", { timeout: 20000 }, async () => {
    await renderAtStage("Inspect Poses");
    dockingMocks.parseVina.mockResolvedValue(POSES);
    await userEvent.type(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
      VINA_LOG,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Parse Vina log/ }),
    );
    await waitFor(() =>
      expect(screen.getByText(/3 poses parsed/)).toBeInTheDocument(),
    );
    await gotoStage("Analyze Interactions");
    expect(
      screen.getByRole("button", { name: /Plot consensus ranking/ }),
    ).toBeDisabled();
    const consensusRows = [
      { mode: 1, affinity: -10.3, affinity_norm: 1, consensus: 0.95 },
      { mode: 2, affinity: -9.6, affinity_norm: 0.65, consensus: 0.62 },
      { mode: 3, affinity: -9.4, affinity_norm: 0.6, consensus: 0.58 },
    ];
    dockingMocks.consensus.mockResolvedValue({
      columns: ["mode", "affinity", "affinity_norm", "consensus"],
      n_rows: 3,
      rows: consensusRows,
    });
    await userEvent.click(
      screen.getByRole("button", { name: /Score consensus/ }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /Plot consensus ranking/ }),
      ).toBeEnabled(),
    );
    dockingMocks.dockingFigure.mockResolvedValue({
      ...FIGURE_ARTIFACT,
      filename: "docking-consensus-ranking.png",
      meta: { family: "consensus-ranking", format: "PNG", dpi: 150 },
    });
    await userEvent.click(
      screen.getByRole("button", { name: /Plot consensus ranking/ }),
    );
    await waitFor(() =>
      expect(dockingMocks.dockingFigure).toHaveBeenCalledTimes(1),
    );
    const [family, options] = dockingMocks.dockingFigure.mock.calls[0] as [
      string,
      {
        rows: Record<string, unknown>[];
        identityColumn: string;
        consensusColumn: string;
        format: string;
      },
    ];
    expect(family).toBe("consensus-ranking");
    expect(options.rows).toEqual(consensusRows);
    expect(options.identityColumn).toBe("mode");
    expect(options.consensusColumn).toBe("consensus");
    expect(options.format).toBe("PNG");
    await waitFor(() =>
      expect(
        screen.getByText(/docking-consensus-ranking\.png/),
      ).toBeInTheDocument(),
    );
  });

  it("plots the receptor-atom-types family over the receptor report", { timeout: 20000 }, async () => {
    await renderAtStage("Prepare Receptor");
    dockingMocks.receptorPrepare.mockResolvedValue({
      report: {
        mode: "pdbqt",
        input_atoms: 4,
        output_atoms: 4,
        source: "paste",
        waters_removed: 0,
        hydrogens_removed: 0,
        chains: ["A"],
        residues: 2,
        bad_residues_removed: 0,
        bad_residue_ids: [],
        bad_residue_atoms: {},
        bad_residues_near_site: [],
        atom_types: { C: 10, N: 2, O: 1 },
      },
      artifact: { ...FIGURE_ARTIFACT, filename: "receptor.pdbqt" },
    });
    await userEvent.type(
      screen.getByLabelText("the pasted receptor text"),
      "ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00  0.00           C",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Prepare receptor" }),
    );
    await waitFor(() =>
      expect(dockingMocks.receptorPrepare).toHaveBeenCalledTimes(1),
    );
    dockingMocks.dockingFigure.mockResolvedValue({
      ...FIGURE_ARTIFACT,
      filename: "docking-receptor-atom-types.png",
      meta: { family: "receptor-atom-types", format: "PNG", dpi: 150 },
    });
    const button = await screen.findByRole("button", {
      name: /Plot receptor atom types/,
    });
    await userEvent.click(button);
    await waitFor(() =>
      expect(dockingMocks.dockingFigure).toHaveBeenCalledTimes(1),
    );
    const [family, options] = dockingMocks.dockingFigure.mock.calls[0] as [
      string,
      { atomTypes: Record<string, number>; format: string },
    ];
    expect(family).toBe("receptor-atom-types");
    expect(options.atomTypes).toEqual({ C: 10, N: 2, O: 1 });
    expect(options.format).toBe("PNG");
    await waitFor(() =>
      expect(
        screen.getByText(/docking-receptor-atom-types\.png/),
      ).toBeInTheDocument(),
    );
  });
});

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";


/**
 * part26 R17 — the two-panel all-poses / best-pose vs control figure's
 * GUI lane, as a component-level user flow over the real page mount:
 *
 *   the gate      — the plot button renders disabled until a Vina log
 *                   parses, exactly like the energy-distribution lane;
 *   the control   — a click without a control score never fires the
 *                   request: the honest error names the required
 *                   explicit kcal/mol reference (never invented);
 *   the request   — the parsed poses ride the request as the
 *                   parse_vina_output vocabulary (ligand / mode /
 *                   affinity / rmsd_lb / rmsd_ub), the control score
 *                   and its provenance label carried verbatim;
 *   the artifact  — the registered artifact row renders (filename +
 *                   size + sha256), the download rides the shared
 *                   digest-verified lane.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  parseVina: vi.fn(),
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

const CONTROL_FIGURE = {
  artifact_id: "art-fig-pvc",
  kind: "figure",
  filename: "docking-poses-vs-control.png",
  size_bytes: 31457,
  sha256: "b".repeat(64),
  content_type: "image/png",
  created_at: "2026-12-06T00:00:00Z",
  meta: { family: "poses-vs-control", format: "PNG", dpi: 150 },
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

describe("part26 R17 — the poses-vs-control GUI lane", () => {
  it("renders the plot button disabled until a Vina log parses", async () => {
    await renderAtStage("Inspect Poses");

    const button = await screen.findByRole("button", {
      name: /Plot poses vs control/,
    });
    expect(button).toBeDisabled();
    // the three inputs render with their honest defaults (the number
    // input carries no reference until the user supplies one)
    expect(
      screen.getByLabelText("the poses-vs-control ligand label"),
    ).toHaveValue("ligand");
    expect(
      screen.getByRole("spinbutton", {
        name: "the poses-vs-control reference score",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("the poses-vs-control control source"),
    ).toHaveValue("");
  });

  // r434: the explicit per-test timeouts ride at 30000 — the CI
  // component-test lane's own --testTimeout=30000 headroom value (the
  // per-test override beats the CLI flag, and the r430-era 20000 cap
  // flaked red once on the r434 run under the heavier 157-file
  // worker contention; green 3/3 locally at 7 s — no assertion
  // weakened, the lane's documented headroom applied)
  it("refuses the request without an explicit control score — the honest error, never an invented reference", { timeout: 30000 }, async () => {
    await renderAtStage("Inspect Poses");

    await screen.findByRole("button", { name: /Plot poses vs control/ });
    dockingMocks.parseVina.mockResolvedValue(POSES);
    await userEvent.type(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
      VINA_LOG,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Parse Vina log/ }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Plot poses vs control/ }),
      ).toBeEnabled();
    });
    await userEvent.click(
      screen.getByRole("button", { name: /Plot poses vs control/ }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          /the control score is required — an explicit reference docking score in kcal\/mol/,
        ),
      ).toBeInTheDocument();
    });
    expect(dockingMocks.dockingFigure).not.toHaveBeenCalled();
  });

  it("fires the poses-vs-control family with the parse_vina_output rows and the verbatim control provenance", { timeout: 30000 }, async () => {
    await renderAtStage("Inspect Poses");

    await screen.findByRole("button", { name: /Plot poses vs control/ });
    dockingMocks.parseVina.mockResolvedValue(POSES);
    dockingMocks.dockingFigure.mockResolvedValue(CONTROL_FIGURE);
    await userEvent.type(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
      VINA_LOG,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Parse Vina log/ }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Plot poses vs control/ }),
      ).toBeEnabled();
    });
    // the user's explicit reference: the label, the score, the source
    await userEvent.clear(
      screen.getByLabelText("the poses-vs-control ligand label"),
    );
    await userEvent.type(
      screen.getByLabelText("the poses-vs-control ligand label"),
      "01_cco",
    );
    await userEvent.type(
      screen.getByLabelText("the poses-vs-control reference score"),
      "-9.8",
    );
    await userEvent.type(
      screen.getByLabelText("the poses-vs-control control source"),
      "reference ligand REF-1 (same receptor/grid)",
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Plot poses vs control/ }),
    );

    await waitFor(() => {
      expect(dockingMocks.dockingFigure).toHaveBeenCalledTimes(1);
    });
    const [family, options] = dockingMocks.dockingFigure.mock.calls[0] as [
      string,
      {
        poseRows: Record<string, unknown>[];
        controlScore: number;
        controlSource: string | null;
        format: "PNG" | "SVG" | "TIFF" | "JPEG";
      },
    ];
    expect(family).toBe("poses-vs-control");
    // the parse_vina_output vocabulary: one row per finite-affinity
    // pose, the user's ligand label riding every row
    expect(options.poseRows).toEqual([
      {
        ligand: "01_cco",
        mode: 1,
        affinity: -10.3,
        rmsd_lb: 0.0,
        rmsd_ub: 0.0,
      },
      {
        ligand: "01_cco",
        mode: 2,
        affinity: -9.6,
        rmsd_lb: 1.1,
        rmsd_ub: 1.842,
      },
      {
        ligand: "01_cco",
        mode: 3,
        affinity: -9.4,
        rmsd_lb: 1.7,
        rmsd_ub: 2.105,
      },
    ]);
    expect(options.controlScore).toBe(-9.8);
    expect(options.controlSource).toBe(
      "reference ligand REF-1 (same receptor/grid)",
    );
    expect(options.format).toBe("PNG");
    // the registered artifact row renders
    await waitFor(() => {
      expect(
        screen.getByText(/docking-poses-vs-control\.png/),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/31457 B/)).toBeInTheDocument();
  });
});

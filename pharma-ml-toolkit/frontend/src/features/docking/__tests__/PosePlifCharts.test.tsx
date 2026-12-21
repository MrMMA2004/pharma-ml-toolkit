import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";


// The full DockingPage mount is the heaviest lane in the suite (4,000+
// lines, a dozen mocked services); under full-suite worker contention
// the 5s default starves the flows mid-typing (the r404 gate observed
// exactly that: green solo, timed out in-suite). The assertions stay
// strict — only the wall-clock budget widens.
vi.setConfig({ testTimeout: 20000 });

/**
 * part23 §5.2 + §5.3 — the Docking workspace's inline result charts as
 * a component-level user flow over the real page mount:
 *
 *   the pose bars   — the parsed Vina poses' own affinity profile
 *                     renders as a REAL bar chart right beside the
 *                     poses table (one bar per mode, customdata the
 *                     full parsed record, the favorable negative
 *                     affinities in the palette's red token); a log
 *                     whose poses carry no finite affinity is the
 *                     honest stated note;
 *   the PLIF map    — the contacts answer's own PLIF matrix renders
 *                     as a REAL heatmap (rows the receptor residues,
 *                     columns the backend's own interaction classes,
 *                     z the route's own counts); a cell click reads
 *                     the [row, col] pointNumber and names the
 *                     interaction pair + count.
 *
 * PlotlyFigure is stubbed at the component boundary with a capture
 * probe: every render's real trace arrays are captured by ariaLabel
 * and the interactive probe fires the REAL onPointSelect payload per
 * point (cartesian) and per cell (the heatmap [row, col] lane).
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  parseVina: vi.fn(),
  contacts: vi.fn(),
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
      contacts: dockingMocks.contacts,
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

const stubState = vi.hoisted(() => ({
  // every figure the page rendered, keyed by its ariaLabel — the
  // trace-data assertions read them directly
  figures: new Map<
    string,
    { readonly data: readonly Record<string, unknown>[] }
  >(),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly {
      readonly type?: string;
      readonly name?: string;
      readonly x?: readonly unknown[];
      readonly y?: readonly unknown[];
      readonly z?: readonly (readonly unknown[])[];
      readonly customdata?: readonly unknown[];
      readonly hovertemplate?: string;
      readonly marker?: { readonly color?: unknown };
    }[];
    readonly ariaLabel: string;
    readonly onPointSelect?: (point: {
      pointIndex: number | null;
      pointNumber: number | readonly number[];
      curveNumber: number | null;
      traceName: string | null;
      x: unknown;
      y: unknown;
      customdata: unknown;
    }) => void;
  }) => {
    stubState.figures.set(props.ariaLabel, { data: [...props.data] });
    // the interactive probe: one button per cartesian point (the
    // scalar pointNumber lane) and per heatmap cell (the [row, col]
    // lane part23 §5.3 added)
    const probes = props.data.flatMap((trace, traceIndex) => {
      if (trace.z !== undefined) {
        return trace.z.flatMap((row, rowIndex) =>
          (row as readonly unknown[]).map((_, colIndex) => ({
            key: `${traceIndex}-${rowIndex}-${colIndex}`,
            label: `select-${traceIndex}-${rowIndex}-${colIndex}`,
            fire: () =>
              props.onPointSelect?.({
                pointIndex: null,
                pointNumber: [rowIndex, colIndex],
                curveNumber: traceIndex,
                traceName: trace.name ?? null,
                x: trace.x?.[colIndex],
                y: trace.y?.[rowIndex],
                customdata: Array.isArray(trace.customdata)
                  ? (trace.customdata as readonly (readonly unknown[])[])[
                      rowIndex
                    ]?.[colIndex]
                  : undefined,
              }),
          })),
        );
      }
      return (trace.x ?? []).map((_, pointIndex) => ({
        key: `${traceIndex}-${pointIndex}`,
        label: `select-${traceIndex}-${pointIndex}`,
        fire: () =>
          props.onPointSelect?.({
            pointIndex,
            pointNumber: pointIndex,
            curveNumber: traceIndex,
            traceName: trace.name ?? null,
            x: trace.x?.[pointIndex],
            y: trace.y?.[pointIndex],
            customdata: Array.isArray(trace.customdata)
              ? trace.customdata[pointIndex]
              : undefined,
          }),
      }));
    });
    return (
      <div>
        <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
        <span>{props.ariaLabel}</span>
        {props.onPointSelect !== undefined
          ? probes.map((probe) => (
              <button
                key={probe.key}
                type="button"
                onClick={() => probe.fire()}
              >
                {probe.label}
              </button>
            ))
          : null}
      </div>
    );
  },
}));

/** The parsed pose table (the vina parse route's own shape). */
const POSES = {
  n_poses: 3,
  poses: [
    { mode: 1, affinity: -10.3, rmsd_ub: 0.0, rmsd_lb: 0.0 },
    { mode: 2, affinity: -9.6, rmsd_ub: 1.842, rmsd_lb: 1.1 },
    { mode: 3, affinity: -9.4, rmsd_ub: 2.105, rmsd_lb: 1.7 },
  ],
};

/** The contacts route's own answer: the pair census + the PLIF matrix. */
const CONTACTS_ANSWER = {
  cutoff: 5,
  n_contacts: 4,
  interaction_classes: ["hbond", "hydrophobic", "ionic"],
  contacts: [
    {
      ligand_serial: 1,
      ligand_atom: "O",
      receptor_residue: "ALA1",
      receptor_atom: "N",
      distance: 3.1,
      interaction: "hbond",
    },
    {
      ligand_serial: 2,
      ligand_atom: "C",
      receptor_residue: "ALA1",
      receptor_atom: "CB",
      distance: 3.8,
      interaction: "hydrophobic",
    },
    {
      ligand_serial: 1,
      ligand_atom: "O",
      receptor_residue: "GLU4",
      receptor_atom: "OE1",
      distance: 2.9,
      interaction: "ionic",
    },
    {
      ligand_serial: 2,
      ligand_atom: "C",
      receptor_residue: "GLU4",
      receptor_atom: "OE2",
      distance: 3.4,
      interaction: "ionic",
    },
  ],
  plif: [
    { residue: "ALA1", hbond: 1, hydrophobic: 1, ionic: 0, total: 2 },
    { residue: "GLU4", hbond: 0, hydrophobic: 0, ionic: 2, total: 2 },
  ],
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
  stubState.figures.clear();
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

describe("part23 §5.2/§5.3 — the Docking inline result charts", () => {
  it("renders the parsed poses' affinity profile as a real bar chart beside the table", async () => {
    await renderAtStage("Inspect Poses");

    await screen.findByRole("button", { name: /Plot energy distribution/ });
    dockingMocks.parseVina.mockResolvedValue(structuredClone(POSES));
    await userEvent.type(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
      VINA_LOG,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Parse Vina log/ }),
    );

    // the inline bar chart renders right beside the parsed table
    const traces = await waitFor(() => {
      const figure = stubState.figures.get(
        "the parsed poses' affinity per mode",
      );
      expect(figure).toBeDefined();
      return figure!.data;
    });
    expect(traces).toHaveLength(1);
    expect(traces[0]!["type"]).toBe("bar");
    expect(traces[0]!["x"]).toEqual([1, 2, 3]);
    expect(traces[0]!["y"]).toEqual([-10.3, -9.6, -9.4]);
    // §22.5 — every bar carries the pose's full parsed record
    expect(traces[0]!["customdata"]).toEqual([
      [1, -10.3, 0.0, 0.0],
      [2, -9.6, 1.842, 1.1],
      [3, -9.4, 2.105, 1.7],
    ]);
    expect(traces[0]!["hovertemplate"]).toContain("mode %{customdata[0]}");
    // the favorable negative affinities draw in the palette's red
    // token (never indigo/blue)
    expect(traces[0]!["marker"]).toEqual({
      color: ["var(--chart-3)", "var(--chart-3)", "var(--chart-3)"],
    });

    // §5.3 — a click reads the mode's own record
    const chart = screen
      .getByText("the parsed poses' affinity per mode")
      .closest("div")!;
    await userEvent.click(within(chart).getByText("select-0-0"));
    expect(
      await screen.findByText(
        "mode 1 · affinity -10.3000 kcal/mol · rmsd l.b. 0 · rmsd u.b. 0",
      ),
    ).toBeInTheDocument();
  });

  it("states the honest note when no pose carries a finite affinity", async () => {
    await renderAtStage("Inspect Poses");

    await screen.findByRole("button", { name: /Plot energy distribution/ });
    dockingMocks.parseVina.mockResolvedValue({
      n_poses: 2,
      poses: [
        { mode: 1, affinity: null, rmsd_ub: null, rmsd_lb: null },
        { mode: 2, affinity: null, rmsd_ub: null, rmsd_lb: null },
      ],
    });
    await userEvent.type(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
      VINA_LOG,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Parse Vina log/ }),
    );

    expect(
      await screen.findByText(
        /no pose carries a finite affinity — the bar chart draws only/,
      ),
    ).toBeInTheDocument();
    expect(
      stubState.figures.get("the parsed poses' affinity per mode"),
    ).toBeUndefined();
  });

  it("renders the PLIF matrix as a real heatmap with the cell-click detail", async () => {
    await renderAtStage("Analyze Interactions");

    await screen.findByRole("button", { name: /Plot contact map/ });
    // the sample CSVs ride the default state; parse both atom lists
    await userEvent.click(
      screen.getByRole("button", { name: /Parse ligand rows/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Parse receptor rows/ }),
    );
    dockingMocks.contacts.mockResolvedValue(structuredClone(CONTACTS_ANSWER));
    await userEvent.click(
      screen.getByRole("button", { name: /Compute contacts \+ PLIF/ }),
    );

    await waitFor(() => {
      expect(dockingMocks.contacts).toHaveBeenCalledTimes(1);
    });
    const traces = await waitFor(() => {
      const figure = stubState.figures.get(
        "the per-residue PLIF interaction-count heatmap",
      );
      expect(figure).toBeDefined();
      return figure!.data;
    });
    expect(traces).toHaveLength(1);
    expect(traces[0]!["type"]).toBe("heatmap");
    // the axes are the backend's own classes + residues, the z the
    // route's own counts — never re-derived client-side
    expect(traces[0]!["x"]).toEqual(["hbond", "hydrophobic", "ionic"]);
    expect(traces[0]!["y"]).toEqual(["ALA1", "GLU4"]);
    expect(traces[0]!["z"]).toEqual([
      [1, 1, 0],
      [0, 0, 2],
    ]);
    expect(traces[0]!["hovertemplate"]).toBe(
      "%{y} × %{x}: %{z} contacts<extra></extra>",
    );
    // every cell carries [residue, class, count] in customdata
    expect(traces[0]!["customdata"]).toEqual([
      [
        ["ALA1", "hbond", 1],
        ["ALA1", "hydrophobic", 1],
        ["ALA1", "ionic", 0],
      ],
      [
        ["GLU4", "hbond", 0],
        ["GLU4", "hydrophobic", 0],
        ["GLU4", "ionic", 2],
      ],
    ]);

    // §5.3 — a cell click rides the [row, col] pointNumber and names
    // the interaction pair + count
    const chart = screen
      .getByText("the per-residue PLIF interaction-count heatmap")
      .closest("div")!;
    await userEvent.click(within(chart).getByText("select-0-1-2"));
    expect(
      await screen.findByText("GLU4 × ionic: 2 contacts"),
    ).toBeInTheDocument();
  });

  it("states the honest note when the contacts answer carries no PLIF rows", async () => {
    await renderAtStage("Analyze Interactions");

    await screen.findByRole("button", { name: /Plot contact map/ });
    await userEvent.click(
      screen.getByRole("button", { name: /Parse ligand rows/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Parse receptor rows/ }),
    );
    dockingMocks.contacts.mockResolvedValue({
      cutoff: 5,
      n_contacts: 0,
      interaction_classes: ["hbond", "hydrophobic", "ionic"],
      contacts: [],
      plif: [],
    });
    await userEvent.click(
      screen.getByRole("button", { name: /Compute contacts \+ PLIF/ }),
    );

    expect(
      await screen.findByText(
        /the route answered no PLIF rows — no heatmap is drawn/,
      ),
    ).toBeInTheDocument();
    expect(
      stubState.figures.get(
        "the per-residue PLIF interaction-count heatmap",
      ),
    ).toBeUndefined();
  });
});

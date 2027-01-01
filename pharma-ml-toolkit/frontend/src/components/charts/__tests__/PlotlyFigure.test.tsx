import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PlotlyFigure } from "@/components/charts/PlotlyFigure";

/**
 * part13 Phase 3 — the §22 interactive chart surface.
 *
 * The plotly module is faked at the library boundary (its real bundle
 * needs WebGL/canvas the jsdom lane does not carry); everything under
 * test is the REAL component: the lazy-chunk loading state, the empty
 * state, the §22.4 interaction contract (hovermode "closest" — never
 * the crosshair modes), the §22.5 point-identity contract (a click
 * hands back the point's own customdata, never a position or index),
 * and the §23 resource rule (purge on unmount — no listener leaks).
 *
 * part23 §5.3 — the interactive point-inspection contract: the click
 * payload now carries the trace identity (curveNumber + traceName), a
 * trace marked `interactive: false` never reaches the callbacks (a
 * reference-line click is never misattributed as a sample point),
 * the hover lane fires the SAME payload on `plotly_hover`, and a
 * heatmap cell click passes the [row, col] pointNumber through
 * verbatim.
 */

interface GraphDiv extends HTMLElement {
  on?: (event: string, handler: (payload: unknown) => void) => unknown;
  removeAllListeners?: (event: string) => void;
}

const plotlyState = vi.hoisted(() => {
  const state: {
    reactCalls: Array<{ el: GraphDiv; data: unknown; layout: Record<string, unknown>; config: unknown }>;
    purged: unknown[];
    resizes: unknown[];
    clickHandlers: Map<string, (payload: unknown) => void>;
  } = { reactCalls: [], purged: [], resizes: [], clickHandlers: new Map() };
  return state;
});

vi.mock("plotly.js-dist-min", () => {
  const plotlyModule = {
    react: (el: unknown, data: unknown, layout: unknown, config: unknown) => {
      const div = el as GraphDiv;
      plotlyState.reactCalls.push({
        el: div,
        data,
        layout: layout as Record<string, unknown>,
        config,
      });
      // real plotly attaches its event-emitter surface to the graph
      // div; the fake reproduces exactly that contract
      div.on = (event: string, handler: (payload: unknown) => void) => {
        plotlyState.clickHandlers.set(event, handler);
        return div;
      };
      div.removeAllListeners = (event: string) => {
        plotlyState.clickHandlers.delete(event);
      };
      return Promise.resolve();
    },
    purge: (el: unknown) => {
      plotlyState.purged.push(el);
    },
    Plots: {
      resize: (el: unknown) => {
        plotlyState.resizes.push(el);
      },
    },
  };
  // the real dist-min bundle arrives as the interop `default` (Vite's
  // CJS wrapping) AND as named exports — the mock mirrors both shapes
  return { default: plotlyModule, ...plotlyModule };
});

beforeEach(() => {
  plotlyState.reactCalls.length = 0;
  plotlyState.purged.length = 0;
  plotlyState.resizes.length = 0;
  plotlyState.clickHandlers.clear();
  // Isolate the document-level theme protocol between chart tests.
  document.documentElement.className = "";
  document.documentElement.style.removeProperty("--chart-1");
  // jsdom carries no ResizeObserver — the resource-aware contract
  // (§23) is stubbed at the browser API boundary
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
});

const SCATTER = [
  {
    type: "scatter",
    mode: "markers",
    name: "samples",
    x: [1, 2, 3],
    y: [4, 5, 6],
    customdata: [{ smiles: "CCO" }, { smiles: "CCC" }, { smiles: "CCCC" }],
  },
];

/** A two-trace figure: a sample trace plus a non-interactive y=x line. */
const WITH_REFERENCE = [
  ...SCATTER,
  {
    type: "scatter",
    mode: "lines",
    name: "y = x",
    x: [0, 6],
    y: [0, 6],
    interactive: false,
  },
];

describe("PlotlyFigure", () => {
  it("shows the honest empty state when no trace is renderable", async () => {
    render(
      <PlotlyFigure data={[]} ariaLabel="the descriptor chart" emptyHint="run the stage first" />,
    );

    expect(screen.getByText("run the stage first")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    // the plotly chunk is never even loaded for an empty figure
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(plotlyState.reactCalls).toHaveLength(0);
  });

  it("loads the chunk, mounts the graph div, and draws through Plotly.react", async () => {
    render(<PlotlyFigure data={SCATTER} ariaLabel="the solubility chart" />);

    // the loading state while the lazy chunk resolves
    expect(screen.getByRole("status")).toHaveTextContent(/loading the plotly chart chunk/);

    const holder = await screen.findByRole("img", { name: "the solubility chart" });
    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(1);
    });
    const call = plotlyState.reactCalls[0]!;
    expect(call.el).toBeInstanceOf(HTMLElement);
    expect(holder.contains(call.el)).toBe(true);
  });

  it("redraws mounted charts when only the chart palette changes", async () => {
    // The settings store flips .charts-cvd on documentElement. That
    // changes chart tokens without changing foreground/border/font,
    // so the Plotly theme observer must include the chart palette.
    document.documentElement.style.setProperty("--chart-1", "#0072b2");
    const paletteData = [
      {
        ...SCATTER[0]!,
        marker: { color: "var(--chart-1)" },
      },
    ];
    render(<PlotlyFigure data={paletteData} ariaLabel="palette chart" />);

    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(1);
    });
    const firstData = plotlyState.reactCalls[0]!.data as Array<{
      marker?: { color?: unknown };
    }>;
    expect(firstData[0]?.marker?.color).toBe("#0072b2");

    // Simulate the committed chart-palette setting: CSS token values
    // change and the settings store toggles the root class.
    document.documentElement.style.setProperty("--chart-1", "#e69f00");
    document.documentElement.classList.add("charts-cvd");

    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(2);
    });
    const updatedData = plotlyState.reactCalls[1]!.data as Array<{
      marker?: { color?: unknown };
    }>;
    expect(updatedData[0]?.marker?.color).toBe("#e69f00");
  });

  it("pins the §22.4 interaction contract: hovermode closest, never the crosshair modes", async () => {
    render(<PlotlyFigure data={SCATTER} ariaLabel="chart" />);

    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(1);
    });
    const layout = plotlyState.reactCalls[0]!.layout;
    expect(layout["hovermode"]).toBe("closest");
    expect(layout["hovermode"]).not.toBe("x");
    expect(layout["hovermode"]).not.toBe("y");
    // the vendor logo stays off the offline surface
    const config = plotlyState.reactCalls[0]!.config as Record<string, unknown>;
    expect(config["displaylogo"]).toBe(false);
  });

  it("pins the part28 axis-title contract: both axes' titlefont is at least the documented 12 px minimum", async () => {
    // The canvas's own SCIENTIFIC_PLOT_CONTRACT (canvasTokens.ts) says
    // "Minimum 12 px axis labels; 5–7 major ticks; horizontal legends;
    // unit-bearing axes" — and the Design System part2 chart board
    // (board 3) carries the same unit-bearing-axes principle. The
    // previous themed default let the axis titlefont inherit the
    // layout's 11 px — below the minimum; the part28 delta audit
    // caught it and this test pins the floor for both axes.
    render(<PlotlyFigure data={SCATTER} ariaLabel="chart" />);

    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(1);
    });
    const layout = plotlyState.reactCalls[0]!.layout as Record<string, Record<string, { size?: number }>>;
    for (const axis of ["xaxis", "yaxis"]) {
      const titlefont = layout[axis]?.["titlefont"] as { size?: number } | undefined;
      expect(titlefont, `${axis} titlefont must be set (not inherited)`).toBeDefined();
      expect(titlefont!.size, `${axis} titlefont.size must be >= 12`).toBeGreaterThanOrEqual(12);
    }
    // the horizontal-legend contract rides the same assertion block
    const legend = layout["legend"] as { orientation?: string } | undefined;
    expect(legend?.["orientation"]).toBe("h");
  });

  it("hands a click back the point's OWN customdata (§22.5 — never a position or index)", async () => {
    const onPointSelect = vi.fn();
    render(
      <PlotlyFigure data={SCATTER} ariaLabel="chart" onPointSelect={onPointSelect} />,
    );

    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(1);
    });
    const fire = plotlyState.clickHandlers.get("plotly_click");
    expect(fire).toBeDefined();

    // the full part23 §5.3 payload: the §22.5 customdata identity
    // PLUS the clicked trace's own identity
    fire!({
      points: [
        {
          curveNumber: 0,
          pointNumber: 2,
          x: 3,
          y: 6,
          customdata: { smiles: "CCCC" },
        },
      ],
    });
    expect(onPointSelect).toHaveBeenCalledWith({
      pointIndex: 2,
      pointNumber: 2,
      curveNumber: 0,
      traceName: "samples",
      x: 3,
      y: 6,
      customdata: { smiles: "CCCC" },
    });
    // a payload without a curveNumber (a legacy/emitted event) still
    // delivers the §22.5 identity — curveNumber/traceName read null,
    // never a fabricated trace
    fire!({
      points: [{ pointNumber: 1, x: 2, y: 5, customdata: { smiles: "CCC" } }],
    });
    expect(onPointSelect).toHaveBeenCalledWith({
      pointIndex: 1,
      pointNumber: 1,
      curveNumber: null,
      traceName: null,
      x: 2,
      y: 5,
      customdata: { smiles: "CCC" },
    });
  });

  it("never delivers a click on an interactive:false trace (the reference-line guard)", async () => {
    const onPointSelect = vi.fn();
    render(
      <PlotlyFigure
        data={WITH_REFERENCE}
        ariaLabel="chart"
        onPointSelect={onPointSelect}
      />,
    );

    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(1);
    });
    const fire = plotlyState.clickHandlers.get("plotly_click");
    expect(fire).toBeDefined();

    // a click on curve 1 (the y = x reference line) is dropped before
    // the callback — it can never be misattributed as a sample point
    fire!({
      points: [
        { curveNumber: 1, pointNumber: 0, x: 0, y: 0, customdata: undefined },
      ],
    });
    expect(onPointSelect).not.toHaveBeenCalled();

    // the sample trace on the same figure still delivers normally
    fire!({
      points: [
        {
          curveNumber: 0,
          pointNumber: 0,
          x: 1,
          y: 4,
          customdata: { smiles: "CCO" },
        },
      ],
    });
    expect(onPointSelect).toHaveBeenCalledTimes(1);
    expect(onPointSelect).toHaveBeenCalledWith(
      expect.objectContaining({ curveNumber: 0, traceName: "samples" }),
    );
  });

  it("fires the same payload contract on plotly_hover (the app-level hover lane)", async () => {
    const onPointHover = vi.fn();
    render(
      <PlotlyFigure data={SCATTER} ariaLabel="chart" onPointHover={onPointHover} />,
    );

    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(1);
    });
    const fire = plotlyState.clickHandlers.get("plotly_hover");
    expect(fire).toBeDefined();

    fire!({
      points: [
        {
          curveNumber: 0,
          pointNumber: 1,
          x: 2,
          y: 5,
          customdata: { smiles: "CCC" },
        },
      ],
    });
    expect(onPointHover).toHaveBeenCalledTimes(1);
    expect(onPointHover).toHaveBeenCalledWith({
      pointIndex: 1,
      pointNumber: 1,
      curveNumber: 0,
      traceName: "samples",
      x: 2,
      y: 5,
      customdata: { smiles: "CCC" },
    });
    // the hover lane applies the same interactive:false filter: a
    // reference-line hover never reaches the callback either
    const withReference = render(
      <PlotlyFigure
        data={WITH_REFERENCE}
        ariaLabel="chart with reference"
        onPointHover={onPointHover}
      />,
    );
    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(2);
    });
    const fireReference = plotlyState.clickHandlers.get("plotly_hover");
    fireReference!({
      points: [
        { curveNumber: 1, pointNumber: 1, x: 6, y: 6, customdata: undefined },
      ],
    });
    expect(onPointHover).toHaveBeenCalledTimes(1);
    withReference.unmount();
  });

  it("passes the heatmap cell's [row, col] pointNumber through verbatim", async () => {
    const onPointSelect = vi.fn();
    render(
      <PlotlyFigure
        data={[
          {
            type: "heatmap",
            z: [
              [1, 0],
              [0, 2],
            ],
            x: ["a", "b"],
            y: ["x", "y"],
          },
        ]}
        ariaLabel="the confusion matrix heatmap"
        onPointSelect={onPointSelect}
      />,
    );

    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(1);
    });
    const fire = plotlyState.clickHandlers.get("plotly_click");
    expect(fire).toBeDefined();

    // plotly heatmap clicks: pointNumber is the [row, col] pair, x/y
    // carry the axis values — the pair must survive untouched
    fire!({
      points: [
        {
          curveNumber: 0,
          pointNumber: [1, 0],
          x: "a",
          y: "y",
          customdata: undefined,
        },
      ],
    });
    expect(onPointSelect).toHaveBeenCalledTimes(1);
    expect(onPointSelect).toHaveBeenCalledWith({
      pointIndex: null,
      pointNumber: [1, 0],
      curveNumber: 0,
      traceName: null,
      x: "a",
      y: "y",
      customdata: undefined,
    });
  });

  it("purges the plotly surface on unmount — no DOM listeners leak (§23)", async () => {
    const { unmount } = render(<PlotlyFigure data={SCATTER} ariaLabel="chart" />);

    await waitFor(() => {
      expect(plotlyState.reactCalls).toHaveLength(1);
    });
    const drawnEl = plotlyState.reactCalls[0]!.el;

    unmount();
    expect(plotlyState.purged).toHaveLength(1);
    expect(plotlyState.purged[0]).toBe(drawnEl);
  });
});

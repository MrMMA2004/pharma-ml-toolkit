import { useEffect, useRef, useState } from "react";

import { useSettings } from "@/hooks/useSettings";

/**
 * part11 §22.2 — the Plotly.js interactive chart surface.
 *
 * The one shared lane every 2-D scientific chart in the workspaces
 * renders through (the §3.2 campaign: real Plotly traces in src,
 * replacing the hand-rolled SVG charts — the backend Matplotlib
 * figure artifacts stay their own §22.3 lane). The library loads
 * through a dynamic `import` so the Vite `manualChunks` split keeps
 * the plotly bundle a separate lazy chunk: the shell boots without
 * it, the first chart pays the one-time cost.
 *
 * §22.4 — the interaction contract: `hovermode: "closest"` gives the
 * per-point hover readout WITHOUT any mouse-following crosshair lines
 * (never `hovermode: "x"/"y"` — those are exactly the unwanted
 * automatic crosshair behaviour the migration retires); gridlines
 * and threshold/reference shapes stay, click-to-select rides
 * `plotly_click`.
 *
 * §22.5 — the point identity contract: every trace may carry
 * `customdata` (the stable per-point sample metadata); a click hands
 * the selected point's own `customdata` back through `onPointSelect`
 * so the caller's inspector shows the REAL sample row, never the
 * plot position or an array index.
 *
 * part23 §5.3 — the interactive point-inspection contract: the
 * payload also carries the clicked trace's own identity
 * (`curveNumber` + `traceName`) so a caller with MULTIPLE traces can
 * never misattribute a reference line's click as a sample point. A
 * trace may opt out entirely with `interactive: false` — its points
 * then never reach `onPointSelect`/`onPointHover` at all (the y=x
 * lines, the chance diagonals, the prevalence baselines). Heatmap
 * cells deliver `pointNumber` as the `[row, col]` pair — it passes
 * through verbatim (`pointIndex` stays the scalar lane for cartesian
 * traces). `onPointHover` is the app-level hover lane for callers
 * that want a stable hover summary panel beyond the native
 * `hovertemplate` tooltip (which stays the default compact readout).
 *
 * §23 resource rules — `Plotly.react` for updates (diffed, cheap),
 * `Plotly.Plots.resize` under a ResizeObserver, `Plotly.purge` on
 * unmount so no DOM listeners leak across workspace switches.
 */

/** A plotly trace — the minimal typed surface the house charts build. */
export interface PlotTrace {
  readonly type?: string;
  readonly mode?: string;
  readonly name?: string;
  readonly x?: readonly (number | string | null)[];
  readonly y?: readonly (number | string | null)[];
  readonly z?: readonly (readonly (number | null)[])[];
  readonly text?: readonly (string | number | null)[];
  readonly customdata?: readonly unknown[];
  readonly orientation?: string;
  readonly showlegend?: boolean;
  readonly hovertemplate?: string;
  /**
   * part23 §5.3 — `false` marks a reference/decoration trace (a y=x
   * line, a chance diagonal, a prevalence baseline): its points never
   * reach `onPointSelect`/`onPointHover`, so a click on a reference
   * line is never misattributed as a sample point. Absent means
   * interactive.
   */
  readonly interactive?: boolean;
  readonly marker?: {
    readonly color?: string | readonly (string | number | null)[];
    readonly size?: number | readonly number[];
    readonly symbol?: string;
    readonly colorscale?: string;
    readonly showscale?: boolean;
    readonly line?: { readonly color?: string; readonly width?: number };
    [key: string]: unknown;
  };
  readonly line?: {
    readonly color?: string;
    readonly width?: number;
    readonly dash?: string;
    readonly shape?: string;
    [key: string]: unknown;
  };
  readonly fill?: string;
  readonly opacity?: number;
  readonly colorbar?: Record<string, unknown>;
  [key: string]: unknown;
}

/** The layout pieces the house charts set (merged over the theme). */
export interface PlotLayout {
  readonly title?: Record<string, unknown>;
  readonly xaxis?: Record<string, unknown>;
  readonly yaxis?: Record<string, unknown>;
  readonly margin?: { readonly l?: number; readonly r?: number; readonly t?: number; readonly b?: number };
  readonly legend?: Record<string, unknown>;
  readonly annotations?: readonly Record<string, unknown>[];
  readonly shapes?: readonly Record<string, unknown>[];
  readonly hovermode?: string;
  readonly dragmode?: string;
  [key: string]: unknown;
}

/** The plotly config surface the component pins. */
export interface PlotConfig {
  readonly responsive?: boolean;
  readonly displaylogo?: boolean;
  readonly displayModeBar?: boolean | string;
  /** part16 §10 — the export default rides the settings store (the
   *  modebar camera button honors format/scale/filename). */
  readonly toImageButtonOptions?: {
    readonly format?: string;
    readonly scale?: number;
    readonly filename?: string;
    readonly [key: string]: unknown;
  };
}

/**
 * One inspected point of a `plotly_click`/`plotly_hover` (§22.5's
 * payload, extended by part23 §5.3 with the trace identity).
 */
export interface PlotPoint {
  /** The scalar index into the trace's own arrays (null when the
   *  event carries no scalar — heatmap cells ride `pointNumber`). */
  readonly pointIndex: number | null;
  /**
   * The raw `pointNumber`: a scalar for cartesian traces, the
   * `[row, col]` pair for heatmap cells (row indexes the y axis,
   * col the x axis — `z[row][col]`). Null when absent.
   */
  readonly pointNumber: number | readonly number[] | null;
  /** The clicked trace's own index into `data` (part23 §5.3's
   *  multi-trace guard; null when the event carried none). */
  readonly curveNumber: number | null;
  /** The clicked trace's own `name` (null when unnamed/unknown). */
  readonly traceName: string | null;
  readonly x: unknown;
  readonly y: unknown;
  readonly customdata: unknown;
}

/** The structural slice of the `plotly.js-dist-min` module used here. */
interface PlotlyModule {
  react: (
    el: HTMLElement,
    data: readonly PlotTrace[],
    layout: Record<string, unknown>,
    config: PlotConfig,
  ) => Promise<unknown>;
  purge: (el: HTMLElement) => void;
  Plots: { resize: (el: HTMLElement) => void };
}

/** The plot div with plotly's own event-emitter surface. */
interface PlotlyDiv extends HTMLElement {
  on?: (
    event: string,
    handler: (payload: { points?: ReadonlyArray<Record<string, unknown>> }) => void,
  ) => void;
  removeAllListeners?: (event: string) => void;
}

/** The Mineral design tokens a themed chart reads at render time. */
interface ChartTheme {
  readonly foreground: string;
  readonly mutedForeground: string;
  readonly border: string;
  readonly fontFamily: string;
  /** The seven live chart tokens: palette-only setting changes must redraw too. */
  readonly chartPalette: readonly string[];
}

/**
 * Convert an OKLCH color token to an sRGB `rgb()/rgba()` string.
 *
 * Plotly's own color parser accepts rgb/rgba/hex/hsl — not the modern
 * `oklch()` space the Mineral tokens are authored in (it silently
 * falls back to its default #444/#eee, which the r291 browser pass
 * caught on the live axis text). The conversion is the standard
 * OKLab → linear-sRGB matrix, then the sRGB transfer curve, clamped.
 */
function oklchToRgb(token: string): string {
  const match = /^oklch\(\s*([\d.]+(?:e-?[\d.]+)?)\s+([\d.]+(?:e-?[\d.]+)?)\s+([\d.]+(?:e-?[\d.]+)?)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i
    .exec(token.trim());
  if (match === null) {
    return token; // not a plain oklch() literal — pass it through
  }
  const L = Number(match[1]);
  const C = Number(match[2]);
  const H = (Number(match[3]) * Math.PI) / 180;
  let alpha = 1;
  const alphaPart = match[4];
  if (alphaPart !== undefined) {
    alpha = alphaPart.endsWith("%")
      ? Number(alphaPart.slice(0, -1)) / 100
      : Number(alphaPart);
  }
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  const lp = L + 0.3963377774 * a + 0.2158037573 * b;
  const mp = L - 0.1055613458 * a - 0.0638541728 * b;
  const sp = L - 0.0894841775 * a - 1.291485548 * b;
  const lin = [lp ** 3, mp ** 3, sp ** 3];
  const matrix = [
    [4.0767416621, -3.3077115913, 0.230969043],
    [-1.2684380046, 2.6097574011, -0.3413193965],
    [-0.0041960863, -0.7034186147, 1.707614701],
  ];
  const gamma = (c: number): number => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, v)) * 255);
  };
  const rgb = matrix.map(
    (row) =>
      gamma(row[0]! * lin[0]! + row[1]! * lin[1]! + row[2]! * lin[2]!),
  );
  return alpha < 1
    ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Number(alpha.toFixed(4))})`
    : `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

/**
 * Resolve one color value: a `var(--token)` reads the live computed
 * token off the plot element, and any oklch result converts to sRGB
 * (plotly's parser accepts only the classic spaces). Anything else
 * passes through untouched — `customdata` strings are never colors
 * and never change.
 */
function resolveColor(value: unknown, div: HTMLElement): unknown {
  if (typeof value !== "string") {
    return value;
  }
  let token = value.trim();
  if (token.startsWith("var(")) {
    const name = token.slice(4, -1).trim();
    token = window.getComputedStyle(div).getPropertyValue(name).trim();
    if (token === "") {
      return value; // an unknown token — leave the string alone
    }
  }
  return token.toLowerCase().startsWith("oklch") ? oklchToRgb(token) : token;
}

/** Walk traces/layout/shape trees, resolving every color-ish string. */
function resolveTokens(node: unknown, div: HTMLElement): unknown {
  if (typeof node === "string") {
    return resolveColor(node, div);
  }
  if (Array.isArray(node)) {
    return node.map((item) => resolveTokens(item, div));
  }
  if (node !== null && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(
      node as Record<string, unknown>,
    )) {
      out[key] = resolveTokens(child, div);
    }
    return out;
  }
  return node;
}

/** Read the live design tokens, already in plotly-parseable sRGB. */
function readTheme(el: HTMLElement): ChartTheme {
  const style = window.getComputedStyle(el);
  const token = (name: string, fallback: string): string => {
    const raw = style.getPropertyValue(name).trim();
    return raw === "" ? fallback : oklchToRgb(raw);
  };
  return {
    foreground: token("--foreground", "rgb(24, 24, 24)"),
    mutedForeground: token("--muted-foreground", "rgb(116, 116, 116)"),
    border: token("--border", "rgb(233, 233, 233)"),
    fontFamily: style.getPropertyValue("font-family").trim() || "system-ui, sans-serif",
    // Resolve all seven palette tokens as part of the theme signature.
    // The charts-cvd setting changes these without changing foreground,
    // border, or font-family; tracking them keeps mounted charts in sync.
    chartPalette: Array.from({ length: 7 }, (_, index) =>
      style.getPropertyValue(`--chart-${index + 1}`).trim(),
    ),
  };
}

/** The house chart-token colors (readable names for trace styling). */
export const CHART_COLORS = {
  primary: "var(--chart-1)",
  secondary: "var(--chart-2)",
  tertiary: "var(--chart-3)",
  quaternary: "var(--chart-4)",
  neutral: "var(--chart-5)",
} as const;

export interface PlotlyFigureProps {
  /** The traces — each may carry `customdata` per point (§22.5). */
  readonly data: readonly PlotTrace[];
  /** Caller layout — merged over the themed defaults. */
  readonly layout?: PlotLayout;
  /** Config overrides (displaylogo stays false — no vendor logo). */
  readonly config?: PlotConfig;
  /** §22.5 — a click hands the point's own customdata back. */
  readonly onPointSelect?: (point: PlotPoint) => void;
  /**
   * part23 §5.3 — the app-level hover lane: the SAME payload contract
   * as `onPointSelect`, fired on `plotly_hover` (for callers that
   * want a stable hover summary panel beyond the native
   * `hovertemplate` tooltip). Non-interactive traces are filtered
   * here exactly as they are for clicks.
   */
  readonly onPointHover?: (point: PlotPoint) => void;
  /** Fixed pixel height for the chart viewport. */
  readonly height?: number;
  /** The accessible description (role="img", aria-label). */
  readonly ariaLabel: string;
  /** Empty-state hint when `data` carries no renderable trace. */
  readonly emptyHint?: string;
}

export function PlotlyFigure({
  data,
  layout,
  config,
  onPointSelect,
  onPointHover,
  height = 280,
  ariaLabel,
  emptyHint = "No plottable rows yet — run the stage to chart its real result.",
}: PlotlyFigureProps) {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const divRef = useRef<PlotlyDiv | null>(null);
  const moduleRef = useRef<PlotlyModule | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // part16 §10 — the chart export default (the settings store; the
  // draw effect re-runs when the committed format changes)
  const settings = useSettings();
  const exportFormat = settings.charts.defaultExportFormat;

  const renderable = data.some((trace) => {
    if (trace.z !== undefined) return trace.z.length > 0;
    if (trace.x === undefined || trace.y === undefined) return false;
    return Math.min(trace.x.length, trace.y.length) > 0;
  });

  // the click/hover handlers ride refs: a new closure must not
  // re-mount the whole plot (the latest-ref pattern, render-safe:
  // the assignments ride effects, never the render pass — the
  // react-compiler's refs rule)
  const selectRef = useRef(onPointSelect);
  useEffect(() => {
    selectRef.current = onPointSelect;
  }, [onPointSelect]);
  const hoverRef = useRef(onPointHover);
  useEffect(() => {
    hoverRef.current = onPointHover;
  }, [onPointHover]);

  // §23 — purge the plotly DOM/listener surface on unmount (the
  // later-declared effect cleans up last, after the render effect's
  // observers are gone)
  useEffect(() => {
    return () => {
      const plotly = moduleRef.current;
      const div = divRef.current;
      if (plotly !== null && div !== null) {
        try {
          plotly.purge(div);
        } catch {
          // already detached — nothing left to leak
        }
      }
      if (div !== null && div.parentElement === holderRef.current) {
        holderRef.current?.removeChild(div);
        divRef.current = null;
      }
      moduleRef.current = null;
    };
  }, []);

  // load the lazy chunk once
  useEffect(() => {
    if (!renderable || moduleRef.current !== null) {
      return undefined;
    }
    let cancelled = false;
    void import("plotly.js-dist-min")
      .then((mod: unknown) => {
        if (cancelled) return;
        // the dist-min UMD bundle arrives as the interop `default`
        // (Vite's CJS wrapping) — read both shapes, the structural
        // slice is the same either way
        const candidate = (mod as { readonly default?: PlotlyModule })
          .default;
        moduleRef.current = candidate ?? (mod as PlotlyModule);
        setReady(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setFailed(
          error instanceof Error
            ? `the plotly chunk failed to load: ${error.message}`
            : "the plotly chunk failed to load",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [renderable]);

  // the draw itself: Plotly.react over the themed layout
  useEffect(() => {
    const plotly = moduleRef.current;
    const holder = holderRef.current;
    if (plotly === null || holder === null || !ready || !renderable) {
      return undefined;
    }
    if (divRef.current === null) {
      const div = document.createElement("div") as PlotlyDiv;
      div.style.width = "100%";
      div.style.height = "100%";
      holder.appendChild(div);
      divRef.current = div;
    }
    const div = divRef.current;

    const draw = (): void => {
      const theme = readTheme(div);
      const themed: Record<string, unknown> = {
        paper_bgcolor: "transparent",
        plot_bgcolor: "transparent",
        font: { color: theme.foreground, family: theme.fontFamily, size: 11 },
        margin: { l: 48, r: 16, t: 24, b: 36 },
        hovermode: "closest", // §22.4: per-point readout, never a crosshair
        dragmode: "zoom",
        legend: { orientation: "h", y: -0.16, font: { size: 10 } },
        ...(layout ?? {}),
        xaxis: {
          gridcolor: theme.border,
          zerolinecolor: theme.border,
          tickfont: { color: theme.mutedForeground, size: 10 },
          // part28 Phase 4 — the canvas's own SCIENTIFIC_PLOT_CONTRACT
          // (canvasTokens.ts) requires "Minimum 12 px axis labels" (the
          // unit-bearing axis titles); the previous default let the
          // titlefont inherit the layout's 11 px — below the documented
          // minimum. The Design System part2 chart board (board 3) carries
          // the same unit-bearing-axes principle.
          titlefont: { color: theme.foreground, size: 12 },
          ...(layout?.xaxis ?? {}),
        },
        yaxis: {
          gridcolor: theme.border,
          zerolinecolor: theme.border,
          tickfont: { color: theme.mutedForeground, size: 10 },
          titlefont: { color: theme.foreground, size: 12 },
          ...(layout?.yaxis ?? {}),
        },
      };
      // the theme pass: traces + layout carry `var(--chart-*)` tokens
      // (and the oklch tokens above); plotly parses only classic
      // color spaces, so every color-ish string resolves to live sRGB
      // — customdata strings pass through untouched
      const resolvedTraces = resolveTokens(data, div) as readonly PlotTrace[];
      const resolvedLayout = resolveTokens(themed, div) as Record<
        string,
        unknown
      >;
      // §10 export defaults: the modebar camera export honors the
      // persisted format (png/svg) at scale 2 with the app-named file
      const effectiveConfig: PlotConfig = {
        responsive: true,
        displaylogo: false,
        toImageButtonOptions: {
          format: exportFormat,
          scale: 2,
          filename: "pharmaml-chart",
        },
        ...(config ?? {}),
      };
      void plotly
        .react(div, resolvedTraces, resolvedLayout, effectiveConfig)
        .then(() => {
          // part23 §5.3 — the shared point extraction for BOTH
          // inspection lanes: the §22.5 customdata identity, the
          // trace identity (curveNumber + name) for the multi-trace
          // guard, and the heatmap [row, col] pointNumber passthrough.
          // Returns null when the point belongs to a non-interactive
          // trace — the event is then ignored entirely (a click on a
          // reference line is never misattributed to a sample).
          const extractPoint = (
            point: Record<string, unknown>,
          ): PlotPoint | null => {
            const rawNumber = point["pointNumber"];
            const rawIndex = point["pointIndex"];
            const pointNumber: number | readonly number[] | null =
              typeof rawNumber === "number"
                ? rawNumber
                : Array.isArray(rawNumber) &&
                    rawNumber.every((part) => typeof part === "number")
                  ? (rawNumber as readonly number[])
                  : null;
            // the scalar lane keeps §22.5's original behaviour: the
            // scalar pointNumber, else a scalar pointIndex, else
            // null (heatmap pairs carry no scalar)
            const pointIndex: number | null =
              typeof rawNumber === "number"
                ? rawNumber
                : typeof rawIndex === "number"
                  ? rawIndex
                  : null;
            const rawCurve = point["curveNumber"];
            const curveNumber =
              typeof rawCurve === "number" ? rawCurve : null;
            const trace: PlotTrace | undefined =
              curveNumber !== null &&
              curveNumber >= 0 &&
              curveNumber < data.length
                ? data[curveNumber]
                : undefined;
            if (trace !== undefined && trace.interactive === false) {
              return null;
            }
            return {
              pointIndex,
              pointNumber,
              curveNumber,
              traceName: typeof trace?.name === "string" ? trace.name : null,
              x: point["x"],
              y: point["y"],
              customdata: point["customdata"],
            };
          };
          const register = (
            event: "plotly_click" | "plotly_hover",
            handlerRef: { readonly current?: (point: PlotPoint) => void },
          ): void => {
            if (handlerRef.current === undefined) return;
            void div.removeAllListeners?.(event);
            div.on?.(
              event,
              (payload: {
                points?: ReadonlyArray<Record<string, unknown>>;
              }) => {
                const point = payload.points?.[0];
                if (point === undefined) return;
                const extracted = extractPoint(point);
                if (extracted === null) return;
                handlerRef.current?.(extracted);
              },
            );
          };
          register("plotly_click", selectRef);
          register("plotly_hover", hoverRef);
        })
        .catch((error: unknown) => {
          setFailed(
            error instanceof Error
              ? `the chart failed to render: ${error.message}`
              : "the chart failed to render",
          );
        });
    };

    draw();

    let disposed = false;
    /* r763 (the CI component-lane catch): jsdom carries no
       ResizeObserver — the guard keeps the effect's contract (observe
       + disconnect) intact in the test environment while the browser
       keeps the live resize behavior. */
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            if (disposed) return;
            if (divRef.current !== null && moduleRef.current !== null) {
              moduleRef.current.Plots.resize(divRef.current);
            }
          });
    observer?.observe(div);

    // Re-theme when the document theme OR chart-palette tokens change.
    // In particular, .charts-cvd changes --chart-1..--chart-7 while the
    // foreground/border/font tokens stay the same.
    let lastTheme = readTheme(div);
    const themeObserver = new MutationObserver(() => {
      if (disposed) return;
      const next = readTheme(div);
      const chartPaletteUnchanged = next.chartPalette.every(
        (color, index) => color === lastTheme.chartPalette[index],
      );
      if (
        next.foreground === lastTheme.foreground &&
        next.mutedForeground === lastTheme.mutedForeground &&
        next.border === lastTheme.border &&
        next.fontFamily === lastTheme.fontFamily &&
        chartPaletteUnchanged
      ) {
        return;
      }
      lastTheme = next;
      draw();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => {
      disposed = true;
      observer?.disconnect();
      themeObserver.disconnect();
      void div.removeAllListeners?.("plotly_click");
      void div.removeAllListeners?.("plotly_hover");
    };
    // the pages build trace arrays with useMemo from their result
    // state, so identity-keyed deps re-run on genuine changes only;
    // the export format re-draws when the setting commits (§10)
  }, [data, layout, config, ready, renderable, exportFormat]);

  return (
    <div className="w-full">
      {failed !== null ? (
        <p
          role="alert"
          className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-muted)] px-3 py-2 text-xs text-[var(--color-foreground)]"
        >
          {failed}
        </p>
      ) : !renderable ? (
        <p className="rounded-md border border-dashed border-[var(--color-border)] px-3 py-6 text-center text-xs text-[var(--color-muted-foreground)]">
          {emptyHint}
        </p>
      ) : !ready ? (
        <div
          className="flex items-center justify-center rounded-md border border-[var(--color-border)] text-xs text-[var(--color-muted-foreground)]"
          style={{ height }}
          role="status"
        >
          loading the plotly chart chunk…
        </div>
      ) : (
        <div
          ref={holderRef}
          role="img"
          aria-label={ariaLabel}
          className="w-full rounded-md"
          style={{ height }}
        />
      )}
    </div>
  );
}

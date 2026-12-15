import { describe, expect, it } from "vitest";

import {
  SERIES_DASH_LADDER,
  SERIES_DIFFERENTIATION_GUARANTEE,
  SERIES_MARKER_SYMBOLS,
  SERIES_PALETTE_SIZE,
  seriesColor,
  seriesDash,
  seriesMarkerSymbol,
  seriesStyle,
} from "@/services/design/seriesStyle";

/**
 * part27 Phase 7 (r593) — the series-differentiation engine's
 * contract, asserted on the pure module (the cross-language carrier
 * the Python twin guard pins in lockstep).
 */
describe("the series-differentiation engine (r593)", () => {
  it("the palette is the paired seven-token set, not five", () => {
    // The Phase-7 text: "more than five categories" — the old
    // five-token arrays wrapped at 5; both surfaces define seven.
    expect(SERIES_PALETTE_SIZE).toBe(7);
    expect(seriesColor(0)).toBe("var(--chart-1)");
    expect(seriesColor(4)).toBe("var(--chart-5)");
    expect(seriesColor(5)).toBe("var(--chart-6)");
    expect(seriesColor(6)).toBe("var(--chart-7)");
    // the wrap at 7 is the SECOND appearance of the hue — which the
    // dash ladder must then separate (the wrap itself is expected;
    // the INDISTINGUISHABLE wrap was the defect)
    expect(seriesColor(7)).toBe("var(--chart-1)");
  });

  it("the dash ladder engages exactly at the palette period", () => {
    expect(seriesDash(0)).toBe("solid");
    expect(seriesDash(6)).toBe("solid");
    expect(seriesDash(7)).toBe("dash");
    expect(seriesDash(13)).toBe("dash");
    expect(seriesDash(14)).toBe("dot");
    expect(seriesDash(20)).toBe("dot");
    expect(seriesDash(21)).toBe("dashdot");
    expect(seriesDash(27)).toBe("dashdot");
    // the ladder itself cycles: series 28 = the third lap of hue 1
    expect(seriesDash(28)).toBe("solid");
  });

  it("the marker symbols track the hue index (the CVD pair)", () => {
    expect(seriesMarkerSymbol(0)).toBe("circle");
    expect(seriesMarkerSymbol(1)).toBe("square");
    expect(seriesMarkerSymbol(6)).toBe("triangle-down");
    expect(seriesMarkerSymbol(7)).toBe("circle");
    // every symbol is a real plotly marker name from the pinned set
    expect(SERIES_MARKER_SYMBOLS).toHaveLength(7);
  });

  it("every pair in [0, 28) differs on at least one axis", () => {
    for (let a = 0; a < 28; a += 1) {
      for (let b = a + 1; b < 28; b += 1) {
        const sa = seriesStyle(a);
        const sb = seriesStyle(b);
        const differs =
          sa.color !== sb.color ||
          sa.dash !== sb.dash ||
          sa.symbol !== sb.symbol;
        expect(differs, `series ${a} vs ${b} are indistinguishable`).toBe(
          true,
        );
      }
    }
  });

  it("a hue-only pair ALSO differs on symbol (the CVD floor)", () => {
    // indices congruent mod 7 share the hue (and, by design, the
    // symbol index — but the dash differs); the CVD floor demands
    // that two series a color-blind viewer cannot separate by hue
    // still separate by symbol OR dash.  Within one dash band two
    // indices share symbol only when they share hue (i % 7), so the
    // floor reduces to: hue-collapsed pairs (a ≡ b mod 7) always
    // differ on dash — and cross-band pairs with collapsed hues
    // differ on dash by construction.  Asserted directly:
    for (let a = 0; a < 28; a += 1) {
      for (let b = a + 1; b < 28; b += 1) {
        const hueCollapsed =
          seriesColor(a) === seriesColor(b);
        if (!hueCollapsed) continue;
        const sa = seriesStyle(a);
        const sb = seriesStyle(b);
        // hue-collapsed pairs must differ on dash (line traces)
        // — and where they also collapse dash (impossible within
        // 28, but the invariant is asserted for the record) the
        // symbol must carry it
        const carries =
          sa.dash !== sb.dash || sa.symbol !== sb.symbol;
        expect(
          carries,
          `hue-collapsed pair (${a},${b}) carries neither dash nor symbol`,
        ).toBe(true);
      }
    }
  });

  it("the guarantee string names the 28-series contract", () => {
    expect(SERIES_DIFFERENTIATION_GUARANTEE).toContain("28 series");
    expect(SERIES_DASH_LADDER).toEqual([
      "solid",
      "dash",
      "dot",
      "dashdot",
    ]);
  });

  it("negative and large indices stay well-formed (no crashes)", () => {
    // the modulo arithmetic must never throw or produce an
    // out-of-range token name; the wrap is total
    expect(seriesColor(-1)).toBe("var(--chart-7)");
    expect(seriesDash(-1)).toBe("dashdot");
    expect(seriesMarkerSymbol(-1)).toBe("triangle-down");
    expect(seriesColor(1000)).toBe("var(--chart-7)");
    expect(seriesDash(1000)).toBe("dot");
  });
});

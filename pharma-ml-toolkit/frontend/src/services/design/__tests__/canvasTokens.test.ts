import { describe, expect, it } from "vitest";

import {
  CANVAS_DATA_PALETTES,
  CANVAS_HISTOGRAM_HEXES,
  CANVAS_PRIMITIVES,
  CANVAS_STATUS_ROLES,
  DESIGN_DIRECTIONS,
  DESIGN_PRINCIPLES,
  SCIENTIFIC_PLOT_CONTRACT,
  WHY_MINERAL_WINS,
} from "@/services/design/canvasTokens";

/**
 * part26 R07 + R08 — the canvas token registry's integrity contract.
 *
 * The registry is an EXTRACTION: every hex must be one the canvas
 * actually paints (the whole-canvas histogram is the ground truth
 * recorded beside it), every direction must be one the canvas actually
 * documents, and the data/state separation must be real (no overlap
 * between the chart/* data family and the status/* state family).
 */

describe("the canvas token registry (R07/R08 extraction integrity)", () => {
  it("every primitive hex is painted on the canvas (histogram-verified)", () => {
    // slate/0 is painted via the `white` keyword — the one honest
    // exception, documented in the primitive's own record.
    for (const primitive of CANVAS_PRIMITIVES) {
      if (primitive.name === "slate/0") {
        expect(primitive.hex).toBe("#FFFFFF");
        continue;
      }
      expect(CANVAS_HISTOGRAM_HEXES).toContain(primitive.hex.toUpperCase());
    }
  });

  it("every histogram hex is accounted for by a primitive or is the canvas page", () => {
    const named = new Set(CANVAS_PRIMITIVES.map((p) => p.hex.toUpperCase()));
    // #F5F5F5 is the outer canvas page itself (the very first rect),
    // #0D1B23 is the dark shell ground (painted 21x) — both recorded.
    const known = new Set([...named, "#F5F5F5"]);
    for (const hex of CANVAS_HISTOGRAM_HEXES) {
      expect(known.has(hex)).toBe(true);
    }
  });

  it("documents exactly three design directions with Mineral selected", () => {
    expect(DESIGN_DIRECTIONS).toHaveLength(3);
    const ids = DESIGN_DIRECTIONS.map((d) => d.id);
    expect(ids).toEqual(["mineral", "spectral", "catalyst"]);
    const selected = DESIGN_DIRECTIONS.filter((d) => d.selected);
    expect(selected).toHaveLength(1);
    expect(selected[0]?.id).toBe("mineral");
    expect(selected[0]?.card).toBe("01 / MINERAL");
    expect(selected[0]?.fullTokenSet).toBe(true);
  });

  it("only Mineral claims a full token set — the alternatives are cards", () => {
    for (const direction of DESIGN_DIRECTIONS) {
      if (direction.id !== "mineral") {
        expect(direction.selected).toBe(false);
        expect(direction.fullTokenSet).toBe(false);
      }
    }
  });

  it("every direction swatch is canvas-painted", () => {
    for (const direction of DESIGN_DIRECTIONS) {
      for (const swatch of direction.swatches) {
        expect(CANVAS_HISTOGRAM_HEXES).toContain(swatch.hex.toUpperCase());
      }
    }
  });

  it("the data palettes are seven colors per surface, dark distinct from light", () => {
    expect(CANVAS_DATA_PALETTES.light).toHaveLength(7);
    expect(CANVAS_DATA_PALETTES.dark).toHaveLength(7);
    // the dark set is its own brightened palette (not a reuse)
    const light = new Set<string>(CANVAS_DATA_PALETTES.light);
    const distinct = CANVAS_DATA_PALETTES.dark.filter((h) => !light.has(h));
    expect(distinct.length).toBeGreaterThanOrEqual(6);
    // every data hex is canvas-painted
    for (const hex of [...CANVAS_DATA_PALETTES.light, ...CANVAS_DATA_PALETTES.dark]) {
      expect(CANVAS_HISTOGRAM_HEXES).toContain(hex.toUpperCase());
    }
  });

  it("the status roles are complete, paired, and disjoint from the data palette", () => {
    expect(CANVAS_STATUS_ROLES.map((r) => r.role)).toEqual([
      "error",
      "warning",
      "success",
      "info",
    ]);
    const dataHexes = new Set(
      [...CANVAS_DATA_PALETTES.light, ...CANVAS_DATA_PALETTES.dark].map((h) =>
        h.toUpperCase(),
      ),
    );
    for (const role of CANVAS_STATUS_ROLES) {
      for (const pair of [role.light, role.dark]) {
        expect(CANVAS_HISTOGRAM_HEXES).toContain(pair.fg.toUpperCase());
        expect(CANVAS_HISTOGRAM_HEXES).toContain(pair.bg.toUpperCase());
        expect(dataHexes.has(pair.fg.toUpperCase())).toBe(false);
      }
    }
  });

  it("the data palette never contains the action teal (data ≠ actions)", () => {
    const actionTeal = ["#076F73", "#79D9CF"];
    for (const hex of [...CANVAS_DATA_PALETTES.light, ...CANVAS_DATA_PALETTES.dark]) {
      expect(actionTeal).not.toContain(hex.toUpperCase());
    }
  });

  it("carries the rationale, three principles, and the plot contract", () => {
    expect(WHY_MINERAL_WINS.length).toBeGreaterThanOrEqual(4);
    expect(DESIGN_PRINCIPLES.map((p) => p.number)).toEqual(["01", "02", "03"]);
    expect(DESIGN_PRINCIPLES.map((p) => p.title)).toEqual([
      "Scientific clarity",
      "Predictable depth",
      "Reusable by design",
    ]);
    expect(SCIENTIFIC_PLOT_CONTRACT.length).toBeGreaterThanOrEqual(5);
    // the contract's own headline rule: data colors separate from UI teal
    expect(SCIENTIFIC_PLOT_CONTRACT[0]).toMatch(/separate from UI teal/i);
  });
});

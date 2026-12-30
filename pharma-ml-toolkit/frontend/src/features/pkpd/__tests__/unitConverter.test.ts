import { describe, expect, it } from "vitest";

import {
  convertUnits,
  dimensionOf,
  UnitConversionError,
  unitsForDimension,
} from "@/features/pkpd/unitConverter";

describe("PK/PD unit converter", () => {
  it.each([
    [500, "mg", "g", 0.5],
    [2, "L", "mL", 2000],
    [1.5, "mmol", "umol", 1500],
    [2, "mM", "uM", 2000],
    [2, "h", "min", 120],
    [1, "day", "h", 24],
  ] as const)("converts %s %s to %s", (value, from, to, expected) => {
    expect(convertUnits(value, from, to)).toBeCloseTo(expected, 10);
  });

  it("lists only units belonging to the selected dimension", () => {
    expect(unitsForDimension("mass")).toContain("mg");
    expect(unitsForDimension("mass")).not.toContain("mL");
    expect(dimensionOf(" µg ")).toBe("mass");
  });

  it("rejects cross-dimension and unknown units", () => {
    expect(() => convertUnits(1, "mg", "mL")).toThrow(UnitConversionError);
    expect(() => convertUnits(1, "furlong", "m")).toThrow(/Unknown unit/);
    expect(() => convertUnits(Number.NaN, "mg", "g")).toThrow(/finite/);
  });
});

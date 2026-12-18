/**
 * 100x-123 — TypeScript half of the bounded unit-converter probe.
 *
 * Imports the shipped src/lib/unit-converter.ts used by the Calculators
 * card and emits only the tested cases: every ordered same-dimension
 * pair at 7.5, selected canonical dimension lookups, sorted unit lists,
 * and cross-dimension/unknown-unit errors. TestUnitConverterParity
 * compares these fields; it does not establish behavior for arbitrary
 * values or direct dimension lookup with whitespace.
 *
 * Run: bun run scratch/probes/probe_units_parity_123.ts
 */
import { writeFileSync } from "fs";
import {
  UNIT_SCALES,
  UnitConversionError,
  convertUnits,
  dimensionOf,
  unitsForDimension,
  type Dimension,
} from "../../src/lib/unit-converter";

const SAMPLE = 7.5;
const conversions: { from: string; to: string; value: number }[] = [];
for (const dimension of Object.keys(UNIT_SCALES) as Dimension[]) {
  const units = Object.keys(UNIT_SCALES[dimension]);
  for (const from of units) {
    for (const to of units) {
      conversions.push({ from, to, value: convertUnits(SAMPLE, from, to) });
    }
  }
}

const dimensions: Record<string, string> = {};
for (const unit of ["kg", "mg", "µg", "mL", "uL", "mmol", "nM", "pM", "h", "day"]) {
  dimensions[unit] = dimensionOf(unit);
}

const unitLists: Record<string, string[]> = {};
for (const dimension of Object.keys(UNIT_SCALES) as Dimension[]) {
  unitLists[dimension] = unitsForDimension(dimension);
}

function errorOf(fn: () => void): string {
  try {
    fn();
    return "NO_ERROR";
  } catch (error) {
    if (error instanceof UnitConversionError) return error.message;
    return `WRONG_ERROR_TYPE: ${String(error)}`;
  }
}

const errors = {
  crossDimension: errorOf(() => convertUnits(1, "mg", "mL")),
  unknownUnit: errorOf(() => dimensionOf("bogus")),
};

writeFileSync(
  "/tmp/units_ts_123.json",
  JSON.stringify({ conversions, dimensions, unitLists, errors }, null, 2),
);
console.log(
  `units parity (ts): ${conversions.length} conversions, ${Object.keys(dimensions).length} dimension_of answers, 2 error paths`,
);
